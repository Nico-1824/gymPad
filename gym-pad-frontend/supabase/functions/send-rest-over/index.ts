import { createClient } from 'npm:@supabase/supabase-js@2.119.2'
import webpush from 'npm:web-push@3.6.7'
import { hasValidCronSecret, isAllowedPushEndpoint } from './security.ts'

const SUBSCRIPTION_GONE = [404, 410]
const PUSH_TTL_SECONDS = 60
const PUSH_TIMEOUT_MS = 5000
const MAX_CONCURRENT_PUSHES = 20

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
    if (!isAllowedPushEndpoint(subscription.endpoint)) {
        await db.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
        return
    }
    try {
        await webpush.sendNotification(
            { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
            message,
            { TTL: PUSH_TTL_SECONDS, urgency: 'high', timeout: PUSH_TIMEOUT_MS },
        )
    } catch (err) {
        const status = (err as { statusCode?: number }).statusCode
        if (status && SUBSCRIPTION_GONE.includes(status))
            await db.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
    }
}

async function runInBatches<T>(items: T[], batchSize: number, worker: (item: T) => Promise<void>) {
    for (let index = 0; index < items.length; index += batchSize) {
        await Promise.all(items.slice(index, index + batchSize).map(worker))
    }
}

Deno.serve(async (req) => {
    if (req.method !== 'POST') return new Response('method not allowed', { status: 405 })

    const cronSecret = Deno.env.get('CRON_SECRET')
    if (!cronSecret) {
        console.error('CRON_SECRET is not configured')
        return new Response('server misconfigured', { status: 500 })
    }
    if (!(await hasValidCronSecret(req.headers.get('x-cron-secret'), cronSecret)))
        return new Response('forbidden', { status: 403 })

    const claimEndedRests = db.from('rest_timers').delete().lte('ends_at', new Date().toISOString())
    const { data: endedRests, error } = await claimEndedRests.select('user_id, label').returns<EndedRest[]>()
    if (error) {
        console.error('Failed to claim ended rests:', error.message)
        return new Response('internal error', { status: 500 })
    }
    if (!endedRests.length) return new Response('nothing due')

    const labelByUser = new Map(endedRests.map((rest) => [rest.user_id, rest.label]))
    const { data: subscriptions, error: lookupError } = await db
        .from('push_subscriptions')
        .select('endpoint, user_id, p256dh, auth')
        .in('user_id', [...labelByUser.keys()])
        .returns<Subscription[]>()
    if (lookupError) {
        console.error('Failed to load push subscriptions:', lookupError.message)
        return new Response('internal error', { status: 500 })
    }

    await runInBatches(subscriptions, MAX_CONCURRENT_PUSHES, (sub) =>
        sendTo(sub, restOverMessage(labelByUser.get(sub.user_id) ?? '')),
    )
    return new Response(`sent ${subscriptions.length}`)
})
