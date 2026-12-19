import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.119.2'
import {
    SIMILARITY_THRESHOLD,
    formatEmbeddingVector,
    hasValidSecret,
    normalizeExerciseNameForEmbedding,
    parseClassifyItems,
    resolveMuscleGroupFromMatch,
    type CatalogMatch,
    type ClassifyItem,
    type MuscleGroup,
} from './classify.ts'

const CONCURRENCY_LIMIT = 1
const SEED_BATCH_LIMIT = 8
const BACKFILL_BATCH_LIMIT = 8
const MAX_REQUEST_BODY_BYTES = 16_384
const BEARER_PREFIX = 'bearer '

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const embeddingModel = new Supabase.ai.Session('gte-small')

type ClassificationResult = {
    exercise_id: number
    muscle_group: MuscleGroup | null
}

function jsonResponse(payload: unknown, status = 200): Response {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            ...CORS_HEADERS,
        },
    })
}

function extractBearerToken(authorizationHeader: string | null): string | null {
    if (!authorizationHeader) return null
    if (!authorizationHeader.toLowerCase().startsWith(BEARER_PREFIX)) return null
    const token = authorizationHeader.slice(BEARER_PREFIX.length).trim()
    if (!token || /\s/.test(token)) return null
    return token
}

async function generateEmbeddingVector(text: string): Promise<string> {
    const normalized = normalizeExerciseNameForEmbedding(text)
    const raw = (await embeddingModel.run(normalized, {
        mean_pool: true,
        normalize: true,
    })) as number[] | Float32Array
    return formatEmbeddingVector(Array.from(raw))
}

async function classifyExerciseName(
    client: SupabaseClient,
    name: string,
): Promise<{ muscleGroup: MuscleGroup | null; matchedName: string | null; similarity: number | null }> {
    const queryEmbedding = await generateEmbeddingVector(name)
    const { data, error } = await client.rpc('match_exercise_muscle_group', {
        query_embedding: queryEmbedding,
        min_similarity: SIMILARITY_THRESHOLD,
    })
    if (error) throw error

    const topMatch = (Array.isArray(data) ? data[0] : data) as CatalogMatch | null
    const muscleGroup = resolveMuscleGroupFromMatch(topMatch, SIMILARITY_THRESHOLD)
    const matchedName = typeof topMatch?.canonical_name === 'string' ? topMatch.canonical_name : null
    const similarity = typeof topMatch?.similarity === 'number' ? topMatch.similarity : null
    return { muscleGroup, matchedName, similarity }
}

async function mapInBatches<T, R>(
    items: T[],
    batchSize: number,
    worker: (item: T) => Promise<R>,
): Promise<R[]> {
    const results: R[] = []
    for (let index = 0; index < items.length; index += batchSize) {
        const batch = items.slice(index, index + batchSize)
        const batchResults = await Promise.all(batch.map(worker))
        results.push(...batchResults)
    }
    return results
}

async function handleAdminAction(action: string, payload: Record<string, unknown>): Promise<Response> {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!supabaseUrl || !serviceRoleKey) {
        return jsonResponse({ error: 'server_misconfigured' }, 500)
    }

    const serviceClient = createClient(supabaseUrl, serviceRoleKey)

    if (action === 'seed_catalog') {
        let query = serviceClient
            .from('exercise_muscle_catalog')
            .select('id, canonical_name')
            .is('embedding', null)
            .order('id', { ascending: true })
            .limit(SEED_BATCH_LIMIT)
        if (typeof payload.start_id === 'number' && Number.isSafeInteger(payload.start_id)) {
            query = query.gte('id', payload.start_id)
        }
        if (typeof payload.end_id === 'number' && Number.isSafeInteger(payload.end_id)) {
            query = query.lte('id', payload.end_id)
        }
        const { data: rows, error } = await query
        if (error) {
            console.error('Failed to query catalog rows:', error.message)
            return jsonResponse({ error: 'internal_error' }, 500)
        }

        const targets = rows ?? []
        await mapInBatches(targets, CONCURRENCY_LIMIT, async (row) => {
            const vector = await generateEmbeddingVector(row.canonical_name)
            const { error: updateError } = await serviceClient
                .from('exercise_muscle_catalog')
                .update({ embedding: vector })
                .eq('id', row.id)
            if (updateError) throw updateError
        })

        const { count: remainingCount } = await serviceClient
            .from('exercise_muscle_catalog')
            .select('id', { count: 'exact', head: true })
            .is('embedding', null)

        return jsonResponse({
            seeded: targets.length,
            remaining: remainingCount ?? 0,
        })
    }

    if (action === 'backfill_exercises') {
        let query = serviceClient
            .from('exercises')
            .select('exercise_id, name')
            .is('muscle_group', null)
            .order('exercise_id', { ascending: true })
            .limit(BACKFILL_BATCH_LIMIT)
        if (typeof payload.after_id === 'number' && Number.isSafeInteger(payload.after_id)) {
            query = query.gt('exercise_id', payload.after_id)
        }
        const { data: rows, error } = await query
        if (error) {
            console.error('Failed to query exercises for backfill:', error.message)
            return jsonResponse({ error: 'internal_error' }, 500)
        }

        const targets = rows ?? []
        const results = await mapInBatches(targets, CONCURRENCY_LIMIT, async (row) => {
            const { muscleGroup, matchedName, similarity } = await classifyExerciseName(
                serviceClient,
                row.name,
            )
            if (muscleGroup) {
                const { error: updateError } = await serviceClient
                    .from('exercises')
                    .update({ muscle_group: muscleGroup })
                    .eq('exercise_id', row.exercise_id)
                if (updateError) throw updateError

                const { error: logUpdateError } = await serviceClient
                    .from('exercise_weight_logs')
                    .update({ muscle_group: muscleGroup })
                    .eq('exercise_id', row.exercise_id)
                    .is('muscle_group', null)
                if (logUpdateError) throw logUpdateError
            }
            return {
                exercise_id: row.exercise_id,
                name: row.name,
                muscle_group: muscleGroup,
                matched_name: matchedName,
                similarity,
            }
        })

        return jsonResponse({ classified: results.length, results })
    }

    if (action === 'backfill_weight_logs') {
        let query = serviceClient
            .from('exercise_weight_logs')
            .select('log_id, exercise_name')
            .is('muscle_group', null)
            .order('log_id', { ascending: true })
            .limit(BACKFILL_BATCH_LIMIT)
        if (typeof payload.after_id === 'number' && Number.isSafeInteger(payload.after_id)) {
            query = query.gt('log_id', payload.after_id)
        }
        const { data: rows, error } = await query
        if (error) {
            console.error('Failed to query weight logs for backfill:', error.message)
            return jsonResponse({ error: 'internal_error' }, 500)
        }

        const targets = rows ?? []
        const results = await mapInBatches(targets, CONCURRENCY_LIMIT, async (row) => {
            const { muscleGroup, matchedName, similarity } = await classifyExerciseName(
                serviceClient,
                row.exercise_name,
            )
            if (muscleGroup) {
                const { error: updateError } = await serviceClient
                    .from('exercise_weight_logs')
                    .update({ muscle_group: muscleGroup })
                    .eq('log_id', row.log_id)
                if (updateError) throw updateError
            }
            return {
                log_id: row.log_id,
                exercise_name: row.exercise_name,
                muscle_group: muscleGroup,
                matched_name: matchedName,
                similarity,
            }
        })

        return jsonResponse({ classified: results.length, results })
    }

    if (action === 'evaluate_names') {
        const rawNames = Array.isArray(payload.names) ? payload.names : []
        const names = rawNames
            .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
            .slice(0, BACKFILL_BATCH_LIMIT)
        const results = await mapInBatches(names, CONCURRENCY_LIMIT, async (name) => {
            const match = await classifyExerciseName(serviceClient, name)
            return {
                name,
                muscle_group: match.muscleGroup,
                matched_name: match.matchedName,
                similarity: match.similarity,
            }
        })
        return jsonResponse({ results })
    }

    return jsonResponse({ error: 'unknown_action' }, 400)
}

async function handleUserClassification(
    req: Request,
    payload: unknown,
): Promise<Response> {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
    if (!supabaseUrl || !supabaseAnonKey) {
        return jsonResponse({ error: 'server_misconfigured' }, 500)
    }

    const token = extractBearerToken(req.headers.get('authorization'))
    if (!token) return jsonResponse({ error: 'unauthorized' }, 401)

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        },
    })

    const { data: authData, error: authError } = await userClient.auth.getUser(token)
    if (authError || !authData.user) {
        return jsonResponse({ error: 'unauthorized' }, 401)
    }

    const items = parseClassifyItems(payload)
    if (!items) {
        return jsonResponse({ error: 'invalid_payload' }, 400)
    }

    const results = await mapInBatches<ClassifyItem, ClassificationResult>(
        items,
        CONCURRENCY_LIMIT,
        async (item) => {
            const { muscleGroup } = await classifyExerciseName(userClient, item.name)
            const { error: updateError } = await userClient
                .from('exercises')
                .update({ muscle_group: muscleGroup })
                .eq('exercise_id', item.exercise_id)
            if (updateError) throw updateError
            return {
                exercise_id: item.exercise_id,
                muscle_group: muscleGroup,
            }
        },
    )

    return jsonResponse({ results })
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: CORS_HEADERS })
    }
    if (req.method !== 'POST') {
        return jsonResponse({ error: 'method_not_allowed' }, 405)
    }

    const contentLengthHeader = req.headers.get('content-length')
    if (contentLengthHeader) {
        const declaredLength = Number.parseInt(contentLengthHeader, 10)
        if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BODY_BYTES) {
            return jsonResponse({ error: 'payload_too_large' }, 413)
        }
    }

    let payload: unknown
    try {
        const rawBody = await req.text()
        if (new TextEncoder().encode(rawBody).byteLength > MAX_REQUEST_BODY_BYTES) {
            return jsonResponse({ error: 'payload_too_large' }, 413)
        }
        payload = JSON.parse(rawBody)
    } catch {
        return jsonResponse({ error: 'invalid_json' }, 400)
    }

    const cronHeader = req.headers.get('x-cron-secret')
    if (cronHeader !== null) {
        const expectedSecret = Deno.env.get('CRON_SECRET')
        if (!(await hasValidSecret(cronHeader, expectedSecret))) {
            return jsonResponse({ error: 'forbidden' }, 403)
        }
        if (!payload || typeof payload !== 'object' || typeof (payload as Record<string, unknown>).action !== 'string') {
            return jsonResponse({ error: 'invalid_action' }, 400)
        }
        const record = payload as Record<string, unknown>
        try {
            return await handleAdminAction(record.action as string, record)
        } catch (err) {
            console.error('classify-exercise admin error:', err)
            return jsonResponse({ error: 'internal_error' }, 500)
        }
    }

    try {
        return await handleUserClassification(req, payload)
    } catch (err) {
        console.error('classify-exercise error:', err)
        return jsonResponse({ error: 'internal_error' }, 500)
    }
})
