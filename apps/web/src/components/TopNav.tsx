import { Link, useRouterState } from "@tanstack/react-router";
import {
  GraduationCap,
  Inbox,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  PanelRightClose,
  Search,
  Settings,
} from "lucide-react";
import { Button } from "~/components/ui/button";
import { cx } from "~/lib/format";
import { modeOf } from "~/lib/modes";
import { useHayzen, useStudy, useUi } from "~/state/store";
import { MOD_KEY } from "./bits";
import { DemoBanner } from "./DemoBanner";
import { HayzenMark } from "./HayzenMark";
import { SyncStatus, UpdatePill } from "./Sidebar";

/** The pages, left to right. Every one is always a single click away. */
const PAGES = [
  { to: "/", label: "Today", tour: "plan" },
  { to: "/calendar", label: "Calendar", tour: undefined },
  { to: "/courses", label: "Courses", tour: "courses" },
  { to: "/study", label: "Study", tour: "study" },
  { to: "/ask", label: "Ask", tour: "ask" },
] as const;

const ITEM =
  "flex h-8 flex-none items-center gap-1.5 rounded-full px-3.5 text-[0.875rem] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
const IDLE = "text-fg-muted hover:text-fg";
const HERE = "bg-fg/10 text-fg";
/** Links and buttons that belong together share one piece of glass. */
const GROUP = "glass flex h-10 min-w-0 items-center rounded-full px-1";

function InboxCount() {
  const { semester } = useHayzen();
  const count = semester?.changes.filter((c) => c.status === "pending").length ?? 0;
  if (count === 0) return null;
  return (
    <span
      aria-label={`${count} pending`}
      className="nums grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-brand px-1 text-[0.6875rem] font-semibold text-brand-fg"
    >
      {count}
    </span>
  );
}

function SideViewToggle() {
  const { sideView, toggleSideView } = useStudy();
  const open = sideView.open;
  return (
    <Button
      size="icon-sm"
      variant="ghost"
      className="rounded-full"
      data-right-panel-toggle
      onClick={toggleSideView}
      aria-pressed={open}
      aria-label={open ? "Close Side View" : "Open Side View"}
      title={`${open ? "Close" : "Open"} Side View (browser, course materials, notebooks & flashcards) (${MOD_KEY}+J)`}
    >
      {open ? <PanelRightClose /> : <PanelRight />}
    </Button>
  );
}

/** The whole app's navigation, floating over the page. */
export function TopNav({ title }: { readonly title: string }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { sidebarOpen, toggleSidebar, setPaletteOpen } = useUi();
  const mode = modeOf(path);
  const isHere = (to: string) => (to === "/" ? path === "/" : path.startsWith(to));
  return (
    <header className="hz-edge drag-region absolute inset-x-0 top-0 z-30 flex h-(--bar-h) items-start gap-2 pl-(--titlebar-pad-left) pr-(--titlebar-pad-right) pt-1.5 max-[70rem]:flex-wrap max-[70rem]:gap-y-1">
      {/* Pages carry their own heading; this one is for screen readers and the window title. */}
      <h1 className="sr-only">{title}</h1>
      <span className="flex h-10 flex-none items-center gap-2 pl-1 pr-1">
        <HayzenMark className="h-[19px] w-[22px]" />
        <span className="text-[0.9375rem] font-semibold tracking-tight max-xl:hidden">Hayzen</span>
      </span>
      <nav
        aria-label="Main"
        className={cx(
          GROUP,
          "max-[70rem]:order-last",
          mode === "plan" ? "max-[70rem]:w-full" : "max-[70rem]:w-[calc(100%-3.5rem)]",
        )}
      >
        {PAGES.map((p) => (
          <Link
            key={p.to}
            to={p.to}
            search={{}}
            data-tour={p.tour}
            aria-current={isHere(p.to) ? "page" : undefined}
            className={cx(
              ITEM,
              "max-xl:px-2.5 max-[70rem]:flex-1 max-[70rem]:justify-center max-[70rem]:px-0",
              isHere(p.to) ? HERE : IDLE,
            )}
          >
            {p.label}
          </Link>
        ))}
      </nav>
      {mode !== "plan" && (
        <span className={cx(GROUP, "max-[70rem]:order-last")}>
          <Button
            size="icon-sm"
            variant="ghost"
            className="rounded-full"
            onClick={toggleSidebar}
            aria-label={sidebarOpen ? "Collapse sidebar" : "Open sidebar"}
            title={`${sidebarOpen ? "Collapse" : "Open"} sidebar (${MOD_KEY}+B)`}
          >
            {sidebarOpen ? <PanelLeftClose /> : <PanelLeftOpen />}
          </Button>
        </span>
      )}
      <div className={cx(GROUP, "ml-auto gap-0.5")}>
        <DemoBanner />
        <span className="max-md:hidden">
          <UpdatePill />
        </span>
        <span className="mx-1 max-sm:hidden">
          <SyncStatus />
        </span>
        <Button
          size="icon-sm"
          variant="ghost"
          className="rounded-full"
          data-focus-fallback
          onClick={() => setPaletteOpen(true)}
          aria-label="Search or ask"
          title={`Search or ask anything (${MOD_KEY}+K)`}
        >
          <Search />
        </Button>
        {mode !== "study" && <SideViewToggle />}
        <Link
          to="/inbox"
          search={{}}
          aria-current={isHere("/inbox") ? "page" : undefined}
          title="Changes waiting for your answer"
          className={cx(ITEM, "max-xl:px-2.5 max-sm:px-1.5", isHere("/inbox") ? HERE : IDLE)}
        >
          <Inbox className="size-4 xl:hidden" />
          <span className="max-xl:sr-only">Inbox</span>
          <InboxCount />
        </Link>
        <Link
          to="/degree"
          aria-current={isHere("/degree") ? "page" : undefined}
          title="Degree, transcript and CGPA"
          className={cx(ITEM, "max-xl:px-2.5 max-sm:px-1.5", isHere("/degree") ? HERE : IDLE)}
        >
          <GraduationCap className="size-4 xl:hidden" />
          <span className="max-xl:sr-only">Record</span>
        </Link>
        <Link
          to="/settings"
          data-tour="settings"
          aria-label="Settings"
          aria-current={isHere("/settings") ? "page" : undefined}
          title={`Settings (${MOD_KEY}+,)`}
          className={cx(ITEM, "px-2", isHere("/settings") ? HERE : IDLE)}
        >
          <Settings className="size-4" />
        </Link>
      </div>
    </header>
  );
}
