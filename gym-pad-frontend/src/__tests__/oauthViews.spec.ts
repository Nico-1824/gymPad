import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import OAuthConsentPage from '@/views/OAuthConsentPage.vue'
import SettingsPage from '@/views/SettingsPage.vue'

const mockRoute = {
    query: {} as Record<string, string | undefined>,
    fullPath: '/oauth/consent',
    meta: { requiresAuth: true },
}

vi.mock('vue-router', () => ({
    useRoute: () => mockRoute,
    useRouter: () => ({ push: vi.fn<() => void>(), replace: vi.fn<() => void>() }),
    RouterLink: { template: '<a><slot /></a>' },
}))

const mockGetDetails = vi.fn<(id: string) => Promise<unknown>>()
const mockApprove = vi.fn<(id: string) => Promise<string>>()
const mockDeny = vi.fn<(id: string) => Promise<string>>()
const mockListApps = vi.fn<() => Promise<unknown[]>>()
const mockRevokeApp = vi.fn<(clientId: string) => Promise<void>>()

vi.mock('@/api/oauth', () => ({
    getOAuthAuthorizationDetails: (id: string) => mockGetDetails(id),
    approveOAuthAuthorization: (id: string) => mockApprove(id),
    denyOAuthAuthorization: (id: string) => mockDeny(id),
    listConnectedApps: () => mockListApps(),
    revokeConnectedApp: (clientId: string) => mockRevokeApp(clientId),
}))

const mockNavigateExternal = vi.fn<(url: string) => void>()
vi.mock('@/util/safeRedirect', async () => {
    const actual = await vi.importActual<typeof import('@/util/safeRedirect')>('@/util/safeRedirect')
    return {
        ...actual,
        navigateToExternalUrl: (url: string) => mockNavigateExternal(url),
    }
})

vi.mock('@/composables/usePreferences', () => ({
    usePreferences: () => ({
        preferences: ref({ show_rest_timer: true }),
        update: vi.fn<() => Promise<void>>(async () => {}),
    }),
}))

vi.mock('@/components/AppHeader.vue', () => ({
    default: { template: '<header>GymPad</header>' },
}))

beforeEach(() => {
    vi.clearAllMocks()
    mockRoute.query = {}
})

describe('OAuthConsentPage', () => {
    it('shows an error when authorization_id is missing', async () => {
        const wrapper = mount(OAuthConsentPage)
        await flushPromises()

        expect(mockGetDetails).not.toHaveBeenCalled()
        expect(wrapper.text()).toContain('Missing authorization request ID.')
    })

    it('redirects immediately when the user has already consented', async () => {
        mockRoute.query = { authorization_id: 'auth-existing' }
        mockGetDetails.mockResolvedValueOnce({
            redirect_url: 'https://claude.ai/callback?code=abc',
        })

        mount(OAuthConsentPage)
        await flushPromises()

        expect(mockNavigateExternal).toHaveBeenCalledWith('https://claude.ai/callback?code=abc')
    })

    it('displays client details and approves or denies authorization', async () => {
        mockRoute.query = { authorization_id: 'auth-123' }
        mockGetDetails.mockResolvedValue({
            authorization_id: 'auth-123',
            redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
            scope: 'openid email',
            user: { id: 'u1', email: 'lifter@example.com' },
            client: { id: 'c1', name: 'Claude', uri: 'https://claude.ai', logo_uri: '' },
        })
        mockApprove.mockResolvedValueOnce('https://claude.ai/api/mcp/auth_callback?code=ok')

        const wrapper = mount(OAuthConsentPage)
        await flushPromises()

        expect(wrapper.text()).toContain('Connect Claude?')
        expect(wrapper.text()).toContain('lifter@example.com')
        expect(wrapper.text()).toContain('openid')
        expect(wrapper.text()).toContain('email')

        await wrapper.find('button.btn-primary').trigger('click')
        await flushPromises()

        expect(mockApprove).toHaveBeenCalledWith('auth-123')
        expect(mockNavigateExternal).toHaveBeenCalledWith(
            'https://claude.ai/api/mcp/auth_callback?code=ok',
        )

        mockDeny.mockResolvedValueOnce('https://claude.ai/api/mcp/auth_callback?error=access_denied')
        const denyWrapper = mount(OAuthConsentPage)
        await flushPromises()
        await denyWrapper.find('button.btn-secondary').trigger('click')
        await flushPromises()

        expect(mockDeny).toHaveBeenCalledWith('auth-123')
        expect(mockNavigateExternal).toHaveBeenCalledWith(
            'https://claude.ai/api/mcp/auth_callback?error=access_denied',
        )
    })

    it('blocks unsafe javascript: callback URLs', async () => {
        mockRoute.query = { authorization_id: 'auth-bad' }
        mockGetDetails.mockResolvedValueOnce({
            redirect_url: 'javascript:alert(1)',
        })

        const wrapper = mount(OAuthConsentPage)
        await flushPromises()

        expect(mockNavigateExternal).not.toHaveBeenCalled()
        expect(wrapper.text()).toContain('invalid callback URL')
    })
})

describe('SettingsPage connected apps', () => {
    it('shows empty state when no apps are connected', async () => {
        mockListApps.mockResolvedValueOnce([])
        const wrapper = mount(SettingsPage)
        await flushPromises()

        expect(wrapper.text()).toContain('No connected apps.')
    })

    it('lists connected apps and revokes access on click', async () => {
        mockListApps.mockResolvedValueOnce([
            {
                client: { id: 'client-1', name: 'Claude', uri: 'https://claude.ai', logo_uri: '' },
                scopes: ['openid', 'email'],
                granted_at: '2026-12-16T10:00:00.000Z',
            },
            {
                client: { id: 'client-2', name: 'ChatGPT', uri: 'https://chatgpt.com', logo_uri: '' },
                scopes: ['openid'],
                granted_at: '2026-12-15T10:00:00.000Z',
            },
        ])
        mockRevokeApp.mockResolvedValueOnce(undefined)

        const wrapper = mount(SettingsPage)
        await flushPromises()

        expect(wrapper.text()).toContain('Claude')
        expect(wrapper.text()).toContain('ChatGPT')

        const revokeButtons = wrapper.findAll('button.danger')
        await revokeButtons[0]?.trigger('click')
        await flushPromises()

        expect(mockRevokeApp).toHaveBeenCalledWith('client-1')
        expect(wrapper.text()).not.toContain('Claude')
        expect(wrapper.text()).toContain('ChatGPT')
    })
})
