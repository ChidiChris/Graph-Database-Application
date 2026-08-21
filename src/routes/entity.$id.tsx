import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowUpRight, ShieldAlert } from "lucide-react";

import { fetchEntity } from "@/lib/graph.functions";
import { GraphCanvas } from "@/components/graph/GraphCanvas";
import { EntityBadge } from "@/components/graph/EntityBadge";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/entity/$id")({
  component: EntityPage,
  head: ({ params }) => {
    const title = `Entity dossier · ${params.id} · Untangle`;
    const description =
      "Ownership chains, nominee directors and jurisdiction exposure for a single entity in the corporate ownership graph.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
});

function EntityPage() {
  const { id } = Route.useParams();
  const router = useRouter();
  const load = useServerFn(fetchEntity);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["entity", id],
    queryFn: () => load({ data: { id } }),
  });

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <Link
        to="/"
        className="label-mono inline-flex items-center gap-2 transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to register
      </Link>

      {isError ? (
        <ErrorState onRetry={() => router.invalidate()} />
      ) : isLoading ? (
        <LoadingState />
      ) : !data ? (
        <div className="panel mt-8 p-10 text-center">
          <h1 className="text-lg">Entity not found</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            No node in the graph carries the identifier “{id}”.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-8">
          <header className="panel p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <EntityBadge label={data.entity.label} />
                <h1 className="mt-3 text-2xl">{data.entity.name}</h1>
                <p className="mt-1 font-mono text-xs text-muted-foreground">{data.entity.id}</p>
              </div>
              <dl className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-3">
                <Fact label="Jurisdiction" value={data.entity.jurisdiction ?? "—"} />
                <Fact label="Sector" value={data.entity.sector ?? "—"} />
                <Fact label="Status" value={data.entity.status ?? "—"} />
              </dl>
            </div>
            {data.entity.pep ? (
              <p className="mt-4 inline-flex items-center gap-2 rounded-md bg-destructive/15 px-3 py-1.5 text-xs text-destructive">
                <ShieldAlert className="h-3.5 w-3.5" /> Politically exposed person
              </p>
            ) : null}
          </header>

          <section className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-6 py-3">
              <h2 className="text-sm">Network — 2 hops</h2>
              <span className="label-mono">{data.graph.nodes.length} nodes</span>
            </div>
            <div className="p-4">
              <GraphCanvas view={data.graph} rootId={id} />
            </div>
          </section>

          <section>
            <h2 className="text-sm">Control chains</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Every owner reachable by walking OWNS relationships upward, with effective stake
              compounded along the path.
            </p>
            {data.chains.length === 0 ? (
              <div className="panel mt-4 p-8 text-center text-sm text-muted-foreground">
                No registered shareholders point at this entity.
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {data.chains.map((chain, i) => (
                  <li key={`${chain.ownerId}-${i}`} className="panel p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <EntityBadge label={chain.ownerLabel} />
                        <Link
                          to="/entity/$id"
                          params={{ id: chain.ownerId }}
                          className="text-base hover:text-primary"
                        >
                          {chain.ownerName}
                        </Link>
                        {chain.pep ? (
                          <span className="rounded bg-destructive/15 px-2 py-0.5 font-mono text-[10px] text-destructive">
                            PEP
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-6">
                        <Fact label="Hops" value={String(chain.hops)} />
                        <Fact label="Effective" value={`${chain.effective}%`} accent />
                      </div>
                    </div>

                    <ol className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-2 font-mono text-xs">
                      {chain.steps.map((step, j) => (
                        <li key={j} className="flex items-center gap-2">
                          <Link
                            to="/entity/$id"
                            params={{ id: step.fromId }}
                            className="rounded border border-border bg-surface-raised px-2 py-1 hover:border-primary"
                          >
                            {step.fromName}
                          </Link>
                          <span className="text-primary">{step.percent}%</span>
                          <ArrowUpRight className="h-3 w-3 text-muted-foreground" />
                          {j === chain.steps.length - 1 ? (
                            <span className="rounded border border-border bg-surface-raised px-2 py-1">
                              {step.toName}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ol>

                    {chain.jurisdictions.length > 0 ? (
                      <p className="mt-3 text-xs text-muted-foreground">
                        Routed through: {chain.jurisdictions.join(" · ")} (max secrecy score{" "}
                        {chain.maxSecrecy})
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {data.directors.length > 0 ? (
            <section>
              <h2 className="text-sm">Connected directors</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {data.directors.map((d) => (
                  <li key={d.personId} className="panel p-5">
                    <Link
                      to="/entity/$id"
                      params={{ id: d.personId }}
                      className="text-base hover:text-primary"
                    >
                      {d.personName}
                    </Link>
                    <p className="label-mono mt-2">{d.companyCount} board seat{d.companyCount === 1 ? "" : "s"}</p>
                    <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                      {d.companies.map((c) => (
                        <li key={c.id}>
                          {c.name} <span className="text-xs">· {c.role}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </main>
  );
}

function Fact({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div>
      <dt className="label-mono">{label}</dt>
      <dd className={`mt-1 text-sm ${accent ? "text-primary" : "text-foreground"}`}>{value}</dd>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="mt-6 space-y-6">
      <Skeleton className="h-32 w-full rounded-lg" />
      <Skeleton className="h-[420px] w-full rounded-lg" />
      <Skeleton className="h-40 w-full rounded-lg" />
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="panel mt-8 p-10 text-center">
      <h1 className="text-lg">Graph unreachable</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        The database did not answer in time. Your session is intact — retry the query.
      </p>
      <button
        onClick={onRetry}
        className="mt-5 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
      >
        Retry
      </button>
    </div>
  );
}
