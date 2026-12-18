import { describe, it, expect } from 'vitest'
import { isSafeOAuthCallbackUrl, safeInternalRedirect } from '@/util/safeRedirect'

describe('safeInternalRedirect', () => {
    it.each([
        '/oauth/consent?authorization_id=abc-123',
        '/settings',
        '/workouts/42?from=home#top',
        '/',
    ])('preserves safe internal path %s', (path) => {
        expect(safeInternalRedirect(path)).toBe(path)
    })

    it.each([
        '',
        'https://evil.example/phish',
        'http://evil.example',
        '//evil.example/phish',
        '/\\evil.example',
        'javascript:alert(1)',
        '/oauth/consent\nSet-Cookie: bad=1',
        null,
        undefined,
    ])('falls back to / for unsafe redirect %s', (candidate) => {
        expect(safeInternalRedirect(candidate)).toBe('/')
    })
})

describe('isSafeOAuthCallbackUrl', () => {
    it.each([
        'https://claude.ai/api/mcp/auth_callback?code=123&state=xyz',
        'https://chatgpt.com/connector_platform_oauth_redirect?code=abc',
        'http://127.0.0.1:49152/callback?code=123',
        'cursor://oauth/callback?code=123',
    ])('allows valid OAuth callback URL %s', (url) => {
        expect(isSafeOAuthCallbackUrl(url)).toBe(true)
    })

    it.each([
        '',
        'not-a-url',
        'http://evil.example/callback?code=123',
        'javascript:alert(1)',
        'JAVASCRIPT:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'vbscript:msgbox(1)',
        'file:///etc/passwd',
        'blob:https://example.com/uuid',
    ])('blocks dangerous callback URL %s', (url) => {
        expect(isSafeOAuthCallbackUrl(url)).toBe(false)
    })
})
