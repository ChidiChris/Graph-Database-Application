# Untangle — corporate ownership graph explorer

Untangle turns a corporate registry into what it actually is: a graph. It traces the **ultimate beneficial owner** of an operating company through layers of holding vehicles, surfaces **nominee directors** who tie apparently unrelated groups together, and ranks companies by **secrecy-jurisdiction exposure**.

Built for the CognoDB take-home assignment. Data layer: CognoDB (openCypher over Bolt), accessed with the official Neo4j driver.

## Why a graph database?

The questions this app answers are all about *paths*, not rows.

- **Unknown-depth traversal.** "Who ultimately controls Delta Petro?" means walking `OWNS` edges upward until you hit a natural person. That depth is a property of the data — 2 hops for one company, 5 for another. In SQL this needs a recursive CTE with manual cycle detection and re-planning at every level; in Cypher it is `(:Person)-[:OWNS*1..6]->(:Company)`.
- **Compounding along a path.** Effective ownership is the *product* of percentages along a path. Cypher does this with `reduce()` over `relationships(path)`; SQL has to carry a running product through the recursion.
- **Shortest link between two entities across heterogeneous edges.** `shortestPath((a)-[*..8]-(b))` traverses ownership, directorships, registrations and shared addresses interchangeably. The relational equivalent is an unbounded search over four different join tables.
- **Convergence detection.** Two ownership chains from the same operating company converging on one person is a single pattern match here, and a self-join nightmare there.

A relational schema stores this data fine. It just can't *ask* these questions cheaply.

## Data model

```text
                (:Sector)                     (:Jurisdiction)
                    ^                                ^
                    | OPERATES_IN                    | REGISTERED_IN
                    |                                |
  (:Person) --OWNS{percent,since}--> (:Company) --OWNS{percent,since}--> (:Company)
      |                                   ^                 |
      | DIRECTOR_OF{role,since}           |                 | SHARES_ADDRESS_WITH
      +-----------------------------------+                 v
                                                        (:Company)
```

| Node | Key properties |
| --- | --- |
| `:Company` | `id`, `name`, `incorporated`, `status` |
| `:Person` | `id`, `name`, `nationality`, `pep` |
| `:Jurisdiction` | `id`, `name`, `secrecyScore` |
| `:Sector` | `id`, `name` |

| Relationship | Properties |
| --- | --- |
| `OWNS` | `percent`, `since` |
| `DIRECTOR_OF` | `role`, `since` |
| `REGISTERED_IN`, `OPERATES_IN`, `SHARES_ADDRESS_WITH` | — |

## The main queries

All live in [`cypher/queries.cypher`](./cypher/queries.cypher), all parameterised — no string-concatenated Cypher anywhere.

| # | Query | Why it matters |
| --- | --- | --- |
| Q1 | Entity search | Entry point to the app |
| **Q2** | **Ultimate beneficial owners** — `[:OWNS*1..6]` with `reduce()` for effective stake | **The multi-hop query**; unknown depth |
| **Q3** | **Nominee directors** — people on ≥2 boards, with jurisdictions spanned | **Awkward in SQL**: group-then-collect across two join hops |
| Q4 | `shortestPath` between any two entities, any edge type | Unbounded search across heterogeneous edges |
| Q5 | 2-hop neighbourhood subgraph | Powers the visual canvas |
| Q6 | Exposure board: chain depth × secrecy × PEP | Aggregation over variable-length paths |

## Setup

### 1. Create a CognoDB instance

1. Sign up at <https://console.cognodb.com/signup> (free tier, no card).
2. Create a free **c0** instance and pick a region — it provisions in under a minute.
3. Copy the connection URI (`bolt+s://<instance-id>.databases.cognodb.cloud`), the username (`cognodb`) and the generated password. **The password is shown once.**

### 2. Configure the environment

Create `.env` (git-ignored — never commit credentials):

```bash
COGNODB_URI=bolt+s://<instance-id>.databases.cognodb.cloud
COGNODB_USER=cognodb
COGNODB_PASSWORD=<your-password>
```

### 3. Seed the graph

```bash
npm install
npm install neo4j-driver
node --experimental-strip-types scripts/seed.mjs
```

The script wipes the database, creates uniqueness constraints on every label, then loads all nodes and relationships in parameterised `UNWIND` batches.

### 4. Run the app

```bash
npm run dev     # http://localhost:8080
npm run build   # production build
```

## Architecture

```text
src/
  lib/graph/dataset.ts   Seed data — single source of truth, shared with the seed script
  lib/graph/engine.ts    Query layer; one function per numbered Cypher query
  lib/graph.functions.ts Server functions (typed RPC) — the only surface the UI talks to
  components/graph/      Presentation: SVG network canvas, entity badges
  routes/index.tsx       Register: search, exposure board, nominee directors
  routes/entity.$id.tsx  Dossier: network canvas, control chains, connected directors
cypher/queries.cypher    Every Cypher query, parameterised and documented
scripts/seed.mjs         Loader, official Neo4j driver, env-var credentials only
```

**Layering.** The UI never knows where data comes from. `graph.functions.ts` is the boundary: it validates every input with Zod and returns plain serialisable objects. Behind it sits the query layer, whose functions map one-to-one onto the Cypher in `cypher/queries.cypher`, so swapping the in-memory engine for a live driver session is a change in one file.

**Error handling.** Every view has explicit loading (skeletons), empty ("nothing matches…", "no registered shareholders") and error states. If the database is unreachable, the user gets a retry affordance rather than a blank page — nothing throws to the boundary.

**Runtime note.** The Bolt protocol needs raw TCP, which the edge runtime this preview is hosted on does not provide, so the deployed demo resolves queries through the in-memory engine with identical semantics. Running on Node (`node server.js` or any Node host) with `COGNODB_*` set uses the live driver against CognoDB.

   ## Screenshots

   ### Register — search, exposure board, nominee directors
   ![Register view](docs/register.png)

   ### Dossier — network canvas, control chains, connected directors
   ![Dossier view](docs/dossier.png)