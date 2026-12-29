import { parseMusicXml } from "../../../../core/musicXml";
import { bearerTokenOf, userIdOfAccessToken } from "../../../../data/serverSongAccess";

const MAX_FILE_BYTES = 1024 * 1024;
const MAX_BODY_BYTES = MAX_FILE_BYTES + 16 * 1024;

/** Only a signed-in user can import (the editor only offers it to them), so parsing, which costs
 *  server CPU, is never available to anonymous callers. The session is checked before the body is
 *  read. */
export async function POST(request: Request) {
  const userId = await userIdOfAccessToken(bearerTokenOf(request)).catch(() => null);
  if (!userId) {
    return Response.json({ error: "Iniciá sesión para importar un MusicXML." }, { status: 401 });
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data(?:;|$)/i.test(contentType)) {
    return Response.json({ error: "Enviá el archivo como multipart/form-data en el campo file." }, { status: 415 });
  }
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  let form: FormData;
  try {
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BODY_BYTES) {
        await reader.cancel();
        return Response.json({ error: "El MusicXML debe pesar hasta 1 MB." }, { status: 413 });
      }
      chunks.push(value);
    }
    form = await new Response(Buffer.concat(chunks), { headers: { "Content-Type": contentType } }).formData();
  } catch {
    return Response.json({ error: "No se pudo leer el formulario." }, { status: 400 });
  } finally {
    reader?.releaseLock();
  }

  const file = form.get("file");
  if (!(file instanceof File) || !file.size) {
    return Response.json({ error: "Elegí un archivo MusicXML." }, { status: 400 });
  }
  if (file.size > MAX_FILE_BYTES) {
    return Response.json({ error: "El MusicXML debe pesar hasta 1 MB." }, { status: 413 });
  }

  const field = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : undefined;
  };
  try {
    const score = parseMusicXml(await file.text(), { part: field("part"), voice: field("voice"), verse: field("verse") });
    return Response.json(score, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "No se pudo importar el MusicXML." }, { status: 422 });
  }
}
