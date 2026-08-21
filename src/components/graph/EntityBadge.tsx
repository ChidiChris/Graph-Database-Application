const STYLES: Record<string, string> = {
  Company: "border-company/40 text-company bg-company/10",
  Person: "border-person/40 text-person bg-person/10",
  Jurisdiction: "border-jurisdiction/40 text-jurisdiction bg-jurisdiction/10",
  Sector: "border-sector/40 text-sector bg-sector/10",
};

export function EntityBadge({ label }: { label: string }) {
  return (
    <span
      className={`inline-block rounded border px-2 py-0.5 font-mono text-[10px] tracking-[0.14em] uppercase ${
        STYLES[label] ?? "border-border text-muted-foreground"
      }`}
    >
      {label}
    </span>
  );
}
