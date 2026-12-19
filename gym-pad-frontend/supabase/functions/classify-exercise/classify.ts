export const MUSCLE_GROUPS = [
    'Chest',
    'Lats',
    'Upper Back',
    'Lower Back',
    'Delts',
    'Rear Delts',
    'Biceps',
    'Triceps',
    'Forearms',
    'Quads',
    'Hamstrings',
    'Glutes',
    'Calves',
    'Core',
] as const

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number]

export const SIMILARITY_THRESHOLD = 0.86
export const MAX_CLASSIFY_BATCH_SIZE = 15
export const MAX_EXERCISE_NAME_LENGTH = 100
export const EMBEDDING_DIMENSIONS = 384

const MUSCLE_GROUP_SET = new Set<string>(MUSCLE_GROUPS)
const MULTI_SPACE = /\s+/g
const textEncoder = new TextEncoder()

export type ClassifyItem = {
    exercise_id: number
    name: string
}

export type CatalogMatch = {
    canonical_name?: unknown
    muscle_group?: unknown
    similarity?: unknown
}

export function isMuscleGroup(value: unknown): value is MuscleGroup {
    return typeof value === 'string' && MUSCLE_GROUP_SET.has(value)
}

export function normalizeExerciseNameForEmbedding(name: string): string {
    return name.trim().replace(MULTI_SPACE, ' ')
}

export function resolveMuscleGroupFromMatch(
    match: CatalogMatch | null | undefined,
    threshold = SIMILARITY_THRESHOLD,
): MuscleGroup | null {
    if (!match) return null
    if (typeof match.similarity !== 'number' || !Number.isFinite(match.similarity)) return null
    if (match.similarity < threshold) return null
    if (!isMuscleGroup(match.muscle_group)) return null
    return match.muscle_group
}

function parseSingleClassifyItem(value: unknown): ClassifyItem | null {
    if (!value || typeof value !== 'object') return null
    const record = value as Record<string, unknown>
    const exerciseId = record.exercise_id
    const rawName = record.name
    if (typeof exerciseId !== 'number' || !Number.isSafeInteger(exerciseId) || exerciseId <= 0) {
        return null
    }
    if (typeof rawName !== 'string') return null
    const normalizedName = normalizeExerciseNameForEmbedding(rawName)
    if (normalizedName.length === 0 || normalizedName.length > MAX_EXERCISE_NAME_LENGTH) {
        return null
    }
    return { exercise_id: exerciseId, name: normalizedName }
}

export function parseClassifyItems(payload: unknown): ClassifyItem[] | null {
    if (!payload || typeof payload !== 'object') return null
    const record = payload as Record<string, unknown>

    const rawItems = Array.isArray(record.exercises) ? record.exercises : [record]
    if (rawItems.length === 0 || rawItems.length > MAX_CLASSIFY_BATCH_SIZE) return null

    const dedupedById = new Map<number, ClassifyItem>()
    for (const rawItem of rawItems) {
        const parsed = parseSingleClassifyItem(rawItem)
        if (!parsed) return null
        dedupedById.set(parsed.exercise_id, parsed)
    }

    return [...dedupedById.values()]
}

export function formatEmbeddingVector(embedding: number[]): string {
    if (embedding.length !== EMBEDDING_DIMENSIONS) {
        throw new Error(`Expected ${EMBEDDING_DIMENSIONS}-dimensional embedding, received ${embedding.length}`)
    }
    return `[${embedding.join(',')}]`
}

async function sha256Bytes(value: string): Promise<Uint8Array> {
    const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(value))
    return new Uint8Array(digest)
}

export async function hasValidSecret(
    providedSecret: string | null,
    expectedSecret: string | undefined,
): Promise<boolean> {
    if (!providedSecret || !expectedSecret) return false

    const [providedHash, expectedHash] = await Promise.all([
        sha256Bytes(providedSecret),
        sha256Bytes(expectedSecret),
    ])

    let mismatch = 0
    for (let index = 0; index < expectedHash.length; index++) {
        mismatch |= (providedHash[index] ?? 0) ^ (expectedHash[index] ?? 0)
    }
    return mismatch === 0
}
