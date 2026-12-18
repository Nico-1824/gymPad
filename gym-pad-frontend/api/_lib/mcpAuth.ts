import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export const MCP_ENDPOINT_PATH = '/api/mcp'
export const PROTECTED_RESOURCE_METADATA_PATH = '/.well-known/oauth-protected-resource/api/mcp'
export const SUPPORTED_OAUTH_SCOPES = ['openid', 'email', 'profile'] as const

export const CORS_HEADERS: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version',
    'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id',
}

const BEARER_HEADER_PATTERN = /^Bearer\s+([^\s]+)$/i

export type McpServerConfig = {
    supabaseUrl: string
    supabasePublishableKey: string
    publicOrigin?: string
}

export type ProtectedResourceMetadata = {
    resource: string
    authorization_servers: string[]
    bearer_methods_supported: ['header']
    scopes_supported: readonly string[]
}

export type AuthenticatedMcpContext = {
    userId: string
    supabase: SupabaseClient
}

export type AuthVerificationResult =
    | { ok: true; context: AuthenticatedMcpContext }
    | { ok: false; reason: 'missing_token' | 'invalid_token' }

export function readMcpServerConfigFromEnv(
    env: Record<string, string | undefined> = process.env,
): McpServerConfig | null {
    const supabaseUrl = (env.SUPABASE_URL ?? env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '')
    const supabasePublishableKey = (env.SUPABASE_PUBLISHABLE_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim()
    const publicOrigin = (env.MCP_PUBLIC_ORIGIN ?? '').trim().replace(/\/+$/, '')

    if (!supabaseUrl || !supabasePublishableKey) return null
    return {
        supabaseUrl,
        supabasePublishableKey,
        publicOrigin: publicOrigin || undefined,
    }
}

export function resolvePublicOrigin(request: Request, configuredOrigin?: string): string {
    if (configuredOrigin) {
        try {
            const parsed = new URL(configuredOrigin)
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
                return parsed.origin
            }
        } catch {
            return new URL(request.url).origin
        }
    }
    return new URL(request.url).origin
}

export function buildProtectedResourceMetadata(
    publicOrigin: string,
    supabaseUrl: string,
): ProtectedResourceMetadata {
    const normalizedSupabaseUrl = supabaseUrl.replace(/\/+$/, '')
    return {
        resource: `${publicOrigin}${MCP_ENDPOINT_PATH}`,
        authorization_servers: [`${normalizedSupabaseUrl}/auth/v1`],
        bearer_methods_supported: ['header'],
        scopes_supported: SUPPORTED_OAUTH_SCOPES,
    }
}

export function buildWwwAuthenticateHeader(
    publicOrigin: string,
    reason: 'missing_token' | 'invalid_token',
): string {
    const metadataUrl = `${publicOrigin}${PROTECTED_RESOURCE_METADATA_PATH}`
    if (reason === 'invalid_token') {
        return `Bearer resource_metadata="${metadataUrl}", error="invalid_token", error_description="Access token is invalid or expired"`
    }
    return `Bearer resource_metadata="${metadataUrl}"`
}

export function extractBearerToken(authorizationHeader: string | null): string | null {
    if (!authorizationHeader) return null
    const match = BEARER_HEADER_PATTERN.exec(authorizationHeader.trim())
    return match?.[1] ?? null
}

export function createUserScopedSupabaseClient(
    config: McpServerConfig,
    accessToken: string,
): SupabaseClient {
    return createClient(config.supabaseUrl, config.supabasePublishableKey, {
        auth: {
            autoRefreshToken: false,
            persistSession: false,
            detectSessionInUrl: false,
        },
        global: {
            headers: {
                Authorization: `Bearer ${accessToken}`,
            },
        },
    })
}

export async function authenticateMcpRequest(
    request: Request,
    config: McpServerConfig,
    createClientForToken: (cfg: McpServerConfig, token: string) => SupabaseClient = createUserScopedSupabaseClient,
): Promise<AuthVerificationResult> {
    const token = extractBearerToken(request.headers.get('authorization'))
    if (!token) return { ok: false, reason: 'missing_token' }

    const supabase = createClientForToken(config, token)
    try {
        const { data, error } = await supabase.auth.getUser(token)
        if (error || !data.user) return { ok: false, reason: 'invalid_token' }
        return {
            ok: true,
            context: {
                userId: data.user.id,
                supabase,
            },
        }
    } catch {
        return { ok: false, reason: 'invalid_token' }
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
            return new Response(JSON.stringify({ error: 'method_not_allowed' }), {
                status: 405,
                headers: {
                    'Content-Type': 'application/json',
                    'Cache-Control': 'no-store',
                    Allow: 'GET, OPTIONS',
                    ...CORS_HEADERS,
                },
            })
        }

        const config = getConfig()
        if (!config) {
            return new Response(
                JSON.stringify({ error: 'server_misconfigured', message: 'Supabase configuration is missing.' }),
                {
                    status: 500,
                    headers: {
                        'Content-Type': 'application/json',
                        'Cache-Control': 'no-store',
                        ...CORS_HEADERS,
                    },
                },
            )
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
