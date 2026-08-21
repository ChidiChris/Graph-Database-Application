/**
 * Live CognoDB data source (Bolt, official Neo4j driver).
 *
 * Each exported function runs the correspondingly-numbered query from
 * `cypher/queries.cypher`, parameterised — no string-concatenated Cypher.
 *
 * The Bolt protocol needs a raw TCP socket. When the app runs on a Node host
 * with COGNODB_* configured, these functions serve every view. On the edge
 * preview runtime there is no TCP, the driver import fails, and the callers in
 * `graph.functions.ts` fall back to the in-memory engine, which implements the
 * same semantics.
 */

import type {
  ControlChain,
  EntitySummary,
  GraphView,
  SharedDirector,
} from "./engine";

type Rec = Record<string, unknown>;

let driverPromise: Promise<unknown> | null = null;

function config() {
  const uri = process.env["COGNODB_URI"];
  const password = process.env["COGNODB_PASSWORD"];
  const user = process.env["COGNODB_USER"] ?? "cognodb";
  if (!uri || !password) return null;
  return { uri, user, password };
}

export function liveConfigured(): boolean {
  return config() !== null;
}

async function getDriver(): Promise<any> {
  const cfg = config();
  if (!cfg) throw new Error("CognoDB is not configured");
  if (!driverPromise) {
    driverPromise = (async () => {
      // Variable specifier: keeps the Node-only driver out of the edge bundle.
      const specifier = "neo4j" + "-driver";
      const mod: any = await import(/* @vite-ignore */ specifier);
      const neo4j = mod.default ?? mod;
      return neo4j.driver(cfg.uri, neo4j.auth.basic(cfg.user, cfg.password), {
        maxConnectionPoolSize: 20,
      });
    })().catch((err) => {
      driverPromise = null;
      throw err;
    });
  }
  return driverPromise;
}

/** Neo4j integers arrive as { low, high }; normalise to plain JS values. */
function plain(value: any): any {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(plain);
  if (typeof value === "object") {
    if (typeof value.toNumber === "function") return value.toNumber();
    const out: Rec = {};
    for (const [k, v] of Object.entries(value)) out[k] = plain(v);
    return out;
  }
  return value;
}

async function run(cypher: string, params: Rec = {}): Promise<Rec[]> {
  const driver = await getDriver();
  const session = driver.session();
  try {
    const result = await session.run(cypher, params);
    return result.records.map((r: any) => plain(r.toObject()) as Rec);
  } finally {
    await session.close();
  }
}

const SUMMARY = `
  OPTIONAL MATCH (e)-[:REGISTERED_IN]->(j:Jurisdiction)
  OPTIONAL MATCH (e)-[:OPERATES_IN]->(s:Sector)
`;

function toSummary(r: Rec): EntitySummary {
  return {
    id: String(r["id"]),
    name: String(r["name"]),
    label: r["label"] as EntitySummary["label"],
    jurisdiction: (r["jurisdiction"] as string) ?? undefined,
    sector: (r["sector"] as string) ?? undefined,
    status: (r["status"] as EntitySummary["status"]) ?? undefined,
    pep: (r["pep"] as boolean) ?? undefined,
  };
}

/** Q1 — entity search. */
export async function searchEntities(term: string, limit = 12): Promise<EntitySummary[]> {
  const rows = await run(
    `MATCH (e)
     WHERE (e:Company OR e:Person) AND toLower(e.name) CONTAINS toLower($term)
     ${SUMMARY}
     RETURN e.id AS id, e.name AS name, labels(e)[0] AS label,
            j.name AS jurisdiction, s.name AS sector, e.status AS status, e.pep AS pep
     ORDER BY e.name
     LIMIT $limit`,
    { term, limit },
  );
  return rows.map(toSummary);
}

export async function getEntity(id: string): Promise<EntitySummary | null> {
  const rows = await run(
    `MATCH (e { id: $id })
     ${SUMMARY}
     RETURN e.id AS id, e.name AS name, labels(e)[0] AS label,
            j.name AS jurisdiction, s.name AS sector, e.status AS status, e.pep AS pep`,
    { id },
  );
  return rows[0] ? toSummary(rows[0]) : null;
}

export async function listCompanies(): Promise<EntitySummary[]> {
  const rows = await run(
    `MATCH (e:Company)
     ${SUMMARY}
     RETURN e.id AS id, e.name AS name, labels(e)[0] AS label,
            j.name AS jurisdiction, s.name AS sector, e.status AS status, e.pep AS pep
     ORDER BY e.name`,
  );
  return rows.map(toSummary);
}

/** Q2 — multi-hop ultimate beneficial owners, with compounded stake. */
export async function controlChains(companyId: string): Promise<ControlChain[]> {
  const rows = await run(
    `MATCH path = (owner)-[:OWNS*1..6]->(target:Company { id: $companyId })
     WHERE owner:Person OR NOT (()-[:OWNS]->(owner))
     WITH path, owner,
          reduce(pct = 1.0, r IN relationships(path) | pct * r.percent / 100.0) AS effective,
          length(path) AS hops
     OPTIONAL MATCH (c:Company)-[:REGISTERED_IN]->(j:Jurisdiction)
     WHERE c IN nodes(path)
     WITH owner, effective, hops, path,
          collect(DISTINCT j.name) AS jurisdictions,
          max(coalesce(j.secrecyScore, 0)) AS maxSecrecy
     RETURN owner.id AS ownerId, owner.name AS ownerName, labels(owner)[0] AS ownerLabel,
            hops, round(effective * 1000) / 10.0 AS effectivePercent,
            [n IN nodes(path) | { id: n.id, name: n.name }] AS chain,
            [r IN relationships(path) | r.percent] AS percents,
            jurisdictions, coalesce(maxSecrecy, 0) AS maxSecrecy,
            coalesce(owner.pep, false) AS pep
     ORDER BY effectivePercent DESC`,
    { companyId },
  );

  return rows.map((r) => {
    const chain = (r["chain"] as { id: string; name: string }[]) ?? [];
    const percents = (r["percents"] as number[]) ?? [];
    const steps = chain.slice(0, -1).map((node, i) => ({
      fromId: node.id,
      fromName: node.name,
      toId: chain[i + 1]!.id,
      toName: chain[i + 1]!.name,
      percent: Number(percents[i] ?? 0),
    }));
    return {
      ownerId: String(r["ownerId"]),
      ownerName: String(r["ownerName"]),
      ownerLabel: r["ownerLabel"] as ControlChain["ownerLabel"],
      hops: Number(r["hops"]),
      effective: Number(r["effectivePercent"]),
      steps,
      jurisdictions: (r["jurisdictions"] as string[]) ?? [],
      maxSecrecy: Number(r["maxSecrecy"] ?? 0),
      pep: Boolean(r["pep"]),
    };
  });
}

/** Q3 — nominee directors: people on two or more boards. */
export async function sharedDirectors(minCompanies = 2): Promise<SharedDirector[]> {
  const rows = await run(
    `MATCH (p:Person)-[d:DIRECTOR_OF]->(c:Company)
     OPTIONAL MATCH (c)-[:REGISTERED_IN]->(j:Jurisdiction)
     WITH p, collect(DISTINCT { id: c.id, name: c.name, role: coalesce(d.role, 'Director') }) AS companies,
          collect(DISTINCT j.name) AS jurisdictions
     WHERE size(companies) >= $minCompanies
     RETURN p.id AS personId, p.name AS personName,
            size(companies) AS companyCount, companies, jurisdictions
     ORDER BY companyCount DESC`,
    { minCompanies },
  );
  return rows.map((r) => ({
    personId: String(r["personId"]),
    personName: String(r["personName"]),
    companyCount: Number(r["companyCount"]),
    companies: (r["companies"] as SharedDirector["companies"]) ?? [],
    jurisdictions: (r["jurisdictions"] as string[]) ?? [],
  }));
}

/** Q4 — shortest connection between two entities across any edge type. */
export async function shortestLink(
  fromId: string,
  toId: string,
): Promise<{ path: EntitySummary[]; via: string[] } | null> {
  const rows = await run(
    `MATCH (a { id: $fromId }), (b { id: $toId })
     MATCH path = shortestPath((a)-[*..8]-(b))
     RETURN [n IN nodes(path) | { id: n.id, name: n.name, label: labels(n)[0] }] AS path,
            [r IN relationships(path) |
              CASE WHEN type(r) = 'OWNS' AND r.percent IS NOT NULL
                   THEN 'OWNS ' + toString(r.percent) + '%' ELSE type(r) END] AS via`,
    { fromId, toId },
  );
  const row = rows[0];
  if (!row) return null;
  return {
    path: (row["path"] as Rec[]).map(toSummary),
    via: (row["via"] as string[]) ?? [],
  };
}

/** Q5 — neighbourhood subgraph powering the canvas. */
export async function neighbourhood(rootId: string, depth = 2): Promise<GraphView> {
  const rows = await run(
    `MATCH (root { id: $rootId })
     OPTIONAL MATCH p = shortestPath((root)-[*1..${depth}]-(n))
     WITH collect(DISTINCT { node: n, depth: length(p) }) AS others, root
     WITH others + [{ node: root, depth: 0 }] AS entries
     UNWIND entries AS entry
     WITH entry WHERE entry.node IS NOT NULL
     WITH entry.node AS e, min(entry.depth) AS depth
     ${SUMMARY}
     RETURN e.id AS id, e.name AS name, labels(e)[0] AS label,
            j.name AS jurisdiction, s.name AS sector, e.status AS status,
            e.pep AS pep, depth`,
    { rootId },
  );

  const ids = rows.map((r) => String(r["id"]));
  const edgeRows = ids.length
    ? await run(
        `MATCH (a)-[r]->(b)
         WHERE a.id IN $ids AND b.id IN $ids
         RETURN a.id AS from, b.id AS to, type(r) AS type, r.percent AS percent`,
        { ids },
      )
    : [];

  return {
    nodes: rows.map((r) => ({ ...toSummary(r), depth: Number(r["depth"] ?? 0) })),
    edges: edgeRows.map((r) => ({
      from: String(r["from"]),
      to: String(r["to"]),
      type: r["type"] as GraphView["edges"][number]["type"],
      percent: r["percent"] == null ? undefined : Number(r["percent"]),
    })),
  };
}

/** Q6 — exposure board over operating companies. */
export async function riskBoard() {
  const companies = await run(
    `MATCH (e:Company)-[:OPERATES_IN]->(:Sector)
     ${SUMMARY}
     RETURN e.id AS id, e.name AS name, labels(e)[0] AS label,
            j.name AS jurisdiction, s.name AS sector, e.status AS status, e.pep AS pep`,
  );

  const board = await Promise.all(
    companies.map(async (row) => {
      const chains = await controlChains(String(row["id"]));
      const deepest = chains.reduce((m, c) => Math.max(m, c.hops), 0);
      const maxSecrecy = chains.reduce((m, c) => Math.max(m, c.maxSecrecy), 0);
      const pep = chains.some((c) => c.pep);
      return {
        ...toSummary(row),
        deepestChain: deepest,
        maxSecrecy,
        pepLinked: pep,
        ownerCount: chains.length,
        score: Math.min(100, Math.round(deepest * 9 + maxSecrecy * 0.6 + (pep ? 22 : 0))),
      };
    }),
  );

  return board.sort((a, b) => b.score - a.score);
}

export async function graphStats() {
  const rows = await run(
    `MATCH (n)
     WITH count(n) AS nodes,
          count(CASE WHEN n:Company THEN 1 END) AS companies,
          count(CASE WHEN n:Person THEN 1 END) AS people,
          count(CASE WHEN n:Jurisdiction THEN 1 END) AS jurisdictions
     OPTIONAL MATCH ()-[r]->()
     RETURN nodes, companies, people, jurisdictions, count(r) AS relationships`,
  );
  const r = rows[0]!;
  return {
    nodes: Number(r["nodes"]),
    relationships: Number(r["relationships"]),
    companies: Number(r["companies"]),
    people: Number(r["people"]),
    jurisdictions: Number(r["jurisdictions"]),
  };
}