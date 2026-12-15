import { getSession } from "../data/auth";
import { revalidateSongPages as revalidateOnServer } from "../app/actions";

/**
 * Asks the server to purge the cached public pages this song's last write changed. Best effort:
 * the write already succeeded, so a failure here only means the pages catch up at their regular
 * `revalidate` window and must never surface as a failed save.
 */
export async function revalidateSongPages(options: {
  songId: string;
  previousSlug?: string;
  visibilityChanged?: boolean;
}): Promise<void> {
  try {
    const session = await getSession();
    if (!session) return;
    await revalidateOnServer({ accessToken: session.access_token, ...options });
  } catch (error) {
    console.error("No se pudo refrescar el cache de las páginas públicas.", error);
  }
}
