import type { CourseSyllabus, MaterialId, Change } from "@hayzen/contracts";
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Check,
  GitCompareArrows,
  RefreshCw,
  RotateCcw,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { changeValueLabel, cx, FIELD_LABEL, relativeTime } from "~/lib/format";
import { toast } from "~/lib/toast";
import { errorMessage } from "~/rpc/client";
import { useStudy, useHayzen, useNow, useSemester } from "~/state/store";
import { CourseTag, SourceChip } from "./bits";

export const PROPOSER: Readonly<
  Record<Change["proposedBy"], { readonly label: string; readonly icon: ReactNode }>
> = {
  brightspace_sync: { label: "Found during sync", icon: <RefreshCw className="size-3" /> },
  moodle_sync: { label: "Found during Moodle sync", icon: <RefreshCw className="size-3" /> },
  canvas_sync: { label: "Found during Canvas sync", icon: <RefreshCw className="size-3" /> },
  ai_assistant: { label: "Suggested by Hayzen", icon: <Bot className="size-3" /> },
  reconciler: {
    label: "Found by comparing sources",
    icon: <GitCompareArrows className="size-3" />,
  },
};

export const STATUS_BADGE: Readonly<
  Record<
    Change["status"],
    { readonly word: string; readonly variant: "info" | "success" | "secondary" | "warning" }
  >
> = {
  pending: { word: "Pending", variant: "info" },
  approved: { word: "Approved", variant: "success" },
  dismissed: { word: "Dismissed", variant: "secondary" },
  undone: { word: "Undone", variant: "warning" },
};

export function useChangeAction() {
  const { mutate } = useHayzen();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (
    { id, entityTitle, field }: Change,
    action: "change.approve" | "change.dismiss" | "change.undo",
  ) => {
    setBusy(`${id}:${action}`);
    setError(null);
    try {
      await mutate(action, { id });
      if (action !== "change.undo")
        toast({
          message: `${action === "change.approve" ? "Approved" : "Dismissed"}: ${entityTitle} (${FIELD_LABEL[field].toLowerCase()})`,
          action: { label: "Undo", run: () => mutate("change.undo", { id }) },
        });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  return { run, busy, error };
}

/** What the value was, and what it becomes. */
export function DiffBlock({
  change,
  compact,
}: {
  readonly change: Change;
  readonly compact?: boolean | undefined;
}) {
  const now = useNow();
  const isNew = change.field === "new_assessment" || change.field === "new_task";
  return (
    <div>
      <p className="text-[0.8125rem] text-muted-foreground">{FIELD_LABEL[change.field]}</p>
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 tabular-nums leading-snug">
        {!isNew && (
          <>
            <span
              className={cx(
                "min-w-0 break-words text-muted-foreground line-through",
                compact ? "text-[0.9375rem]" : "text-[1.0625rem]",
              )}
            >
              {changeValueLabel(change, "old", now) || "none"}
            </span>
            <ArrowRight aria-label="becomes" className="size-4 flex-none self-center" />
          </>
        )}
        <span
          className={cx(
            "min-w-0 break-words font-semibold text-success-foreground",
            compact ? "text-[0.9375rem]" : "text-[1.0625rem]",
          )}
        >
          {changeValueLabel(change, "new", now)}
        </span>
      </div>
    </div>
  );
}

function SyllabusReview({ syllabus }: { syllabus: CourseSyllabus }) {
  const { openMaterialTab } = useStudy();
  const { latePolicy } = syllabus.plan ?? {};
  return (
    <div className="w-full space-y-2 text-xs">
      {syllabus.sourceTerm && (
        <p className="text-muted-foreground">Source term: {syllabus.sourceTerm}</p>
      )}
      {syllabus.plan?.components.map((c) => (
        <details key={c.name}>
          <summary className="cursor-pointer">
            {c.name} {c.weight}% / Best {c.keepBest ?? c.items.length} of {c.items.length}
            {c.capPoints != null && ` / Cap ${c.capPoints} base points`}
            {c.passCount &&
              ` / Need ${c.passCount.atLeast} scores of ${c.passCount.score}% or higher`}
          </summary>
          {c.items.map((i) => (
            <div key={i.title} className="pl-3 text-muted-foreground">
              {i.title} {i.points != null && "(" + i.points + " pts)"}
            </div>
          ))}
        </details>
      ))}
      {syllabus.plan?.alternatives?.map((a) => (
        <p key={a.name}>
          {a.name} (if higher) ? {a.weights.map((w) => `${w.component} ${w.weight}%`).join(", ")}
        </p>
      ))}
      {latePolicy && (
        <p>
          Shared grace days for {latePolicy.components.join(", ")} total {latePolicy.graceDays}.
          Each additional day costs {latePolicy.penaltyPerDay} percentage points.
        </p>
      )}
      {syllabus.plan?.minimums.map((m, i) => (
        <p key={i}>
          {m.components.join(" + ")} require {m.points} points
        </p>
      ))}
      {syllabus.facts.map((f, i) => (
        <p key={i}>
          <b>{f.topic}</b> {f.detail}{" "}
          <button
            type="button"
            className="underline"
            aria-label={`Open citation [M:${syllabus.materialId}:p${f.page}]`}
            onClick={() => openMaterialTab(syllabus.materialId as MaterialId, f.page)}
          >
            p. {f.page}
          </button>
        </p>
      ))}
    </div>
  );
}

/** A proposed change with its evidence and review actions. */
export function ChangeCard({
  change,
  focused,
  compact,
}: {
  readonly change: Change;
  readonly focused?: boolean | undefined;
  readonly compact?: boolean | undefined;
}) {
  const semester = useSemester();
  const now = useNow();
  const { run, busy, error } = useChangeAction();
  const ref = useRef<HTMLDivElement>(null);
  const course = change.courseId
    ? semester.courses.find((c) => c.id === change.courseId)
    : undefined;
  const status = STATUS_BADGE[change.status];
  const proposer = PROPOSER[change.proposedBy];

  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [focused]);

  return (
    <div
      ref={ref}
      className={cx(
        "card overflow-hidden transition-shadow",
        focused && "border-primary ring-2 ring-primary/40",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 px-4 pt-3.5">
        <CourseTag course={course} className="text-fg-muted" />
        <span className="min-w-0 flex-1 truncate font-semibold">{change.entityTitle}</span>
        {change.status !== "pending" && (
          <Badge variant={status.variant} size="sm">
            {status.word}
          </Badge>
        )}
        <span className="text-[0.8125rem] tabular-nums text-muted-foreground">
          {relativeTime(change.createdAt, now)}
        </span>
      </div>

      <div className={cx("space-y-3 px-4", compact ? "py-2.5" : "pb-4 pt-2.5")}>
        <DiffBlock change={change} compact={compact} />
        <p className="text-[0.875rem] leading-snug text-muted-foreground">{change.reason}</p>
        <div className="flex flex-wrap items-center gap-1.5">
          {change.field === "syllabus" ? (
            <SyllabusReview syllabus={change.newValue as CourseSyllabus} />
          ) : change.sourceIds.length > 0 ? (
            change.sourceIds.map((id) => <SourceChip key={id} sourceId={id} />)
          ) : (
            <span className="text-xs text-warning-foreground">
              No source attached. Check before approving.
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-border px-4 py-2.5">
        <span className="mr-auto flex items-center gap-1.5 text-xs text-muted-foreground">
          {proposer.icon} {proposer.label}
        </span>
        {change.status === "pending" ? (
          <>
            <Button
              size="xs"
              variant="ghost"
              disabled={busy !== null}
              onClick={() => void run(change, "change.dismiss")}
            >
              <X /> Dismiss
            </Button>
            <Button
              size="xs"
              disabled={busy !== null}
              onClick={() => void run(change, "change.approve")}
            >
              <Check /> {busy?.endsWith("approve") ? "Applying…" : "Approve"}
            </Button>
          </>
        ) : change.status === "approved" ||
          change.status === "dismissed" ||
          change.status === "undone" ? (
          <Button
            size="xs"
            variant="ghost"
            disabled={busy !== null}
            onClick={() => void run(change, "change.undo")}
          >
            {change.status === "undone" ? (
              <>
                <RotateCcw /> Review again
              </>
            ) : (
              <>
                <Undo2 /> Undo
              </>
            )}
          </Button>
        ) : null}
      </div>

      {error && (
        <div className="px-3.5 pb-2.5">
          <Alert variant="error">
            <AlertCircle />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        </div>
      )}
    </div>
  );
}

/** One pending change in a few lines: what moved, from what to what, and the two answers. */
export function CompactChange({ change }: { readonly change: Change }) {
  const semester = useSemester();
  const now = useNow();
  const { run, busy, error } = useChangeAction();
  const course = change.courseId
    ? semester.courses.find((c) => c.id === change.courseId)
    : undefined;
  const isNew = change.field === "new_assessment" || change.field === "new_task";
  return (
    <div className="py-3">
      <div className="flex min-w-0 items-center gap-2.5 text-[0.875rem]">
        <CourseTag course={course} className="flex-none" />
        <span className="truncate font-medium text-foreground">{change.entityTitle}</span>
      </div>
      <p className="mt-1 text-[0.875rem] tabular-nums">
        <span className="text-muted-foreground">{FIELD_LABEL[change.field]}: </span>
        {!isNew && (
          <span className="text-muted-foreground line-through">
            {changeValueLabel(change, "old", now) || "none"}
          </span>
        )}
        {!isNew && " → "}
        <span className="font-semibold text-foreground">
          {changeValueLabel(change, "new", now)}
        </span>
      </p>
      <div className="mt-2 flex items-center gap-1.5">
        <Button
          size="xs"
          disabled={busy !== null}
          onClick={() => void run(change, "change.approve")}
        >
          {busy?.endsWith("approve") ? "Applying…" : isNew ? "Add" : "Update"}
        </Button>
        <Button
          size="xs"
          variant="ghost"
          disabled={busy !== null}
          onClick={() => void run(change, "change.dismiss")}
        >
          {isNew ? "Skip" : "Keep current"}
        </Button>
      </div>
      {error && <p className="mt-1.5 text-xs text-destructive-foreground">{error}</p>}
    </div>
  );
}
