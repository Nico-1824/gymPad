import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const SUBSCRIPTION_GONE = [404, 410]
const PUSH_TTL_SECONDS = 60

webpush.setVapidDetails(
    Deno.env.get('VAPID_SUBJECT')!,
    Deno.env.get('VAPID_PUBLIC_KEY')!,
    Deno.env.get('VAPID_PRIVATE_KEY')!,
)
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

type EndedRest = { user_id: string; label: string }
type Subscription = { endpoint: string; user_id: string; p256dh: string; auth: string }

function restOverMessage(label: string) {
    const body = label ? `${label} — time for your next set.` : 'Time for your next set.'
    return JSON.stringify({ title: 'Rest over 💪', body })
}

async function sendTo(subscription: Subscription, message: string) {
    try {
        await webpush.sendNotification(
            { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
            message,
            { TTL: PUSH_TTL_SECONDS, urgency: 'high' },
        )
    } catch (err) {
        const status = (err as { statusCode?: number }).statusCode
        if (status && SUBSCRIPTION_GONE.includes(status))
            await db.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
    }
}

Deno.serve(async (req) => {
    if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET'))
        return new Response('forbidden', { status: 403 })

    const claimEndedRests = db.from('rest_timers').delete().lte('ends_at', new Date().toISOString())
    const { data: endedRests, error } = await claimEndedRests.select('user_id, label').returns<EndedRest[]>()
    if (error) return new Response(error.message, { status: 500 })
    if (!endedRests.length) return new Response('nothing due')

    const labelByUser = new Map(endedRests.map((rest) => [rest.user_id, rest.label]))
    const { data: subscriptions, error: lookupError } = await db
        .from('push_subscriptions')
        .select('endpoint, user_id, p256dh, auth')
        .in('user_id', [...labelByUser.keys()])
        .returns<Subscription[]>()
    if (lookupError) return new Response(lookupError.message, { status: 500 })

    await Promise.all(subscriptions.map((sub) => sendTo(sub, restOverMessage(labelByUser.get(sub.user_id) ?? ''))))
    return new Response(`sent ${subscriptions.length}`)
})
