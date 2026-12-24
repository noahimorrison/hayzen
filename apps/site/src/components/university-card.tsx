import { syncedData, systemNames, type University } from "@/lib/universities";

export function UniversityCard({ university }: { readonly university: University }) {
  return (
    <li className="card p-4">
      <h3 className="font-display text-[17px] font-bold leading-snug tracking-[-0.02em]">
        {university.name}
      </h3>
      <p className="mt-1 font-mono text-[11.5px] text-muted-foreground">
        {systemNames(university).join(" · ")}
      </p>
      <p className="mt-2 text-[13.5px] leading-snug text-foreground/85">{syncedData(university)}</p>
    </li>
  );
}
