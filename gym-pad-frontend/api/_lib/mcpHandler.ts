import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
    MAX_EXERCISES_PER_WORKOUT,
    MAX_TOTAL_EXERCISES_PER_IMPORT,
    MAX_WORKOUTS_PER_IMPORT,
    importWorkoutsToolInputShape,
    normalizeImportBatch,
    planImportDiff,
    type ExistingWorkoutRecord,
    type NormalizedWorkout,
} from './importWorkouts'
import {
    authenticateMcpRequest,
    buildProtectedResourceMetadata,
    buildWwwAuthenticateHeader,
    readMcpServerConfigFromEnv,
    resolvePublicOrigin,
    type AuthVerificationResult,
    type McpServerConfig,
} from './mcpAuth'

const SERVER_NAME = 'gympad'
const SERVER_VERSION = '1.0.0'
const MAX_REQUEST_BODY_BYTES = 262_144
const MAX_TOOL_INPUT_ELEMENTS = 2_000
const RATE_LIMIT_ERROR_PREFIX = 'mcp_rate_limit_exceeded:'
const WORKOUT_LOOKUP_COLUMNS =
    'workout_id, workout_name, last_completed_at, exercises(exercise_id, name, sets, reps, weight)'

const CORS_HEADERS: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version',
    'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id',
}

export type BulkImportRpcResult = {
    workouts_created: number
    workouts_merged: number
    exercises_created: number
    exercises_updated: number
    workouts: Array<{
        workout_id: number
        workout_name: string
        action: 'created' | 'merged'
        exercises_created: number
        exercises_updated: number
    }>
}

export type McpWorkoutStore = {
    consumeDryRunRateLimit: () => Promise<void>
    listExistingWorkouts: () => Promise<ExistingWorkoutRecord[]>
    commitBulkImport: (workouts: NormalizedWorkout[]) => Promise<BulkImportRpcResult>
}

export type McpHandlerDependencies = {
    getConfig?: () => McpServerConfig | null
    authenticate?: (request: Request, config: McpServerConfig) => Promise<AuthVerificationResult>
    createStore?: (supabase: SupabaseClient) => McpWorkoutStore
}

export class RateLimitExceededError extends Error {
    readonly retryAfterSeconds: number

    constructor(retryAfterSeconds: number) {
        super(`Rate limit exceeded. Try again in ${retryAfterSeconds} seconds.`)
        this.name = 'RateLimitExceededError'
        this.retryAfterSeconds = retryAfterSeconds
    }
}

export function parseRateLimitError(message: string | undefined): RateLimitExceededError | null {
    if (!message) return null
    const prefixIndex = message.indexOf(RATE_LIMIT_ERROR_PREFIX)
    if (prefixIndex === -1) return null
    const rawSeconds = message.slice(prefixIndex + RATE_LIMIT_ERROR_PREFIX.length).trim()
    const parsedSeconds = Number.parseInt(rawSeconds, 10)
    const retryAfterSeconds = Number.isFinite(parsedSeconds) && parsedSeconds > 0 ? parsedSeconds : 60
    return new RateLimitExceededError(retryAfterSeconds)
}

export function createSupabaseWorkoutStore(supabase: SupabaseClient): McpWorkoutStore {
    return {
        async consumeDryRunRateLimit() {
            const { error } = await supabase.rpc('consume_mcp_import_rate_limit', { is_dry_run: true })
            if (!error) return
            const rateLimitError = parseRateLimitError(error.message)
            if (rateLimitError) throw rateLimitError
            throw new Error('Could not verify import rate limit.')
        },

        async listExistingWorkouts() {
            const { data, error } = await supabase
                .from('workouts')
                .select(WORKOUT_LOOKUP_COLUMNS)
                .order('created_at', { ascending: true })
                .order('created_at', { referencedTable: 'exercises', ascending: true })
            if (error) throw new Error('Could not load existing workouts.')
            return (data ?? []) as ExistingWorkoutRecord[]
        },

        async commitBulkImport(workouts) {
            const { data, error } = await supabase.rpc('bulk_import_workouts', {
                workouts_payload: workouts,
            })
            if (error) {
                const rateLimitError = parseRateLimitError(error.message)
                if (rateLimitError) throw rateLimitError
                throw new Error('Could not save imported workouts.')
            }
            return data as BulkImportRpcResult
        },
    }
}

function withCorsHeaders(response: Response): Response {
    const headers = new Headers(response.headers)
    for (const [key, value] of Object.entries(CORS_HEADERS)) {
        if (!headers.has(key)) headers.set(key, value)
    }
    if (!headers.has('Cache-Control')) headers.set('Cache-Control', 'no-store')
    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
    })
}

function jsonResponse(payload: unknown, status: number, extraHeaders: Record<string, string> = {}): Response {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            ...CORS_HEADERS,
            ...extraHeaders,
        },
    })
}

function toolJsonResult(payload: unknown, isError = false) {
    return {
        isError,
        content: [
            {
                type: 'text' as const,
                text: JSON.stringify(payload, null, 2),
            },
        ],
    }
}

function createGymPadMcpServer(store: McpWorkoutStore): McpServer {
    const server = new McpServer(
        { name: SERVER_NAME, version: SERVER_VERSION },
        { maxToolInputElements: MAX_TOOL_INPUT_ELEMENTS },
    )

    server.registerTool(
        'import_workouts',
        {
            title: 'Import Workouts',
            description:
                `Bulk-import workout plans and their exercises into the signed-in user's GymPad account. ` +
                `Defaults to dry_run: true so you can preview exact create/merge changes (including kg-to-lbs conversions) ` +
                `and confirm with the user before calling again with dry_run: false. ` +
                `Workouts matching an existing name (case-insensitively) merge: matching exercises within that workout update, ` +
                `new exercises append, unmentioned exercises stay untouched, and last_completed_at only moves forward. ` +
                `Distinct workout names create new workouts. Notes are not stored in GymPad. ` +
                `Limits: 1-${MAX_WORKOUTS_PER_IMPORT} workouts, up to ${MAX_EXERCISES_PER_WORKOUT} exercises/workout, ` +
                `and up to ${MAX_TOTAL_EXERCISES_PER_IMPORT} total exercises per call.`,
            inputSchema: importWorkoutsToolInputShape,
            annotations: {
                readOnlyHint: false,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
            },
        },
        async ({ workouts, dry_run }) => {
            const normalized = normalizeImportBatch(workouts)
            if (!normalized.ok) {
                return toolJsonResult(
                    {
                        error: 'validation_failed',
                        details: normalized.errors,
                    },
                    true,
                )
            }

            try {
                if (dry_run) {
                    await store.consumeDryRunRateLimit()
                    const existingWorkouts = await store.listExistingWorkouts()
                    const preview = planImportDiff(normalized.workouts, existingWorkouts, normalized.warnings)
                    return toolJsonResult({
                        mode: 'dry_run',
                        saved: false,
                        next_step:
                            'Present this preview to the user and call import_workouts with dry_run: false after confirmation.',
                        ...preview,
                    })
                }

                const result = await store.commitBulkImport(normalized.workouts)
                return toolJsonResult({
                    mode: 'commit',
                    saved: true,
                    warnings: normalized.warnings,
                    result,
                })
            } catch (err) {
                if (err instanceof RateLimitExceededError) {
                    return toolJsonResult(
                        {
                            error: 'rate_limit_exceeded',
                            retry_after_seconds: err.retryAfterSeconds,
                            message: err.message,
                        },
                        true,
                    )
                }
                const message = err instanceof Error ? err.message : 'Unexpected import error.'
                return toolJsonResult({ error: 'import_failed', message }, true)
            }
        },
    )

    return server
}

async function exceedsMaxBodySize(request: Request): Promise<{ tooLarge: boolean; clonedRequest: Request }> {
    const contentLengthHeader = request.headers.get('content-length')
    if (contentLengthHeader) {
        const declaredLength = Number.parseInt(contentLengthHeader, 10)
        if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BODY_BYTES) {
            return { tooLarge: true, clonedRequest: request }
        }
    }

    if (request.method !== 'POST') return { tooLarge: false, clonedRequest: request }

    const rawBytes = await request.arrayBuffer()
    if (rawBytes.byteLength > MAX_REQUEST_BODY_BYTES) {
        return { tooLarge: true, clonedRequest: request }
    }

    const replayableRequest = new Request(request.url, {
        method: request.method,
        headers: request.headers,
        body: rawBytes,
    })
    return { tooLarge: false, clonedRequest: replayableRequest }
}

export function createMcpHttpHandler(dependencies: McpHandlerDependencies = {}) {
    const getConfig = dependencies.getConfig ?? (() => readMcpServerConfigFromEnv())
    const authenticate = dependencies.authenticate ?? authenticateMcpRequest
    const createStore = dependencies.createStore ?? createSupabaseWorkoutStore

    return async function handleMcpRequest(request: Request): Promise<Response> {
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: CORS_HEADERS })
        }

        const config = getConfig()
        if (!config) {
            return jsonResponse({ error: 'server_misconfigured', message: 'Supabase configuration is missing.' }, 500)
        }

        const publicOrigin = resolvePublicOrigin(request, config.publicOrigin)
        const authResult = await authenticate(request, config)
        if (!authResult.ok) {
            return jsonResponse(
                {
                    error: 'unauthorized',
                    error_description:
                        authResult.reason === 'missing_token'
                            ? 'Bearer access token is required.'
                            : 'Access token is invalid or expired.',
                },
                401,
                {
                    'WWW-Authenticate': buildWwwAuthenticateHeader(publicOrigin, authResult.reason),
                },
            )
        }

        const { tooLarge, clonedRequest } = await exceedsMaxBodySize(request)
        if (tooLarge) {
            return jsonResponse(
                {
                    error: 'payload_too_large',
                    message: `Request body exceeds the ${MAX_REQUEST_BODY_BYTES} byte limit.`,
                },
                413,
            )
        }

        const store = createStore(authResult.context.supabase)
        const server = createGymPadMcpServer(store)
        const transport = new WebStandardStreamableHTTPServerTransport({
            sessionIdGenerator: undefined,
            enableJsonResponse: true,
        })

        await server.connect(transport)
        try {
            const mcpResponse = await transport.handleRequest(clonedRequest)
            return withCorsHeaders(mcpResponse)
        } finally {
            await transport.close()
            await server.close()
        }
    }
}

export function createProtectedResourceMetadataHandler(
    getConfig: () => McpServerConfig | null = () => readMcpServerConfigFromEnv(),
) {
    return function handleMetadataRequest(request: Request): Response {
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: CORS_HEADERS })
        }
        if (request.method !== 'GET') {
            return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'GET, OPTIONS' })
        }

        const config = getConfig()
        if (!config) {
            return jsonResponse({ error: 'server_misconfigured', message: 'Supabase configuration is missing.' }, 500)
        }

        const publicOrigin = resolvePublicOrigin(request, config.publicOrigin)
        const metadata = buildProtectedResourceMetadata(publicOrigin, config.supabaseUrl)
        return new Response(JSON.stringify(metadata), {
            status: 200,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'public, max-age=300',
                ...CORS_HEADERS,
            },
        })
    }
}
