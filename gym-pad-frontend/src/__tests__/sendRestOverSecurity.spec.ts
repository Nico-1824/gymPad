import { describe, it, expect } from 'vitest'
import { hasValidCronSecret, isAllowedPushEndpoint } from '../../supabase/functions/send-rest-over/security'

describe('isAllowedPushEndpoint', () => {
    it.each([
        'https://fcm.googleapis.com/fcm/send/token-123',
        'https://android.googleapis.com/gcm/send/token-123',
        'https://updates.push.services.mozilla.com/wpush/v2/gAAAAABtoken',
        'https://push.services.mozilla.com/wpush/v2/token',
        'https://web.push.apple.com/QABCD12345',
        'https://us-east.push.apple.com/QABCD12345',
        'https://push.apple.com/QABCD12345',
        'https://wns2-bl2p.notify.windows.com/w/?token=EQ123',
    ])('allows standard web push endpoint %s', (endpoint) => {
        expect(isAllowedPushEndpoint(endpoint)).toBe(true)
    })

    it.each([
        '',
        'not-a-url',
        'http://fcm.googleapis.com/fcm/send/token',
        'https://example.com/push/token',
        'https://169.254.169.254/latest/meta-data',
        'https://127.0.0.1/fcm/send/token',
        'https://localhost/fcm/send/token',
        'https://fcm.googleapis.com@evil.com/fcm/send/token',
        'https://user:pass@fcm.googleapis.com/fcm/send/token',
        'https://fcm.googleapis.com:8443/fcm/send/token',
        'https://evilfcm.googleapis.com/fcm/send/token',
        'https://fcm.googleapis.com.evil.com/fcm/send/token',
        'https://notify.windows.com/w/?token=EQ123',
        'https://-bad.push.apple.com/token',
        'https://fcm.googleapis.com/',
        'https://fcm.googleapis.com',
        'https://fcm.googleapis.com/fcm/send/bad token',
        'https://fcm.googleapis.com/fcm/send/bad\ntoken',
        `https://fcm.googleapis.com/fcm/send/${'a'.repeat(2050)}`,
    ])('rejects disallowed endpoint %s', (endpoint) => {
        expect(isAllowedPushEndpoint(endpoint)).toBe(false)
    })
})

describe('hasValidCronSecret', () => {
    it('accepts an exact matching secret', async () => {
        await expect(hasValidCronSecret('super-secret-value', 'super-secret-value')).resolves.toBe(true)
    })

    it('rejects mismatched secrets of the same or different lengths', async () => {
        await expect(hasValidCronSecret('super-secret-valuX', 'super-secret-value')).resolves.toBe(false)
        await expect(hasValidCronSecret('short', 'super-secret-value')).resolves.toBe(false)
    })

    it('fails closed when either secret is missing or empty', async () => {
        await expect(hasValidCronSecret(null, 'super-secret-value')).resolves.toBe(false)
        await expect(hasValidCronSecret('', 'super-secret-value')).resolves.toBe(false)
        await expect(hasValidCronSecret('super-secret-value', undefined)).resolves.toBe(false)
        await expect(hasValidCronSecret('super-secret-value', '')).resolves.toBe(false)
        await expect(hasValidCronSecret('', '')).resolves.toBe(false)
        await expect(hasValidCronSecret(null, undefined)).resolves.toBe(false)
    })
})
