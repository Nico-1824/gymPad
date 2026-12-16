import { supabase } from '@/util/supabase'

export async function saveRestEnd(endsAt: Date, label: string): Promise<void> {
    const userIdIsFilledInByDatabaseDefault = { ends_at: endsAt.toISOString(), label }
    const { error } = await supabase
        .from('rest_timers')
        .upsert(userIdIsFilledInByDatabaseDefault, { onConflict: 'user_id' })
    if (error) throw error
}

export async function deleteRestEnd(): Promise<void> {
    const rowLevelSecurityLimitsThisToOwnRow = supabase.from('rest_timers').delete()
    const { error } = await rowLevelSecurityLimitsThisToOwnRow.not('user_id', 'is', null)
    if (error) throw error
}

export async function savePushSubscription(subscription: PushSubscription): Promise<void> {
    const { endpoint, keys } = subscription.toJSON()
    if (!endpoint || !keys?.p256dh || !keys.auth) return
    const { error } = await supabase.rpc('save_push_subscription', {
        device_endpoint: endpoint,
        device_p256dh: keys.p256dh,
        device_auth: keys.auth,
    })
    if (error) throw error
}

export async function deletePushSubscription(endpoint: string): Promise<void> {
    const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint)
    if (error) throw error
}
