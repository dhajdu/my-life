// The phones that get notifications: Expo push tokens in the owner's Supabase
// Auth user_metadata. Used by the website (to send) and the app (to sign up).

const MAX = 5;

export function pushTokens(metadata: Record<string, unknown> | undefined): string[] {
  const v = metadata?.push_tokens;
  return Array.isArray(v) ? v.filter((t): t is string => typeof t === 'string' && /^Expo(nent)?PushToken\[.+\]$/.test(t)) : [];
}

/** The list with this phone added (newest last, oldest dropped past five) or removed. */
export function withPushToken(tokens: string[], token: string, on: boolean): string[] {
  const rest = tokens.filter((t) => t !== token);
  return on ? [...rest, token].slice(-MAX) : rest;
}
