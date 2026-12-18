import { createMcpHttpHandler } from './_lib/mcpHandler.js'

const handleMcpRequest = createMcpHttpHandler()

export function GET(request: Request): Promise<Response> {
    return handleMcpRequest(request)
}

export function POST(request: Request): Promise<Response> {
    return handleMcpRequest(request)
}

export function DELETE(request: Request): Promise<Response> {
    return handleMcpRequest(request)
}

export function OPTIONS(request: Request): Promise<Response> {
    return handleMcpRequest(request)
}
