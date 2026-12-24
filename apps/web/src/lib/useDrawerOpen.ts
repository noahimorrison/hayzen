import { useRouterState } from "@tanstack/react-router";
import { modeOf } from "~/lib/modes";
import { useUi } from "~/state/store";

/** True while a drawer actually takes room beside the page. Plan's pages never have one. */
export function useDrawerOpen(): boolean {
  const { sidebarOpen } = useUi();
  const mode = useRouterState({ select: (s) => modeOf(s.location.pathname) });
  return sidebarOpen && mode !== "plan";
}
