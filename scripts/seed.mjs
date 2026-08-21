/**
 * Seed the CognoDB instance with the ownership graph.
 *
 * Usage (Node 20+):
 *   npm i neo4j-driver
 *   COGNODB_URI="bolt+s://<instance>.databases.cognodb.cloud" \
 *   COGNODB_USER="cognodb" \
 *   COGNODB_PASSWORD="<password>" \
 *   node scripts/seed.mjs
 *
 * Credentials are read from the environment only — never committed.
 */

import neo4j from "neo4j-driver";
import { nodes, rels } from "../src/lib/graph/dataset.ts";

const { COGNODB_URI, COGNODB_USER = "cognodb", COGNODB_PASSWORD } = process.env;

if (!COGNODB_URI || !COGNODB_PASSWORD) {
  console.error("Missing COGNODB_URI or COGNODB_PASSWORD in the environment.");
  process.exit(1);
}

const driver = neo4j.driver(
  COGNODB_URI,
  neo4j.auth.basic(COGNODB_USER, COGNODB_PASSWORD),
  { maxConnectionPoolSize: 20 },
);

const CONSTRAINTS = [
  "CREATE CONSTRAINT company_id IF NOT EXISTS FOR (c:Company) REQUIRE c.id IS UNIQUE",
  "CREATE CONSTRAINT person_id IF NOT EXISTS FOR (p:Person) REQUIRE p.id IS UNIQUE",
  "CREATE CONSTRAINT jurisdiction_id IF NOT EXISTS FOR (j:Jurisdiction) REQUIRE j.id IS UNIQUE",
  "CREATE CONSTRAINT sector_id IF NOT EXISTS FOR (s:Sector) REQUIRE s.id IS UNIQUE",
];

async function main() {
  await driver.getServerInfo();
  console.log("Connected to CognoDB.");

  const session = driver.session();
  try {
    await session.run("MATCH (n) DETACH DELETE n");
    for (const c of CONSTRAINTS) await session.run(c);

    // Nodes — one parameterised batch per label.
    for (const label of ["Company", "Person", "Jurisdiction", "Sector"]) {
      const batch = nodes.filter((n) => n.label === label);
      await session.run(
        `UNWIND $batch AS row
         CREATE (n:${label})
         SET n = row.props`,
        { batch: batch.map(({ label: _l, ...props }) => ({ props })) },
      );
      console.log(`  ${label}: ${batch.length}`);
    }

    // Relationships — one parameterised batch per type.
    const types = [...new Set(rels.map((r) => r.type))];
    for (const type of types) {
      const batch = rels.filter((r) => r.type === type);
      await session.run(
        `UNWIND $batch AS row
         MATCH (a { id: row.from }), (b { id: row.to })
         CREATE (a)-[r:${type}]->(b)
         SET r = row.props`,
        {
          batch: batch.map(({ from, to, type: _t, ...props }) => ({ from, to, props })),
        },
      );
      console.log(`  ${type}: ${batch.length}`);
    }

    const { records } = await session.run(
      "MATCH (n) RETURN count(n) AS nodes UNION ALL MATCH ()-[r]->() RETURN count(r) AS nodes",
    );
    console.log("Seed complete:", records.map((r) => r.get("nodes").toString()).join(" nodes / "), "relationships");
  } finally {
    await session.close();
    await driver.close();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});