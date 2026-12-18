import type { OAuthAuthorizationDetails, OAuthGrant, OAuthRedirect } from '@supabase/supabase-js'
import { supabase } from '@/util/supabase'

export type OAuthAuthorizationState = OAuthAuthorizationDetails | OAuthRedirect
export type ConnectedAppGrant = OAuthGrant

export async function getOAuthAuthorizationDetails(
    authorizationId: string,
): Promise<OAuthAuthorizationState> {
    const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId)
    if (error) throw error
    if (!data) throw new Error('Authorization request not found.')
    return data
}

export async function approveOAuthAuthorization(authorizationId: string): Promise<string> {
    const { data, error } = await supabase.auth.oauth.approveAuthorization(authorizationId, {
        skipBrowserRedirect: true,
    })
    if (error) throw error
    if (!data?.redirect_url) throw new Error('Missing redirect URL after approval.')
    return data.redirect_url
}

export async function denyOAuthAuthorization(authorizationId: string): Promise<string> {
    const { data, error } = await supabase.auth.oauth.denyAuthorization(authorizationId, {
        skipBrowserRedirect: true,
    })
    if (error) throw error
    if (!data?.redirect_url) throw new Error('Missing redirect URL after denial.')
    return data.redirect_url
}

export async function listConnectedApps(): Promise<ConnectedAppGrant[]> {
    const { data, error } = await supabase.auth.oauth.listGrants()
    if (error) throw error
    return data ?? []
}

export async function revokeConnectedApp(clientId: string): Promise<void> {
    const { error } = await supabase.auth.oauth.revokeGrant({ clientId })
    if (error) throw error
}
