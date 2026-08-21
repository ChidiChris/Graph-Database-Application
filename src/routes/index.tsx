import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { Search, Network, ShieldAlert, Layers } from "lucide-react";

import { fetchOverview, searchGraph } from "@/lib/graph.functions";
import { EntityBadge } from "@/components/graph/EntityBadge";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/")({
  component: Home,
  head: () => {
    const title = "Untangle — corporate ownership graph explorer";
    const description =
      "Trace ultimate beneficial owners through layered holding companies, spot nominee directors and rank secrecy-jurisdiction exposure with a graph database.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
});

function Home() {
  const router = useRouter();
  const load = useServerFn(fetchOverview);
  const runSearch = useServerFn(searchGraph);
  const [term, setTerm] = useState("");

  const overview = useQuery({ queryKey: ["overview"], queryFn: () => load({}) });
  const results = useQuery({
    queryKey: ["search", term],
    queryFn: () => runSearch({ data: { term } }),
    enabled: term.trim().length > 1,
  });

  const stats = overview.data?.stats;
  const topRisk = useMemo(() => overview.data?.risk ?? [], [overview.data]);

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <header className="max-w-2xl">
        <p className="label-mono">Graph intelligence · CognoDB</p>
        <h1 className="mt-3 text-4xl leading-tight">Untangle</h1>
        <p className="mt-4 text-base text-muted-foreground">
          Corporate ownership is a graph, not a table. Trace who ultimately controls an operating
          company through layers of holding vehicles, find the nominee directors who tie unrelated
          groups together, and see which structures route through secrecy jurisdictions.
        </p>
      </header>

      <div className="mt-8 max-w-xl">
        <label htmlFor="q" className="label-mono">
          Search the register
        </label>
        <div className="mt-2 flex items-center gap-3 rounded-lg border border-input bg-surface px-4 py-3 focus-within:border-primary">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            id="q"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Company or person…"
            className="w-full bg-transparent font-mono text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>

        {term.trim().length > 1 ? (
          <div className="panel mt-2 divide-y divide-border overflow-hidden">
            {results.isLoading ? (
              <div className="space-y-2 p-4">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-5 w-1/2" />
              </div>
            ) : (results.data?.length ?? 0) === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">
                Nothing in the register matches “{term}”.
              </p>
            ) : (
              results.data?.map((r) => (
                <Link
                  key={r.id}
                  to="/entity/$id"
                  params={{ id: r.id }}
                  className="flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-surface-raised"
                >
                  <span className="flex items-center gap-3">
                    <EntityBadge label={r.label} />
                    <span className="text-sm">{r.name}</span>
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {r.jurisdiction ?? r.label}
                  </span>
                </Link>
              ))
            )}
          </div>
        ) : null}
      </div>

      <section className="mt-12 grid gap-4 sm:grid-cols-3">
        <StatCard icon={<Network className="h-4 w-4" />} label="Nodes" value={stats?.nodes} />
        <StatCard
          icon={<Layers className="h-4 w-4" />}
          label="Relationships"
          value={stats?.relationships}
        />
        <StatCard
          icon={<ShieldAlert className="h-4 w-4" />}
          label="Jurisdictions"
          value={stats?.jurisdictions}
        />
      </section>

      <section className="mt-12">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-lg">Exposure board</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Operating companies ranked by ownership-chain depth, jurisdiction secrecy and
              politically-exposed ownership.
            </p>
          </div>
        </div>

        {overview.isError ? (
          <div className="panel mt-4 p-10 text-center">
            <p className="text-sm text-muted-foreground">
              The graph database is unreachable right now.
            </p>
            <button
              onClick={() => router.invalidate()}
              className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Retry
            </button>
          </div>
        ) : overview.isLoading ? (
          <Skeleton className="mt-4 h-72 w-full rounded-lg" />
        ) : (
          <div className="panel mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border">
                  {["Company", "Sector", "Chain depth", "Owners", "Max secrecy", "Score"].map(
                    (h) => (
                      <th key={h} className="label-mono px-5 py-3 font-normal">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {topRisk.map((c) => (
                  <tr key={c.id} className="border-b border-border/60 last:border-0">
                    <td className="px-5 py-3">
                      <Link
                        to="/entity/$id"
                        params={{ id: c.id }}
                        className="hover:text-primary"
                      >
                        {c.name}
                      </Link>
                      {c.pepLinked ? (
                        <span className="ml-2 rounded bg-destructive/15 px-1.5 py-0.5 font-mono text-[10px] text-destructive">
                          PEP
                        </span>
                      ) : null}
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">{c.sector ?? "—"}</td>
                    <td className="px-5 py-3 font-mono">{c.deepestChain}</td>
                    <td className="px-5 py-3 font-mono">{c.ownerCount}</td>
                    <td className="px-5 py-3 font-mono">{c.maxSecrecy}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${c.score}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs">{c.score}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-12">
        <h2 className="text-lg">Nominee directors</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          People holding two or more board seats — the human joints of the structure.
        </p>
        {overview.isLoading ? (
          <Skeleton className="mt-4 h-48 w-full rounded-lg" />
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {overview.data?.directors.map((d) => (
              <li key={d.personId} className="panel p-5">
                <Link
                  to="/entity/$id"
                  params={{ id: d.personId }}
                  className="text-base hover:text-primary"
                >
                  {d.personName}
                </Link>
                <p className="label-mono mt-2">{d.companyCount} seats</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {d.jurisdictions.join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="mt-16 border-t border-border pt-6">
        <p className="text-xs text-muted-foreground">
          Fictional dataset modelled on real registry structures. Built on a property graph:
          labeled nodes, typed relationships, parameterised Cypher.
        </p>
      </footer>
    </main>
  );
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | undefined;
}) {
  return (
    <div className="panel p-5">
      <div className="flex items-center gap-2 text-primary">{icon}</div>
      <p className="mt-3 font-mono text-3xl">{value ?? "—"}</p>
      <p className="label-mono mt-1">{label}</p>
    </div>
  );
}
