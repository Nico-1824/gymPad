import { deletePushSubscription, savePushSubscription } from '@/api/restPush'

const VAPID_PUBLIC_KEY: string | undefined = import.meta.env.VITE_VAPID_PUBLIC_KEY

export function pushEnabled(): boolean {
    return (
        Boolean(VAPID_PUBLIC_KEY) &&
        'PushManager' in window &&
        'Notification' in window &&
        Notification.permission === 'granted'
    )
}

function base64UrlToBytes(base64Url: string): Uint8Array<ArrayBuffer> {
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64Url.length / 4) * 4, '=')
    return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
}

export async function keepPushSubscriptionSaved(): Promise<void> {
    if (!pushEnabled() || !VAPID_PUBLIC_KEY) return
    try {
        const registration = await navigator.serviceWorker.ready
        const subscription =
            (await registration.pushManager.getSubscription()) ??
            (await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: base64UrlToBytes(VAPID_PUBLIC_KEY),
            }))
        await savePushSubscription(subscription)
    } catch {
        return
    }
}

export async function removePushSubscriptionForThisDevice(): Promise<void> {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return
    try {
        const registration = await navigator.serviceWorker.getRegistration()
        const subscription = await registration?.pushManager?.getSubscription()
        if (!subscription) return
        await Promise.allSettled([deletePushSubscription(subscription.endpoint), subscription.unsubscribe()])
    } catch {
        return
    }
}
