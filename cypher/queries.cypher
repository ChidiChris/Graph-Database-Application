//---------------------------------------------------------------------------
// Ownership graph — application queries
//
// Every query is parameterised ($param). No Cypher is ever built by string
// concatenation in application code; parameters are passed through the
// official Neo4j driver.
// ---------------------------------------------------------------------------

// Q1 — Entity search (companies + people)
MATCH (e)
WHERE (e:Company OR e:Person) AND toLower(e.name) CONTAINS toLower($term)
OPTIONAL MATCH (e)-[:REGISTERED_IN]->(j:Jurisdiction)
OPTIONAL MATCH (e)-[:OPERATES_IN]->(s:Sector)
RETURN e.id AS id, e.name AS name, labels(e)[0] AS label,
       j.name AS jurisdiction, s.name AS sector, e.status AS status, e.pep AS pep
ORDER BY e.name
LIMIT $limit;

// ---------------------------------------------------------------------------
// Q2 — MULTI-HOP: ultimate beneficial owners of a company.
// Variable-length traversal of unknown depth up the OWNS chain. The join depth
// is a property of the data, not of the query — this is precisely what a
// relational schema cannot express without recursive CTEs and manual cycle
// handling.
// ---------------------------------------------------------------------------
MATCH path = (owner)-[:OWNS*1..6]->(target:Company { id: $companyId })
WHERE owner:Person OR NOT (()-[:OWNS]->(owner))
WITH path, owner,
     reduce(pct = 1.0, r IN relationships(path) | pct * r.percent / 100.0) AS effective,
     length(path) AS hops
OPTIONAL MATCH (c:Company)-[:REGISTERED_IN]->(j:Jurisdiction)
WHERE c IN nodes(path)
WITH owner, effective, hops, path, collect(DISTINCT j.name) AS jurisdictions,
     max(j.secrecyScore) AS maxSecrecy
RETURN owner.id AS ownerId, owner.name AS ownerName, labels(owner)[0] AS ownerLabel,
       hops, round(effective * 1000) / 10.0 AS effectivePercent,
       [n IN nodes(path) | n.name] AS chain, jurisdictions, maxSecrecy,
       coalesce(owner.pep, false) AS pep
ORDER BY effectivePercent DESC;

// ---------------------------------------------------------------------------
// Q3 — AWKWARD IN SQL: nominee directors. People sitting on multiple boards,
// with the jurisdictions those boards span, in one pass over the graph.
// ---------------------------------------------------------------------------
MATCH (p:Person)-[d:DIRECTOR_OF]->(c:Company)
OPTIONAL MATCH (c)-[:REGISTERED_IN]->(j:Jurisdiction)
WITH p, collect({ id: c.id, name: c.name, role: d.role }) AS companies,
     collect(DISTINCT j.name) AS jurisdictions
WHERE size(companies) >= $minCompanies
RETURN p.id AS personId, p.name AS personName,
       size(companies) AS companyCount, companies, jurisdictions
ORDER BY companyCount DESC;

// ---------------------------------------------------------------------------
// Q4 — Shortest connection between two apparently unrelated companies,
// across ANY relationship type. In SQL this is an unbounded self-join search.
// ---------------------------------------------------------------------------
MATCH (a { id: $fromId }), (b { id: $toId })
MATCH path = shortestPath((a)-[*..8]-(b))
RETURN [n IN nodes(path) | { id: n.id, name: n.name, label: labels(n)[0] }] AS path,
       [r IN relationships(path) | type(r)] AS via;

// ---------------------------------------------------------------------------
// Q5 — Neighbourhood subgraph for the visual canvas.
// ---------------------------------------------------------------------------
MATCH (root { id: $rootId })
CALL {
  WITH root
  MATCH path = (root)-[*1..2]-(n)
  RETURN collect(DISTINCT n) AS neighbours
}
WITH [root] + neighbours AS ns
UNWIND ns AS n
WITH collect(DISTINCT n) AS allNodes
MATCH (a)-[r]->(b)
WHERE a IN allNodes AND b IN allNodes
RETURN [n IN allNodes | { id: n.id, name: n.name, label: labels(n)[0] }] AS nodes,
       collect({ from: a.id, to: b.id, type: type(r), percent: r.percent }) AS edges;

// ---------------------------------------------------------------------------
// Q6 — Risk board: operating companies ranked by chain depth, jurisdiction
// secrecy and politically-exposed ownership.
// ---------------------------------------------------------------------------
MATCH (c:Company)-[:OPERATES_IN]->(:Sector)
OPTIONAL MATCH path = (owner)-[:OWNS*1..6]->(c)
WHERE owner:Person OR NOT (()-[:OWNS]->(owner))
OPTIONAL MATCH (h:Company)-[:REGISTERED_IN]->(j:Jurisdiction)
WHERE h IN nodes(path)
RETURN c.id AS id, c.name AS name,
       max(length(path)) AS deepestChain,
       max(j.secrecyScore) AS maxSecrecy,
       any(o IN collect(owner) WHERE o.pep) AS pepLinked,
       count(DISTINCT owner) AS ownerCount
ORDER BY deepestChain DESC;
