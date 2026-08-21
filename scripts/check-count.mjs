import neo4j from "neo4j-driver";

const { COGNODB_URI, COGNODB_USER = "cognodb", COGNODB_PASSWORD } = process.env;

if (!COGNODB_URI || !COGNODB_PASSWORD) {
  console.error("Missing COGNODB_URI or COGNODB_PASSWORD in the environment.");
  process.exit(1);
}

const driver = neo4j.driver(
  COGNODB_URI,
  neo4j.auth.basic(COGNODB_USER, COGNODB_PASSWORD),
  { maxConnectionPoolSize: 5 },
);

const session = driver.session();
try {
  const nodeResult = await session.run("MATCH (n) RETURN count(n) AS total");
  const relResult = await session.run("MATCH ()-[r]->() RETURN count(r) AS total");
  console.log("Nodes:", nodeResult.records[0].get("total").toNumber());
  console.log("Relationships:", relResult.records[0].get("total").toNumber());
} finally {
  await session.close();
  await driver.close();
}
