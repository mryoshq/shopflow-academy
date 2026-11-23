import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import {
  CACHE_SCRIPT,
  CAMPAIGN,
  RETRIES,
  RETRY_DELAY,
  TASKS,
  accepted,
  cacheAt,
  cacheLoad,
  cacheRead,
  cacheRedis,
  cacheStart,
  history,
  ingest,
  jsonl,
  keyOf,
  latest,
  lots,
  manifest,
  observations,
  overall,
  pyJson,
  ranking,
  reasons,
  runIds,
  runs,
  sha256,
  sqlAmount,
  stateAt,
  storeAfter,
  ttlLeft,
  wall,
  windows,
  type Event,
} from "./part2";
import { chapters, part2Frames, partOf, timeline } from "./content";
import { PROOFS } from "./Proofs";

const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
// Fingerprints of evenements.jsonl written by generer_evenements.py (kit of axes 3 and 4), run with
// --profil mixte --lots 2, contracts 1 to 20 and this campaign id.
const KIT_SHA = {
  1: "61f7e607d826ddab3fdafd94b5b11f78d319efe6210d54f569fa6d78ec7df102",
  2: "0204d56e7e9c7053c3f22202fa4c2c1913279febe8d7311c26b99fa838430234",
};
const valid: Event = { device_id: "sim-01", event_id: "e-1", contract_id: 3, event_type: "incident", observed_at: "2026-11-01T00:30:00Z", payload: {} };

describe("Le kit des axes 3 et 4", () => {
  it("produit les mêmes lots, octet pour octet, que le générateur Python", () => {
    expect(accepted).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(sha(jsonl(lots[1]))).toBe(KIT_SHA[1]);
    expect(sha(jsonl(lots[2]))).toBe(KIT_SHA[2]);
    expect(lots[1]).toHaveLength(10);
    expect(lots[1][0].event_id).toBe(`${CAMPAIGN}-000001-0`);
    expect(manifest(1, lots[1])).toMatchObject({ schema_version: "campusequip-events-1", batch_no: 1, profile: "mixte", rows: 10 });
  });

  it("sérialise comme json.dumps(sort_keys=True)", async () => {
    expect(pyJson({ b: 1, a: { d: [1, "x"], c: null } })).toBe('{"a": {"c": null, "d": [1, "x"]}, "b": 1}');
    const web = await sha256(jsonl(lots[1]));
    if (web !== null) expect(web).toBe(KIT_SHA[1]);
  });
});

describe("Les événements, un par un", () => {
  it("décide chaque ligne du lot mixte : 6 validés, 1 copie, 1 conflit, 2 rejets, 6 insertions", () => {
    const first = ingest(new Map(), lots[1], 1);
    expect(first.counts).toEqual({ received: 10, validated: 6, copies: 1, conflicts: 1, rejected: 2, inserted: 6 });
    expect(first.decided.map((d) => d.decision)).toEqual(["insert", "insert", "insert", "insert", "insert", "copy", "conflict", "insert", "reject", "reject"]);
    // The conflict keeps the first version.
    expect(first.store.get(keyOf(lots[1][0]))?.event.event_type).toBe("withdrawal");
    expect(first.decided[8].reasons[0]).toMatch(/1000020/);
    expect(first.decided[9].reasons[0]).toMatch(/2026-02-30/);
  });

  it("rejoue le lot sans rien ajouter et garde les mêmes clés", () => {
    const first = ingest(new Map(), lots[1], 1);
    const again = ingest(first.store, lots[1], 1);
    expect(again.counts).toEqual({ received: 10, validated: 6, copies: 1, conflicts: 1, rejected: 2, inserted: 0 });
    expect([...again.store.keys()]).toEqual([...first.store.keys()]);
  });

  it("normalise avant de comparer et refuse chaque valeur invalide avec un motif", () => {
    expect(reasons(valid)).toEqual([]);
    const spaced = ingest(new Map([[keyOf(valid), { event: valid, lot: 1, seq: 0 }]]), [{ ...valid, device_id: " sim-01 ", event_type: " INCIDENT " }], 2);
    expect(spaced.decided[0].decision).toBe("known");
    expect(reasons({ ...valid, contract_id: true as unknown as number })).toHaveLength(1);
    expect(reasons({ ...valid, contract_id: "3" })).toHaveLength(1);
    expect(reasons({ ...valid, device_id: "sim 01" })).toHaveLength(1);
    expect(reasons({ ...valid, event_type: "arrivee" })).toEqual(["event_type inconnu."]);
    expect(reasons({ ...valid, observed_at: "2026-11-01T00:30:00+00:00" })).toHaveLength(1);
    expect(reasons({ ...valid, payload: [] as unknown as Record<string, unknown> })).toHaveLength(1);
    const position = { ...valid, event_type: "position", payload: { latitude: 0.01, longitude: 0.02 } };
    expect(reasons(position)).toEqual([]);
    expect(reasons({ ...position, payload: { latitude: 91, longitude: 0 } })).toHaveLength(1);
    expect(reasons({ ...position, payload: { latitude: 0, longitude: 0, altitude: 3 } })).toHaveLength(1);
  });
});

describe("L’historique, le dernier état et le classement", () => {
  const before = storeAfter(2);
  const after = storeAfter(3);

  it("départage un même instant par device_id, jamais par l’arrivée", () => {
    const last = latest(after, 1);
    expect(last?.event).toMatchObject({ device_id: "sim-02", event_type: "return", observed_at: "2026-11-01T00:20:00Z" });
  });

  it("laisse une arrivée tardive dans l’historique sans changer un dernier état plus récent", () => {
    expect(latest(after, 3)?.event.observed_at).toBe("2026-11-01T00:22:00Z");
    expect(history(after, 3).map((d) => d.event.observed_at)).toContain("2026-11-01T00:15:00Z");
    expect(latest(after, 4)?.event).toMatchObject({ event_type: "return", observed_at: "2026-11-01T00:23:30Z" });
  });

  it("écarte la position avant le dernier état, sans la retirer de l’historique", () => {
    expect(latest(after, 3, false)?.event.event_type).toBe("position");
    expect(latest(after, 3)?.event.event_type).toBe("incident");
  });

  it("classe par date, puis par identifiant textuel ; les deux erreurs classiques se voient", () => {
    expect(ranking(before).map((m) => m.member)).toEqual(["3", "4"]);
    const r = ranking(after);
    expect(r.map((m) => m.member)).toEqual(["12", "3"]);
    expect(r[0].score).toBe(1793492520);
    expect(r[0].score).toBe(r[1].score);
    expect(ranking(after, "filter-first").map((m) => m.member)).toContain("4");
    expect(ranking(after, "with-position").map((m) => m.member)).not.toContain("3");
    expect(after.size).toBe(before.size + lots[3].length);
  });
});

describe("Le cache du montant", () => {
  it("suit la séquence MISS, HIT, expiration, invalidation, repli signalé, erreur sans zéro", () => {
    expect(sqlAmount(false)).toBe("90.00");
    expect(sqlAmount(true)).toBe("1946.00");
    const steps = CACHE_SCRIPT.map((_, i) => cacheAt(i));
    expect(steps.map((c) => c.t)).toEqual([0, 30, 60, 75, 85, 90]);
    expect(steps.map((c) => c.answer?.from)).toEqual(["postgres", "redis", "postgres", "postgres", "postgres", "none"]);
    expect(steps.map((c) => c.answer?.value ?? null)).toEqual(["90.00", "90.00", "90.00", "1946.00", "1946.00", null]);
    expect(ttlLeft(steps[1])).toBe(30);
    expect(steps[3].log.map((l) => l.cmd)).toContain("DEL");
    // Redis down: the fallback reads the right value, but the publication fails and says so.
    expect(steps[4].redis).toBe(false);
    expect(steps[4].log.at(-1)).toMatchObject({ cmd: "SET", tone: "bad" });
    expect(steps[5].answer?.value).toBeNull();
  });

  it("garde une clé périmée tant que Redis est coupé, puis la supprime à son retour", () => {
    let c = cacheRead(cacheStart());
    c = cacheLoad(cacheRedis(c, false));
    expect(c.stale).toBe(true);
    c = cacheRedis(c, true);
    expect(c.stale).toBe(false);
    expect(c.value).toBeNull();
    expect(c.log.at(-1)?.cmd).toBe("DEL");
  });

  it("a une séquence de cache par séquence de l’étape", () => {
    expect(CACHE_SCRIPT).toHaveLength(part2Frames.filter((f) => f.scene === 9).length);
  });
});

describe("Le DAG campus_evenements", () => {
  const triesOf = (id: keyof typeof runs, task: string) => runs[id].attempts.filter((a) => a.task === task);

  it("attend la source, contrôle, puis traite ; le cache et le classement attendent leurs données", () => {
    const deps = Object.fromEntries(TASKS.map((t) => [t.id, [...t.deps]]));
    expect(deps.traiter_evenements).toEqual(["traiter_locations"]);
    expect(deps.actualiser_cache).toEqual(["traiter_locations"]);
    expect(deps.reconstruire_incidents).toEqual(["traiter_evenements"]);
    expect(deps.verifier).toEqual(["actualiser_cache", "reconstruire_incidents"]);
    const end = Math.max(...runs.premier.attempts.map((a) => a.start + a.ms / 1000));
    expect(TASKS.every((t) => stateAt(runs.premier.attempts, t.id, end) === "success")).toBe(true);
  });

  it("réessaie une erreur réseau après 30 s, et une seule fois suffit", () => {
    const [a, b] = triesOf("reseau", "traiter_evenements");
    expect([a.ok, b.ok]).toEqual([false, true]);
    expect(b.start).toBeCloseTo(a.start + a.ms / 1000 + RETRY_DELAY, 5);
    expect(stateAt(runs.reseau.attempts, "traiter_evenements", a.start + 0.5)).toBe("running");
    expect(stateAt(runs.reseau.attempts, "traiter_evenements", a.start + 5)).toBe("up_for_retry");
  });

  it("n’essaie pas deux fois une empreinte incorrecte, et rien ne s’écrit après", () => {
    expect(triesOf("empreinte", "controler_integrite")).toHaveLength(1);
    expect(runs.empreinte.attempts.map((a) => a.task)).toEqual(["attendre_source", "controler_integrite"]);
    expect(stateAt(runs.empreinte.attempts, "verifier", 999)).toBe("upstream_failed");
  });

  it("borne les retries Redis à 3 tentatives, puis reprend avec un nouveau numéro d’essai", () => {
    expect(triesOf("redis", "actualiser_cache")).toHaveLength(RETRIES + 1);
    expect(stateAt(runs.redis.attempts, "verifier", 999)).toBe("upstream_failed");
    const action = runs.redis.action!.attempts;
    expect(action.find((a) => a.task === "actualiser_cache")?.try).toBe(RETRIES + 2);
    expect(action.find((a) => a.task === "verifier")?.try).toBe(1);
    const all = [...runs.redis.attempts, ...action];
    expect(stateAt(all, "verifier", 9999)).toBe("success");
  });

  it("rejoue un lot déjà commité sans doublon", () => {
    const tries = triesOf("commit", "traiter_locations");
    expect(tries.map((a) => a.ok)).toEqual([false, true]);
    expect(tries[1].note).toMatch(/DEJA_CHARGE/);
    expect(runs.scan.lot).toBe("lot-000003");
  });
});

describe("Les tentatives, des observations datées", () => {
  it("compte par fenêtre de cinq minutes, garde la fenêtre vide et pondère la moyenne", () => {
    const ws = windows(observations, "traiter_evenements");
    expect(ws.map((w) => w.tries)).toEqual([1, 2, 0, 1]);
    expect(ws.map((w) => w.errors)).toEqual([0, 1, 0, 0]);
    expect(ws[2]).toMatchObject({ tries: 0, rate: null, mean: null });
    const all = overall(observations, "traiter_evenements");
    expect(all).toMatchObject({ tries: 4, errors: 1, rate: 0.25, mean: 1275, meanOfMeans: 1250 });
  });

  it("donne à chaque retry sa propre ligne, et la somme des durées n’est pas la durée murale", () => {
    const keys = observations.map((o) => [o.at, o.dag, o.run, o.task, o.try].join("|"));
    expect(new Set(keys).size).toBe(observations.length);
    expect(runIds).toHaveLength(3);
    const first = wall(runIds[0]);
    expect(first.sum).toBe(9600);
    expect(first.wall).not.toBe(first.sum);
  });
});

describe("Les treize étapes", () => {
  it("place la partie 1 aux étapes 1 à 6, la partie 2 aux étapes 7 à 12, les preuves à la 13", () => {
    expect(chapters).toHaveLength(13);
    expect(chapters.map((_, i) => partOf(i))).toEqual([1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2]);
    const steps = timeline("normal");
    expect(steps.at(-1)).toMatchObject({ scene: 12, explore: true });
    expect([6, 7, 8, 9, 10, 11].map((s) => steps.filter((x) => x.scene === s).length)).toEqual([5, 5, 5, 6, 8, 5]);
  });

  it("renvoie chaque preuve vers une étape de la partie 2", () => {
    expect(PROOFS).toHaveLength(11);
    expect(PROOFS.every((p) => p.step >= 7 && p.step <= 12)).toBe(true);
  });
});
