const MAX_PUSH_ENDPOINT_LENGTH = 2048
const MAX_ASCII_CONTROL_CODE = 0x1f
const ASCII_DELETE_CODE = 0x7f
const WHITESPACE = /\s/
const VALID_SUBDOMAIN_PREFIX = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/

const ALLOWED_EXACT_PUSH_HOSTS = new Set([
    'fcm.googleapis.com',
    'android.googleapis.com',
    'updates.push.services.mozilla.com',
    'push.services.mozilla.com',
    'push.apple.com',
])

const ALLOWED_PUSH_HOST_SUFFIXES = ['.push.apple.com', '.notify.windows.com']

const textEncoder = new TextEncoder()

function hasWhitespaceOrControlCharacter(value: string): boolean {
    if (WHITESPACE.test(value)) return true
    for (let index = 0; index < value.length; index++) {
        const code = value.charCodeAt(index)
        if (code <= MAX_ASCII_CONTROL_CODE || code === ASCII_DELETE_CODE) return true
    }
    return false
}

function isAllowedPushHost(hostname: string): boolean {
    const normalized = hostname.toLowerCase()
    if (ALLOWED_EXACT_PUSH_HOSTS.has(normalized)) return true
    return ALLOWED_PUSH_HOST_SUFFIXES.some((suffix) => {
        if (!normalized.endsWith(suffix)) return false
        const prefix = normalized.slice(0, -suffix.length)
        return VALID_SUBDOMAIN_PREFIX.test(prefix)
    })
}

export function isAllowedPushEndpoint(endpoint: string): boolean {
    if (!endpoint || endpoint.length > MAX_PUSH_ENDPOINT_LENGTH) return false
    if (hasWhitespaceOrControlCharacter(endpoint)) return false

    let parsed: URL
    try {
        parsed = new URL(endpoint)
    } catch {
        return false
    }

    if (parsed.protocol !== 'https:') return false
    if (parsed.username || parsed.password || parsed.port) return false
    if (parsed.pathname.length <= 1) return false

    return isAllowedPushHost(parsed.hostname)
}

async function sha256Bytes(value: string): Promise<Uint8Array> {
    const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(value))
    return new Uint8Array(digest)
}

export async function hasValidCronSecret(
    providedSecret: string | null,
    expectedSecret: string | undefined,
): Promise<boolean> {
    if (!providedSecret || !expectedSecret) return false

    const [providedHash, expectedHash] = await Promise.all([
        sha256Bytes(providedSecret),
        sha256Bytes(expectedSecret),
    ])

    let mismatch = 0
    for (let i = 0; i < expectedHash.length; i++) {
        mismatch |= (providedHash[i] ?? 0) ^ (expectedHash[i] ?? 0)
    }
    return mismatch === 0
}
