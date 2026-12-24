import { FlaskConical } from "lucide-react";
import { useState } from "react";
import { Button } from "~/components/ui/button";
import { cx } from "~/lib/format";
import { errorMessage } from "~/rpc/client";
import { useHayzen } from "~/state/store";

/** Persistent while the semester is the isolated demo — demo data is never mistaken for real data. */
export function DemoBanner() {
  const { semester, mutate } = useHayzen();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One click arms it, a second clears: the sample is gone from Today the moment it runs.
  const [armed, setArmed] = useState(false);
  if (semester?.origin !== "demo") return null;

  return (
    <div
      title={error ?? "Sample data, stored separately from your own."}
      className="flex flex-none items-center gap-1.5 whitespace-nowrap pl-2.5 text-xs text-muted-foreground"
    >
      <FlaskConical className={cx("size-3.5", error && "text-destructive-foreground")} />
      {error ? "Couldn't clear" : "Sample"}
      {!error && <span className="-ml-0.5 max-sm:hidden">data</span>}
      <Button
        size="xs"
        variant="ghost"
        className="rounded-full"
        disabled={busy}
        title="You can load it again in Settings"
        onBlur={() => setArmed(false)}
        onClick={async () => {
          if (!armed) {
            setArmed(true);
            return;
          }
          setBusy(true);
          setError(null);
          try {
            await mutate("demo.clear");
          } catch (e) {
            setError(errorMessage(e));
          } finally {
            setBusy(false);
            setArmed(false);
          }
        }}
      >
        {armed ? "Clear it?" : "Clear"}
      </Button>
    </div>
  );
}
