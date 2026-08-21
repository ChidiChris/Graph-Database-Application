import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { entityDossier, overview, searchEntities, shortestLink } from "./graph/source";

/**
 * Data access layer.
 *
 * Each server function corresponds to a numbered query in
 * `cypher/queries.cypher`. When COGNODB_* credentials are configured and the
 * host can open a Bolt socket, the official Neo4j driver answers them against
 * CognoDB; otherwise the in-memory engine, which implements identical
 * semantics, keeps the hosted demo explorable.
 */

export const searchGraph = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) =>
    z.object({ term: z.string().max(80).default("") }).parse(data),
  )
  .handler(async ({ data }) => searchEntities(data.term));

export const fetchOverview = createServerFn({ method: "GET" }).handler(async () => overview());

export const fetchEntity = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ id: z.string().min(1).max(64) }).parse(data))
  .handler(async ({ data }) => entityDossier(data.id));

export const fetchLink = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) =>
    z.object({ fromId: z.string().min(1), toId: z.string().min(1) }).parse(data),
  )
  .handler(async ({ data }) => shortestLink(data.fromId, data.toId));
