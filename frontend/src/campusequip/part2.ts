/**
 * Part 2 of the CampusEquip project (axes 3 and 4, subject of 31 October 2026): the field events, their MongoDB
 * history, the Redis cache and incident ranking, the Airflow DAG and the attempts kept in TimescaleDB.
 * Everything is computed in the browser from the kit's event generator (generer_evenements.py, ported below)
 * and the contracts accepted by part 1. Nothing connects to a server: the experience illustrates the rules
 * of the subject, it is not the proof of a laboratory run.
 */
import { amount, batches, campusOf, commit, daily, emptyDB, included, refs, type DB } from "./model";

/** The first load of part 1 (propre-1): its accepted contracts are the export the generator reads. */
export const baseDB: DB = commit(emptyDB(), batches["propre-1"]).db;
/** contract_id of the accepted contracts, sorted as the generator sorts them (1 to 20). */
export const accepted = [...new Set(baseDB.rows.map((r) => Number(r.contract_id)))].sort((a, b) => a - b);
const acceptedSet = new Set(accepted);
/** The generator draws a uuid4 per campaign; the demonstration keeps a fixed one. */
export const CAMPAIGN = "5e0c7f3a-9b21-4d8e-a6f4-2c71d03b8e19";

export const KINDS = ["withdrawal", "return", "incident", "failure", "position"] as const;
export type Kind = (typeof KINDS)[number];
export const kindLabels: Record<string, string> = { withdrawal: "Retrait", return: "Retour", incident: "Incident", failure: "Panne", position: "Position" };
const INCIDENT = new Set(["incident", "failure"]);

/** One line of evenements.jsonl, as received: the consumer decides whether its values are valid. */
export type Event = { device_id: string; event_id: string; contract_id: number | string; event_type: string; observed_at: string; payload: Record<string, unknown> };

const START = Date.UTC(2026, 10, 1);
export const utc = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
const lotNo = (n: number) => String(n).padStart(6, "0");

/** generer_evenements.py, lot n: five events, then five more lines in the mixed profile. */
export function lot(n: number, profile: "propre" | "mixte", ids: number[] = accepted): Event[] {
  const rows: Event[] = KINDS.map((kind, i) => ({
    device_id: "sim-01",
    event_id: `${CAMPAIGN}-${lotNo(n)}-${i}`,
    contract_id: ids[i % ids.length],
    event_type: kind,
    observed_at: utc(START + (n * 10 + i) * 60_000),
    payload: kind === "position" ? { latitude: 0.01, longitude: 0.02 } : {},
  }));
  if (profile === "mixte") {
    rows.push({ ...rows[0] }, { ...rows[0], event_type: "incident" });
    const changes: [string, Partial<Event>][] = [
      ["late", { observed_at: "2026-11-01T00:00:00Z" }],
      ["unknown", { contract_id: Math.max(...ids) + 1_000_000 }],
      ["invalid", { observed_at: "2026-02-30T00:00:00Z" }],
    ];
    for (const [suffix, change] of changes) rows.push({ ...rows[1], ...change, event_id: `${rows[1].event_id}-${suffix}` });
  }
  return rows;
}

const at = (hms: string) => `2026-11-01T00:${hms.length === 5 ? hms : hms + ":00"}Z`;
/**
 * Lot 3: an illustrative case modified from the generator (same six fields), for the rules the generated lots
 * do not show: two late arrivals, a tie at the same instant, a textual tie in the ranking, a position.
 */
export const lot3: Event[] = [
  ["sim-01", 3, "return", "15"],
  ["sim-01", 4, "return", "23:30"],
  ["sim-02", 1, "return", "20"],
  ["sim-01", 12, "incident", "22"],
  ["sim-01", 3, "position", "25"],
].map(([device, contract, kind, time], i) => ({
  device_id: device as string,
  event_id: `${CAMPAIGN}-${lotNo(3)}-${i}`,
  contract_id: contract as number,
  event_type: kind as string,
  observed_at: at(time as string),
  payload: kind === "position" ? { latitude: 0.03, longitude: 0.04 } : {},
}));
/** Why each line of lot 3 is there (same order). */
export const lot3Why = [
  "Retour observé à 00:15, reçu après l’incident de 00:22 : l’historique s’enrichit, le dernier état ne change pas.",
  "Retour observé à 00:23:30, reçu après la panne de 00:23 : le dernier état change.",
  "Même instant que le retrait sim-01 de 00:20 : device_id décroissant, sim-02 l’emporte.",
  "Même date que l’incident du contrat 3 : à score égal, « 12 » précède « 3 ».",
  "Une position reste dans l’historique et les mesures, jamais dans le dernier état.",
];

export const lots = { 1: lot(1, "mixte"), 2: lot(2, "mixte"), 3: lot3 } as const;

/* ---------- Validation and normalization (section 3 of the subject) ---------- */

const ID = /^[A-Za-z0-9_-]+$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
export const realInstant = (s: string) => INSTANT.test(s) && !Number.isNaN(Date.parse(s)) && utc(Date.parse(s)) === s;
const sortKeys = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(sortKeys) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])])) : v;
const trim = (v: unknown) => (typeof v === "string" ? v.trim() : v);
const finite = (v: unknown, max: number) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= max;

/** Peripheral spaces of the identifiers and type removed, type in lower case, JSON keys sorted. */
export function normalize(e: Event): Event {
  const type = trim(e.event_type);
  return {
    device_id: trim(e.device_id) as string,
    event_id: trim(e.event_id) as string,
    contract_id: e.contract_id,
    event_type: typeof type === "string" ? type.toLowerCase() : (type as string),
    observed_at: e.observed_at,
    payload: sortKeys(e.payload) as Record<string, unknown>,
  };
}
export const keyOf = (e: Event) => JSON.stringify([e.device_id, e.event_id]);
const contentOf = (e: Event) => JSON.stringify([e.device_id, e.event_id, e.contract_id, e.event_type, e.observed_at, e.payload]);

/** Every reason to reject one event (an empty list: the event is valid). */
export function reasons(e: Event, ids: Set<number> = acceptedSet): string[] {
  const r: string[] = [];
  if (typeof e.device_id !== "string" || typeof e.event_id !== "string" || !ID.test(e.device_id) || !ID.test(e.event_id)) r.push("Identité invalide : device_id et event_id ASCII non vides, lettres, chiffres, - ou _.");
  if (typeof e.contract_id !== "number" || !Number.isSafeInteger(e.contract_id) || e.contract_id < 1) r.push("contract_id doit être un entier positif.");
  else if (!ids.has(e.contract_id)) r.push(`Référence inconnue : le contrat ${e.contract_id} n’est pas parmi les contrats acceptés.`);
  if (!(KINDS as readonly string[]).includes(e.event_type)) r.push("event_type inconnu.");
  if (typeof e.observed_at !== "string" || !INSTANT.test(e.observed_at)) r.push("observed_at : format YYYY-MM-DDTHH:MM:SSZ attendu.");
  else if (!realInstant(e.observed_at)) r.push(`Date impossible : le ${e.observed_at.slice(0, 10)} n’existe pas.`);
  const p = e.payload;
  if (!p || typeof p !== "object" || Array.isArray(p)) r.push("payload doit être un objet JSON.");
  else if (e.event_type === "position" && !(Object.keys(p).sort().join(",") === "latitude,longitude" && finite(p.latitude, 90) && finite(p.longitude, 180)))
    r.push("Position invalide : latitude dans [-90, 90], longitude dans [-180, 180], aucun autre champ.");
  return r;
}

/* ---------- MongoDB: one document per accepted event (section 5) ---------- */

export type Doc = { event: Event; lot: number; seq: number };
export type Store = Map<string, Doc>;
/** insert: new and valid; known: already kept with the same content (a replay); copy: an exact copy earlier in the file. */
export type Decision = "insert" | "known" | "copy" | "conflict" | "reject";
export type Decided = { line: number; raw: Event; event: Event; decision: Decision; reasons: string[] };
export type Counts = { received: number; validated: number; copies: number; conflicts: number; rejected: number; inserted: number };

/** One attempt on one lot: each event is decided alone; a rejected event never cancels the others. */
export function ingest(store: Store, rows: Event[], n: number, ids: Set<number> = acceptedSet) {
  const next: Store = new Map(store);
  const seen = new Map<string, string>();
  const decided: Decided[] = rows.map((raw, i) => {
    const event = normalize(raw);
    const why = reasons(event, ids);
    const key = keyOf(event);
    const content = contentOf(event);
    let decision: Decision;
    if (why.length) decision = "reject";
    else if (seen.has(key)) decision = seen.get(key) === content ? "copy" : "conflict";
    else {
      const kept = store.get(key);
      if (kept) decision = contentOf(kept.event) === content ? "known" : "conflict";
      else {
        decision = "insert";
        next.set(key, { event, lot: n, seq: next.size });
      }
      if (decision !== "conflict") seen.set(key, content);
    }
    const said =
      decision === "copy"
        ? ["Copie exacte après normalisation : aucune insertion."]
        : decision === "conflict"
          ? ["Conflit de clé : même (device_id, event_id), contenu différent. La première version est conservée."]
          : decision === "known"
            ? ["Déjà conservé avec le même contenu : validé, aucune insertion."]
            : why;
    return { line: i + 1, raw, event, decision, reasons: said };
  });
  const count = (d: Decision) => decided.filter((x) => x.decision === d).length;
  const counts: Counts = { received: rows.length, validated: count("insert") + count("known"), copies: count("copy"), conflicts: count("conflict"), rejected: count("reject"), inserted: count("insert") };
  return { store: next, decided, counts };
}

/** The store after the lots, in order (each lot once). */
export function storeAfter(n: 0 | 1 | 2 | 3): Store {
  let s: Store = new Map();
  for (let k = 1; k <= n; k++) s = ingest(s, lots[k as 1 | 2 | 3], k).store;
  return s;
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** observed_at (business time), then device_id and event_id: the order never depends on the arrival. */
const chrono = (a: Event, b: Event) => cmp(a.observed_at, b.observed_at) || cmp(a.device_id, b.device_id) || cmp(a.event_id, b.event_id);
export const contracts = (s: Store) => [...new Set([...s.values()].map((d) => Number(d.event.contract_id)))].sort((a, b) => a - b);
/** Read 1: the ordered history of a contract (oldest first). */
export const history = (s: Store, contract: number) => [...s.values()].filter((d) => d.event.contract_id === contract).sort((a, b) => chrono(a.event, b.event));
/** Read 2: the latest event; `operational` leaves position out first (the latest state and the ranking). */
export function latest(s: Store, contract: number, operational = true) {
  return history(s, contract)
    .filter((d) => !operational || d.event.event_type !== "position")
    .at(-1);
}

export type Enriched = {
  contract: number;
  status: string;
  site: string;
  start: string;
  lines: number;
  cents: number;
  counted: boolean;
  events: number;
  last: Doc | undefined;
};
/** Read 3: PostgreSQL (contract) and MongoDB (follow-up), joined explicitly in Python. */
export function enriched(s: Store, contract: number, db: DB = baseDB): Enriched {
  const rows = db.rows.filter((r) => Number(r.contract_id) === contract);
  const head = rows[0];
  const site = head ? refs.sites.find((x) => x.site_id === Number(head.site_id)) : undefined;
  return {
    contract,
    status: head?.status ?? "—",
    site: site ? `${site.name.replace("Campus ", "")}` : "—",
    start: head?.start_date ?? "—",
    lines: rows.length,
    cents: rows.filter(included).reduce((t, r) => t + amount(r), 0),
    counted: !!head && included(head),
    events: history(s, contract).length,
    last: latest(s, contract),
  };
}
export const campusName = (site: string) => refs.campuses.find((c) => c.campus_id === campusOf(site))?.name ?? "";

/* ---------- Redis: the incident ranking (section 6) ---------- */

/** subject: latest event (position out), then filter. The two others are the classic mistakes. */
export type Method = "subject" | "filter-first" | "with-position";
export type Member = { member: string; score: number; doc: Doc };
export function ranking(s: Store, method: Method = "subject"): Member[] {
  const members = contracts(s).flatMap((c) => {
    const h = history(s, c);
    const pool = method === "with-position" ? h : h.filter((d) => d.event.event_type !== "position");
    const last = method === "filter-first" ? pool.filter((d) => INCIDENT.has(d.event.event_type)).at(-1) : pool.at(-1);
    return last && INCIDENT.has(last.event.event_type) ? [{ member: String(c), score: Date.parse(last.event.observed_at) / 1000, doc: last }] : [];
  });
  // ZRANGE: score ascending, then the members' bytes (« 12 » before « 3 »).
  return members.sort((a, b) => a.score - b.score || cmp(a.member, b.member));
}
export const RANKING_KEY = "campusequip:v1:incidents";
export const stateKey = (c: number) => `campusequip:v1:etat:${c}`;

/* ---------- Redis: the SQL amount cached per date (section 6) ---------- */

export const CACHE_DATE = "2026-11-03";
export const CACHE_KEY = `campusequip:v1:montant:${CACHE_DATE}`;
export const TTL = 60;
const loadedDB = commit(baseDB, batches["propre-2"]).db;
/** Exact decimal text (no float): what the cache stores. */
export const decimal = (cents: number) => `${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
/** The daily amount of CampusEquip (paid and closed, whole amount at start_date), read in PostgreSQL. */
export const sqlCents = (loaded: boolean) => daily(loaded ? loadedDB : baseDB).find((d) => d.date === CACHE_DATE)!.cents;
export const sqlAmount = (loaded: boolean) => decimal(sqlCents(loaded));
export const loadedContracts = (loaded: boolean) => new Set((loaded ? loadedDB : baseDB).rows.map((r) => r.contract_id)).size;

export type Tone = "ok" | "miss" | "warn" | "bad" | "info";
export type CacheLine = { t: number; tone: Tone; cmd: string; text: string };
export type Answer = { from: "redis" | "postgres" | "none"; value: string | null; text: string };
export type Cache = { t: number; loaded: boolean; value: string | null; expires: number; redis: boolean; pg: boolean; stale: boolean; log: CacheLine[]; answer: Answer | null };
export const cacheStart = (): Cache => ({ t: 0, loaded: false, value: null, expires: 0, redis: true, pg: true, stale: false, log: [], answer: null });
const say = (c: Cache, ...lines: Omit<CacheLine, "t">[]): Cache => ({ ...c, log: [...c.log, ...lines.map((l) => ({ t: c.t, ...l }))] });
const NO_VALUE: Answer = { from: "none", value: null, text: "Montant indisponible : une erreur, jamais un zéro." };
export const ttlLeft = (c: Cache) => (c.value !== null && c.t < c.expires ? c.expires - c.t : 0);

/** GET; on a MISS, PostgreSQL then SET … EX 60. Redis down: a fallback read, signalled. */
export function cacheRead(c: Cache): Cache {
  if (!c.redis) {
    if (!c.pg) return { ...say(c, { tone: "bad", cmd: "GET", text: "Redis et PostgreSQL indisponibles : erreur, aucun montant affiché." }), answer: NO_VALUE };
    const v = sqlAmount(c.loaded);
    return { ...say(c, { tone: "warn", cmd: "GET", text: "Redis indisponible : lecture de repli dans PostgreSQL, signalée." }, { tone: "info", cmd: "SELECT", text: `PostgreSQL répond ${v}.` }), answer: { from: "postgres", value: v, text: "Valeur juste, lue en repli. Le repli ne publie rien dans Redis." } };
  }
  const left = ttlLeft(c);
  if (left > 0) return { ...say(c, { tone: "ok", cmd: "GET", text: `HIT : ${c.value}, TTL restant ${left} s.` }), answer: { from: "redis", value: c.value, text: `Servi par Redis, sans requête SQL. Encore ${left} s avant l’expiration.` } };
  let next = c;
  if (c.value !== null) next = { ...say(next, { tone: "info", cmd: "TTL", text: "La clé a expiré : 60 secondes écoulées." }), value: null, stale: false };
  if (!c.pg) return { ...say(next, { tone: "miss", cmd: "GET", text: "MISS : clé absente." }, { tone: "bad", cmd: "SELECT", text: "PostgreSQL indisponible : erreur, aucun montant affiché." }), answer: NO_VALUE };
  const v = sqlAmount(c.loaded);
  next = say(next, { tone: "miss", cmd: "GET", text: "MISS : clé absente." }, { tone: "info", cmd: "SELECT", text: `PostgreSQL répond ${v}.` }, { tone: "ok", cmd: "SET", text: `SET "${v}" EX ${TTL}` });
  return { ...next, value: v, expires: c.t + TTL, answer: { from: "postgres", value: v, text: `Lu dans PostgreSQL, puis publié pour ${TTL} s.` } };
}
export const cacheWait = (c: Cache, s: number): Cache => ({ ...c, t: c.t + s, answer: null });
/** A load that touches the date: commit in PostgreSQL, then DEL. A replay (DEJA_CHARGE) changes nothing. */
export function cacheLoad(c: Cache): Cache {
  if (c.loaded) return say(c, { tone: "info", cmd: "LOAD", text: "propre-2 rejoué : DEJA_CHARGE, la date ne change pas, la clé reste valide." });
  if (!c.pg) return say(c, { tone: "bad", cmd: "LOAD", text: "PostgreSQL indisponible : le lot n’est pas chargé." });
  const loaded = say({ ...c, loaded: true }, { tone: "info", cmd: "LOAD", text: `propre-2 chargé : de nouveaux contrats au ${CACHE_DATE.slice(8)} novembre.` });
  if (c.redis) return { ...say(loaded, { tone: "ok", cmd: "DEL", text: "Invalidation : la clé de cette date est supprimée." }), value: null };
  return { ...say(loaded, { tone: "bad", cmd: "DEL", text: "Invalidation impossible, Redis indisponible : la tâche échoue et le signale." }), stale: c.value !== null };
}
export function cacheRedis(c: Cache, up: boolean): Cache {
  if (!up) return say({ ...c, redis: false }, { tone: "warn", cmd: "REDIS", text: "Redis devient indisponible." });
  const back = say({ ...c, redis: true }, { tone: "info", cmd: "REDIS", text: "Redis est rétabli." });
  return c.stale ? { ...say(back, { tone: "ok", cmd: "DEL", text: "Nouvelle tentative de la tâche : la clé périmée est supprimée." }), value: null, stale: false } : back;
}
export const cachePg = (c: Cache, up: boolean): Cache => say({ ...c, pg: up }, { tone: up ? "info" : "warn", cmd: "SQL", text: up ? "PostgreSQL est rétabli." : "PostgreSQL devient indisponible." });
/** The task that promises to publish the cache: its failure is visible, whatever the fallback reads. */
export function cachePublish(c: Cache): Cache {
  if (!c.redis) return say(c, { tone: "bad", cmd: "SET", text: "Publication échouée : Redis indisponible. La tâche est en échec, même si le repli lit la bonne valeur." });
  if (!c.pg) return say(c, { tone: "bad", cmd: "SET", text: "Publication impossible : PostgreSQL indisponible, aucune valeur à publier." });
  const v = sqlAmount(c.loaded);
  return { ...say(c, { tone: "ok", cmd: "SET", text: `Publication : SET "${v}" EX ${TTL}` }), value: v, expires: c.t + TTL, stale: false };
}
/** The six sequences of the cache step, one action each. */
export const CACHE_SCRIPT: ((c: Cache) => Cache)[] = [
  (c) => cacheRead(c),
  (c) => cacheRead(cacheWait(c, 30)),
  (c) => cacheRead(cacheWait(c, 30)),
  (c) => cacheRead(cacheLoad(cacheWait(c, 15))),
  (c) => cachePublish(cacheRead(cacheRedis(cacheWait(c, 10), false))),
  (c) => cacheRead(cachePg(cacheWait(c, 5), false)),
];
export const cacheAt = (phase: number) => CACHE_SCRIPT.slice(0, Math.max(0, Math.min(phase, CACHE_SCRIPT.length - 1)) + 1).reduce((c, f) => f(c), cacheStart());

/* ---------- Airflow: the DAG campus_evenements (section 7) ---------- */

export const DAG_ID = "campus_evenements";
export const TASKS = [
  { id: "attendre_source", label: "Attendre la source", needs: "READY et fichiers attendus visibles", deps: [] },
  { id: "controler_integrite", label: "Contrôler l’intégrité", needs: "Empreintes et version reconnues", deps: ["attendre_source"] },
  { id: "traiter_locations", label: "Traiter les locations", needs: "Contrôles des axes 1 et 2, transaction et journal", deps: ["controler_integrite"] },
  { id: "traiter_evenements", label: "Traiter les événements", needs: "Contrats correspondants présents", deps: ["traiter_locations"] },
  { id: "actualiser_cache", label: "Actualiser le cache", needs: "Données commerciales disponibles", deps: ["traiter_locations"] },
  { id: "reconstruire_incidents", label: "Reconstruire les incidents", needs: "Historique des événements disponible", deps: ["traiter_evenements"] },
  { id: "verifier", label: "Vérifier les résultats", needs: "Toutes les productions promises terminées", deps: ["actualiser_cache", "reconstruire_incidents"] },
] as const;
export type TaskId = (typeof TASKS)[number]["id"];
export const RETRIES = 2;
export const RETRY_DELAY = 30;
const LATENCY = 0.3;

export type Try = { ms: number; ok: boolean; note: string };
export type Attempt = { task: TaskId; try: number; start: number; ms: number; ok: boolean; note: string };
export type DagScenario = "premier" | "rejeu" | "reseau" | "empreinte" | "commit" | "redis" | "scan";
export type Run = { id: DagScenario; label: string; hint: string; lot: string; attempts: Attempt[]; xcom: Partial<Record<TaskId, string>>; action?: { label: string; attempts: Attempt[] } };

const ok = (ms: number, note: string): Try => ({ ms, ok: true, note });
const ko = (ms: number, note: string): Try => ({ ms, ok: false, note });
const BASE: Record<TaskId, Try[]> = {
  attendre_source: [ok(4000, "READY trouvé, fichiers visibles par les workers (mode reschedule).")],
  controler_integrite: [ok(800, "Empreintes conformes au manifeste, règles v1 reconnues.")],
  traiter_locations: [ok(2400, "CHARGE : 20 contrats, données et journal dans une transaction.")],
  traiter_evenements: [ok(1200, "6 validés, 1 copie, 1 conflit, 2 rejets, 6 insertions.")],
  actualiser_cache: [ok(300, "Dates touchées invalidées puis publiées, TTL 60 s.")],
  reconstruire_incidents: [ok(400, "Classement reconstruit : 2 contrats, dernier état publié.")],
  verifier: [ok(500, "Clés et compteurs conformes aux attendus calculés avant.")],
};

/** Starts follow the dependencies; a failed try waits RETRY_DELAY before the next one; a task whose upstream failed never starts. */
function schedule(plan: Partial<Record<TaskId, Try[]>>, from: Partial<Record<TaskId, number>> = {}): Attempt[] {
  const tries = { ...BASE, ...plan };
  const end = new Map<TaskId, number | null>();
  const out: Attempt[] = [];
  for (const t of TASKS) {
    const deps = t.deps.map((d) => end.get(d as TaskId));
    if (deps.some((d) => d === null)) {
      end.set(t.id, null);
      continue;
    }
    let start = (from[t.id] ?? (deps.length ? Math.max(...(deps as number[])) : 0)) + (deps.length ? LATENCY : 0);
    let done: number | null = null;
    tries[t.id].forEach((x, i) => {
      out.push({ task: t.id, try: i + 1, start: round(start), ms: x.ms, ok: x.ok, note: x.note });
      const stop = start + x.ms / 1000;
      if (x.ok) done = stop;
      start = stop + RETRY_DELAY;
    });
    end.set(t.id, done);
  }
  return out;
}
const round = (n: number) => Math.round(n * 10) / 10;
const lastEnd = (a: Attempt[]) => Math.max(...a.map((x) => x.start + x.ms / 1000));

const XCOM: Partial<Record<TaskId, string>> = {
  attendre_source: '{"lot_id": "lot-000001", "chemin": "/data/campagne/lot-000001"}',
  controler_integrite: '{"sha256": "3c8f…a41e", "regles": "v1"}',
  traiter_locations: '{"statut": "CHARGE", "contrats": 20}',
  traiter_evenements: '{"valides": 6, "copies": 1, "conflits": 1, "rejets": 2, "insertions": 6}',
  actualiser_cache: '{"dates": ["2026-11-03"], "ttl": 60}',
  reconstruire_incidents: '{"classement": 2}',
  verifier: '{"conforme": true}',
};
const redisDown = (task: string) => Array.from({ length: RETRIES + 1 }, () => ko(2000, `${task} : Redis indisponible (ConnectionError), retry borné.`));

export const runs: Record<DagScenario, Run> = (() => {
  const make = (id: DagScenario, label: string, hint: string, plan: Partial<Record<TaskId, Try[]>>, xcom: Partial<Record<TaskId, string>> = {}, lotId = "lot-000001"): Run => ({
    id,
    label,
    hint,
    lot: lotId,
    attempts: schedule(plan),
    xcom: { ...XCOM, ...xcom },
  });
  const r: Record<DagScenario, Run> = {
    premier: make("premier", "Premier passage", "Tout est nouveau", {}),
    rejeu: make(
      "rejeu",
      "Rejeu du lot",
      "Validé, rien d’ajouté",
      {
        traiter_locations: [ok(900, "DEJA_CHARGE : signature connue, 0 ligne ajoutée.")],
        traiter_evenements: [ok(1100, "6 validés, 1 copie, 1 conflit, 2 rejets, 0 insertion.")],
        actualiser_cache: [ok(200, "Aucune date modifiée : aucune clé à invalider.")],
        reconstruire_incidents: [ok(400, "Classement reconstruit, identique : 2 contrats.")],
        verifier: [ok(500, "Mêmes clés, mêmes compteurs qu’au premier passage.")],
      },
      { traiter_locations: '{"statut": "DEJA_CHARGE", "contrats": 0}', traiter_evenements: '{"valides": 6, "copies": 1, "conflits": 1, "rejets": 2, "insertions": 0}' },
    ),
    reseau: make("reseau", "Réseau temporaire", "Un retry suffit", {
      traiter_evenements: [ko(1500, "Délai MongoDB dépassé (erreur réseau temporaire) : nouvel essai dans 30 s."), ok(1200, "Deuxième essai : 6 insertions. Aucune n’avait été faite au premier.")],
    }),
    empreinte: make("empreinte", "Empreinte incorrecte", "Action explicite", {
      controler_integrite: [ko(600, "Empreinte différente du manifeste : AirflowFailException, aucun retry, aucune écriture.")],
    }),
    commit: make("commit", "Panne après commit", "Reprise sans doublon", {
      traiter_locations: [ko(2400, "COMMIT réussi, puis arrêt du worker : la tâche échoue après l’écriture."), ok(600, "Deuxième essai : DEJA_CHARGE, 0 ligne ajoutée, montants inchangés.")],
    }),
    redis: make("redis", "Panne Redis", "Échec visible, puis reprise", {
      actualiser_cache: redisDown("Cache"),
      reconstruire_incidents: redisDown("Classement"),
    }),
    scan: make(
      "scan",
      "Lots oubliés",
      "Le scan rattrape",
      { attendre_source: [ok(1500, "Scan : lot-000003 publié (READY), absent du journal durable ; .pending ignoré.")] },
      { attendre_source: '{"lot_id": "lot-000003", "chemin": "/data/campagne/lot-000003"}' },
      "lot-000003",
    ),
  };
  // Redis comes back: the failed tasks are cleared (new try numbers), then the final check runs for the first time.
  const end = lastEnd(r.redis.attempts);
  const restart = Math.ceil(end / 10) * 10 + 60;
  const cleared = schedule(
    {
      actualiser_cache: [ok(300, "Après rétablissement : DEL puis SET des dates touchées.")],
      reconstruire_incidents: [ok(400, "Classement reconstruit depuis MongoDB : 2 contrats.")],
      verifier: [ok(500, "Contrôle final : Redis identique à ce que PostgreSQL et MongoDB attendent.")],
    },
    { actualiser_cache: restart, reconstruire_incidents: restart },
  ).filter((a) => a.task === "actualiser_cache" || a.task === "reconstruire_incidents" || a.task === "verifier");
  r.redis.action = { label: "Rétablir Redis et relancer les tâches en échec", attempts: cleared.map((a) => (a.task === "verifier" ? a : { ...a, try: RETRIES + 2 })) };
  return r;
})();
export const dagScenarios = Object.values(runs);

export type TaskState = "none" | "running" | "success" | "up_for_retry" | "failed" | "upstream_failed";
/** The state of a task at the instant `t` (seconds since the start of the run). */
export function stateAt(attempts: Attempt[], task: TaskId, t: number): TaskState {
  const own = attempts.filter((a) => a.task === task).sort((a, b) => a.start - b.start);
  const started = own.filter((a) => a.start <= t);
  const cur = started.at(-1);
  if (!cur) {
    const deps = TASKS.find((x) => x.id === task)!.deps as readonly TaskId[];
    return deps.some((d) => {
      const s = stateAt(attempts, d, t);
      return s === "failed" || s === "upstream_failed";
    })
      ? "upstream_failed"
      : "none";
  }
  if (t < cur.start + cur.ms / 1000) return "running";
  if (cur.ok) return "success";
  return own.some((a) => a.start > cur.start) ? "up_for_retry" : "failed";
}
export const runEnd = lastEnd;
export const stateLabels: Record<TaskState, string> = { none: "En attente", running: "En cours", success: "Réussie", up_for_retry: "Nouvel essai prévu", failed: "Échec", upstream_failed: "Amont en échec" };

/** The scan of a periodic run: published lots (READY) that the durable journal has not processed yet. */
export const SCAN = [
  { name: "lot-000001", ready: true, journal: true },
  { name: "lot-000002", ready: true, journal: true },
  { name: "lot-000003", ready: true, journal: false },
  { name: ".pending-9a07c2…", ready: false, journal: false },
];

/* ---------- TimescaleDB: the attempts (section 8) ---------- */

export type Observation = { at: number; dag: string; run: string; task: TaskId; try: number; status: "success" | "failed"; ms: number };
/** Three runs of the morning: a first pass at 09:00, a network retry at 09:06, a Redis outage at 09:16. */
const DAY = Date.UTC(2026, 10, 8, 9, 0, 0);
export const OBS_FROM = DAY;
export const WINDOW = 5 * 60_000;
export const OBS_TO = DAY + 4 * WINDOW;
export const observations: Observation[] = (
  [
    ["premier", 0],
    ["reseau", 6],
    ["redis", 16],
  ] as const
).flatMap(([id, minute]) => {
  const run = runs[id];
  const all = [...run.attempts, ...(run.action?.attempts ?? [])];
  const start = DAY + minute * 60_000;
  const runId = `scheduled__${utc(start).replace("Z", "+00:00")}`;
  return all.map((a) => ({ at: start + Math.round(a.start * 1000), dag: DAG_ID, run: runId, task: a.task, try: a.try, status: a.ok ? ("success" as const) : ("failed" as const), ms: a.ms }));
}).sort((a, b) => a.at - b.at || a.task.localeCompare(b.task));

export type Window = { from: number; tries: number; errors: number; rate: number | null; mean: number | null };
/** Per task (or all tasks) and five-minute window [from, from + 5 min): empty windows stay, with NULL rate and mean. */
export function windows(obs: Observation[], task: TaskId | null, from = OBS_FROM, to = OBS_TO): Window[] {
  const out: Window[] = [];
  for (let w = from; w < to; w += WINDOW) {
    const inside = obs.filter((o) => (!task || o.task === task) && o.at >= w && o.at < w + WINDOW);
    const errors = inside.filter((o) => o.status === "failed").length;
    out.push({ from: w, tries: inside.length, errors, rate: inside.length ? errors / inside.length : null, mean: inside.length ? inside.reduce((t, o) => t + o.ms, 0) / inside.length : null });
  }
  return out;
}
/** The weighted mean (total duration over all tries), not the mean of the window means. */
export function overall(obs: Observation[], task: TaskId | null) {
  const inside = obs.filter((o) => !task || o.task === task);
  const errors = inside.filter((o) => o.status === "failed").length;
  const ws = windows(obs, task).filter((w) => w.mean !== null);
  return {
    tries: inside.length,
    errors,
    rate: inside.length ? errors / inside.length : null,
    mean: inside.length ? inside.reduce((t, o) => t + o.ms, 0) / inside.length : null,
    meanOfMeans: ws.length ? ws.reduce((t, w) => t + (w.mean ?? 0), 0) / ws.length : null,
  };
}
/** Wall time of a run (first start to last end) against the sum of the durations of its tries. */
export function wall(run: string) {
  const inside = observations.filter((o) => o.run === run);
  const first = Math.min(...inside.map((o) => o.at));
  const last = Math.max(...inside.map((o) => o.at + o.ms));
  return { wall: last - first, sum: inside.reduce((t, o) => t + o.ms, 0), tries: inside.length };
}
export const runIds = [...new Set(observations.map((o) => o.run))];

/** Position measures kept beside the history: identity, sensor, instant, unit. */
export function positions(s: Store) {
  return [...s.values()]
    .filter((d) => d.event.event_type === "position")
    .sort((a, b) => chrono(a.event, b.event))
    .map((d) => ({ id: d.event.event_id, device: d.event.device_id, contract: Number(d.event.contract_id), at: d.event.observed_at, lat: d.event.payload.latitude as number, lon: d.event.payload.longitude as number }));
}

/* ---------- Files of the lot: manifest and fingerprint (section 4) ---------- */

/** json.dumps(event, sort_keys=True): the serialization of the generator, separators « , » and « : ». */
export function pyJson(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return `[${v.map(pyJson).join(", ")}]`;
  if (typeof v === "object")
    return `{${Object.keys(v as object)
      .sort()
      .map((k) => `${JSON.stringify(k)}: ${pyJson((v as Record<string, unknown>)[k])}`)
      .join(", ")}}`;
  return JSON.stringify(v);
}
export const jsonl = (rows: Event[]) => rows.map((e) => pyJson(e) + "\n").join("");
export async function sha256(text: string): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  const buf = await subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export const manifest = (n: number, rows: Event[]) => ({ schema_version: "campusequip-events-1", campaign_id: CAMPAIGN, batch_no: n, profile: n === 3 ? "illustratif" : "mixte", rows: rows.length });

/* ---------- Display helpers ---------- */

/** The event_id without its campaign prefix (the uuid repeats on every line). */
export const shortId = (id: string) => (id.startsWith(CAMPAIGN) ? "…" + id.slice(CAMPAIGN.length) : id);
export const clock = (iso: string) => (iso.endsWith(":00Z") ? iso.slice(11, 16) : iso.slice(11, 19));
export const hhmm = (ms: number) => utc(ms).slice(11, 16);
export const fmtMs = (n: number | null) => (n === null ? "NULL" : `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(n)} ms`);
export const fmtRate = (n: number | null) => (n === null ? "NULL" : `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n * 100)} %`);

/** Part 2 terms of the glossary. */
export const glossary2: Record<string, string> = {
  'Événement terrain': 'Un fait daté sur le matériel : retrait, retour, incident, panne ou position. Il ne modifie ni le statut commercial ni le montant.',
  'Identité composite': '(device_id, event_id) : deux chaînes ASCII. Deux lignes de même identité désignent le même événement.',
  'Copie exacte': 'Même identité, même contenu après normalisation. Elle ne crée aucune insertion.',
  'Conflit de clé': 'Même identité, contenu différent. La première version reste ; la nouvelle est rejetée et tracée.',
  'Arrivée tardive': 'Un événement reçu après d’autres plus récents. Il enrichit l’historique ; le dernier état suit observed_at.',
  'Dernier état': 'Le dernier événement d’un contrat, position exclue : observed_at, puis device_id et event_id décroissants.',
  'Lecture enrichie': 'Le contrat PostgreSQL et son suivi MongoDB, associés explicitement dans Python.',
  'TTL': 'Durée de vie d’une clé Redis. Ici 60 secondes ; après expiration, la lecture redevient un MISS.',
  'Invalidation': 'Supprimer la clé d’une date après un chargement qui la modifie. La lecture suivante relit PostgreSQL.',
  'Repli': 'Lire PostgreSQL quand Redis est indisponible. La lecture reste juste ; la publication promise reste en échec.',
  'Classement des incidents': 'Sorted set des contrats dont le dernier état est incident ou failure. Reconstruisible, sans acquittement.',
  'DAG': 'Graphe de tâches sans cycle. Une tâche démarre quand ce dont elle dépend a réussi.',
  'Capteur (sensor)': 'Une tâche qui attend une condition, ici READY. Il ne valide pas les données.',
  'XCom': 'Petites valeurs échangées entre tâches : identifiant du lot, chemin, empreinte, version, compteurs.',
  'Retry borné': 'Un nouvel essai automatique, limité en nombre et espacé, pour une panne temporaire seulement.',
  'Tentative': 'Une exécution d’une tâche (try_number). Un run complet contient plusieurs tâches, parfois plusieurs tentatives.',
  'Hypertable': 'Table TimescaleDB découpée par le temps. Sa clé unique inclut l’instant et les identifiants de tentative.',
  'Fenêtre de cinq minutes': 'Intervalle [début, début + 5 min). Une fenêtre sans observation garde un effectif 0 et une moyenne NULL.',
  'Durée murale': 'Du début à la fin d’un run. Elle diffère de la somme des durées : attente, parallélisme et retries.',
};
