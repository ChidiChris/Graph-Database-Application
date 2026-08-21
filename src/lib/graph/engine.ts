/**
 * In-memory graph engine.
 *
 * Mirrors, one-for-one, the Cypher queries in `cypher/queries.cypher`.
 * It is the fallback data source used when no CognoDB connection is
 * configured, so the app is fully explorable without a live database.
 */

import { nodes, rels, nodeById, type GraphNode, type GraphRel } from "./dataset";

export interface EntitySummary {
  id: string;
  name: string;
  label: GraphNode["label"];
  jurisdiction?: string | undefined;
  sector?: string | undefined;
  status?: GraphNode["status"] | undefined;
  pep?: boolean | undefined;
}

export interface ChainStep {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  percent: number;
}

export interface ControlChain {
  ownerId: string;
  ownerName: string;
  ownerLabel: GraphNode["label"];
  hops: number;
  /** Product of the percentages along the chain, 0-100 */
  effective: number;
  steps: ChainStep[];
  jurisdictions: string[];
  maxSecrecy: number;
  pep: boolean;
}

export interface SharedDirector {
  personId: string;
  personName: string;
  companyCount: number;
  companies: { id: string; name: string; role: string }[];
  jurisdictions: string[];
}

export interface GraphView {
  nodes: (EntitySummary & { depth: number })[];
  edges: { from: string; to: string; type: GraphRel["type"]; percent?: number | undefined }[];
}

const out = new Map<string, GraphRel[]>();
const inc = new Map<string, GraphRel[]>();
for (const r of rels) {
  if (!out.has(r.from)) out.set(r.from, []);
  if (!inc.has(r.to)) inc.set(r.to, []);
  out.get(r.from)!.push(r);
  inc.get(r.to)!.push(r);
}

const outgoing = (id: string, type: GraphRel["type"]) =>
  (out.get(id) ?? []).filter((r) => r.type === type);
const incoming = (id: string, type: GraphRel["type"]) =>
  (inc.get(id) ?? []).filter((r) => r.type === type);

function jurisdictionOf(companyId: string): GraphNode | undefined {
  const rel = outgoing(companyId, "REGISTERED_IN")[0];
  return rel ? nodeById.get(rel.to) : undefined;
}

function sectorOf(companyId: string): GraphNode | undefined {
  const rel = outgoing(companyId, "OPERATES_IN")[0];
  return rel ? nodeById.get(rel.to) : undefined;
}

export function toSummary(node: GraphNode): EntitySummary {
  return {
    id: node.id,
    name: node.name,
    label: node.label,
    status: node.status,
    pep: node.pep,
    jurisdiction: node.label === "Company" ? jurisdictionOf(node.id)?.name : undefined,
    sector: node.label === "Company" ? sectorOf(node.id)?.name : undefined,
  };
}

/** Q1 — full-text-ish entity search across companies and people. */
export function searchEntities(term: string, limit = 12): EntitySummary[] {
  const q = term.trim().toLowerCase();
  const pool = nodes.filter((n) => n.label === "Company" || n.label === "Person");
  const matched = q ? pool.filter((n) => n.name.toLowerCase().includes(q)) : pool;
  return matched
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, limit)
    .map(toSummary);
}

export function getEntity(id: string): EntitySummary | null {
  const node = nodeById.get(id);
  return node ? toSummary(node) : null;
}

export function listCompanies(): EntitySummary[] {
  return nodes
    .filter((n) => n.label === "Company")
    .map(toSummary)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Q2 — variable-length upstream traversal: every ultimate owner of a target
 * company, following OWNS relationships up to `maxHops` levels.
 * This is the query a relational schema handles badly: the join depth is
 * data-dependent, not known at query-authoring time.
 */
export function controlChains(targetId: string, maxHops = 6): ControlChain[] {
  const results: ControlChain[] = [];

  const walk = (currentId: string, steps: ChainStep[], seen: Set<string>) => {
    const owners = incoming(currentId, "OWNS");
    if (owners.length === 0 || steps.length >= maxHops) {
      if (steps.length > 0) results.push(buildChain(steps));
      return;
    }
    for (const rel of owners) {
      if (seen.has(rel.from)) continue;
      const owner = nodeById.get(rel.from);
      if (!owner) continue;
      const step: ChainStep = {
        fromId: owner.id,
        fromName: owner.name,
        toId: currentId,
        toName: nodeById.get(currentId)?.name ?? currentId,
        percent: rel.percent ?? 0,
      };
      const nextSteps = [step, ...steps];
      if (owner.label === "Person") {
        results.push(buildChain(nextSteps));
        continue;
      }
      walk(owner.id, nextSteps, new Set([...seen, owner.id]));
    }
  };

  walk(targetId, [], new Set([targetId]));

  return results
    .sort((a, b) => b.effective - a.effective)
    .filter((c, i, arr) => arr.findIndex((o) => o.ownerId === c.ownerId && o.hops === c.hops) === i);
}

function buildChain(steps: ChainStep[]): ControlChain {
  const owner = nodeById.get(steps[0]!.fromId)!;
  const effective = steps.reduce((acc, s) => (acc * s.percent) / 100, 100);
  const jurisdictions: string[] = [];
  let maxSecrecy = 0;
  for (const s of steps) {
    const j = jurisdictionOf(s.fromId);
    if (j && !jurisdictions.includes(j.name)) {
      jurisdictions.push(j.name);
      maxSecrecy = Math.max(maxSecrecy, j.secrecyScore ?? 0);
    }
  }
  return {
    ownerId: owner.id,
    ownerName: owner.name,
    ownerLabel: owner.label,
    hops: steps.length,
    effective: Math.round(effective * 10) / 10,
    steps,
    jurisdictions,
    maxSecrecy,
    pep: owner.pep === true,
  };
}

/**
 * Q3 — multi-hop pattern: people who sit on the boards of two or more
 * companies, ranked by reach. Surfaces nominee directors.
 */
export function sharedDirectors(minCompanies = 2): SharedDirector[] {
  const people = nodes.filter((n) => n.label === "Person");
  return people
    .map((p) => {
      const seats = outgoing(p.id, "DIRECTOR_OF");
      const companies = seats.map((s) => ({
        id: s.to,
        name: nodeById.get(s.to)?.name ?? s.to,
        role: s.role ?? "Director",
      }));
      const jurisdictions = Array.from(
        new Set(companies.map((c) => jurisdictionOf(c.id)?.name).filter(Boolean) as string[]),
      );
      return {
        personId: p.id,
        personName: p.name,
        companyCount: companies.length,
        companies,
        jurisdictions,
      };
    })
    .filter((d) => d.companyCount >= minCompanies)
    .sort((a, b) => b.companyCount - a.companyCount);
}

/**
 * Q4 — two companies that appear unrelated on paper: find the shortest
 * connecting path through any relationship type.
 */
export function shortestLink(aId: string, bId: string): { path: EntitySummary[]; via: string[] } | null {
  if (aId === bId) return null;
  const queue: string[][] = [[aId]];
  const visited = new Set([aId]);

  while (queue.length) {
    const path = queue.shift()!;
    const tail = path[path.length - 1]!;
    const neighbours = [...(out.get(tail) ?? []), ...(inc.get(tail) ?? [])];
    for (const rel of neighbours) {
      const next = rel.from === tail ? rel.to : rel.from;
      if (visited.has(next)) continue;
      const nextPath = [...path, next];
      if (next === bId) {
        return {
          path: nextPath.map((id) => toSummary(nodeById.get(id)!)),
          via: nextPath.slice(1).map((_, i) => edgeLabel(nextPath[i]!, nextPath[i + 1]!)),
        };
      }
      visited.add(next);
      queue.push(nextPath);
    }
  }
  return null;
}

function edgeLabel(a: string, b: string): string {
  const rel = rels.find(
    (r) => (r.from === a && r.to === b) || (r.from === b && r.to === a),
  );
  if (!rel) return "LINKED";
  return rel.type === "OWNS" && rel.percent ? `OWNS ${rel.percent}%` : rel.type;
}

/** Neighbourhood subgraph used to draw the canvas. */
export function neighbourhood(rootId: string, depth = 2): GraphView {
  const depths = new Map<string, number>([[rootId, 0]]);
  const frontier = [rootId];

  for (let d = 0; d < depth; d++) {
    const next: string[] = [];
    for (const id of frontier) {
      const neighbours = [...(out.get(id) ?? []), ...(inc.get(id) ?? [])];
      for (const rel of neighbours) {
        const other = rel.from === id ? rel.to : rel.from;
        if (!depths.has(other)) {
          depths.set(other, d + 1);
          next.push(other);
        }
      }
    }
    frontier.length = 0;
    frontier.push(...next);
  }

  const included = new Set(depths.keys());
  return {
    nodes: Array.from(depths.entries()).map(([id, d]) => ({
      ...toSummary(nodeById.get(id)!),
      depth: d,
    })),
    edges: rels
      .filter((r) => included.has(r.from) && included.has(r.to))
      .map((r) => ({ from: r.from, to: r.to, type: r.type, percent: r.percent })),
  };
}

/** Portfolio-level risk board: exposure of operating companies to secrecy jurisdictions. */
export function riskBoard() {
  return nodes
    .filter((n) => n.label === "Company" && outgoing(n.id, "OPERATES_IN").length > 0)
    .map((c) => {
      const chains = controlChains(c.id);
      const deepest = chains.reduce((m, ch) => Math.max(m, ch.hops), 0);
      const maxSecrecy = chains.reduce((m, ch) => Math.max(m, ch.maxSecrecy), 0);
      const pep = chains.some((ch) => ch.pep);
      const score = Math.min(
        100,
        Math.round(deepest * 9 + maxSecrecy * 0.6 + (pep ? 22 : 0)),
      );
      return {
        ...toSummary(c),
        deepestChain: deepest,
        maxSecrecy,
        pepLinked: pep,
        ownerCount: chains.length,
        score,
      };
    })
    .sort((a, b) => b.score - a.score);
}

export function graphStats() {
  return {
    nodes: nodes.length,
    relationships: rels.length,
    companies: nodes.filter((n) => n.label === "Company").length,
    people: nodes.filter((n) => n.label === "Person").length,
    jurisdictions: nodes.filter((n) => n.label === "Jurisdiction").length,
  };
}