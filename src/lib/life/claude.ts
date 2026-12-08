import Anthropic, { type ClientOptions } from '@anthropic-ai/sdk';
import { getVercelOidcToken } from '@vercel/oidc';

// Every Claude call in /life goes through Vercel AI Gateway, signed in with
// the deployment's own Vercel token, so there is no Anthropic key to keep.
// Usage is paid from the team's AI Gateway credit. The token is short-lived,
// so build a client per call rather than caching one.
export async function claude(opts: ClientOptions = {}): Promise<Anthropic> {
  return new Anthropic({ ...opts, apiKey: await getVercelOidcToken(), baseURL: 'https://ai-gateway.vercel.sh' });
}

// On Vercel (or locally after `vercel env pull`) the token is there.
export function claudeConfigured(): boolean {
  return !!process.env.VERCEL || !!process.env.VERCEL_OIDC_TOKEN;
}
