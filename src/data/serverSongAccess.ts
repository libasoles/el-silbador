import { AuthClient } from "@supabase/auth-js";
import { PostgrestClient } from "@supabase/postgrest-js";

/** What a server action may learn about a song once the caller has proven they own it. */
export interface OwnedSong {
  slug: string;
  isPublic: boolean;
}

interface Credentials {
  url: string;
  anonKey: string;
}

function credentials(): Credentials {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  }
  return { url, anonKey };
}

/** Server-side clients act as the caller: their token, never a service role, so RLS still applies. */
function clientsFor(accessToken: string, baseFetch: typeof fetch) {
  const { url, anonKey } = credentials();
  const auth = new AuthClient({
    url: new URL("auth/v1", url).href,
    headers: { Authorization: `Bearer ${anonKey}`, apikey: anonKey },
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
    fetch: baseFetch,
  });
  const rest = new PostgrestClient(new URL("rest/v1", url).href, {
    schema: "public",
    headers: { apikey: anonKey, Authorization: `Bearer ${accessToken}` },
    fetch: baseFetch,
  });
  return { auth, rest };
}

/** The id of the user `accessToken` is a valid session of, or null for a missing, expired or forged
 *  token. Lets a route that does work on the server's dime refuse anonymous callers. */
export async function userIdOfAccessToken(
  accessToken: string,
  baseFetch: typeof fetch = fetch,
): Promise<string | null> {
  if (!accessToken) return null;
  const { auth } = clientsFor(accessToken, baseFetch);
  const { data, error } = await auth.getUser(accessToken);
  if (error || !data.user) return null;
  return data.user.id;
}

/** The token of an `Authorization: Bearer <token>` header, or "" when there is none. */
export function bearerTokenOf(request: Request): string {
  return /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
}

/**
 * Returns the song only when `accessToken` is a valid session of the song's owner; otherwise null.
 * Nothing the browser sends besides the token and the id is believed: the slug and visibility come
 * from the database.
 */
export async function readOwnedSong(
  accessToken: string,
  songId: string,
  baseFetch: typeof fetch = fetch,
): Promise<OwnedSong | null> {
  const { auth, rest } = clientsFor(accessToken, baseFetch);
  const { data: userData, error: userError } = await auth.getUser(accessToken);
  if (userError || !userData.user) return null;

  const { data, error } = await rest
    .from("songs")
    .select("slug, is_public, owner_id")
    .eq("id", songId)
    .maybeSingle();
  if (error || !data || data.owner_id !== userData.user.id) return null;
  return { slug: data.slug, isPublic: data.is_public };
}

/** Whether any song the caller can see currently has this slug. */
export async function isSlugInUse(
  accessToken: string,
  slug: string,
  baseFetch: typeof fetch = fetch,
): Promise<boolean> {
  const { rest } = clientsFor(accessToken, baseFetch);
  const { data, error } = await rest.from("songs").select("id").eq("slug", slug).limit(1);
  if (error) return true; // When unsure, do not purge.
  return data.length > 0;
}
