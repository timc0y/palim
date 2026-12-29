import type { OAuthHelpers } from '@cloudflare/workers-oauth-provider';

// A grant's display name. The bare client id is the honest fallback when metadata cannot resolve.
export async function clientName(
  provider: OAuthHelpers | undefined,
  clientId: string,
): Promise<string> {
  if (!provider) return clientId;
  try {
    const client = await provider.lookupClient(clientId);
    return client?.clientName?.trim() || clientId;
  } catch {
    return clientId;
  }
}
