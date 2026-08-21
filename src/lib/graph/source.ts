/**
 * Data source selector.
 *
 * If COGNODB_* credentials are present and the runtime can open a Bolt socket,
 * every query is answered by CognoDB through the official Neo4j driver.
 * Otherwise (edge runtime, no TCP) the identical in-memory engine answers, so
 * the app is always explorable.
 */

import * as engine from "./engine";

type Live = typeof import("./cognodb.server");

let liveModule: Promise<Live | null> | null = null;
let liveBroken = false;

async function getLive(): Promise<Live | null> {
  if (liveBroken) return null;
  if (!process.env["COGNODB_URI"] || !process.env["COGNODB_PASSWORD"]) return null;
  if (!liveModule) {
    liveModule = import("./cognodb.server").catch(() => {
      liveBroken = true;
      return null;
    });
  }
  return liveModule;
}

async function pick<T>(
  run: (db: Live) => Promise<T>,
  fallback: () => T,
): Promise<{ value: T; source: "cognodb" | "memory" }> {
  const db = await getLive();
  if (db) {
    try {
      return { value: await run(db), source: "cognodb" };
    } catch (err) {
      liveBroken = true;
      console.warn("CognoDB unavailable, using in-memory engine:", (err as Error).message);
    }
  }
  return { value: fallback(), source: "memory" };
}

export async function searchEntities(term: string) {
  return (await pick((db) => db.searchEntities(term), () => engine.searchEntities(term))).value;
}

export async function overview() {
  const [stats, risk, directors, companies] = await Promise.all([
    pick((db) => db.graphStats(), () => engine.graphStats()),
    pick((db) => db.riskBoard(), () => engine.riskBoard()),
    pick((db) => db.sharedDirectors(2), () => engine.sharedDirectors(2)),
    pick((db) => db.listCompanies(), () => engine.listCompanies()),
  ]);
  return {
    stats: stats.value,
    risk: risk.value,
    directors: directors.value,
    companies: companies.value,
    source: stats.source,
  };
}

export async function entityDossier(id: string) {
  const entity = (await pick((db) => db.getEntity(id), () => engine.getEntity(id))).value;
  if (!entity) return null;
  const [chains, graph, directors] = await Promise.all([
    pick((db) => db.controlChains(id), () => engine.controlChains(id)),
    pick((db) => db.neighbourhood(id, 2), () => engine.neighbourhood(id, 2)),
    pick((db) => db.sharedDirectors(1), () => engine.sharedDirectors(1)),
  ]);
  return {
    entity,
    chains: chains.value,
    graph: graph.value,
    directors: directors.value.filter(
      (d) => d.companies.some((c) => c.id === id) || d.personId === id,
    ),
    source: chains.source,
  };
}

export async function shortestLink(fromId: string, toId: string) {
  return (
    await pick(
      (db) => db.shortestLink(fromId, toId),
      () => engine.shortestLink(fromId, toId),
    )
  ).value;
}
