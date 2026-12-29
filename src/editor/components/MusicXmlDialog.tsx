import { useMemo, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { MusicXmlScore } from "../../core/musicXml";
import { lyricsFromMusicXml, prepareMusicXmlSong } from "../../core/musicXmlSong";
import { getSession } from "../../data/auth";
import { saveMusicXmlSong } from "../../data/songs";
import { songQueryKeys } from "../../data/queryKeys";
import type { SongContent } from "../../data/types";
import { songEditPath } from "../songPaths";
import { Dialog } from "./Dialog";
import { SongView } from "./SongView";
import "./MusicXmlDialog.css";

interface MusicXmlDialogProps {
  onClose: () => void;
  source?: { id: string; content: SongContent };
}

const previewTracks = [
  { id: "chords", label: "Acordes", visible: true },
  { id: "vocalNotes", label: "Notas de la melodía", visible: true },
];
const noop = () => {};

export function MusicXmlDialog({ onClose, source }: MusicXmlDialogProps) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File>();
  const [score, setScore] = useState<MusicXmlScore>();
  const [creationId, setCreationId] = useState("");
  const [lyrics, setLyrics] = useState("");
  const [busy, setBusy] = useState<"reading" | "saving">();
  const [error, setError] = useState("");
  const sourceContent = source?.content;
  const analysis = useMemo(() => {
    if (!score) return;
    try {
      return { preview: prepareMusicXmlSong(score, sourceContent?.lyricsText ?? lyrics, sourceContent) };
    } catch (problem) {
      return { error: problem instanceof Error ? problem.message : "No se pudo alinear la letra." };
    }
  }, [lyrics, score, sourceContent]);
  const preview = analysis?.preview;
  const content = preview?.content;

  async function readFile(event: FormEvent) {
    event.preventDefault();
    if (!file || busy) return;
    setBusy("reading");
    setError("");
    setScore(undefined);
    try {
      const form = new FormData();
      form.set("file", file);
      const session = await getSession();
      const response = await fetch("/api/canciones/musicxml", {
        method: "POST",
        body: form,
        headers: session ? { authorization: `Bearer ${session.access_token}` } : undefined,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "No se pudo leer el archivo.");
      setLyrics(lyricsFromMusicXml(data));
      setCreationId(crypto.randomUUID());
      setScore(data);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudo leer el archivo.");
    } finally {
      setBusy(undefined);
    }
  }

  async function save() {
    if (!content || !creationId || busy) return;
    setBusy("saving");
    setError("");
    try {
      const song = await saveMusicXmlSong({ id: creationId, content, sourceId: source?.id });
      void queryClient.invalidateQueries({ queryKey: songQueryKeys.mineAll });
      window.location.assign(songEditPath(song.slug));
    } catch {
      setError("No se pudo guardar la canción privada. Probá de nuevo.");
      setBusy(undefined);
    }
  }

  return (
    <Dialog title="Importar MusicXML" open onOpenChange={(open) => { if (!open && !busy) onClose(); }}
      className="musicxml-dialog">
      <form className="musicxml-dialog__upload" onSubmit={readFile}>
        <label htmlFor="musicxml-file">Archivo MusicXML</label>
        <input id="musicxml-file" type="file" accept=".musicxml,.xml" disabled={!!busy}
          onChange={(event) => {
            setFile(event.target.files?.[0]);
            setScore(undefined);
            setError("");
          }} />
        <button type="submit" className="dialog__button dialog__button--secondary" disabled={!file || !!busy}>
          {busy === "reading" ? "Leyendo…" : "Ver vista previa"}
        </button>
      </form>
      {score && !source && (
        <label className="musicxml-dialog__lyrics">
          Letra
          <textarea disabled={!!busy} value={lyrics} rows={4} onChange={(event) => setLyrics(event.target.value)} />
          <span>Revisá la separación de las palabras y los versos antes de guardar.</span>
        </label>
      )}
      {(error || analysis?.error) && <p className="dialog__error" role="alert">{error || analysis?.error}</p>}
      {preview && (
        <>
          {preview.warnings.length > 0 && (
            <ul className="musicxml-dialog__warnings">{preview.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
          )}
          <section aria-label="Vista previa de la canción" className="musicxml-dialog__preview">
            <h3>{preview.content.title}</h3>
            {preview.content.author && <p>{preview.content.author}</p>}
            <SongView
              {...preview.content}
              bisGroups={preview.content.bisGroups ?? []}
              tracks={previewTracks}
              showUnderline
              showHelp={false}
              placeholder={null}
              canEdit={false}
              onSetCellText={noop}
              onSetChordVariant={noop}
              onToggleMerge={noop}
              onMoveCellText={noop}
              onDragPitchDirection={noop}
              onReconcileLyricsText={noop}
              onToggleBis={noop}
              onPasteText={noop}
            />
          </section>
          <div className="dialog__actions">
            <button type="button" className="dialog__button dialog__button--primary" disabled={!!busy}
              onClick={() => void save()}>
              {busy === "saving" ? "Guardando…" : source ? "Guardar copia privada" : "Guardar canción privada"}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
