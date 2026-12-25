// Who is calling: a signed-in user (checked with Supabase Auth) or the scheduler's key.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;

/** The signed-in user's id, or null when the request carries no valid session. */
export async function userId(req: Request): Promise<string | null> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token || token === ANON) return null;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey: ANON } });
  if (!r.ok) return null;
  const u = await r.json();
  return typeof u?.id === 'string' ? u.id : null;
}

/** sha256 of the scheduler key sent with the request, or null. */
export async function keyDigest(req: Request): Promise<string | null> {
  const key = req.headers.get('x-craftmark-key') ?? '';
  if (!key) return null;
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))))
    .map((b) => b.toString(16).padStart(2, '0')).join('');
}
