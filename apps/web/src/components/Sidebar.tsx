import type { ThreadId } from "@hayzen/contracts";
import { getUniversity } from "@hayzen/core";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  ArrowDownToLine,
  ChevronRight,
  LogIn,
  Pencil,
  Pin,
  PinOff,
  RefreshCw,
  RotateCw,
  Search,
  SquarePen,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { Button } from "~/components/ui/button";
import { Kbd, KbdGroup } from "~/components/ui/kbd";
import {
  CONNECTION_WORD,
  lastSyncAt,
  overallState,
  platformName,
  PROVIDER_ORDER,
  connectionOf,
  stateDot,
} from "~/lib/connections";
import { cx, relativeTime } from "~/lib/format";
import { modeOf } from "~/lib/modes";
import { primaryUpdateAction, shouldShowUpdatePill } from "~/lib/updates";
import { useDesktopUpdate } from "~/lib/useDesktopUpdate";
import { errorMessage } from "~/rpc/client";
import { useHayzen, useNow, useSyncProgress, useUi } from "~/state/store";
import { MOD_KEY } from "./bits";

const StudyLibrary = lazy(() =>
  import("./sideview/SideView").then((m) => ({ default: m.StudyLibrary })),
);

// Row styling from t3code apps/web/src/components/ui/sidebar.tsx sidebarMenuButtonVariants (MIT).
const ROW =
  "group relative flex h-8 w-full cursor-pointer items-center gap-(--sidebar-control-gap) overflow-hidden rounded-(--control-radius) px-(--sidebar-row-content-inset) py-1.5 text-left text-sm font-medium text-sidebar-muted-foreground outline-hidden ring-ring transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset active:bg-sidebar-row-active [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-(--sidebar-icon-color) hover:[&>svg]:text-sidebar-foreground folder:text-[0.9rem] folder:font-semibold folder:text-sidebar-foreground/85";
const ROW_ACTIVE =
  "bg-sidebar-row-selected font-medium text-sidebar-foreground folder:text-sidebar-foreground aria-[current=page]:text-sidebar-foreground [&>svg]:text-sidebar-foreground";
const GROUP_LABEL =
  "px-(--sidebar-row-content-inset) text-xs font-medium text-sidebar-muted-foreground folder:text-[0.8125rem]";

function closeOnNarrow(setSidebarOpen: (o: boolean) => void) {
  if (typeof window !== "undefined" && window.innerWidth < 768) setSidebarOpen(false);
}

const BUCKET_LABEL =
  "px-(--sidebar-row-content-inset) pb-0.5 text-2xs font-medium text-sidebar-muted-foreground";
const FILTER_MIN_THREADS = 6;
const DAY_MS = 86_400_000;

type BucketKey = "today" | "yesterday" | "week" | "older";
const BUCKET_ORDER: ReadonlyArray<{ readonly key: BucketKey; readonly label: string }> = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "week", label: "Previous 7 days" },
  { key: "older", label: "Older" },
];

/** Recency buckets on the student's local calendar; empty buckets are dropped. */
function bucketThreads<T extends { readonly updatedAt: string }>(
  threads: ReadonlyArray<T>,
  now: Date,
) {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const keyOf = (iso: string): BucketKey => {
    const t = Date.parse(iso);
    if (!Number.isFinite(t) || t < midnight - 7 * DAY_MS) return "older";
    if (t >= midnight) return "today";
    if (t >= midnight - DAY_MS) return "yesterday";
    return "week";
  };
  const groups = new Map<BucketKey, T[]>();
  for (const t of threads) {
    const k = keyOf(t.updatedAt);
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  return BUCKET_ORDER.flatMap((b) => {
    const list = groups.get(b.key);
    return list && list.length > 0 ? [{ ...b, threads: list }] : [];
  });
}

function ThreadList() {
  const { threads, deleteThread, renameThread, pinThread } = useHayzen();
  const [editing, setEditing] = useState<ThreadId | null>(null);
  // Deleting a thread takes a second click within three seconds.
  const [armedDelete, setArmedDelete] = useState<ThreadId | null>(null);
  useEffect(() => {
    if (!armedDelete) return;
    const t = window.setTimeout(() => setArmedDelete(null), 3000);
    return () => window.clearTimeout(t);
  }, [armedDelete]);
  const { setSidebarOpen, renameThreadRequest } = useUi();
  const now = useNow();
  const navigate = useNavigate();
  const location = useRouterState({ select: (s) => s.location });
  const activeThread =
    location.pathname === "/ask" ? (location.search as { thread?: string }).thread : undefined;
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  // null = follow the default (collapse a long Older bucket when newer chats exist).
  const [olderOpenPref, setOlderOpenPref] = useState<boolean | null>(null);

  // Command Palette "Rename current chat" opens inline editing on that sidebar row.
  useEffect(() => {
    if (!renameThreadRequest) return;
    if (!threads.some((t) => t.id === renameThreadRequest.threadId)) return;
    setQuery("");
    setOlderOpenPref(true);
    setEditing(renameThreadRequest.threadId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renameThreadRequest]);

  const remove = async (id: ThreadId) => {
    setError(null);
    try {
      await deleteThread(id);
      if (activeThread === id) void navigate({ to: "/ask", search: {} });
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const togglePin = (id: ThreadId, currentlyPinned: boolean) => {
    setError(null);
    pinThread(id, !currentlyPinned).catch((e: unknown) => setError(errorMessage(e)));
  };

  const showFilter = threads.length >= FILTER_MIN_THREADS;
  const q = showFilter ? query.trim().toLowerCase() : "";
  const filtering = q.length > 0;
  const visible = filtering
    ? threads.filter((t) => (t.title || "Untitled thread").toLowerCase().includes(q))
    : threads;
  const pinned = visible.filter((t) => Boolean(t.pinnedAt));
  const unpinned = visible.filter((t) => !t.pinnedAt);
  const buckets: ReadonlyArray<{
    readonly key: "pinned" | BucketKey;
    readonly label: string;
    readonly threads: ReadonlyArray<(typeof threads)[number]>;
  }> = [
    ...(pinned.length > 0 ? [{ key: "pinned" as const, label: "Pinned", threads: pinned }] : []),
    ...bucketThreads(unpinned, now),
  ];
  const older = buckets.find((b) => b.key === "older");
  const hasNewer = buckets.some((b) => b.key !== "older");
  const activeInOlder = older?.threads.some((t) => t.id === activeThread) ?? false;
  const olderDefaultOpen = !hasNewer || (older?.threads.length ?? 0) <= 4 || activeInOlder;
  const olderOpen = filtering || (olderOpenPref ?? olderDefaultOpen);

  const rename = (id: ThreadId, title: string) => {
    setEditing(null);
    setError(null);
    const current = threads.find((x) => x.id === id)?.title;
    if (!title.trim() || title.trim() === current) return;
    renameThread(id, title).catch((e: unknown) => setError(errorMessage(e)));
  };

  const row = (t: (typeof threads)[number]) => {
    const active = t.id === activeThread;
    const isPinned = Boolean(t.pinnedAt);
    if (editing === t.id) {
      return (
        <li key={t.id} data-sidebar-row="true" className="relative">
          <input
            autoFocus
            aria-label="Thread name"
            defaultValue={t.title}
            maxLength={80}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={(e) => {
              if (e.currentTarget.dataset.cancelled === "true") setEditing(null);
              else rename(t.id, e.currentTarget.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                e.currentTarget.dataset.cancelled = "true";
                e.currentTarget.blur();
              }
            }}
            className={cx(
              ROW,
              "w-full bg-sidebar-control-surface font-normal outline-none ring-1 ring-ring",
            )}
          />
        </li>
      );
    }
    const armed = armedDelete === t.id;
    return (
      <li key={t.id} data-sidebar-row="true" className="group/thread relative">
        <Link
          to="/ask"
          search={{ thread: t.id }}
          aria-current={active ? "page" : undefined}
          onClick={() => closeOnNarrow(setSidebarOpen)}
          onDoubleClick={(e) => {
            e.preventDefault();
            setEditing(t.id);
          }}
          className={cx(
            ROW,
            "pr-14 font-normal group-hover/thread:pr-20 group-focus-within/thread:pr-20",
            active && ROW_ACTIVE,
          )}
          title={t.title}
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate">{t.title || "Untitled thread"}</span>
          </span>
          <span
            className={cx(
              "flex-none text-2xs tabular-nums text-sidebar-muted-foreground group-hover/thread:opacity-0 group-focus-within/thread:opacity-0",
              armed && "opacity-0",
            )}
          >
            {relativeTime(t.updatedAt, now).replace(" ago", "")}
          </span>
        </Link>
        <span
          className={cx(
            "absolute right-1 top-1/2 flex -translate-y-1/2 items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover/thread:opacity-100",
            armed && "opacity-100",
          )}
        >
          {!armed && (
            <>
              <button
                type="button"
                aria-label={isPinned ? `Unpin thread "${t.title}"` : `Pin thread "${t.title}"`}
                aria-pressed={isPinned}
                title={isPinned ? "Unpin thread" : "Pin to top"}
                onClick={() => togglePin(t.id, isPinned)}
                className="flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                {isPinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
              </button>
              <button
                type="button"
                aria-label={`Rename thread "${t.title}"`}
                title="Rename (or double-click)"
                onClick={() => setEditing(t.id)}
                className="flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <Pencil className="size-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            aria-label={
              armed ? `Confirm deleting thread "${t.title}"` : `Delete thread "${t.title}"`
            }
            title={armed ? "Click again to delete" : "Delete thread"}
            onClick={() => (armed ? void remove(t.id) : setArmedDelete(t.id))}
            className={cx(
              "flex h-6 cursor-pointer items-center justify-center gap-1 rounded-md hover:bg-accent",
              armed
                ? "bg-bad-soft px-1.5 text-2xs font-medium text-bad"
                : "w-6 text-muted-foreground hover:text-destructive-foreground",
            )}
          >
            <Trash2 className="size-3.5" />
            {armed && "Delete?"}
          </button>
        </span>
      </li>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between pb-1 pt-4 pr-(--sidebar-row-content-inset)">
        <span className={GROUP_LABEL}>Threads</span>
        {threads.length > 0 && (
          <span className="text-2xs tabular-nums text-sidebar-muted-foreground">
            {filtering ? `${visible.length}/${threads.length}` : threads.length}
          </span>
        )}
      </div>
      {showFilter && (
        <div className="relative mb-1 flex-none">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-2 top-1/2 size-3 -translate-y-1/2 text-sidebar-muted-foreground"
          />
          <input
            type="search"
            data-sidebar-filter="true"
            value={query}
            maxLength={120}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setQuery("");
              if (e.key === "Enter" && visible.length > 0) {
                e.preventDefault();
                void navigate({ to: "/ask", search: { thread: visible[0]!.id } });
                closeOnNarrow(setSidebarOpen);
              }
            }}
            placeholder="Filter chats…"
            aria-label="Filter chats"
            className="h-7 w-full rounded-md bg-sidebar-control-surface pl-6.5 pr-6 text-xs text-sidebar-foreground outline-none ring-1 ring-sidebar-border transition-shadow placeholder:text-sidebar-muted-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear filter"
              onClick={() => setQuery("")}
              className="absolute right-1 top-1/2 flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground"
            >
              <X className="size-3" />
            </button>
          )}
        </div>
      )}
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-2">
        {threads.length === 0 && (
          <p className="px-(--sidebar-row-content-inset) py-1.5 text-xs text-sidebar-muted-foreground">
            Conversations with Hayzen appear here.
          </p>
        )}
        {filtering && visible.length === 0 && (
          <p className="px-(--sidebar-row-content-inset) py-1.5 text-xs text-sidebar-muted-foreground">
            No chats match “{query.trim()}”.
          </p>
        )}
        {buckets.map((b) => {
          const collapsible = b.key === "older" && hasNewer && !filtering;
          const open = b.key !== "older" || olderOpen;
          return (
            <div key={b.key} className="pt-2 first:pt-0.5">
              {collapsible ? (
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOlderOpenPref(!open)}
                  className={cx(
                    BUCKET_LABEL,
                    "flex w-full cursor-pointer items-center gap-1 rounded-md hover:text-sidebar-foreground",
                  )}
                >
                  <ChevronRight
                    aria-hidden
                    className={cx("size-3 transition-transform", open && "rotate-90")}
                  />
                  {b.label}
                  <span className="ml-auto tabular-nums">{b.threads.length}</span>
                </button>
              ) : (
                <p className={BUCKET_LABEL}>{b.label}</p>
              )}
              {open && <ul className="space-y-px">{b.threads.map(row)}</ul>}
            </div>
          );
        })}
      </div>
      {error && (
        <p className="mx-2 mb-2 rounded-md bg-error-surface px-2 py-1 text-xs text-destructive-foreground">
          {error}
        </p>
      )}
    </div>
  );
}

/** Shows only while an update is on offer, downloading, ready, or a step failed; one click does the next step. */
export function UpdatePill() {
  const { state, run, error } = useDesktopUpdate();
  const { syncing } = useHayzen();
  if (!shouldShowUpdatePill(state)) return null;

  const action = primaryUpdateAction(state);
  const downloading = state.status === "downloading";
  const pct = Math.round(state.downloadPercent ?? 0);
  // Restarting mid-sync would cut the sync off; the pill waits for it to finish.
  const blockedBySync = action === "install" && syncing;
  const failed = state.errorContext !== null || error !== null;
  const version = state.downloadedVersion ?? state.availableVersion;

  let label: string;
  if (downloading) label = `Downloading update… ${pct}%`;
  else if (state.status === "downloaded")
    label = state.errorContext === "install" ? "Retry update" : "Restart to update";
  else if (failed) label = "Download failed · Retry";
  else label = "Update available";

  return (
    <button
      type="button"
      disabled={downloading || blockedBySync || action === "none"}
      onClick={() => void run(action)}
      // The version lives in the tooltip: prerelease versions are long enough to truncate the action label.
      title={
        blockedBySync
          ? "Finish syncing first"
          : (error ?? state.message ?? (version ? `Hayzen ${version}` : undefined))
      }
      className={cx(
        "relative flex cursor-pointer items-center gap-2 overflow-hidden rounded-lg px-2.5 py-1.5 text-left text-xs font-medium ring-1 transition-colors disabled:cursor-default [&>svg]:size-3.5 [&>svg]:shrink-0",
        failed
          ? "bg-warning-surface text-warning-foreground ring-warning/25"
          : "bg-brand-soft text-brand-ink ring-brand/25 hover:bg-brand/20 disabled:hover:bg-brand-soft",
      )}
    >
      {state.status === "downloaded" ? <RotateCw /> : <ArrowDownToLine />}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {downloading && (
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-primary/15">
          <span
            className="block h-full bg-primary transition-[width] duration-300"
            style={{ width: `${pct}%` }}
          />
        </span>
      )}
    </button>
  );
}

/** Title bar: how fresh the semester is, and the one connection action that makes sense right now. */
export function SyncStatus() {
  const { semester, settings, syncAll, signInAndSync, syncing, lastSync, mode } = useHayzen();
  const { syncProgress } = useSyncProgress();
  const { setConnectOpen } = useUi();
  const now = useNow();
  const uni = getUniversity(settings?.universityId ?? semester?.universityId ?? "carleton");
  const connections = semester?.connections;
  const state = syncing ? "syncing" : overallState(connections);
  const last = lastSyncAt(connections);
  const progress =
    state === "syncing" && syncProgress && syncProgress.total > 0
      ? `${syncProgress.done}/${syncProgress.total}`
      : null;
  // Nothing can sync until the student signs in, so offer the sign-in rather than a Sync button that can only fail.
  const needsSignIn =
    mode === "live" &&
    !syncing &&
    (state === "disconnected" || state === "needs_reauth" || state === "waiting_for_signin");

  if (mode === "offline") {
    return (
      <span
        className="flex flex-none items-center gap-1.5 text-xs text-muted-foreground"
        title="No Hayzen server running. Demo data only; nothing is saved."
      >
        <WifiOff className="size-3.5" /> Offline preview
      </span>
    );
  }
  if (needsSignIn && state !== "waiting_for_signin") {
    return (
      <Button
        size="xs"
        className="flex-none"
        onClick={() => {
          if (state === "needs_reauth")
            void signInAndSync(uni.id).catch(() => setConnectOpen(true));
          else setConnectOpen(true);
        }}
      >
        <LogIn />
        {state === "needs_reauth" ? "Sign in & sync" : `Connect ${uni.shortName}`}
      </Button>
    );
  }

  let line: string;
  if (state === "syncing") line = progress ? `Syncing ${progress}` : "Syncing…";
  else if (state === "waiting_for_signin") line = "Waiting for sign-in…";
  else if (state === "error") line = "Sync problem";
  else if (lastSync && !lastSync.ok && now.getTime() - lastSync.at < 120_000)
    line = "Sync incomplete";
  else if (last) line = `Synced ${relativeTime(last, now)}`;
  else line = CONNECTION_WORD[state];

  return (
    <span className="flex flex-none items-center">
      <button
        type="button"
        onClick={() => setConnectOpen(true)}
        className="flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-xs tabular-nums text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        title={`${uni.shortName}: ${
          PROVIDER_ORDER.flatMap((p) => {
            const c = connectionOf(connections, p);
            return c ? [`${platformName(p, uni)} ${CONNECTION_WORD[c.state].toLowerCase()}`] : [];
          }).join(", ") || "manage connection"
        }`}
      >
        <span aria-hidden className={cx("size-1.5 rounded-full", stateDot(state))} />
        {line}
      </button>
      <Button
        size="icon-xs"
        variant="ghost"
        disabled={syncing}
        onClick={() => void syncAll().catch(() => undefined)}
        aria-label="Sync now"
        title="Sync every connected platform"
      >
        <RefreshCw className={syncing ? "animate-spin" : ""} />
      </Button>
    </span>
  );
}

/** Under the top bar while the local server can't be reached. */
export function ConnectionNotice() {
  const { mode, status, retry } = useHayzen();
  if (mode !== "live" || status.kind === "open") return null;
  return (
    <div
      role="status"
      className="flex flex-none flex-wrap items-center gap-x-2 border-b border-border bg-warning-surface px-5 py-1.5 text-xs text-warning-foreground"
    >
      <span className="size-1.5 animate-pulse rounded-full bg-warning" />
      <span className="font-medium">
        {status.kind === "reconnecting" || status.kind === "connecting"
          ? "Reconnecting…"
          : "Can't reach Hayzen"}
      </span>
      Showing your last loaded copy.
      <button
        type="button"
        className="cursor-pointer font-semibold underline underline-offset-2"
        onClick={retry}
      >
        Retry
      </button>
    </div>
  );
}

/** Ask: start a job, find one, and the list of past jobs. */
function AskNav() {
  const { setSidebarOpen, setPaletteOpen, requestNewChat } = useUi();
  const navigate = useNavigate();
  const newChat = () => {
    requestNewChat();
    void navigate({ to: "/ask", search: {} });
    closeOnNarrow(setSidebarOpen);
  };
  return (
    <>
      <div className="flex flex-none flex-col gap-0.5 px-(--sidebar-content-inset)">
        <button type="button" onClick={newChat} className={cx(ROW, "text-sidebar-foreground")}>
          <SquarePen /> New chat
        </button>
        <button type="button" onClick={() => setPaletteOpen(true)} className={ROW}>
          <Search /> Search
          <KbdGroup className="ml-auto">
            <Kbd>{MOD_KEY}</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
        </button>
      </div>
      <div className="mx-(--sidebar-content-inset) my-2 h-px flex-none bg-sidebar-border" />
      <div className="flex min-h-0 flex-1 flex-col px-(--sidebar-content-inset)">
        <ThreadList />
      </div>
    </>
  );
}

/** The drawer beside Study (its library) and Ask (its threads). Plan's pages use the full width. */
export function Sidebar() {
  const { sidebarOpen, setSidebarOpen } = useUi();
  const mode = useRouterState({ select: (s) => modeOf(s.location.pathname) });
  if (mode === "plan") return null;

  return (
    <>
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-10 bg-black/40 md:hidden"
          aria-hidden
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside
        aria-label={mode === "ask" ? "Threads" : "Library"}
        data-open={sidebarOpen}
        className={cx(
          "z-20 flex w-[var(--sidebar-width)] flex-none flex-col border-r border-sidebar-border bg-sidebar pt-[calc(var(--under-bar)+0.5rem)] text-sidebar-foreground",
          "fixed inset-y-0 left-0 transition-transform duration-200 ease-[var(--ease-out-soft)] md:static md:h-full md:transition-none",
          sidebarOpen ? "translate-x-0" : "-translate-x-full md:hidden",
        )}
      >
        {mode === "ask" ? (
          <AskNav />
        ) : (
          <Suspense fallback={null}>
            <StudyLibrary />
          </Suspense>
        )}
      </aside>
    </>
  );
}
