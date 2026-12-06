// Calls to the website's server API (/api/life/*), for work the app cannot do
// straight against Supabase (Ask's model calls, inbox approvals that rebuild
// trips). The Supabase access token goes as a Bearer header; the server checks
// it is the owner and runs the request under the same RLS as the web session.
import { supabase } from "@/auth/supabase";
import { SITE_URL } from "./config";

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function api<T>(path: string, body: unknown): Promise<T> {
  const { data } = await supabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError("Not signed in.", 401);
  let res: Response;
  try {
    res = await fetch(`${SITE_URL}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Network error. Try again.", 0);
  }
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(json.error ?? `Request failed (${res.status}).`, res.status);
  return json;
}
