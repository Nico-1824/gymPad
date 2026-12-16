import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import * as restPush from '@/api/restPush'
import { removePushSubscriptionForThisDevice } from '@/util/push'

const SAMPLE_ENDPOINT = 'https://fcm.googleapis.com/fcm/send/example-token'

type FakePushSubscription = { endpoint: string; unsubscribe: () => Promise<boolean> }

function installPushEnvironment(subscription: FakePushSubscription | null) {
    Object.defineProperty(window, 'PushManager', { value: function PushManager() {}, configurable: true })
    const getSubscription = vi.fn<() => Promise<FakePushSubscription | null>>().mockResolvedValue(subscription)
    const getRegistration = vi
        .fn<() => Promise<{ pushManager: { getSubscription: typeof getSubscription } }>>()
        .mockResolvedValue({ pushManager: { getSubscription } })
    Object.defineProperty(navigator, 'serviceWorker', { value: { getRegistration }, configurable: true })
    return { getRegistration, getSubscription }
}

describe('removePushSubscriptionForThisDevice', () => {
    const originalPushManager = Object.getOwnPropertyDescriptor(window, 'PushManager')
    const originalServiceWorker = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker')

    beforeEach(() => {
        vi.restoreAllMocks()
    })

    afterEach(() => {
        if (originalPushManager) Object.defineProperty(window, 'PushManager', originalPushManager)
        else Reflect.deleteProperty(window, 'PushManager')

        if (originalServiceWorker) Object.defineProperty(navigator, 'serviceWorker', originalServiceWorker)
        else Reflect.deleteProperty(navigator, 'serviceWorker')
    })

    it('deletes the server row and unsubscribes the browser', async () => {
        const unsubscribe = vi.fn<() => Promise<boolean>>().mockResolvedValue(true)
        installPushEnvironment({ endpoint: SAMPLE_ENDPOINT, unsubscribe })
        const deleteSpy = vi.spyOn(restPush, 'deletePushSubscription').mockResolvedValue()

        await removePushSubscriptionForThisDevice()

        expect(deleteSpy).toHaveBeenCalledWith(SAMPLE_ENDPOINT)
        expect(unsubscribe).toHaveBeenCalledOnce()
    })

    it('still unsubscribes locally if deleting from the database fails', async () => {
        const unsubscribe = vi.fn<() => Promise<boolean>>().mockResolvedValue(true)
        installPushEnvironment({ endpoint: SAMPLE_ENDPOINT, unsubscribe })
        vi.spyOn(restPush, 'deletePushSubscription').mockRejectedValue(new Error('offline'))

        await expect(removePushSubscriptionForThisDevice()).resolves.toBeUndefined()
        expect(unsubscribe).toHaveBeenCalledOnce()
    })

    it('still deletes the database row if local unsubscribe fails', async () => {
        const unsubscribe = vi.fn<() => Promise<boolean>>().mockRejectedValue(new Error('failed'))
        installPushEnvironment({ endpoint: SAMPLE_ENDPOINT, unsubscribe })
        const deleteSpy = vi.spyOn(restPush, 'deletePushSubscription').mockResolvedValue()

        await expect(removePushSubscriptionForThisDevice()).resolves.toBeUndefined()
        expect(deleteSpy).toHaveBeenCalledWith(SAMPLE_ENDPOINT)
    })

    it('does nothing when there is no active push subscription', async () => {
        installPushEnvironment(null)
        const deleteSpy = vi.spyOn(restPush, 'deletePushSubscription').mockResolvedValue()

        await removePushSubscriptionForThisDevice()

        expect(deleteSpy).not.toHaveBeenCalled()
    })

    it('does nothing when PushManager is not supported', async () => {
        Reflect.deleteProperty(window, 'PushManager')
        const deleteSpy = vi.spyOn(restPush, 'deletePushSubscription').mockResolvedValue()

        await expect(removePushSubscriptionForThisDevice()).resolves.toBeUndefined()
        expect(deleteSpy).not.toHaveBeenCalled()
    })
})
