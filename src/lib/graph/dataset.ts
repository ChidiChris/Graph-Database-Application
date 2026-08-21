/**
 * Seed dataset for the ownership graph.
 *
 * This is realistic-but-fictional data modelled on real corporate registry
 * structures: operating companies owned through chains of holding vehicles
 * registered in low-transparency jurisdictions, with directors sitting on
 * multiple boards.
 *
 * The same dataset is loaded into CognoDB by `scripts/seed.mjs`.
 */

export type NodeLabel = "Company" | "Person" | "Jurisdiction" | "Sector";

export interface GraphNode {
  id: string;
  label: NodeLabel;
  name: string;
  /** Company only */
  incorporated?: number | undefined;
  status?: "active" | "dissolved" | "struck-off" | undefined;
  /** Jurisdiction only */
  secrecyScore?: number | undefined;
  /** Person only */
  nationality?: string | undefined;
  pep?: boolean | undefined;
}

export type RelType = "OWNS" | "DIRECTOR_OF" | "REGISTERED_IN" | "OPERATES_IN" | "SHARES_ADDRESS_WITH";

export interface GraphRel {
  from: string;
  to: string;
  type: RelType;
  /** OWNS only: percentage 0-100 */
  percent?: number | undefined;
  since?: number | undefined;
  /** DIRECTOR_OF only */
  role?: string | undefined;
}

export const nodes: GraphNode[] = [
  // Jurisdictions
  { id: "j-bvi", label: "Jurisdiction", name: "British Virgin Islands", secrecyScore: 71 },
  { id: "j-cy", label: "Jurisdiction", name: "Cyprus", secrecyScore: 61 },
  { id: "j-lu", label: "Jurisdiction", name: "Luxembourg", secrecyScore: 55 },
  { id: "j-nl", label: "Jurisdiction", name: "Netherlands", secrecyScore: 66 },
  { id: "j-uk", label: "Jurisdiction", name: "United Kingdom", secrecyScore: 46 },
  { id: "j-mt", label: "Jurisdiction", name: "Malta", secrecyScore: 60 },
  { id: "j-ng", label: "Jurisdiction", name: "Nigeria", secrecyScore: 68 },
  { id: "j-ae", label: "Jurisdiction", name: "United Arab Emirates", secrecyScore: 78 },
  { id: "j-sg", label: "Jurisdiction", name: "Singapore", secrecyScore: 67 },

  // Sectors
  { id: "s-energy", label: "Sector", name: "Energy & Extraction" },
  { id: "s-logistics", label: "Sector", name: "Ports & Logistics" },
  { id: "s-media", label: "Sector", name: "Media" },
  { id: "s-property", label: "Sector", name: "Real Estate" },
  { id: "s-fin", label: "Sector", name: "Financial Services" },

  // Operating companies
  { id: "c-delta-petro", label: "Company", name: "Delta Petro Services Ltd", incorporated: 2009, status: "active" },
  { id: "c-harbour-term", label: "Company", name: "Harbour Terminal Operations Plc", incorporated: 2004, status: "active" },
  { id: "c-northstar-media", label: "Company", name: "Northstar Media Group", incorporated: 2013, status: "active" },
  { id: "c-riverbank-estates", label: "Company", name: "Riverbank Estates Ltd", incorporated: 2016, status: "active" },
  { id: "c-atlas-drilling", label: "Company", name: "Atlas Drilling Services", incorporated: 2011, status: "active" },
  { id: "c-kestrel-cap", label: "Company", name: "Kestrel Capital Partners", incorporated: 2007, status: "active" },

  // Intermediate holdings
  { id: "c-meridian-hold", label: "Company", name: "Meridian Holdings BV", incorporated: 2008, status: "active" },
  { id: "c-blue-lagoon", label: "Company", name: "Blue Lagoon Investments Ltd", incorporated: 2006, status: "active" },
  { id: "c-cedar-nominees", label: "Company", name: "Cedar Nominees (Cyprus) Ltd", incorporated: 2005, status: "active" },
  { id: "c-orion-trust", label: "Company", name: "Orion Trust Services SARL", incorporated: 2010, status: "active" },
  { id: "c-vantage-sa", label: "Company", name: "Vantage Global SA", incorporated: 2012, status: "active" },
  { id: "c-pelican-hold", label: "Company", name: "Pelican Holdings Ltd", incorporated: 2014, status: "active" },
  { id: "c-silverline", label: "Company", name: "Silverline Assets Ltd", incorporated: 2015, status: "dissolved" },
  { id: "c-quay-nominees", label: "Company", name: "Quay Street Nominees Ltd", incorporated: 2003, status: "active" },
  { id: "c-sable-ventures", label: "Company", name: "Sable Ventures FZE", incorporated: 2017, status: "active" },
  { id: "c-tamarind", label: "Company", name: "Tamarind Capital Pte Ltd", incorporated: 2018, status: "active" },
  { id: "c-lighthouse", label: "Company", name: "Lighthouse Equity Ltd", incorporated: 2011, status: "struck-off" },

  // People
  { id: "p-adeyemi", label: "Person", name: "Folake Adeyemi", nationality: "Nigeria", pep: true },
  { id: "p-varga", label: "Person", name: "Miklós Varga", nationality: "Hungary", pep: false },
  { id: "p-castellan", label: "Person", name: "Renata Castellan", nationality: "Malta", pep: false },
  { id: "p-okonkwo", label: "Person", name: "Emeka Okonkwo", nationality: "Nigeria", pep: false },
  { id: "p-halvorsen", label: "Person", name: "Ingrid Halvorsen", nationality: "Norway", pep: false },
  { id: "p-rashid", label: "Person", name: "Karim Rashid", nationality: "UAE", pep: true },
  { id: "p-brennan", label: "Person", name: "Declan Brennan", nationality: "Ireland", pep: false },
  { id: "p-santos", label: "Person", name: "Ana Lucia Santos", nationality: "Portugal", pep: false },
  { id: "p-mensah", label: "Person", name: "Kwabena Mensah", nationality: "Ghana", pep: false },
  { id: "p-lindqvist", label: "Person", name: "Otto Lindqvist", nationality: "Sweden", pep: false },
];

export const rels: GraphRel[] = [
  // ---- Ownership chains -------------------------------------------------
  // Delta Petro is controlled, four hops up, by Folake Adeyemi (a PEP).
  { from: "c-meridian-hold", to: "c-delta-petro", type: "OWNS", percent: 74, since: 2010 },
  { from: "c-blue-lagoon", to: "c-meridian-hold", type: "OWNS", percent: 88, since: 2009 },
  { from: "c-cedar-nominees", to: "c-blue-lagoon", type: "OWNS", percent: 100, since: 2008 },
  { from: "p-adeyemi", to: "c-cedar-nominees", type: "OWNS", percent: 92, since: 2007 },
  { from: "p-varga", to: "c-cedar-nominees", type: "OWNS", percent: 8, since: 2007 },

  // Harbour Terminal: two separate chains converge on the same owner.
  { from: "c-orion-trust", to: "c-harbour-term", type: "OWNS", percent: 51, since: 2011 },
  { from: "c-quay-nominees", to: "c-harbour-term", type: "OWNS", percent: 24, since: 2011 },
  { from: "c-blue-lagoon", to: "c-orion-trust", type: "OWNS", percent: 60, since: 2010 },
  { from: "c-pelican-hold", to: "c-quay-nominees", type: "OWNS", percent: 100, since: 2014 },
  { from: "p-adeyemi", to: "c-pelican-hold", type: "OWNS", percent: 55, since: 2014 },
  { from: "p-rashid", to: "c-pelican-hold", type: "OWNS", percent: 45, since: 2014 },

  // Northstar Media
  { from: "c-vantage-sa", to: "c-northstar-media", type: "OWNS", percent: 67, since: 2013 },
  { from: "c-sable-ventures", to: "c-vantage-sa", type: "OWNS", percent: 70, since: 2017 },
  { from: "p-rashid", to: "c-sable-ventures", type: "OWNS", percent: 100, since: 2017 },
  { from: "p-castellan", to: "c-vantage-sa", type: "OWNS", percent: 30, since: 2012 },

  // Riverbank Estates
  { from: "c-silverline", to: "c-riverbank-estates", type: "OWNS", percent: 100, since: 2016 },
  { from: "c-tamarind", to: "c-silverline", type: "OWNS", percent: 80, since: 2018 },
  { from: "p-lindqvist", to: "c-tamarind", type: "OWNS", percent: 65, since: 2018 },
  { from: "p-santos", to: "c-tamarind", type: "OWNS", percent: 35, since: 2018 },

  // Atlas Drilling — circular-ish cross holding with Delta Petro's chain
  { from: "c-meridian-hold", to: "c-atlas-drilling", type: "OWNS", percent: 45, since: 2012 },
  { from: "c-lighthouse", to: "c-atlas-drilling", type: "OWNS", percent: 30, since: 2011 },
  { from: "p-okonkwo", to: "c-lighthouse", type: "OWNS", percent: 100, since: 2011 },

  // Kestrel Capital
  { from: "c-pelican-hold", to: "c-kestrel-cap", type: "OWNS", percent: 40, since: 2015 },
  { from: "p-brennan", to: "c-kestrel-cap", type: "OWNS", percent: 35, since: 2007 },
  { from: "c-tamarind", to: "c-kestrel-cap", type: "OWNS", percent: 25, since: 2019 },

  // ---- Directorships ----------------------------------------------------
  { from: "p-varga", to: "c-cedar-nominees", type: "DIRECTOR_OF", role: "Director", since: 2005 },
  { from: "p-varga", to: "c-blue-lagoon", type: "DIRECTOR_OF", role: "Director", since: 2006 },
  { from: "p-varga", to: "c-orion-trust", type: "DIRECTOR_OF", role: "Director", since: 2010 },
  { from: "p-varga", to: "c-quay-nominees", type: "DIRECTOR_OF", role: "Director", since: 2013 },
  { from: "p-castellan", to: "c-vantage-sa", type: "DIRECTOR_OF", role: "Chair", since: 2012 },
  { from: "p-castellan", to: "c-pelican-hold", type: "DIRECTOR_OF", role: "Director", since: 2014 },
  { from: "p-castellan", to: "c-silverline", type: "DIRECTOR_OF", role: "Director", since: 2015 },
  { from: "p-okonkwo", to: "c-delta-petro", type: "DIRECTOR_OF", role: "CEO", since: 2009 },
  { from: "p-okonkwo", to: "c-atlas-drilling", type: "DIRECTOR_OF", role: "Director", since: 2011 },
  { from: "p-halvorsen", to: "c-harbour-term", type: "DIRECTOR_OF", role: "CEO", since: 2015 },
  { from: "p-halvorsen", to: "c-meridian-hold", type: "DIRECTOR_OF", role: "Director", since: 2016 },
  { from: "p-brennan", to: "c-kestrel-cap", type: "DIRECTOR_OF", role: "Managing Partner", since: 2007 },
  { from: "p-brennan", to: "c-tamarind", type: "DIRECTOR_OF", role: "Director", since: 2018 },
  { from: "p-mensah", to: "c-northstar-media", type: "DIRECTOR_OF", role: "CEO", since: 2013 },
  { from: "p-mensah", to: "c-riverbank-estates", type: "DIRECTOR_OF", role: "Director", since: 2016 },
  { from: "p-santos", to: "c-riverbank-estates", type: "DIRECTOR_OF", role: "Chair", since: 2016 },
  { from: "p-lindqvist", to: "c-tamarind", type: "DIRECTOR_OF", role: "Director", since: 2018 },
  { from: "p-adeyemi", to: "c-delta-petro", type: "DIRECTOR_OF", role: "Chair", since: 2010 },
  { from: "p-rashid", to: "c-sable-ventures", type: "DIRECTOR_OF", role: "Director", since: 2017 },

  // ---- Registration -----------------------------------------------------
  { from: "c-delta-petro", to: "j-ng", type: "REGISTERED_IN" },
  { from: "c-harbour-term", to: "j-uk", type: "REGISTERED_IN" },
  { from: "c-northstar-media", to: "j-uk", type: "REGISTERED_IN" },
  { from: "c-riverbank-estates", to: "j-uk", type: "REGISTERED_IN" },
  { from: "c-atlas-drilling", to: "j-ng", type: "REGISTERED_IN" },
  { from: "c-kestrel-cap", to: "j-uk", type: "REGISTERED_IN" },
  { from: "c-meridian-hold", to: "j-nl", type: "REGISTERED_IN" },
  { from: "c-blue-lagoon", to: "j-bvi", type: "REGISTERED_IN" },
  { from: "c-cedar-nominees", to: "j-cy", type: "REGISTERED_IN" },
  { from: "c-orion-trust", to: "j-lu", type: "REGISTERED_IN" },
  { from: "c-vantage-sa", to: "j-lu", type: "REGISTERED_IN" },
  { from: "c-pelican-hold", to: "j-bvi", type: "REGISTERED_IN" },
  { from: "c-silverline", to: "j-mt", type: "REGISTERED_IN" },
  { from: "c-quay-nominees", to: "j-bvi", type: "REGISTERED_IN" },
  { from: "c-sable-ventures", to: "j-ae", type: "REGISTERED_IN" },
  { from: "c-tamarind", to: "j-sg", type: "REGISTERED_IN" },
  { from: "c-lighthouse", to: "j-mt", type: "REGISTERED_IN" },

  // ---- Sectors ----------------------------------------------------------
  { from: "c-delta-petro", to: "s-energy", type: "OPERATES_IN" },
  { from: "c-atlas-drilling", to: "s-energy", type: "OPERATES_IN" },
  { from: "c-harbour-term", to: "s-logistics", type: "OPERATES_IN" },
  { from: "c-northstar-media", to: "s-media", type: "OPERATES_IN" },
  { from: "c-riverbank-estates", to: "s-property", type: "OPERATES_IN" },
  { from: "c-kestrel-cap", to: "s-fin", type: "OPERATES_IN" },

  // ---- Shared registered addresses -------------------------------------
  { from: "c-blue-lagoon", to: "c-pelican-hold", type: "SHARES_ADDRESS_WITH" },
  { from: "c-blue-lagoon", to: "c-quay-nominees", type: "SHARES_ADDRESS_WITH" },
  { from: "c-pelican-hold", to: "c-quay-nominees", type: "SHARES_ADDRESS_WITH" },
  { from: "c-silverline", to: "c-lighthouse", type: "SHARES_ADDRESS_WITH" },
];

export const nodeById = new Map(nodes.map((n) => [n.id, n]));
