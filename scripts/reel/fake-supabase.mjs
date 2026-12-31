// In-memory stand-in for the few Supabase endpoints the recorded flow uses, so recording needs
// no database and leaves nothing behind. Only for scripts/reel/record.mjs.
import { createServer } from "node:http";

const USER = {
  id: "00000000-0000-4000-8000-000000000001",
  aud: "authenticated",
  role: "authenticated",
  email: "autor@example.com",
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};

/** The session the browser starts with, in the shape auth-js keeps in localStorage. */
export function fakeSession() {
  const expiresAt = Math.floor(Date.now() / 1000) + 24 * 3600;
  const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: USER.id, role: "authenticated", exp: expiresAt })}.c2ln`;
  return { access_token: token, refresh_token: "fake", token_type: "bearer", expires_in: 24 * 3600, expires_at: expiresAt, user: USER };
}

const slugify = (title) =>
  (title || "cancion").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");

export function startFakeSupabase(port) {
  const songs = new Map();
  const unknown = [];

  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    const url = new URL(request.url, "http://localhost");
    const cors = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*, authorization, apikey, content-type, prefer, accept-profile, content-profile, x-client-info, x-supabase-api-version",
      "access-control-allow-methods": "*",
    };
    const send = (status, value) => {
      response.writeHead(status, { ...cors, "content-type": "application/json" });
      response.end(value === undefined ? undefined : JSON.stringify(value));
    };
    if (request.method === "OPTIONS") return send(204);
    if (url.pathname === "/auth/v1/user") return send(200, USER);

    const wantsOne = (request.headers.accept ?? "").includes("vnd.pgrst.object");
    const sendRows = (rows) => {
      if (!wantsOne) return send(200, rows);
      return rows.length === 1 ? send(200, rows[0]) : send(406, { code: "PGRST116", message: "no row", details: "", hint: null });
    };
    const filters = [...url.searchParams].filter(([, value]) => /^(eq|is)\./.test(value));
    const matching = () =>
      [...songs.values()].filter((row) => {
        // An anonymous request only sees public songs, like the real policies.
        const anonymous = !(request.headers.authorization ?? "").includes(".c2ln");
        if (anonymous && !row.is_public) return false;
        return filters.every(([column, value]) => String(row[column]) === value.replace(/^\w+\./, ""));
      });

    if (url.pathname === "/rest/v1/profiles") return sendRows([{ role: "user" }]);
    if (url.pathname === "/rest/v1/artists" || url.pathname === "/rest/v1/favorites") return sendRows([]);
    if (url.pathname === "/rest/v1/songs") {
      const now = new Date().toISOString();
      if (request.method === "GET") return sendRows(matching());
      if (request.method === "POST") {
        const input = [JSON.parse(body)].flat()[0];
        const row = {
          is_public: false, is_listed: false, youtube_url: null, song_key: null, category: "Folklore",
          forked_from: null, created_at: now, song_performers: [], slug: `${slugify(input.title)}-a1be2`,
          ...songs.get(input.id), ...input, updated_at: now,
        };
        songs.set(row.id, row);
        return sendRows([row]);
      }
      if (request.method === "PATCH") {
        const rows = matching();
        for (const row of rows) Object.assign(row, JSON.parse(body), { updated_at: now });
        return sendRows(rows);
      }
    }
    unknown.push(`${request.method} ${request.url}`);
    return send(404, { message: "not implemented" });
  });

  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => resolve({ songs, unknown, close: () => server.close() }));
  });
}
