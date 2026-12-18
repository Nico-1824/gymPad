import { createProtectedResourceMetadataHandler } from './_lib/mcpAuth.js'

const handleMetadataRequest = createProtectedResourceMetadataHandler()

export function GET(request: Request): Response {
    return handleMetadataRequest(request)
}

export function OPTIONS(request: Request): Response {
    return handleMetadataRequest(request)
}
