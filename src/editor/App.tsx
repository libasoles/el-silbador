import { FileMusic } from "lucide-react";
import { useChordDiagramsToggle } from "./useChordDiagramsToggle";
import { ChordDiagramsToggleButton } from "./components/ChordDiagramsToggleButton";
import { songDocumentTitle } from "./songDocumentTitle";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { LibraryReturnLink } from "./components/LibraryReturnLink";
import { useQueryClient } from "@tanstack/react-query";
import "./App.css";
const neutralIllustration = "/03-neutral.svg";
import { chordToNoteNames } from "../core/chordNotes";
import type { CellsByTrack, TrackDef, TrackId } from "../core/types";
import {
  deleteSong,
  forkSong,
  getSong,
  getSongBySlug,
  isCurrentUserAdmin,
  setSongPublic,
} from "../data";
import { profileQueryKeys, songQueryKeys } from "../data/queryKeys";
import type { SongContent, SongDetail } from "../data/types";
import { revalidateSongPages } from "./revalidateSongPages";
import { saveSongCategory, saveSongKey, saveSongYoutubeUrl } from "./saveSongDetails";
import type { TransposeWidget as TransposeWidgetComponent } from "../transpose/TransposeWidget";
import { chordLinesOf, transposeForReader } from "../transpose/transposeSong";
import { trackEvent } from "./analytics";
import { useAuthRequired } from "./authRequiredContext";
import type { ConfirmDialog as ConfirmDialogComponent } from "./components/ConfirmDialog";
import { IconButtonTooltip } from "./components/IconButtonTooltip";
import { ReharmonizationToggleButton } from "./components/ReharmonizationToggleButton";
import { parseMelodyNote } from "../core/reharmonization";
import type { IconTooltipSide } from "./components/iconTooltipPlacement";
import { ChordDragTutorialExample } from "./components/ChordDragTutorialExample";
import { MelodyTutorialExample } from "./components/MelodyTutorialExample";
import { SongCategorySelect } from "./components/SongCategorySelect";
import { SongPerformers } from "./components/SongPerformers";
import { StanzaToolbar } from "./components/StanzaToolbar";
import { planStanzaCopy, songStanzaInfos, songVerseAnnotations, stanzaHasTrack, stanzaIndexAtLine, type StanzaTrack } from "../core/stanzaTools";
import { SongView } from "./components/SongView";
import { partituraUrlOf } from "../core/partituraLink";
import type { PartituraLinkDialog as PartituraLinkDialogComponent } from "./components/PartituraLinkDialog";
import type { YoutubeLinkDialog as YoutubeLinkDialogComponent } from "./components/YoutubeLinkDialog";
import {
  DownloadIcon,
  EditIcon,
  ForkIcon,
  MenuIcon,
  PrivacyLockedIcon,
  PrivacyUnlockedIcon,
  SaveIcon,
  SilbadorIcon,
  SpinnerIcon,
  NoteStackIcon,
  TrackIcon,
  TrashIcon,
  UnderlineIcon,
  XIcon,
  YoutubeIcon,
  LinkIcon,
} from "./components/icons";
import { applyTheme, deriveTheme } from "./theme";
import { clearDraft, readDraft, saveDraft } from "./draftStorage";
import { useAutosave } from "./useAutosave";
import { usePendingSongResume } from "./usePendingSongResume";
import { SONG_SAVED_TOAST } from "./songSavedToast";
import { useEditor } from "./useEditor";
import {
  clearPendingAuthAction,
  readPendingAuthAction,
} from "./pendingAuthActionStorage";
import { consumeJustForked, saveJustForked } from "./justForkedStorage";
import { pdfDocumentTitle } from "./pdfFilename";
import { useToast } from "./toastContext";
import { songEditPath } from "./songPaths";
import { useIsMobile } from "./useIsMobile";
import { useStanzaAnalysisPreferences } from "./useStanzaAnalysisPreferences";
import {
  clearLegacyLocalReharmonization,
  readLocalFork,
  readLocalReharmonization,
  readReharmonizationToggle,
  saveReharmonizationToggle,
  saveLocalFork,
} from "./reharmonizationStorage";
import {
  readMelodyTogglePreference,
  saveMelodyTogglePreference,
} from "./melodyToggleStorage";
import {
  readReaderTransposePreference,
  saveReaderTransposePreference,
} from "./readerTransposeStorage";
import {
  readReaderChordPositions,
  saveReaderChordPositions,
  type ReaderChordPositions,
} from "./readerChordPositionsStorage";
import { ReaderChordPositionsContext } from "./ReaderChordPositionsContext";
import { useTabsToggle } from "./useTabsToggle";
import { TabsToggleButton } from "./components/TabsToggleButton";
import { MusicXmlDialog } from "./components/MusicXmlDialog";

const DEFAULT_ACCENT_COLOR = "#9c4a3c";

/* <p>
  También podés pegar el texto con los acordes ya incluidos, ubicados
  arriba de la línea de letra que les corresponde, y El Silbador los va a
  detectar solo. Por ejemplo:
</p>
<pre>
  {
    "    Bm         B7    Em\nPor mas que la dicha busco\nA7     D\nVivo penando"
  }
</pre> */

const SONG_PLACEHOLDER = (
  <>
    <p>Escribí o pegá la letra de una canción para empezar.</p>
  </>
);

type ConfirmDialogProps = ComponentProps<typeof ConfirmDialogComponent>;
type YoutubeLinkDialogProps = ComponentProps<typeof YoutubeLinkDialogComponent>;
type TransposeWidgetProps = ComponentProps<typeof TransposeWidgetComponent>;

const ConfirmDialog = dynamic<ConfirmDialogProps>(() =>
  import("./components/ConfirmDialog").then((mod) => ({
    default: mod.ConfirmDialog,
  })),
);

const PartituraLinkDialog = dynamic<ComponentProps<typeof PartituraLinkDialogComponent>>(() =>
  import("./components/PartituraLinkDialog").then((mod) => ({
    default: mod.PartituraLinkDialog,
  })),
);
const YoutubeLinkDialog = dynamic<YoutubeLinkDialogProps>(() =>
  import("./components/YoutubeLinkDialog").then((mod) => ({
    default: mod.YoutubeLinkDialog,
  })),
);

const TransposeWidget = dynamic<TransposeWidgetProps>(() =>
  import("../transpose/TransposeWidget").then((mod) => ({
    default: mod.TransposeWidget,
  })),
);

const AUTOSAVE_STATUS_LABEL: Record<"saving" | "saved" | "error", string> = {
  saving: "Guardando…",
  saved: "Guardado",
  error: "No se pudo guardar",
};

/** Stand-in for the title and author fields while an existing song's content is still being
    fetched (see `SongViewSkeleton`). Never shown for a brand-new song. */
function TitleSkeleton() {
  return (
    <>
      <span aria-hidden="true" className="skeleton title-skeleton">
        Título de ejemplo
      </span>
      <span aria-hidden="true" className="skeleton author-skeleton">
        Autor de ejemplo
      </span>
    </>
  );
}

/** Stand-in for the lyrics/annotation grid while an existing song's content is still being
    fetched. Never shown for a brand-new song, which has no content to wait on. Only the
    toolbars render normally throughout. */
function SongViewSkeleton() {
  return (
    <div className="song-view-skeleton">
      {[
        "Primera línea de ejemplo",
        "Segunda línea, un poco más larga",
        "Tercera línea",
      ].map((line, index) => (
        <span
          key={index}
          aria-hidden="true"
          className="skeleton song-view-skeleton__line"
        >
          {line}
        </span>
      ))}
    </div>
  );
}

/** Shown instead of the editor when a song's slug can't be resolved: it doesn't exist, or it's
    private and the current viewer isn't signed in as its owner. RLS makes those two cases
    indistinguishable to the client (both come back as "no row"), so they share one message
    rather than leaking which one applies. */
function SongNotFound() {
  return (
    <div className="song-not-found">
      <img className="song-not-found__mark" src={neutralIllustration} alt="" />
      <p className="empty-state">
        No encontramos esta canción. Puede que no exista, o que sea privada y
        solo la pueda ver quien la creó.
      </p>
      <Link className="song-not-found__link" href="/">
        Ir al cancionero
      </Link>
    </div>
  );
}

interface AppProps {
  /** Base color the underline, chord, and highlight colors are all derived from. */
  accentColor?: string;
  /** Slug of the song being edited, from the /cancion/:slug route. Absent for a new, unsaved song. */
  songSlug?: string;
  /** The song's full detail as already fetched anonymously on the server (see
   *  `SongPage`/`SongPageClient`), when public. Seeds every piece of state this component would
   *  otherwise wait on a client fetch for, so the first render already has real content instead of
   *  a skeleton — critical on mobile, where mounting the full editor tree once with this seed
   *  (instead of an empty one now and a full remount once auth resolves) avoids briefly doubling
   *  the DOM/listener footprint of a long song and crashing the tab. `null` covers "doesn't exist"
   *  and "private, not mine" the same way, since RLS makes them indistinguishable. */
  initialSong?: SongDetail | null;
  /** Called after every successful save with the song's id and current slug, so the URL can adopt
      it — fires both when autosave first creates the row and whenever a title edit later
      regenerates an existing song's slug. */
  onSongCreated?: (id: string, slug: string) => void;
  /** Called once the song is deleted, so the caller can navigate away from its now-gone slug. */
  onDeleted?: () => void;
  /** Shows an existing song read-only even to its owner: the song's plain URL is for reading, and
   *  editing happens only at its `/editar` URL. Has no effect on a new song (no `songSlug`). */
  readOnly?: boolean;
}

interface TrackToggleButtonProps {
  /** Overrides `track.visible` as the pressed state, e.g. the chords tool is off while
   *  reharmonization is on even though the written chords are still shown. */
  pressed?: boolean;
  track: TrackDef;
  cells: CellsByTrack;
  onToggle: () => void;
  tooltipSide?: IconTooltipSide;
}

export function TrackToggleButton({
  track,
  cells,
  onToggle,
  tooltipSide,
  pressed = track.visible,
}: TrackToggleButtonProps) {
  const hasContent =
    track.id === "chordNotes"
      ? Object.values(cells.chords ?? {}).some(
          (text) => chordToNoteNames(text) !== null,
        )
      : Object.values(cells[track.id] ?? {}).some((text) => text.trim() !== "");
  // Editable tracks must be activatable while empty so the user can open a row and add its
  // first annotation. The derived chord-notes track remains unavailable until a chord exists.
  const disabled = track.id === "chordNotes" && !hasContent;
  const disabledTooltip =
    track.id === "chordNotes"
      ? "No hay notas que mostrar"
      : `No hay ${track.label.toLowerCase()} que mostrar`;
  return (
    <IconButtonTooltip
      tooltip={disabled ? disabledTooltip : track.label}
      side={tooltipSide}
    >
      <button
        type="button"
        className="track-toolbar__toggle"
        aria-pressed={pressed}
        aria-label={track.label}
        disabled={disabled}
        onClick={onToggle}
      >
        <TrackIcon trackId={track.id} />
      </button>
    </IconButtonTooltip>
  );
}

interface UnderlineToggleButtonProps {
  pressed: boolean;
  /** No lyrics yet: there is nothing to underline or to write notes under. */
  disabled: boolean;
  onToggle: () => void;
  tooltipSide?: IconTooltipSide;
}

/** Shows or hides the line under each syllable, along with the melody notes written below it. */
export function UnderlineToggleButton({
  pressed,
  disabled,
  onToggle,
  tooltipSide,
}: UnderlineToggleButtonProps) {
  return (
    <IconButtonTooltip
      side={tooltipSide}
      tooltip={
        disabled
          ? "No hay letra que subrayar"
          : "Subrayado y notas de la melodía"
      }
    >
      <button
        type="button"
        className="track-toolbar__toggle"
        aria-pressed={pressed}
        aria-label="Subrayado y notas de la melodía"
        disabled={disabled}
        onClick={onToggle}
      >
        <UnderlineIcon />
      </button>
    </IconButtonTooltip>
  );
}

function App({
  accentColor = DEFAULT_ACCENT_COLOR,
  songSlug,
  initialSong,
  onSongCreated,
  onDeleted,
  readOnly = false,
}: AppProps) {
  const queryClient = useQueryClient();
  const [musicXmlOpen, setMusicXmlOpen] = useState(false);
  const [loadError, setLoadError] = useState<{ songSlug: string } | null>(null);
  const { session, requireAuthentication } = useAuthRequired();
  const authenticated = Boolean(session);
  const { showToast, showTutorial } = useToast();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const mobileSidebarMenuRef = useRef<HTMLElement>(null);
  const [forking, setForking] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const { showSyllableCounts, showRhymes, toggleSyllableCounts, toggleRhymes } = useStanzaAnalysisPreferences();
  const [reharmonizationOn, setReharmonizationOnState] = useState(false);
  const setReharmonizationOn = (on: boolean) => {
    setReharmonizationOnState(on);
    saveReharmonizationToggle(on);
  };
  // localStorage is client-only: restore the saved state after hydration.
  useEffect(() => {
    setReharmonizationOnState(readReharmonizationToggle());
  }, []);
  // The key an admin fixed for this song; null = reharmonization infers it.
  const [songKey, setSongKeyState] = useState<string | null>(
    () => initialSong?.songKey ?? null,
  );
  // The key an admin chose outside edit mode (kept in localStorage); undefined = no local choice.
  // The song's category (admins pick it at the foot of the song); null = none yet.
  const [songCategory, setSongCategoryState] = useState<string | null>(
    () => initialSong?.category ?? null,
  );
  const [localSongKey, setLocalSongKey] = useState<string | null | undefined>(undefined);
  const [songIsPublic, setSongIsPublic] = useState(
    () => initialSong?.isPublic ?? false,
  );
  const [togglingPublic, setTogglingPublic] = useState(false);
  const [songYoutubeUrl, setSongYoutubeUrlState] = useState<string | null>(
    () => initialSong?.youtubeUrl ?? null,
  );
  const [youtubeDialogOpen, setYoutubeDialogOpen] = useState(false);
  const [partituraDialogOpen, setPartituraDialogOpen] = useState(false);
  // Who performs the song, in load order. Kept outside the editor's `content` (forks and the PDF
  // never carry them), but saved by the same autosave.
  const [performers, setPerformers] = useState<string[]>(
    () => initialSong?.performers ?? [],
  );
  // Administrators may set a YouTube link before a new song is first saved. For other authors,
  // the control becomes available once their song has a database id.
  const [pendingYoutubeUrl, setPendingYoutubeUrl] = useState<
    string | null | undefined
  >(undefined);
  // Fork relationships are stored by database id, but navigation uses slugs. Resolve the source
  // song separately so the title-area link always points to its canonical URL.
  const [forkedFrom, setForkedFrom] = useState<string | null>(
    () => initialSong?.forkedFrom ?? null,
  );
  const [forkSourceSlug, setForkSourceSlug] = useState<string | null>(null);
  // The song's real database id, resolved from `songSlug` once `getSongBySlug` returns (or set
  // directly once autosave creates a brand-new song). Needed because writes (save/delete) still
  // key off the stable id rather than the slug.
  const [songDbId, setSongDbId] = useState<string | undefined>(
    () => initialSong?.id,
  );
  // Reading has a personal, local key preference. Editing always works against the canonical
  // document instead, and keeps its existing database persistence.
  const [readerTransposeOffset, setReaderTransposeOffset] = useState(0);
  // Set while this new song waits, stored locally, for its author to sign in. The app-wide
  // PendingSongResumer saves it and navigates to it from whichever tab gets the session.
  const [pendingCreationId, setPendingCreationId] = useState<string>();
  const resumePendingSong = usePendingSongResume();
  // Latest `songDbId`, readable from the load effect below without adding it to that effect's
  // dependencies (it intentionally only reruns for `songSlug` changes — see the effect's comment).
  const songDbIdRef = useRef(songDbId);
  songDbIdRef.current = songDbId;

  // Following a magic-link sign-in email reloads the page from scratch, so any content typed
  // before authenticating would otherwise vanish. Read that local draft only after hydration:
  // the server cannot read localStorage, so using it as the client's initial state would produce
  // different HTML and trigger a hydration error.
  const [restoredDraft, setRestoredDraft] =
    useState<ReturnType<typeof readDraft>>(null);
  // The song-loading effect must see a restored draft immediately, even before React renders the
  // state update, so a synchronous query-cache hit cannot overwrite the fresher local content.
  const restoredDraftRef = useRef<ReturnType<typeof readDraft>>(null);
  const isMobile = useIsMobile();
  // The first client render must exactly match the server HTML. A restored local draft loads in
  // the effect below once hydration has completed.
  const { state, actions } = useEditor(initialSong?.content, isMobile);

  const setMelodyVisibility = useCallback(
    (visible: boolean) => {
      if (state.showUnderline !== visible) actions.setShowUnderline(visible);
      const vocalNotes = state.tracks.find(
        (track) => track.id === "vocalNotes",
      );
      if (vocalNotes && vocalNotes.visible !== visible) {
        actions.setTrackVisibility("vocalNotes", visible);
      }
    },
    [actions, state.showUnderline, state.tracks],
  );

  // Read this browser-wide preference before the measured melody cells are revealed. That lets
  // a saved choice override the song's default without showing notes in the wrong state first.
  // Reapply after client-side navigation or a loaded replacement song; do not listen for storage
  // events, so an open tab keeps its current view when another tab changes the preference.
  useLayoutEffect(() => {
    const preference = readMelodyTogglePreference();
    if (preference !== null) setMelodyVisibility(preference);
  }, [songSlug, state.song, setMelodyVisibility]);

  // A song can change without remounting the editor during client navigation. Treat that the
  // same as opening a fresh page: its mobile tools must start tucked away.
  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [songSlug]);

  // Keep the compact mobile tools out of the reading flow once the reader taps back into it.
  // Pointer events cover both touch and mouse input without closing the menu for its own controls.
  useEffect(() => {
    if (!isMobile || !mobileSidebarOpen) return;

    const closeWhenClickingOutside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !mobileSidebarMenuRef.current?.contains(event.target)
      ) {
        setMobileSidebarOpen(false);
      }
    };

    document.addEventListener("pointerdown", closeWhenClickingOutside);
    return () =>
      document.removeEventListener("pointerdown", closeWhenClickingOutside);
  }, [isMobile, mobileSidebarOpen]);

  // Only an existing song (songSlug set, no server-fetched content) has content
  // worth waiting on; anything else starts "loaded" with its editor state already in place.
  const [contentLoaded, setContentLoaded] = useState(
    () => !songSlug || Boolean(initialSong),
  );
  // `undefined` while an existing song's owner is still unknown (fetch in flight); a brand-new
  // song has no owner yet, so it's implicitly "mine" until it's first saved.
  const [ownerId, setOwnerId] = useState<string | undefined>(
    () => initialSong?.ownerId,
  );
  // Private songs and the editing route load in the browser, after server metadata resolves.
  // Keep their tab title in sync with the current content, including unsaved identity edits.
  useEffect(() => {
    if (!songSlug || !contentLoaded || loadError?.songSlug === songSlug) return;
    const previousTitle = document.title;
    document.title = songDocumentTitle(state.title, state.author);
    return () => { document.title = previousTitle; };
  }, [songSlug, contentLoaded, loadError, state.title, state.author]);

  useEffect(() => {
    const draft = readDraft(songSlug);
    restoredDraftRef.current = draft;
    setRestoredDraft(draft);
    if (draft) {
      setPendingCreationId(draft.creationId);
      actions.loadContent(draft.content);
      setContentLoaded(true);
    }
    // Keep the local copy until autosave confirms success, so a failed post-login save can still
    // be recovered. `actions` is stable; reload only when navigation changes the target song.
  }, [songSlug, actions]);

  useEffect(() => {
    applyTheme(deriveTheme(accentColor));
  }, [accentColor]);

  // Administrators may attach a YouTube link before a new song has been saved, so their role is
  // resolved separately from the auth session.
  useEffect(() => {
    const userId = session?.user.id;
    if (!userId) {
      setIsAdmin(false);
      return;
    }
    let cancelled = false;
    queryClient
      .fetchQuery({
        queryKey: profileQueryKeys.role(userId),
        queryFn: () => isCurrentUserAdmin(),
        staleTime: 60_000,
      })
      .then((admin) => {
        if (!cancelled) setIsAdmin(admin);
      })
      .catch((error: unknown) => {
        console.error("No se pudo verificar el rol del usuario.", error);
      });
    return () => {
      cancelled = true;
    };
  }, [session?.user.id, queryClient]);

  // With no server seed, the song may be private: fetching before the browser restores the
  // visitor's session would come back as "no row" and flash a false not-found to its owner after a
  // hard reload. Hold the fetch (the skeleton stays up) until auth resolves either way.
  const waitForAuth = !initialSong && session === undefined;

  useEffect(() => {
    if (!songSlug) {
      setForkedFrom(null);
      return;
    }
    if (waitForAuth) return;
    // Still needed even when a draft was restored: the draft carries the freshest content, but
    // not the song's real id, which autosave needs to update (rather than duplicate) the row.
    let cancelled = false;
    // A title edit regenerates this same song's slug (see
    // supabase/migrations/0006_regenerate_slug_on_title_change.sql), which swaps the URL and
    // reruns this effect with the new `songSlug` even though it's still the very song already
    // open here. Compare against the resolved detail's id (not just "is a song already open")
    // so switching to a genuinely different song, e.g. via the back button, still loads it.
    const isSameSongAlreadyOpen = (detailId: string) =>
      detailId === songDbIdRef.current;

    // A cache hit (from an earlier visit this session) paints synchronously instead of showing the skeleton for a network round trip.
    // `fetchQuery` — rather than the reactive `useQuery` — is deliberate: it resolves once and is
    // never subscribed to again, so a later background revalidation of this same query (e.g. from
    // Library re-fetching after a save) can't fire `actions.loadContent` a second time and clobber
    // whatever the user has typed since this song loaded.
    const cachedDetail = queryClient.getQueryData<
      Awaited<ReturnType<typeof getSongBySlug>>
    >(songQueryKeys.bySlug(songSlug));
    if (cachedDetail) {
      setSongDbId(cachedDetail.id);
      setOwnerId(cachedDetail.ownerId);
      setSongIsPublic(cachedDetail.isPublic);
      setSongYoutubeUrlState(cachedDetail.youtubeUrl);
      setSongKeyState(cachedDetail.songKey ?? null);
      setSongCategoryState(cachedDetail.category ?? null);
      setForkedFrom(cachedDetail.forkedFrom);
      if (!isSameSongAlreadyOpen(cachedDetail.id)) {
        // A restored draft only carries `content`, so the performers still come from the song.
        setPerformers(cachedDetail.performers);
        if (!restoredDraftRef.current)
          actions.loadContent(cachedDetail.content);
      }
      setContentLoaded(true);
    }

    queryClient
      .fetchQuery({
        queryKey: songQueryKeys.bySlug(songSlug),
        queryFn: () => getSongBySlug(songSlug),
        staleTime: 60_000,
      })
      .then((detail) => {
        if (cancelled) return;
        setSongDbId(detail.id);
        setOwnerId(detail.ownerId);
        setSongIsPublic(detail.isPublic);
        setSongYoutubeUrlState(detail.youtubeUrl);
        setSongKeyState(detail.songKey ?? null);
        setSongCategoryState(detail.category ?? null);
        setForkedFrom(detail.forkedFrom);
        // Only the first resolution (cache or network, whichever wins) may load content into the
        // editor — see the comment above.
        if (!cachedDetail && !isSameSongAlreadyOpen(detail.id)) {
          setPerformers(detail.performers);
          if (!restoredDraftRef.current) actions.loadContent(detail.content);
        }
        setContentLoaded(true);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          // Logged for developers only: shown to the user as a generic "not found" (see
          // SongNotFound above), since RLS means "doesn't exist" and "private, not yours" are
          // indistinguishable here and neither should be exposed as raw error text.
          console.error(`No se pudo cargar la canción "${songSlug}".`, error);
          setLoadError({ songSlug });
          setContentLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
    // `actions` and `queryClient` are stable refs, and `restoredDraftRef` is current without
    // needing to refetch whenever the deferred local-draft read completes;
    // only `songSlug` (and auth first resolving, see `waitForAuth`) should retrigger the fetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songSlug, waitForAuth, actions, queryClient]);

  useEffect(() => {
    if (!forkedFrom) {
      setForkSourceSlug(null);
      return;
    }

    let cancelled = false;
    // Do not leave the prior source link visible while a newly opened fork resolves its source.
    setForkSourceSlug(null);
    queryClient
      .fetchQuery({
        queryKey: songQueryKeys.detail(forkedFrom),
        queryFn: () => getSong(forkedFrom),
        staleTime: 60_000,
      })
      .then((source) => {
        if (!cancelled) setForkSourceSlug(source.slug);
      })
      .catch((error: unknown) => {
        // The source might have become private after this fork was made. In that case RLS makes
        // it unavailable to this viewer, so omit a link that would only lead to a not-found page.
        console.error(
          "No se pudo cargar la canción de origen del fork.",
          error,
        );
        if (!cancelled) setForkSourceSlug(null);
      });

    return () => {
      cancelled = true;
    };
  }, [forkedFrom, queryClient]);

  const content: SongContent = useMemo(
    () => ({
      title: state.title,
      author: state.author,
      lyricsText: state.lyricsText,
      song: state.song,
      bisGroups: state.bisGroups,
      cells: state.cells,
      chordVariants: state.chordVariants,
      pitchDirections: state.pitchDirections,
      merges: state.merges,
      tabs: state.tabs,
    }),
    [
      state.title,
      state.author,
      state.lyricsText,
      state.song,
      state.bisGroups,
      state.cells,
      state.chordVariants,
      state.pitchDirections,
      state.merges,
      state.tabs,
    ],
  );
  // Ready to autosave once the editor actually holds this song's content, and (for an existing
  // song) once its real id has been resolved from the slug — otherwise a save could either
  // persist the default/empty state or insert a duplicate row instead of updating one.
  const ready = contentLoaded && (!songSlug || songDbId !== undefined);
  // `useAutosave` uses this callback after every successful save, including a later save whose
  // title edit regenerated the slug. Keeping it stable is essential: the hook's debounce effect
  // must only restart for a content/save-input change, not for its own status updates causing
  // this component to render again.
  const handleSongCreated = useCallback(
    (id: string, slug: string) => {
      setSongDbId(id);
      onSongCreated?.(id, slug);
    },
    [onSongCreated],
  );
  // A brand-new song (no songId) or one restored from a pre-auth draft was necessarily started by
  // this browser, so it's implicitly the user's own; an existing song is only "mine" once its
  // fetched owner matches the signed-in user (forking a song creates a new row owned by the
  // forker, so a viewed fork satisfies this the same way any other owned song does).
  const isOwnSong =
    !songSlug ||
    Boolean(restoredDraft) ||
    (ownerId !== undefined && ownerId === session?.user.id);
  // Mobile is read-only by product rule: no title/author/content editing and no forking, even for
  // the song's owner. Favoriting, chord/underline toggles, PDF export and transposition stay
  // available on mobile and must not be gated here.
  // The owner reading their song at its plain URL gets the same view as any other reader; only
  // its `/editar` URL turns on the owner's authoring tools.
  const isAuthoring = isOwnSong && !(readOnly && songSlug);
  const canEditOnThisDevice = isAuthoring && !isMobile;
  const showStanzaTools = !isMobile && contentLoaded;
  const [caretLineId, setCaretLineId] = useState<string>();
  const stanzaInfos = useMemo(() => showStanzaTools ? songStanzaInfos(state.song) : [], [showStanzaTools, state.song]);
  const stanzas = useMemo(() => stanzaInfos.map(({ lines }) => lines), [stanzaInfos]);
  const sourceStanzaIndex = stanzaIndexAtLine(stanzaInfos, state.song, caretLineId);
  const verseAnnotations = useMemo(() => {
    if (!showSyllableCounts && !showRhymes) return;
    const annotations = songVerseAnnotations(stanzas, showRhymes, state.merges);
    if (!showSyllableCounts) {
      for (const annotation of annotations.values()) annotation.count = undefined;
    }
    return annotations;
  }, [showSyllableCounts, showRhymes, stanzas, state.merges]);

  function copyStanzaTrack(track: StanzaTrack, targetIndex: number) {
    const source = stanzas[sourceStanzaIndex];
    const target = stanzas[targetIndex];
    if (!showStanzaTools || !canEditOnThisDevice || !source || !target || targetIndex === sourceStanzaIndex) return;
    const copy = planStanzaCopy(source, target, state, track);
    const omitted = copy.omitted === 1 ? "1 anotación quedó sin lugar." : `${copy.omitted} anotaciones quedaron sin lugar.`;
    if (copy.placements.length === 0) {
      showToast({ title: "No se pudo copiar a esta estrofa", description: copy.omitted ? omitted : undefined });
      return;
    }
    actions.copyStanzaTrack(copy);
    showToast({
      variant: "success",
      title: track === "chords" ? `Acordes copiados a «${stanzaInfos[targetIndex]!.name}»` : `Melodía copiada a «${stanzaInfos[targetIndex]!.name}»`,
      description: `${copy.omitted ? omitted + " " : ""}Podés deshacer con Ctrl+Z o ⌘Z.`,
    });
  }
  // Wait for an existing song's owner before choosing a mode. Otherwise an owner's song fetched
  // after hydration could briefly receive a reader-only transformation before editing is known.
  const readerMode =
    Boolean(songDbId) &&
    Boolean(songSlug) &&
    ownerId !== undefined &&
    !canEditOnThisDevice;

  // Outside edit mode a reader's changes live in a local fork: a full copy of the song in this
  // browser. Once it exists it replaces the author's version for this reader, so the author's later
  // edits are neither shown nor merged. In edit mode the song's own content is what gets saved, so
  // the fork must never be loaded there. Auth must have resolved, or an owner would look like a
  // reader for a moment and their own song would be replaced by the fork.
  // The song whose fork is live in this editor (a boolean would leak into the next song opened).
  const [localForkSongId, setLocalForkSongId] = useState<string | null>(null);
  const appliedLocalForkRef = useRef<string | null>(null);
  useEffect(() => {
    if (!contentLoaded || !songDbId || session === undefined || canEditOnThisDevice) return;
    if (appliedLocalForkRef.current === songDbId) return;
    appliedLocalForkRef.current = songDbId;
    const fork = readLocalFork(songDbId);
    if (fork) {
      // The editor still holds the author's song here: a fork whose merges were lost takes the
      // author's, kept only where they still fit the fork's syllables.
      actions.loadContent(fork.content, { keepMerges: fork.mergesLost });
      setLocalSongKey(fork.key);
      setLocalForkSongId(songDbId);
      return;
    }
    // Before forks, a reader's changes were a per-chord overlay and a saved transposition on top of
    // the author's song: fold them into a fork now.
    const legacy = readLocalReharmonization(songDbId);
    const transposed = (readReaderTransposePreference(songDbId) ?? 0) !== 0;
    if (Object.keys(legacy.chords).length === 0 && legacy.key === undefined && !transposed) {
      setLocalSongKey(undefined);
      return;
    }
    for (const [slotId, text] of Object.entries(legacy.chords)) {
      actions.setCellText("chords", slotId, text);
    }
    setLocalSongKey(legacy.key !== undefined ? legacy.key : songKey);
    setLocalForkSongId(songDbId);
  }, [contentLoaded, songDbId, session, canEditOnThisDevice, actions, songKey]);

  const tabsToggle = useTabsToggle(state.song, canEditOnThisDevice);
  const showChords = useCallback(() => actions.setTrackVisibility("chords", true), [actions]);
  const chordDiagramsToggle = useChordDiagramsToggle(songDbId, showChords);

  // localStorage is client-only, so read it after hydration. The song id survives title/slug
  // changes and keeps one reader preference per actual song.
  useLayoutEffect(() => {
    if (!readerMode || !songDbId) {
      setReaderTransposeOffset(0);
      return;
    }
    setReaderTransposeOffset(readReaderTransposePreference(songDbId) ?? 0);
  }, [readerMode, songDbId]);

  // The chord diagram positions a reader picked, remembered per song like the key above.
  const [readerChordPositions, setReaderChordPositions] = useState<ReaderChordPositions>({});
  useLayoutEffect(() => {
    setReaderChordPositions(songDbId ? readReaderChordPositions(songDbId) : {});
  }, [songDbId]);
  const rememberedChordPositions = useMemo(
    () => ({
      get: (chordName: string) => readerChordPositions[chordName],
      set: (chordName: string, index: number) => {
        const next = { ...readerChordPositions, [chordName]: index };
        setReaderChordPositions(next);
        if (songDbId) saveReaderChordPositions(songDbId, next);
      },
    }),
    [readerChordPositions, songDbId],
  );

  const displayed = useMemo(
    () =>
      readerMode
        ? transposeForReader(state.song, state.cells, readerTransposeOffset)
        : { song: state.song, cells: state.cells },
    [readerMode, readerTransposeOffset, state.song, state.cells],
  );
  const displayedCells = displayed.cells;
  const handleReaderTranspose = useCallback(
    (offset: number) => {
      if (!songDbId) return;
      setReaderTransposeOffset(offset);
      saveReaderTransposePreference(songDbId, offset);
      // Transposing is a change to the song: it forks it, so the author's later edits stop reaching
      // this reader.
      if (localSongKey === undefined) setLocalSongKey(songKey);
      setLocalForkSongId(songDbId);
    },
    [songDbId, localSongKey, songKey],
  );
  // Keep the fork current. Never in edit mode: there the song itself is saved instead.
  useEffect(() => {
    if (!songDbId || localForkSongId !== songDbId || canEditOnThisDevice) return;
    saveLocalFork(songDbId, {
      content,
      key: localSongKey !== undefined ? localSongKey : songKey,
    });
    clearLegacyLocalReharmonization(songDbId);
  }, [localForkSongId, songDbId, canEditOnThisDevice, content, localSongKey, songKey]);
  // A pending new song is saved by PendingSongResumer, never by autosave: two writers racing on
  // the post-login edge is what this keeps out.
  const canPersist = isAuthoring && !isMobile && !pendingCreationId;
  const { status: autosaveStatus, retry: retrySave } = useAutosave(
    content,
    performers,
    songDbId,
    ready,
    authenticated,
    // Never even attempt to persist a viewer's edits to a song they don't own — the DB's RLS
    // policy would reject the write anyway, and without this the debounce would surface a
    // perpetual "No se pudo guardar" error on every keystroke instead of silently doing nothing.
    // Mobile is read-only, so autosave must stay off there too, even for the song's owner. Kept as
    // its own argument (not folded into `authenticated`) so ownership resolving late doesn't look
    // like a sign-in edge and fire an immediate, contentless save — see useAutosave's docstring.
    canPersist,
    // A song with no slug from the route was never fetched — it was started fresh in this
    // browser — so its first save must be the explicit Save click, not the debounce.
    !songSlug,
    handleSongCreated,
    songSlug,
  );
  // A new song stored locally until its author signs in (see PendingSongResumer).
  const isPendingNewSong = Boolean(pendingCreationId) && !songSlug;
  const pendingChanges =
    autosaveStatus === "dirty" ||
    autosaveStatus === "error" ||
    isPendingNewSong;
  const saving = autosaveStatus === "saving";

  // Once a song has a couple of chords in it, teach that they can be dragged. Detected from the
  // content rather than a toggle, since chords are shown by default. Showing is a no-op once
  // the tutorial has been dismissed.
  const chordsTrackVisible = state.tracks.find(
    (track) => track.id === "chords",
  )?.visible;
  const chordCount = Object.values(state.cells.chords ?? {}).filter(
    (text) => text.trim() !== "",
  ).length;
  useEffect(() => {
    if (!ready || !canEditOnThisDevice || !chordsTrackVisible || chordCount < 2)
      return;
    showTutorial({
      tutorialId: "chord-drag",
      title: "Podés mover los acordes",
      description: (
        <>
          Arrastrá un acorde para moverlo.
          <ChordDragTutorialExample />
        </>
      ),
    });
  }, [
    ready,
    canEditOnThisDevice,
    chordsTrackVisible,
    chordCount,
    showTutorial,
  ]);

  useEffect(() => {
    if (autosaveStatus === "saved")
      trackEvent("song_saved", { song_id: songDbId });
  }, [autosaveStatus, songDbId]);

  // Edits to a pending new song keep its local copy current (same creation id, renewed expiry),
  // so resuming saves the latest content. Also while signed in after a failed resume: autosave
  // stays off for it, so this copy is what the retry saves.
  useEffect(() => {
    if (!isPendingNewSong) return;
    saveDraft(undefined, content, pendingCreationId);
  }, [isPendingNewSong, pendingCreationId, content]);

  // An existing song's save intent survives the magic-link reload when the link returns to its
  // page. Mark it complete only after autosave has actually persisted the restored draft, so a
  // failed save remains available for recovery. New songs are confirmed by PendingSongResumer.
  useEffect(() => {
    if (!songSlug || !authenticated || autosaveStatus !== "saved") return;
    const pendingAction = readPendingAuthAction();
    if (
      pendingAction?.type === "save-song" &&
      pendingAction.songSlug === songSlug
    ) {
      clearDraft();
      clearPendingAuthAction();
      showToast(SONG_SAVED_TOAST);
    }
  }, [authenticated, autosaveStatus, songSlug, showToast]);

  // If this mount is the landing page of a hard-navigation fork redirect (see performFork below),
  // confirm it here — the toast queue that triggered the fork didn't survive that navigation, so
  // the confirmation has to come from the page the user actually lands on instead.
  useEffect(() => {
    if (!songSlug) return;
    if (consumeJustForked(songSlug)) {
      showToast({
        variant: "success",
        title: "Canción versionada",
        description:
          "Creamos una copia lista para editar, sin afectar la original.",
      });
    }
  }, [songSlug, showToast]);

  const performFork = async (songId: string) => {
    setForking(true);
    try {
      const forked = await forkSong(songId);
      queryClient.invalidateQueries({ queryKey: songQueryKeys.mineAll });
      saveJustForked(forked.slug);
      // A hard navigation (rather than the SPA router) so the fork's editor/autosave state starts
      // completely fresh, instead of reusing this mounted App instance's in-progress state.
      window.location.assign(songEditPath(forked.slug));
    } catch (error) {
      console.error("No se pudo versionar la canción.", error);
      setForking(false);
    }
  };

  // The fork intent survives the magic-link reload the same way "save-song" does (see below):
  // once signed in, resume forking the song that was being viewed when auth was requested.
  useEffect(() => {
    if (!authenticated || !songDbId) return;
    const pendingAction = readPendingAuthAction();
    if (
      pendingAction?.type === "fork-song" &&
      pendingAction.songId === songDbId
    ) {
      clearPendingAuthAction();
      void performFork(songDbId);
    }
    // `performFork` is recreated every render but only reads stable refs/props; only
    // `authenticated`/`songDbId` should retrigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticated, songDbId]);

  const handleTogglePublicClick = async () => {
    if (!songDbId) return;
    setTogglingPublic(true);
    try {
      const updated = await setSongPublic(songDbId, !songIsPublic);
      setSongIsPublic(updated.isPublic);
      queryClient.invalidateQueries({ queryKey: songQueryKeys.public() });
      await revalidateSongPages({ songId: songDbId, visibilityChanged: true });
      // Going private can drop this song out of other users' favorites (RLS hides it from the
      // join in listFavorites), so refresh whichever favorites lists are cached too.
      queryClient.invalidateQueries({ queryKey: songQueryKeys.favoritesAll });
      showToast({
        variant: "success",
        title: updated.isPublic
          ? "Canción publicada"
          : "Canción marcada como privada",
        description: updated.isPublic
          ? "Ya podés compartir el enlace."
          : "Ya no aparece en el cancionero público.",
      });
    } catch (error) {
      console.error("No se pudo cambiar la visibilidad de la canción.", error);
      showToast({
        variant: "error",
        title: "No se pudo cambiar la visibilidad",
        description: "Intentá de nuevo en unos segundos.",
      });
    } finally {
      setTogglingPublic(false);
    }
  };

  // The song's Partitura link is a line of its lyrics (see `partituraUrlOf`): saving replaces
  // that line, adds one at the end, or drops it.
  const partituraLines = state.lyricsText.split("\n");
  const partituraLineIndex = partituraLines.findIndex((line) => partituraUrlOf(line) !== null);
  const songPartituraUrl = partituraLineIndex === -1 ? null : partituraUrlOf(partituraLines[partituraLineIndex]!);
  const partituraLabel = songPartituraUrl ? "Editar link de Partitura" : "Agregar link de Partitura";
  const handleSavePartituraUrl = (url: string | null) => {
    const lines = [...partituraLines];
    if (partituraLineIndex !== -1) {
      if (url) lines[partituraLineIndex] = url;
      else lines.splice(partituraLineIndex, 1);
    } else if (url) {
      if (state.lyricsText === "") lines.length = 0;
      lines.push(url);
    }
    actions.reconcileLyricsText(lines.join("\n"));
  };

  // An admin's reharmonization goes to the database only in edit mode. Anywhere else (reading
  // mode, and always on mobile, which has no edit mode) it stays in this browser's localStorage.
  const reharmonizationIsLocal = !canEditOnThisDevice;
  // The first local change forks the song: from then on every change to it is kept in this browser.
  const startLocalFork = () => {
    if (localSongKey === undefined) setLocalSongKey(songKey);
    if (songDbId) setLocalForkSongId(songDbId);
  };
  const handleSetCellText = (trackId: TrackId, slotId: string, text: string) => {
    actions.setCellText(trackId, slotId, text);
    // Outside edit mode the only chord writes come from the reharmonization popup.
    if (reharmonizationIsLocal && trackId === "chords" && songDbId) startLocalFork();
  };

  const handleChangeSongKey = (next: string | null) => {
    if (reharmonizationIsLocal) {
      setLocalSongKey(next);
      if (songDbId) setLocalForkSongId(songDbId);
      return;
    }
    const previous = songKey;
    setSongKeyState(next);
    // A song that isn't saved yet has no row to write to; the choice lasts for this session.
    if (!songDbId) return;
    saveSongKey(songDbId, next)
      .then((updated) => setSongKeyState(updated.songKey ?? null))
      .catch((error: unknown) => {
        console.error("No se pudo guardar la tonalidad.", error);
        setSongKeyState(previous);
        showToast({
          variant: "error",
          title: "No se pudo guardar la tonalidad",
          description: "Volvé a intentarlo.",
        });
      });
  };

  const handleChangeSongCategory = (next: string) => {
    const previous = songCategory;
    setSongCategoryState(next);
    // A song that isn't saved yet has no row to write to (it is filed as Folklore when created).
    if (!songDbId) return;
    saveSongCategory(songDbId, next)
      .then((updated) => {
        setSongCategoryState(updated.category ?? null);
        // The library groups songs by category, so every cached list is now out of date.
        queryClient.invalidateQueries({ queryKey: songQueryKeys.mineAll });
        queryClient.invalidateQueries({ queryKey: songQueryKeys.public() });
        queryClient.invalidateQueries({ queryKey: songQueryKeys.favoritesAll });
        if (songSlug) queryClient.invalidateQueries({ queryKey: songQueryKeys.bySlug(songSlug) });
      })
      .catch((error: unknown) => {
        console.error("No se pudo guardar la categoría.", error);
        setSongCategoryState(previous);
        showToast({
          variant: "error",
          title: "No se pudo guardar la categoría",
          description: "Volvé a intentarlo.",
        });
      });
  };

  const handleSaveYoutubeUrl = async (url: string | null) => {
    // No row to write to yet (a brand-new, still-unsaved song): hold the value locally and let
    // the effect below persist it once autosave creates the row.
    if (!songDbId) {
      setSongYoutubeUrlState(url);
      setPendingYoutubeUrl(url);
      return;
    }
    const updated = await saveSongYoutubeUrl(songDbId, url);
    setSongYoutubeUrlState(updated.youtubeUrl);
    showToast({
      variant: "success",
      title: updated.youtubeUrl ? "Link agregado" : "Link quitado",
      description: updated.youtubeUrl
        ? "El video se muestra debajo de la letra."
        : "Ya no se muestra ningún video debajo de la letra.",
    });
  };

  // Flushes a YouTube link entered before this song had a database id (see handleSaveYoutubeUrl)
  // as soon as autosave creates that row.
  useEffect(() => {
    if (!songDbId || pendingYoutubeUrl === undefined) return;
    const url = pendingYoutubeUrl;
    setPendingYoutubeUrl(undefined);
    saveSongYoutubeUrl(songDbId, url)
      .then((updated) => setSongYoutubeUrlState(updated.youtubeUrl))
      .catch((error: unknown) => {
        console.error("No se pudo guardar el link de YouTube.", error);
        showToast({
          variant: "error",
          title: "No se pudo guardar el link de YouTube",
          description: "Volvé a intentarlo desde el botón de YouTube.",
        });
      });
  }, [songDbId, pendingYoutubeUrl, showToast]);

  const handleForkClick = () => {
    if (!songDbId) return;
    if (!authenticated) {
      requireAuthentication({ type: "fork-song", songId: songDbId });
      return;
    }
    void performFork(songDbId);
  };

  const handleExportPdf = () => {
    trackEvent("export_pdf", { song_id: songDbId });
    const previousDocumentTitle = document.title;
    document.title = pdfDocumentTitle(state.title, state.author);
    try {
      window.print();
    } finally {
      document.title = previousDocumentTitle;
    }
  };

  const handleConfirmDelete = async () => {
    if (!songDbId) return;
    await deleteSong(songDbId);
    queryClient.invalidateQueries({ queryKey: songQueryKeys.mineAll });
    if (songSlug)
      queryClient.removeQueries({ queryKey: songQueryKeys.bySlug(songSlug) });
    setDeleteDialogOpen(false);
    showToast({
      variant: "success",
      title: "Canción eliminada",
      description: "Borramos la canción de tu cancionero.",
    });
    onDeleted?.();
  };

  const handleSaveClick = () => {
    if (!authenticated) {
      // The modal's overlay blocks further editing while it's open, so `content` here is what
      // the user will still be looking at when they follow the magic-link email — stash it so
      // it can be restored after the reload that link triggers.
      const draft = saveDraft(songSlug, content, pendingCreationId);
      setPendingCreationId(draft.creationId);
      requireAuthentication({ type: "save-song", songSlug: songSlug ?? null });
      return;
    }
    // Signed in with a pending new song: its post-login save failed, so retry it the same way.
    if (isPendingNewSong) {
      void resumePendingSong();
      return;
    }
    // Always forces an immediate save rather than waiting on the debounce — this is also the
    // only way a brand-new song's required-manual first save ever reaches the network.
    retrySave();
  };

  // Reharmonization (admins only) and the chords track are mutually exclusive tools: turning one
  // on turns the other off. Both show the chords already written.
  const hasMelodyNotes = Object.values(state.cells.vocalNotes ?? {}).some(
    (text) => parseMelodyNote(text) !== null,
  );
  const reharmonizationActive = isAdmin && reharmonizationOn && hasMelodyNotes;
  const handleReharmonizationToggle = () => setReharmonizationOn(!reharmonizationOn);
  // While reharmonization is on, the chords tool is off (its button unpressed, its cells not
  // editable) but the chords already written stay visible: see `viewTracks`.
  const chordToolOff = (track: TrackDef) => track.id === "chords" && reharmonizationActive;
  const viewTracks = reharmonizationActive
    ? state.tracks.map((track) => (track.id === "chords" ? { ...track, visible: true } : track))
    : state.tracks;
  const reharmonizationButton = isAdmin ? (
    <ReharmonizationToggleButton
      pressed={reharmonizationActive}
      disabled={!hasMelodyNotes}
      onToggle={handleReharmonizationToggle}
    />
  ) : null;

  const handleTrackToggle = (track: TrackDef) => {
    if (chordToolOff(track)) {
      // Turning the chords tool on turns reharmonization off; the chords stay shown.
      setReharmonizationOn(false);
      showChords();
      return;
    }
    const nextVisible = !track.visible;
    actions.setTrackVisibility(track.id, nextVisible);
    if (track.id === "chordNotes" && nextVisible) {
      showTutorial({
        tutorialId: "chord-notes-shared",
        title: "Notas compartidas",
        description:
          "Las notas en negrita significan que también existen en el acorde anterior.",
        icon: <NoteStackIcon boldNotes={["sol"]} />,
      });
    }
  };

  const showMelodyJoinTutorial = () => {
    showTutorial({
      tutorialId: "melody-notes-join-syllables",
      title: "Una nota para dos sílabas",
      description: (
        <>
          Podés hacer click entre dos o más sílabas para unirlas y asignarles
          una sola nota.
          <MelodyTutorialExample joined />
        </>
      ),
    });
  };

  const handleUnderlineToggle = () => {
    const next = !state.showUnderline;
    saveMelodyTogglePreference(next);
    setMelodyVisibility(next);
    if (next && canEditOnThisDevice) {
      showTutorial({
        tutorialId: "melody-notes-write",
        title: "Notas de la melodía",
        description: (
          <>
            Podés hacer click debajo de una sílaba para escribir las notas de la
            melodía.
            <MelodyTutorialExample animateNotes />
          </>
        ),
      });
      showMelodyJoinTutorial();
    }
  };

  const notFound = loadError !== null && loadError.songSlug === songSlug;

  const saveTooltip = saving
    ? "Guardando…"
    : !pendingChanges
      ? "No hay cambios que guardar"
      : !authenticated
        ? "Iniciá sesión para guardar"
        : autosaveStatus === "error"
          ? "No se pudo guardar. Tocá para reintentar."
          : "Guardar canción";

  return (
    <main className={showStanzaTools ? "app app--stanza-tools" : "app"}>
      <LibraryReturnLink className="app-mark">
        <SilbadorIcon />
      </LibraryReturnLink>

      <IconButtonTooltip
        className="app-close-tooltip"
        tooltip="Volver al índice"
      >
        <LibraryReturnLink className="app-close">
          <XIcon size={26} />
        </LibraryReturnLink>
      </IconButtonTooltip>

      {notFound ? (
        <SongNotFound />
      ) : (
        <>
          <div className="title-block">
            {!contentLoaded ? (
              <TitleSkeleton />
            ) : (
              <>
                <div className="title-row">
                  {forkSourceSlug && (
                    <IconButtonTooltip
                      className="fork-source-tooltip"
                      // This link sits at the content's left edge, away from the right-hand toolbars.
                      side="right"
                      tooltip="Ver la canción de la que se derivó esta versión"
                    >
                      <a
                        className="fork-source-link"
                        href={`/cancion/${forkSourceSlug}`}
                        aria-label="Ver la canción de origen"
                      >
                        <ForkIcon />
                      </a>
                    </IconButtonTooltip>
                  )}
                  {isMobile ? (
                    <h1 className="title-input song-heading-text">
                      {state.title || "Título"}
                    </h1>
                  ) : (
                    <input
                      type="text"
                      className="title-input"
                      placeholder="Título"
                      maxLength={120} // Matches songs_title_length_limit (migration 0014).
                      value={state.title}
                      onChange={(event) => actions.setTitle(event.target.value)}
                      readOnly={!canEditOnThisDevice}
                      aria-label="Título"
                    />
                  )}
                </div>
                {(state.title.trim() !== "" || state.author.trim() !== "") && (
                  isMobile ? (
                    <p className="author-input song-heading-text">
                      {state.author || "Autor o intérprete"}
                    </p>
                  ) : (
                    <input
                      type="text"
                      className="author-input"
                      placeholder="Autor o intérprete"
                      maxLength={120} // Matches songs_author_length_limit (migration 0014).
                      value={state.author}
                      onChange={(event) => actions.setAuthor(event.target.value)}
                      readOnly={!canEditOnThisDevice}
                      aria-label="Autor o intérprete"
                    />
                  )
                )}
              </>
            )}
            <TransposeWidget
              chordCells={displayedCells.chords}
              noteCells={displayedCells.vocalNotes}
              onTransposeCell={(slotId, text) =>
                actions.setCellText("chords", slotId, text)
              }
              onTransposeNoteCell={(slotId, text) =>
                actions.setCellText("vocalNotes", slotId, text)
              }
              chordLines={chordLinesOf(displayed.song)}
              onTransposeChordLines={actions.setChordLineTexts}
              readerOffset={readerMode ? readerTransposeOffset : undefined}
              onReaderOffsetChange={
                readerMode ? handleReaderTranspose : undefined
              }
            />
          </div>

          {(autosaveStatus === "saving" ||
            autosaveStatus === "saved" ||
            autosaveStatus === "error") && (
            <p className={`autosave-status autosave-status--${autosaveStatus}`}>
              {AUTOSAVE_STATUS_LABEL[autosaveStatus]}
            </p>
          )}
          <p className="print-site-url">elsilbador.com.ar</p>

          <div className="workspace">
            {isMobile && (
              <aside
                ref={mobileSidebarMenuRef}
                className="mobile-sidebar-menu"
                aria-label="Herramientas"
              >
                <IconButtonTooltip tooltip="Herramientas">
                  <button
                    type="button"
                    className="mobile-sidebar-menu__trigger"
                    aria-expanded={mobileSidebarOpen}
                    aria-controls="mobile-sidebar-menu-controls"
                    aria-label={
                      mobileSidebarOpen
                        ? "Cerrar herramientas"
                        : "Abrir herramientas"
                    }
                    onClick={() => setMobileSidebarOpen((open) => !open)}
                  >
                    <MenuIcon />
                  </button>
                </IconButtonTooltip>
                {mobileSidebarOpen && (
                  <div
                    id="mobile-sidebar-menu-controls"
                    className="mobile-sidebar-menu__controls"
                  >
                    <ChordDiagramsToggleButton pressed={chordDiagramsToggle.pressed} onToggle={chordDiagramsToggle.toggle} />
                    {tabsToggle.available && (
                      <TabsToggleButton pressed={tabsToggle.pressed} onToggle={tabsToggle.toggle} />
                    )}
                    {state.tracks
                      .filter((track) => track.id !== "vocalNotes")
                      .map((track) => (
                        <TrackToggleButton
                          key={track.id}
                          track={track}
                          cells={state.cells}
                          pressed={chordToolOff(track) ? false : track.visible}
                          onToggle={() => handleTrackToggle(track)}
                        />
                      ))}
                    <UnderlineToggleButton
                      pressed={state.showUnderline}
                      disabled={state.lyricsText.trim() === ""}
                      onToggle={handleUnderlineToggle}
                    />
                    {reharmonizationButton}
                    <IconButtonTooltip
                      tooltip={
                        state.lyricsText.trim() === ""
                          ? "No hay letra que exportar"
                          : "Exportar a PDF"
                      }
                    >
                      <button
                        type="button"
                        className="action-toolbar__button"
                        aria-label="Exportar a PDF"
                        disabled={state.lyricsText.trim() === ""}
                        onClick={() => {
                          setMobileSidebarOpen(false);
                          handleExportPdf();
                        }}
                      >
                        <DownloadIcon />
                      </button>
                    </IconButtonTooltip>
                  </div>
                )}
              </aside>
            )}

            <aside className="track-toolbar" aria-label="Visibilidad de pistas">
              <ChordDiagramsToggleButton pressed={chordDiagramsToggle.pressed} onToggle={chordDiagramsToggle.toggle} />
              {tabsToggle.available && (
                <TabsToggleButton pressed={tabsToggle.pressed} onToggle={tabsToggle.toggle} />
              )}
              {state.tracks
                .filter((track) => track.id !== "vocalNotes")
                .map((track) => (
                  <TrackToggleButton
                    key={track.id}
                    track={track}
                    cells={state.cells}
                    pressed={chordToolOff(track) ? false : track.visible}
                    onToggle={() => handleTrackToggle(track)}
                  />
                ))}
              <UnderlineToggleButton
                pressed={state.showUnderline}
                disabled={state.lyricsText.trim() === ""}
                onToggle={handleUnderlineToggle}
              />
              {reharmonizationButton}
              {ready && canEditOnThisDevice && (!songSlug || (songDbId && ownerId === session?.user.id)) && (
                <IconButtonTooltip tooltip="Importar MusicXML">
                  <button
                    type="button"
                    className="track-toolbar__toggle"
                    aria-label="Importar MusicXML"
                    onClick={() => authenticated ? setMusicXmlOpen(true) : requireAuthentication()}
                  >
                    <FileMusic size={20} />
                  </button>
                </IconButtonTooltip>
              )}
              {musicXmlOpen && canEditOnThisDevice && authenticated && (
                <MusicXmlDialog
                  onClose={() => setMusicXmlOpen(false)}
                  source={songDbId && songSlug ? { id: songDbId, content } : undefined}
                />
              )}
              {!readOnly && (isAdmin || (songDbId && isAuthoring)) && !isMobile && (
                <IconButtonTooltip
                  tooltip={
                    songYoutubeUrl
                      ? "Editar link de YouTube"
                      : "Agregar link de YouTube"
                  }
                >
                  <button
                    type="button"
                    className="track-toolbar__toggle"
                    aria-pressed={songYoutubeUrl !== null}
                    aria-label={
                      songYoutubeUrl
                        ? "Editar link de YouTube"
                        : "Agregar link de YouTube"
                    }
                    onClick={() => setYoutubeDialogOpen(true)}
                  >
                    <YoutubeIcon />
                  </button>
                </IconButtonTooltip>
              )}
              {!readOnly && isAdmin && !isMobile && (
                <IconButtonTooltip tooltip={partituraLabel}>
                  <button
                    type="button"
                    className="track-toolbar__toggle"
                    aria-pressed={songPartituraUrl !== null}
                    aria-label={partituraLabel}
                    onClick={() => setPartituraDialogOpen(true)}
                  >
                    <LinkIcon size={20} />
                  </button>
                </IconButtonTooltip>
              )}
            </aside>

            {showStanzaTools && (
              <StanzaToolbar
                syllables={showSyllableCounts}
                rhymes={showRhymes}
                onToggleSyllables={toggleSyllableCounts}
                onToggleRhymes={toggleRhymes}
                stanzas={stanzaInfos}
                sourceIndex={sourceStanzaIndex}
                canCopyChords={stanzaHasTrack(stanzas[sourceStanzaIndex] ?? [], state, "chords")}
                canCopyMelody={stanzaHasTrack(stanzas[sourceStanzaIndex] ?? [], state, "vocalNotes")}
                canEdit={canEditOnThisDevice}
                onCopy={copyStanzaTrack}
              />
            )}

            {!contentLoaded ? (
              <SongViewSkeleton />
            ) : (
              <ReaderChordPositionsContext.Provider value={rememberedChordPositions}>
              <SongView
                song={displayed.song}
                onCaretLineChange={setCaretLineId}
                verseAnnotations={verseAnnotations}
                lyricsText={state.lyricsText}
                bisGroups={state.bisGroups}
                merges={state.merges}
                tracks={viewTracks}
                cells={displayedCells}
                chordVariants={state.chordVariants}
                pitchDirections={state.pitchDirections}
                showUnderline={state.showUnderline}
                helpShowsReharmonization={isAdmin}
                youtubeUrl={songYoutubeUrl}
                footer={
                  <>
                    <SongPerformers
                      performers={performers}
                      viewerIsAdmin={isAdmin}
                      viewerOwnsSong={isAuthoring}
                      onChange={setPerformers}
                    />
                    {songDbId && (
                      <SongCategorySelect
                        category={songCategory}
                        viewerIsAdmin={isAdmin}
                        onChange={handleChangeSongCategory}
                      />
                    )}
                  </>
                }
                placeholder={SONG_PLACEHOLDER}
                // The chords tool and reharmonization are exclusive: no typing chords while the
                // popup is how they are written.
                canEdit={canEditOnThisDevice && !reharmonizationActive}
                reharmonization={reharmonizationActive}
                canMoveChords={canEditOnThisDevice && reharmonizationActive}
                songKey={reharmonizationIsLocal && localSongKey !== undefined ? localSongKey : songKey}
                onChangeSongKey={isAdmin ? handleChangeSongKey : undefined}
                autoFocus
                onSetCellText={handleSetCellText}
                onSetChordVariant={actions.setChordVariant}
                onToggleMerge={actions.toggleSyllableMerge}
                onMoveCellText={actions.moveCellText}
                onDragPitchDirection={actions.dragPitchDirection}
                onReconcileLyricsText={actions.reconcileLyricsText}
                onToggleBis={actions.toggleBis}
                onPasteText={actions.pasteText}
                tabs={state.tabs}
                showTabs={tabsToggle.showTabBlocks}
                showChordDiagrams={chordDiagramsToggle.pressed}
                onInsertTabBlock={tabsToggle.showForEditing}
                onSetTabBlock={actions.setTabBlock}
                onSetTabSpacing={actions.setTabSpacing}
                onRemoveTabBlock={actions.removeTabBlock}
              />
              </ReaderChordPositionsContext.Provider>
            )}

            <aside className="action-toolbar" aria-label="Acciones">
              {!readOnly && songDbId && (isAdmin || isAuthoring) && !isMobile && (
                <IconButtonTooltip
                  tooltip={
                    togglingPublic
                      ? "Actualizando…"
                      : songIsPublic
                        ? "Pública — tocá para hacerla privada"
                        : "Privada — tocá para hacerla pública"
                  }
                >
                  <button
                    type="button"
                    className={
                      songIsPublic
                        ? "action-toolbar__button action-toolbar__button--inactive"
                        : "action-toolbar__button"
                    }
                    aria-label={
                      songIsPublic ? "Hacer privada" : "Hacer pública"
                    }
                    aria-pressed={!songIsPublic}
                    disabled={togglingPublic}
                    onClick={handleTogglePublicClick}
                  >
                    {togglingPublic ? (
                      <SpinnerIcon />
                    ) : songIsPublic ? (
                      <PrivacyUnlockedIcon />
                    ) : (
                      <PrivacyLockedIcon />
                    )}
                  </button>
                </IconButtonTooltip>
              )}
              {songDbId && !isOwnSong && !isMobile && (
                <IconButtonTooltip
                  className="action-toolbar__fork-tooltip"
                  tooltip={forking ? "Versionando…" : "Versionar canción"}
                >
                  <button
                    type="button"
                    className="action-toolbar__button action-toolbar__button--fork"
                    aria-label="Versionar canción"
                    disabled={forking}
                    onClick={handleForkClick}
                  >
                    {forking ? <SpinnerIcon /> : <ForkIcon />}
                  </button>
                </IconButtonTooltip>
              )}
              {isAuthoring && !isMobile && (
                <IconButtonTooltip tooltip={saveTooltip}>
                  <button
                    type="button"
                    className={
                      autosaveStatus === "error"
                        ? "action-toolbar__button action-toolbar__button--error"
                        : "action-toolbar__button"
                    }
                    aria-label="Guardar canción"
                    disabled={saving || !pendingChanges}
                    onClick={handleSaveClick}
                  >
                    {saving ? <SpinnerIcon /> : <SaveIcon />}
                  </button>
                </IconButtonTooltip>
              )}
              {readOnly && songSlug && isOwnSong && !isMobile && (
                <IconButtonTooltip tooltip="Editar canción">
                  <Link
                    className="action-toolbar__button"
                    aria-label="Editar canción"
                    href={songEditPath(songSlug)}
                  >
                    <EditIcon />
                  </Link>
                </IconButtonTooltip>
              )}
              {!isMobile && (
                <IconButtonTooltip
                  tooltip={
                    state.lyricsText.trim() === ""
                      ? "No hay letra que exportar"
                      : "Exportar a PDF"
                  }
                >
                  <button
                    type="button"
                    className="action-toolbar__button"
                    aria-label="Exportar a PDF"
                    disabled={state.lyricsText.trim() === ""}
                    onClick={handleExportPdf}
                  >
                    <DownloadIcon />
                  </button>
                </IconButtonTooltip>
              )}
              {isAuthoring && !isMobile && (
                <IconButtonTooltip
                  tooltip={
                    songDbId
                      ? "Eliminar canción"
                      : "No hay canción guardada para eliminar"
                  }
                >
                  <button
                    type="button"
                    className="action-toolbar__button"
                    aria-label="Eliminar canción"
                    disabled={!songDbId}
                    onClick={() => setDeleteDialogOpen(true)}
                  >
                    <TrashIcon size={24} strokeWidth={2} />
                  </button>
                </IconButtonTooltip>
              )}
            </aside>
          </div>

          <ConfirmDialog
            open={deleteDialogOpen}
            title="Eliminar canción"
            description="Esta acción no se puede deshacer. ¿Querés eliminar esta canción?"
            confirmLabel="Eliminar"
            onConfirm={handleConfirmDelete}
            onCancel={() => setDeleteDialogOpen(false)}
          />

          {(isAdmin || (songDbId && isAuthoring)) && !isMobile && (
            <YoutubeLinkDialog
              open={youtubeDialogOpen}
              currentUrl={songYoutubeUrl}
              onOpenChange={setYoutubeDialogOpen}
              onSave={handleSaveYoutubeUrl}
            />
          )}
          {isAdmin && !isMobile && (
            <PartituraLinkDialog
              key={songPartituraUrl ?? ""}
              open={partituraDialogOpen}
              currentUrl={songPartituraUrl}
              onOpenChange={setPartituraDialogOpen}
              onSave={handleSavePartituraUrl}
            />
          )}
        </>
      )}
    </main>
  );
}

export default App;
