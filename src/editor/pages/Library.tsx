import {
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  useIsRestoring,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { rememberLibraryNavigation } from "../libraryNavigation";
import { trackEvent } from "../analytics";
import { useAuthRequired } from "../authRequiredContext";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DesktopOnlyDialog } from "../components/DesktopOnlyDialog";
import { EditorFeatureShowcase } from "../components/EditorFeatureShowcase";
import { IconButtonTooltip } from "../components/IconButtonTooltip";
import { InstagramLink } from "../components/InstagramLink";
import {
  EditIcon,
  ExternalLinkIcon,
  LogInIcon,
  LogOutIcon,
  NeutralIllustrationIcon,
  PlusIcon,
  PrivacyIcon,
  RemoveIcon,
  SearchIcon,
  SilbadorIcon,
  SpinnerIcon,
  StarIcon,
  TrashIcon,
} from "../components/icons";
import { signOut } from "../../data/auth";
import {
  deleteSong,
  listFavorites,
  listMySongs,
  listPublicSongs,
  toggleFavorite,
} from "../../data/songs";
import { songQueryKeys } from "../../data/queryKeys";
import {
  clearPendingAuthAction,
  readPendingAuthAction,
} from "../pendingAuthActionStorage";
import { useToast } from "../toastContext";
import {
  groupByCategory,
  toLibrarySong,
  toPublicLibrarySong,
  type LibrarySong,
} from "./librarySongs";
import {
  getHighlightParts,
  getMatchingPerformers,
  searchSongs,
} from "./librarySearch";
import { useIsMobile } from "../useIsMobile";
import { useIncrementalList } from "./useIncrementalList";
import { songEditPath, songPath } from "../songPaths";
import {
  readLibrarySkeletonCounts,
  saveLibrarySkeletonCount,
} from "./librarySkeletonStorage";
import "./Library.css";

/** Shows `text` with every word of the active search query marked. */
function HighlightedText({ text, query }: { text: string; query: string }) {
  return getHighlightParts(text, query).map((part, index) =>
    part.matches ? (
      <mark className="library-row__match" key={index}>
        {part.text}
      </mark>
    ) : (
      part.text
    ),
  );
}

interface SongRowProps {
  song: LibrarySong;
  query: string;
  favorited: boolean;
  favoritePending: boolean;
  fadeIn: boolean;
  showFavorite: boolean;
  showEdit: boolean;
  showDelete: boolean;
  showPrivacy: boolean;
  onOpen: () => void;
  onToggleFavorite: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

function SongRow({
  song,
  query,
  favorited,
  favoritePending,
  fadeIn,
  showFavorite,
  showEdit,
  showDelete,
  showPrivacy,
  onOpen,
  onToggleFavorite,
  onEdit,
  onDelete,
}: SongRowProps) {
  // Only a song found by its performers names them, so the row shows why it matched.
  const matchingPerformers = getMatchingPerformers(song, query);

  return (
    <li className={fadeIn ? "library-row library-row--fade-in" : "library-row"}>
      <Link
        href={songPath(song.slug)}
        className="library-row__open"
        onClick={onOpen}
        onNavigate={() => rememberLibraryNavigation(songPath(song.slug))}
      >
        <span className="library-row__title">
          <span className="library-row__title-text">
            <HighlightedText text={song.title} query={query} />
          </span>
          {showPrivacy && !song.isPublic && (
            <IconButtonTooltip
              tooltip="Privada"
              className="library-row__privacy-tooltip"
              side="bottom"
            >
              <span className="library-row__privacy" aria-label="Privada">
                <PrivacyIcon size={15} strokeWidth={1.8} aria-hidden="true" />
              </span>
            </IconButtonTooltip>
          )}
        </span>
        <span className="library-row__leader" aria-hidden="true" />
        <span
          className={
            song.author
              ? "library-row__author"
              : "library-row__author library-row__author--empty"
          }
        >
          <HighlightedText text={song.author ?? "sin autor"} query={query} />
        </span>
        {matchingPerformers.length > 0 && (
          <span className="library-row__performers">
            Interpretada por:{" "}
            {matchingPerformers.map((performer, index) => (
              <Fragment key={performer}>
                {index > 0 && ", "}
                <HighlightedText text={performer} query={query} />
              </Fragment>
            ))}
          </span>
        )}
      </Link>
      {(showFavorite || showEdit || showDelete) && (
        <div className="library-row__actions">
          {showEdit && (
            <IconButtonTooltip tooltip="Editar canción">
              <button
                type="button"
                className="library-row__edit"
                aria-label="Editar canción"
                onClick={onEdit}
              >
                <EditIcon size={18} strokeWidth={1.6} />
              </button>
            </IconButtonTooltip>
          )}
          {showDelete && (
            <IconButtonTooltip tooltip="Eliminar canción">
              <button
                type="button"
                className="library-row__delete"
                aria-label="Eliminar canción"
                onClick={onDelete}
              >
                <TrashIcon size={18} strokeWidth={1.6} />
              </button>
            </IconButtonTooltip>
          )}
          {showFavorite && (
            <IconButtonTooltip
              tooltip={
                favoritePending
                  ? "Actualizando favorita"
                  : favorited
                    ? "Quitar de favoritas"
                    : "Agregar a favoritas"
              }
            >
              <button
                type="button"
                className="library-row__star"
                aria-pressed={favorited}
                aria-label={
                  favoritePending
                    ? "Actualizando favorita"
                    : favorited
                      ? "Quitar de favoritas"
                      : "Agregar a favoritas"
                }
                onClick={onToggleFavorite}
                disabled={favoritePending}
              >
                {favoritePending ? (
                  <SpinnerIcon />
                ) : (
                  <StarIcon filled={favorited} />
                )}
              </button>
            </IconButtonTooltip>
          )}
        </div>
      )}
    </li>
  );
}

function LibraryRowSkeleton() {
  const rowRef = useRef<HTMLLIElement>(null);

  // Randomize once after hydration so server and client initially render the same widths.
  useEffect(() => {
    const style = rowRef.current?.style;
    style?.setProperty(
      "--skeleton-title-width",
      `${35 + Math.random() * (200 / 3 - 35)}%`,
    );
    style?.setProperty(
      "--skeleton-author-width",
      `${20 + Math.random() * 40}%`,
    );
  }, []);

  return (
    <li className="library-row library-row--skeleton" ref={rowRef}>
      <div className="library-row__open">
        <span aria-hidden="true" className="skeleton library-row__title" />
        <span className="library-row__leader" aria-hidden="true" />
        <span aria-hidden="true" className="skeleton library-row__author" />
      </div>
    </li>
  );
}

interface LibrarySectionProps {
  title?: string;
  songs: LibrarySong[];
  query: string;
  emptyLabel: string;
  emptyIcon?: ReactNode;
  favoriteIds: Set<string>;
  favoritePendingSongId?: string;
  fadeInSongId?: string;
  showFavorite?: boolean;
  /** Which rows get the pencil (the user's own songs). */
  canEditSong?: (song: LibrarySong) => boolean;
  showDelete?: boolean;
  showPrivacy?: boolean;
  /** Turns the title into a toggle that shows/hides the list; the user's choice wins over the default. */
  collapsible?: boolean;
  /** Whether a collapsible section starts closed (until the user toggles it). */
  defaultCollapsed?: boolean;
  /** Each time this turns true the section folds (the user can still reopen it). */
  collapseWhen?: boolean;
  loading?: boolean;
  skeletonRows?: number;
  onOpenSong: (song: LibrarySong) => void;
  onToggleFavorite: (song: LibrarySong) => void;
  onEditSong?: (song: LibrarySong) => void;
  onDeleteSong?: (song: LibrarySong) => void;
}

function LibrarySection({
  title,
  songs,
  query,
  emptyLabel,
  emptyIcon = <SilbadorIcon />,
  favoriteIds,
  favoritePendingSongId,
  fadeInSongId,
  showFavorite = true,
  canEditSong,
  showDelete = false,
  showPrivacy = false,
  collapsible = false,
  defaultCollapsed = false,
  collapseWhen = false,
  loading = false,
  skeletonRows = 2,
  onOpenSong,
  onToggleFavorite,
  onEditSong,
  onDeleteSong,
}: LibrarySectionProps) {
  const { visible, hasMore, sentinelRef } = useIncrementalList(songs, query);
  // null = the user hasn't toggled yet, so the default (which may change with the viewport) rules.
  const [userExpanded, setUserExpanded] = useState<boolean | null>(null);
  const [prevCollapseWhen, setPrevCollapseWhen] = useState(collapseWhen);
  if (prevCollapseWhen !== collapseWhen) {
    setPrevCollapseWhen(collapseWhen);
    if (collapseWhen) setUserExpanded(false);
  }
  const expanded = !collapsible || (userExpanded ?? !defaultCollapsed);
  const bodyId = useId();

  return (
    <section className="library-section">
      {title && (
        <div className="library-section__head">
          <h2 className="library-section__title">
            {collapsible ? (
              <button
                type="button"
                className="library-section__toggle"
                aria-expanded={expanded}
                aria-controls={bodyId}
                onClick={() => setUserExpanded(!expanded)}
              >
                {title}
                <ChevronDown
                  size={14}
                  aria-hidden
                  className="library-section__chevron"
                />
              </button>
            ) : (
              title
            )}
          </h2>
        </div>
      )}
      <div id={bodyId} hidden={!expanded}>
      {loading ? (
        <ul className="library-list">
          {Array.from({ length: skeletonRows }, (_, index) => (
            <LibraryRowSkeleton key={index} />
          ))}
        </ul>
      ) : songs.length === 0 ? (
        <div className="library-section__empty">
          <span className="library-section__empty-mark" aria-hidden="true">
            {emptyIcon}
          </span>
          <p className="empty-state">{emptyLabel}</p>
        </div>
      ) : (
        <ul className="library-list">
          {visible.map((song) => (
            <SongRow
              key={song.id}
              song={song}
              query={query}
              favorited={favoriteIds.has(song.id)}
              favoritePending={favoritePendingSongId === song.id}
              fadeIn={fadeInSongId === song.id}
              showFavorite={showFavorite}
              showEdit={canEditSong?.(song) ?? false}
              showDelete={showDelete}
              showPrivacy={showPrivacy}
              onOpen={() => onOpenSong(song)}
              onToggleFavorite={() => onToggleFavorite(song)}
              onEdit={() => onEditSong?.(song)}
              onDelete={() => onDeleteSong?.(song)}
            />
          ))}
          {hasMore && (
            <li
              ref={sentinelRef}
              className="library-list__sentinel"
              aria-hidden="true"
            />
          )}
        </ul>
      )}
      </div>
    </section>
  );
}

interface LibraryProps {
  appVersion: string;
  /** Public songs fetched server-side (Next.js Server Component), so the very first render —
   *  including the one Next performs on the server to produce pre-rendered HTML for crawlers —
   *  already shows real content instead of a loading skeleton. */
  initialPublicSongs?: LibrarySong[];
  /** Opens one of the user's own songs in the editor (the row's pencil). */
  onEditSong?: (song: LibrarySong) => void;
  onNewSong?: () => void;
  /** What the search box starts with, e.g. the `q` of a shared link. */
  initialQuery?: string;
  /** Called on every keystroke in the search box, so the page can mirror the query elsewhere. */
  onQueryChange?: (query: string) => void;
}

export function Library({
  appVersion,
  initialPublicSongs,
  onEditSong,
  onNewSong,
  initialQuery = "",
  onQueryChange,
}: LibraryProps) {
  const { session, requireAuthentication } = useAuthRequired();
  const userId = session?.user.id;
  const authenticated = Boolean(session);
  const restoring = useIsRestoring();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  // Mobile is read-only by product rule: no editing or deleting from the index, even for the
  // user's own songs. Favoriting stays available on mobile and must not be gated here.
  const isMobile = useIsMobile();
  const [query, setQuery] = useState(initialQuery);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const updateQuery = (nextQuery: string) => {
    setQuery(nextQuery);
    onQueryChange?.(nextQuery);
  };
  // Session-only filter: never persisted, always starts off.
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [desktopOnlyNoticeOpen, setDesktopOnlyNoticeOpen] = useState(false);
  const [songPendingDelete, setSongPendingDelete] =
    useState<LibrarySong | null>(null);
  const [favoritePendingSongId, setFavoritePendingSongId] = useState<
    string | null
  >(null);

  const {
    data: myLibrarySongs = [],
    isLoading: myQueryLoading,
    isSuccess: myQuerySuccess,
  } = useQuery({
    queryKey: songQueryKeys.mine(userId ?? ""),
    queryFn: async () => (await listMySongs()).map(toLibrarySong),
    enabled: Boolean(userId),
  });
  // `undefined` session means the initial auth check hasn't resolved yet, so this section should
  // still read as loading rather than flashing an empty "no songs" state; `null` (confirmed
  // signed out) never fetches, so it isn't "loading" even though the query itself stays disabled.
  // While the persisted cache is restoring, queries are paused and report "not loading", so
  // `restoring` keeps the personal sections on their skeleton instead of a false empty state.
  const myLibraryLoading =
    session === undefined || restoring || (Boolean(userId) && myQueryLoading);

  const { data: publicLibrarySongs = [], isLoading: publicLibraryLoading } =
    useQuery({
      queryKey: songQueryKeys.public(),
      queryFn: async () => (await listPublicSongs()).map(toPublicLibrarySong),
      initialData: initialPublicSongs,
    });

  const { data: favoriteLibrarySongs = [] } = useQuery({
    queryKey: songQueryKeys.favorites(userId ?? ""),
    queryFn: async () => (await listFavorites()).map(toLibrarySong),
    enabled: Boolean(userId),
  });

  const skeletonCounts = useMemo(
    () => (userId ? readLibrarySkeletonCounts(userId) : undefined),
    [userId],
  );

  useEffect(() => {
    if (userId && myQuerySuccess) {
      saveLibrarySkeletonCount(
        userId,
        "mine",
        myLibrarySongs.filter((song) => !song.isPublic).length,
      );
    }
  }, [myLibrarySongs, myQuerySuccess, userId]);

  const deleteMutation = useMutation({
    mutationFn: deleteSong,
    onSuccess: (_data, songId) => {
      if (userId) {
        queryClient.setQueryData<LibrarySong[]>(
          songQueryKeys.mine(userId),
          (current) => (current ?? []).filter((song) => song.id !== songId),
        );
      }
      setSongPendingDelete(null);
      showToast({
        variant: "success",
        title: "Canción eliminada",
        description: "Borramos la canción de tu cancionero.",
      });
    },
  });

  const favoriteIds = useMemo(
    () => new Set(favoriteLibrarySongs.map((song) => song.id)),
    [favoriteLibrarySongs],
  );

  const toggleFavoriteMutation = useMutation({
    mutationFn: (song: LibrarySong) => toggleFavorite(song.id),
    onMutate: (song) => {
      setFavoritePendingSongId(song.id);
    },
    onSuccess: (_data, song) => {
      if (!userId) return;
      queryClient.setQueryData<LibrarySong[]>(
        songQueryKeys.favorites(userId),
        (current) => {
          const list = current ?? [];
          const alreadyFavorited = list.some(
            (existing) => existing.id === song.id,
          );
          return alreadyFavorited
            ? list.filter((existing) => existing.id !== song.id)
            : [...list, song];
        },
      );
    },
    onSettled: (_data, _error, song) => {
      setFavoritePendingSongId((current) =>
        current === song.id ? null : current,
      );
    },
  });

  useEffect(() => {
    if (!authenticated) return;
    const pendingAction = readPendingAuthAction();
    if (pendingAction?.type !== "toggle-favorite") return;

    const song = [...myLibrarySongs, ...publicLibrarySongs].find(
      (candidate) => candidate.id === pendingAction.songId,
    );
    if (!song) return;

    // This update mirrors an external auth/session transition. Queue it so React can finish
    // synchronizing that transition before rendering the resulting favorite state.
    queueMicrotask(() => {
      toggleFavoriteMutation.mutate(song);
      clearPendingAuthAction();
      showToast({
        variant: "success",
        title: "Sesión iniciada",
        description: "Actualizamos tus favoritas.",
      });
    });
  }, [
    authenticated,
    myLibrarySongs,
    publicLibrarySongs,
    toggleFavoriteMutation,
    showToast,
  ]);

  const draftSongs = useMemo(
    () =>
      searchSongs(
        myLibrarySongs.filter((song) => !song.isPublic),
        query,
      ),
    [myLibrarySongs, query],
  );
  // Public songs the user wrote get the edit pencil in the public lists. Never on mobile.
  const ownPublicIds = useMemo(
    () =>
      new Set(
        myLibrarySongs.filter((song) => song.isPublic).map((song) => song.id),
      ),
    [myLibrarySongs],
  );
  const canEditPublicSong = isMobile
    ? undefined
    : (song: LibrarySong) => ownPublicIds.has(song.id);
  const publicSongs = useMemo(
    () =>
      searchSongs(
        favoritesOnly
          ? publicLibrarySongs.filter((song) => favoriteIds.has(song.id))
          : publicLibrarySongs,
        query,
      ),
    [publicLibrarySongs, favoritesOnly, favoriteIds, query],
  );
  const publicGroups = useMemo(
    () => groupByCategory(publicSongs),
    [publicSongs],
  );

  const handleOpen = (song: LibrarySong) => {
    trackEvent("open_song", { song_id: song.id });
  };
  const handleEdit = (song: LibrarySong) => {
    trackEvent("edit_song", { song_id: song.id });
    rememberLibraryNavigation(songEditPath(song.slug));
    onEditSong?.(song);
  };
  const handleNew = () => {
    trackEvent("new_song_click");
    // The editor is desktop-only for now: on mobile, explain that instead of creating a song.
    if (isMobile) {
      setDesktopOnlyNoticeOpen(true);
      return;
    }
    onNewSong?.();
  };

  const handleConfirmDelete = () => {
    if (!songPendingDelete) return;
    deleteMutation.mutate(songPendingDelete.id);
  };

  const handleAuthClick = () => {
    if (authenticated) {
      signOut()
        .then(() => {
          showToast({
            variant: "success",
            icon: <img src="/04-happy.svg" alt="" />,
            title: "Hasta pronto",
          });
        })
        .catch((error: unknown) => {
          console.error("No se pudo cerrar sesión.", error);
        });
      return;
    }
    requireAuthentication();
  };

  const handleToggleFavorite = (song: LibrarySong) => {
    if (!favoriteIds.has(song.id)) {
      trackEvent("add_favorite", { song_id: song.id });
    }
    if (!authenticated) {
      requireAuthentication({ type: "toggle-favorite", songId: song.id });
      return;
    }
    toggleFavoriteMutation.mutate(song);
  };

  const handleToggleFavoritesOnly = () => {
    if (!authenticated) {
      requireAuthentication();
      return;
    }
    setFavoritesOnly((current) => !current);
  };

  return (
    <main className="library">
      <a className="app-mark" href="/" aria-label="Ir al índice">
        <SilbadorIcon />
      </a>

      <button
        type="button"
        className="library-auth"
        onClick={handleAuthClick}
        // Until the session check resolves we can't tell "Entrar" from "Salir"; keep the slot
        // (no layout shift) but don't show a wrong state.
        style={session === undefined ? { visibility: "hidden" } : undefined}
        aria-hidden={session === undefined}
        tabIndex={session === undefined ? -1 : undefined}
      >
        {authenticated ? (
          <>
            <LogOutIcon />
            Salir
          </>
        ) : (
          <>
            <LogInIcon />
            Entrar
          </>
        )}
      </button>

      <header className="library-header">
        <div className="library-header__title-row">
          <h1 className="library-heading">Cancionero</h1>
          <IconButtonTooltip tooltip="Nueva canción">
            <button
              type="button"
              className="library-new"
              aria-label="Nueva canción"
              onClick={handleNew}
            >
              <PlusIcon size={26} />
            </button>
          </IconButtonTooltip>
        </div>
        <div className="library-search-row">
          <label className="library-search">
            <SearchIcon />
            <input
              ref={searchInputRef}
              type="text"
              className="library-search__input"
              placeholder="Buscar canciones o autores"
              value={query}
              onChange={(event) => updateQuery(event.target.value)}
              aria-label="Buscar canciones o autores"
            />
            {query && (
              <button
                type="button"
                className="library-search__clear"
                onClick={() => {
                  updateQuery("");
                  searchInputRef.current?.focus();
                }}
                aria-label="Borrar búsqueda"
              >
                <RemoveIcon size={18} aria-hidden />
              </button>
            )}
          </label>
          <IconButtonTooltip
            tooltip={favoritesOnly ? "Mostrar todas" : "Solo favoritas"}
          >
            <button
              type="button"
              className="library-favorites-filter"
              aria-pressed={favoritesOnly}
              aria-label="Filtrar por favoritas"
              onClick={handleToggleFavoritesOnly}
            >
              <StarIcon filled={favoritesOnly} />
            </button>
          </IconButtonTooltip>
        </div>
      </header>

      {/* Public songs come from the server, so this renders in the prerendered HTML and never waits
          for the session. Personal sections only appear for a signed-in user, above these. */}
      <div className="library-sections">
        {session && (
          <LibrarySection
            title="Borradores"
            collapsible={isMobile}
            defaultCollapsed
            collapseWhen={favoritesOnly}
            songs={draftSongs}
            query={query}
            emptyLabel="No tenés borradores: todas tus canciones ya son públicas."
            favoriteIds={favoriteIds}
            favoritePendingSongId={favoritePendingSongId ?? undefined}
            showFavorite={false}
            canEditSong={isMobile ? undefined : () => true}
            showDelete={!isMobile}
            loading={myLibraryLoading}
            skeletonRows={skeletonCounts?.mine}
            onOpenSong={handleOpen}
            onToggleFavorite={handleToggleFavorite}
            onEditSong={handleEdit}
            onDeleteSong={setSongPendingDelete}
          />
        )}

        {publicLibraryLoading || publicGroups.length === 0 ? (
          <LibrarySection
            title={session ? "Públicas" : undefined}
            songs={publicSongs}
            query={query}
            emptyLabel={
              favoritesOnly
                ? "Ninguna canción pública coincide con tus favoritas."
                : "Todavía no hay canciones públicas para mostrar."
            }
            emptyIcon={<NeutralIllustrationIcon />}
            loading={publicLibraryLoading}
            favoriteIds={favoriteIds}
            favoritePendingSongId={favoritePendingSongId ?? undefined}
            canEditSong={canEditPublicSong}
            onEditSong={handleEdit}
            onOpenSong={handleOpen}
            onToggleFavorite={handleToggleFavorite}
          />
        ) : (
          publicGroups.map((group) => (
            <LibrarySection
              key={group.category ?? ""}
              title={group.category ?? "Otras"}
              songs={group.songs}
              query={query}
              emptyLabel=""
              favoriteIds={favoriteIds}
              favoritePendingSongId={favoritePendingSongId ?? undefined}
              canEditSong={canEditPublicSong}
              onEditSong={handleEdit}
              onOpenSong={handleOpen}
              onToggleFavorite={handleToggleFavorite}
            />
          ))
        )}

        <section className="library-section">
          <div className="library-section__head">
            <h2 className="library-section__title">Estudio</h2>
          </div>
          <Link className="library-study-link" href="/metrica">
            escritura métrica
          </Link>
          <a
            className="library-study-link"
            href="https://acordesdeguitarra.com.ar/"
            onClick={() => trackEvent("acordesdeguitarra_link_click")}
          >
            acordesdeguitarra.com.ar
            <ExternalLinkIcon size={14} aria-hidden="true" />
          </a>
          <a
            className="library-study-link"
            href="https://partitura.com.ar/"
            onClick={() => trackEvent("partitura_link_click")}
          >
            partitura.com.ar
            <ExternalLinkIcon size={14} aria-hidden="true" />
          </a>
        </section>
      </div>

      <footer className="library-version">
        <span>
          podés ver tutoriales <Link href="/tutoriales">acá</Link>
        </span>
        <span>v{appVersion} beta</span>
      </footer>

      <InstagramLink />

      <DesktopOnlyDialog
        open={desktopOnlyNoticeOpen}
        onOpenChange={setDesktopOnlyNoticeOpen}
        title="Probalo en una computadora"
        description="Por el momento, el editor de canciones no está disponible para el celular."
      >
        <EditorFeatureShowcase />
      </DesktopOnlyDialog>

      <ConfirmDialog
        open={songPendingDelete !== null}
        title="Eliminar canción"
        description={
          songPendingDelete
            ? `Esta acción no se puede deshacer. ¿Querés eliminar "${songPendingDelete.title}"?`
            : ""
        }
        confirmLabel="Eliminar"
        onConfirm={handleConfirmDelete}
        onCancel={() => setSongPendingDelete(null)}
      />
    </main>
  );
}
