const FORBIDDEN_CALLBACK_PROTOCOLS = new Set([
    'javascript:',
    'data:',
    'vbscript:',
    'file:',
    'blob:',
    'about:',
    'ftp:',
    'mailto:',
    'tel:',
    'ws:',
    'wss:',
    'chrome:',
    'edge:',
])

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])
const CUSTOM_SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:$/
const ASCII_CONTROL_MAX = 0x1f
const ASCII_DELETE = 0x7f

function hasControlCharacter(value: string): boolean {
    for (let index = 0; index < value.length; index++) {
        const code = value.charCodeAt(index)
        if (code <= ASCII_CONTROL_MAX || code === ASCII_DELETE) return true
    }
    return false
}

export function safeInternalRedirect(raw: unknown): string {
    const candidate = Array.isArray(raw) ? raw[0] : raw
    if (typeof candidate !== 'string') return '/'
    if (!candidate.startsWith('/') || candidate.startsWith('//')) return '/'
    if (candidate.includes('\\') || hasControlCharacter(candidate)) return '/'

    try {
        const base = 'https://gympad.local'
        const resolved = new URL(candidate, base)
        if (resolved.origin !== base) return '/'
        return `${resolved.pathname}${resolved.search}${resolved.hash}`
    } catch {
        return '/'
    }
}

export function isSafeOAuthCallbackUrl(raw: string): boolean {
    if (!raw || hasControlCharacter(raw)) return false
    try {
        const parsed = new URL(raw)
        const protocol = parsed.protocol.toLowerCase()
        if (protocol === 'https:') return true
        if (protocol === 'http:') return LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())
        if (FORBIDDEN_CALLBACK_PROTOCOLS.has(protocol)) return false
        return CUSTOM_SCHEME_PATTERN.test(protocol)
    } catch {
        return false
    }
}

export function navigateToExternalUrl(url: string): void {
    window.location.assign(url)
}
