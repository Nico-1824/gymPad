import { describe, it, expect, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
    buildProtectedResourceMetadata,
    buildWwwAuthenticateHeader,
    extractBearerToken,
    type McpServerConfig,
} from '../../api/_lib/mcpAuth'
import {
    RateLimitExceededError,
    createMcpHttpHandler,
    createProtectedResourceMetadataHandler,
    parseRateLimitError,
    type McpWorkoutStore,
} from '../../api/_lib/mcpHandler'

const TEST_CONFIG: McpServerConfig = {
    supabaseUrl: 'https://eeajcyezmhtkmegrspnh.supabase.co',
    supabasePublishableKey: 'sb_publishable_test',
    publicOrigin: 'https://gympad.vercel.app',
}

function mcpPostRequest(body: unknown, token = 'valid-jwt'): Request {
    return new Request('https://gympad.vercel.app/api/mcp', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json, text/event-stream',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
    })
}

function createFakeStore(overrides: Partial<McpWorkoutStore> = {}): McpWorkoutStore {
    return {
        consumeDryRunRateLimit: vi.fn<McpWorkoutStore['consumeDryRunRateLimit']>(async () => {}),
        listExistingWorkouts: vi.fn<McpWorkoutStore['listExistingWorkouts']>(async () => []),
        commitBulkImport: vi.fn<McpWorkoutStore['commitBulkImport']>(async () => ({
            workouts_created: 1,
            workouts_merged: 0,
            exercises_created: 1,
            exercises_updated: 0,
            workouts: [
                {
                    workout_id: 99,
                    workout_name: 'Push Day',
                    action: 'created' as const,
                    exercises_created: 1,
                    exercises_updated: 0,
                },
            ],
        })),
        ...overrides,
    }
}

describe('mcpAuth helpers', () => {
    it('extracts valid bearer tokens and rejects malformed headers', () => {
        expect(extractBearerToken('Bearer abc.def.ghi')).toBe('abc.def.ghi')
        expect(extractBearerToken('bearer token-123')).toBe('token-123')
        expect(extractBearerToken(null)).toBeNull()
        expect(extractBearerToken('Basic abc123')).toBeNull()
        expect(extractBearerToken('Bearer ')).toBeNull()
        expect(extractBearerToken('Bearer two tokens')).toBeNull()
    })

    it('builds RFC 9728 metadata and WWW-Authenticate headers', () => {
        expect(
            buildProtectedResourceMetadata('https://gympad.vercel.app', 'https://proj.supabase.co/'),
        ).toEqual({
            resource: 'https://gympad.vercel.app/api/mcp',
            authorization_servers: ['https://proj.supabase.co/auth/v1'],
            bearer_methods_supported: ['header'],
            scopes_supported: ['openid', 'email', 'profile'],
        })

        expect(buildWwwAuthenticateHeader('https://gympad.vercel.app', 'missing_token')).toBe(
            'Bearer resource_metadata="https://gympad.vercel.app/.well-known/oauth-protected-resource/api/mcp"',
        )
        expect(buildWwwAuthenticateHeader('https://gympad.vercel.app', 'invalid_token')).toContain(
            'error="invalid_token"',
        )
    })

    it('parses rate limit RPC error strings', () => {
        const parsed = parseRateLimitError('mcp_rate_limit_exceeded:142')
        expect(parsed).toBeInstanceOf(RateLimitExceededError)
        expect(parsed?.retryAfterSeconds).toBe(142)
        expect(parseRateLimitError('some other postgres error')).toBeNull()
    })
})

describe('createProtectedResourceMetadataHandler', () => {
    it('serves protected resource metadata on GET and handles OPTIONS and 405', async () => {
        const handler = createProtectedResourceMetadataHandler(() => TEST_CONFIG)

        const getResponse = handler(
            new Request('https://gympad.vercel.app/.well-known/oauth-protected-resource/api/mcp'),
        )
        expect(getResponse.status).toBe(200)
        expect(await getResponse.json()).toEqual({
            resource: 'https://gympad.vercel.app/api/mcp',
            authorization_servers: ['https://eeajcyezmhtkmegrspnh.supabase.co/auth/v1'],
            bearer_methods_supported: ['header'],
            scopes_supported: ['openid', 'email', 'profile'],
        })

        const optionsResponse = handler(
            new Request('https://gympad.vercel.app/.well-known/oauth-protected-resource', {
                method: 'OPTIONS',
            }),
        )
        expect(optionsResponse.status).toBe(204)

        const postResponse = handler(
            new Request('https://gympad.vercel.app/.well-known/oauth-protected-resource', {
                method: 'POST',
            }),
        )
        expect(postResponse.status).toBe(405)
    })
})

describe('createMcpHttpHandler', () => {
    it('returns 401 with WWW-Authenticate resource_metadata when unauthenticated or token invalid', async () => {
        const handler = createMcpHttpHandler({
            getConfig: () => TEST_CONFIG,
            authenticate: async (req) => {
                if (!req.headers.get('authorization')) return { ok: false, reason: 'missing_token' }
                return { ok: false, reason: 'invalid_token' }
            },
        })

        const missingRes = await handler(
            new Request('https://gympad.vercel.app/api/mcp', { method: 'POST' }),
        )
        expect(missingRes.status).toBe(401)
        expect(missingRes.headers.get('www-authenticate')).toBe(
            'Bearer resource_metadata="https://gympad.vercel.app/.well-known/oauth-protected-resource/api/mcp"',
        )

        const invalidRes = await handler(mcpPostRequest({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, 'bad'))
        expect(invalidRes.status).toBe(401)
        expect(invalidRes.headers.get('www-authenticate')).toContain('error="invalid_token"')
    })

    it('rejects oversized request bodies with 413', async () => {
        const store = createFakeStore()
        const handler = createMcpHttpHandler({
            getConfig: () => TEST_CONFIG,
            authenticate: async () => ({
                ok: true,
                context: { userId: 'user-1', supabase: {} as SupabaseClient },
            }),
            createStore: () => store,
        })

        const hugePayload = 'x'.repeat(270_000)
        const res = await handler(
            new Request('https://gympad.vercel.app/api/mcp', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json, text/event-stream',
                    Authorization: 'Bearer ok',
                },
                body: hugePayload,
            }),
        )
        expect(res.status).toBe(413)
    })

    it('exposes only the single import_workouts tool', async () => {
        const store = createFakeStore()
        const handler = createMcpHttpHandler({
            getConfig: () => TEST_CONFIG,
            authenticate: async () => ({
                ok: true,
                context: { userId: 'user-1', supabase: {} as SupabaseClient },
            }),
            createStore: () => store,
        })

        const res = await handler(
            mcpPostRequest({
                jsonrpc: '2.0',
                id: 1,
                method: 'tools/list',
                params: {},
            }),
        )

        expect(res.status).toBe(200)
        const payload = (await res.json()) as { result: { tools: Array<{ name: string }> } }
        expect(payload.result.tools.map((tool) => tool.name)).toEqual(['import_workouts'])
    })

    it('defaults to dry_run preview and never invokes commitBulkImport', async () => {
        const store = createFakeStore({
            listExistingWorkouts: vi.fn<McpWorkoutStore['listExistingWorkouts']>(async () => [
                {
                    workout_id: 7,
                    workout_name: 'Push Day',
                    last_completed_at: null,
                    exercises: [{ exercise_id: 1, name: 'Bench Press', sets: 3, reps: 8, weight: 175 }],
                },
            ]),
        })
        const handler = createMcpHttpHandler({
            getConfig: () => TEST_CONFIG,
            authenticate: async () => ({
                ok: true,
                context: { userId: 'user-1', supabase: {} as SupabaseClient },
            }),
            createStore: () => store,
        })

        const res = await handler(
            mcpPostRequest({
                jsonrpc: '2.0',
                id: 2,
                method: 'tools/call',
                params: {
                    name: 'import_workouts',
                    arguments: {
                        workouts: [
                            {
                                workout_name: 'Push Day',
                                exercises: [{ name: 'Bench Press', sets: 3, reps: 8, weight: 80, unit: 'kg' }],
                            },
                        ],
                    },
                },
            }),
        )

        expect(res.status).toBe(200)
        expect(store.consumeDryRunRateLimit).toHaveBeenCalledTimes(1)
        expect(store.listExistingWorkouts).toHaveBeenCalledTimes(1)
        expect(store.commitBulkImport).not.toHaveBeenCalled()

        const rpcResponse = (await res.json()) as {
            result: { isError?: boolean; content: Array<{ text: string }> }
        }
        expect(rpcResponse.result.isError).toBe(false)
        const toolBody = JSON.parse(rpcResponse.result.content[0]?.text ?? '{}') as {
            mode: string
            saved: boolean
            summary: { workouts_to_merge: number; exercises_to_update: number }
            warnings: string[]
        }
        expect(toolBody.mode).toBe('dry_run')
        expect(toolBody.saved).toBe(false)
        expect(toolBody.summary.workouts_to_merge).toBe(1)
        expect(toolBody.summary.exercises_to_update).toBe(1)
        expect(toolBody.warnings[0]).toContain('converted 80 kg to 176 lbs')
    })

    it('commits normalized lbs payload via bulk RPC when dry_run is false', async () => {
        const store = createFakeStore()
        const handler = createMcpHttpHandler({
            getConfig: () => TEST_CONFIG,
            authenticate: async () => ({
                ok: true,
                context: { userId: 'user-1', supabase: {} as SupabaseClient },
            }),
            createStore: () => store,
        })

        const res = await handler(
            mcpPostRequest({
                jsonrpc: '2.0',
                id: 3,
                method: 'tools/call',
                params: {
                    name: 'import_workouts',
                    arguments: {
                        dry_run: false,
                        workouts: [
                            {
                                workout_name: 'Push Day',
                                last_completed_at: '2026-12-16',
                                exercises: [{ name: 'Bench Press', sets: 4, reps: 8, weight: 100, unit: 'kg' }],
                            },
                        ],
                    },
                },
            }),
        )

        expect(res.status).toBe(200)
        expect(store.commitBulkImport).toHaveBeenCalledWith([
            {
                workout_name: 'Push Day',
                last_completed_at: '2026-12-16T00:00:00.000Z',
                exercises: [{ name: 'Bench Press', sets: 4, reps: 8, weight: 220 }],
            },
        ])

        const rpcResponse = (await res.json()) as {
            result: { isError?: boolean; content: Array<{ text: string }> }
        }
        const toolBody = JSON.parse(rpcResponse.result.content[0]?.text ?? '{}') as {
            mode: string
            saved: boolean
        }
        expect(toolBody.mode).toBe('commit')
        expect(toolBody.saved).toBe(true)
    })

    it('returns a structured tool error when rate limit is exceeded', async () => {
        const store = createFakeStore({
            consumeDryRunRateLimit: vi.fn<McpWorkoutStore['consumeDryRunRateLimit']>(async () => {
                throw new RateLimitExceededError(95)
            }),
        })
        const handler = createMcpHttpHandler({
            getConfig: () => TEST_CONFIG,
            authenticate: async () => ({
                ok: true,
                context: { userId: 'user-1', supabase: {} as SupabaseClient },
            }),
            createStore: () => store,
        })

        const res = await handler(
            mcpPostRequest({
                jsonrpc: '2.0',
                id: 4,
                method: 'tools/call',
                params: {
                    name: 'import_workouts',
                    arguments: {
                        workouts: [{ workout_name: 'Legs', exercises: [] }],
                    },
                },
            }),
        )

        const rpcResponse = (await res.json()) as {
            result: { isError?: boolean; content: Array<{ text: string }> }
        }
        expect(rpcResponse.result.isError).toBe(true)
        const toolBody = JSON.parse(rpcResponse.result.content[0]?.text ?? '{}') as {
            error: string
            retry_after_seconds: number
        }
        expect(toolBody.error).toBe('rate_limit_exceeded')
        expect(toolBody.retry_after_seconds).toBe(95)
    })
})
