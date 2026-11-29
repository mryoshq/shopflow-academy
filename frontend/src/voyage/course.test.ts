import { describe, expect, it } from "vitest";
import {
  CALENDAR,
  DAILY,
  HISTORY,
  RANKED,
  SEGMENTED,
  WINDOWS,
  cteSteps,
  feesAfterJoin,
  feesAtOrderGrain,
  grid,
  joined,
  lagLead,
  latestScan,
  mean,
  ntile,
  planRemoved,
  rankings,
  rate,
  weighted,
} from "./course";

// The figures the course gives for each worked example, recomputed from its rows.
describe("Exemples résolus du cours", () => {
  it("axe 3 : le dernier état suit occurred_at, pas l’ordre d’arrivée (commande 9001)", () => {
    expect(HISTORY.find((s) => s.last)?.status).toBe("in_transit");
    expect(latestScan(HISTORY).status).toBe("delivered");
  });

  it("axe 4.2 : 1 625 ms puis 2 000 ms par fenêtre, 1 750 ms pondérée et non 1 812,5", () => {
    expect(WINDOWS.map(mean)).toEqual([1625, 2000]);
    expect(WINDOWS.map(rate)).toEqual([0.25, 0]);
    const all = weighted(WINDOWS);
    expect([all.tries, all.ms, all.errors, all.mean]).toEqual([6, 10500, 1, 1750]);
    expect(all.meanOfMeans).toBe(1812.5);
  });

  it("axe 4.2 : la grille garde la fenêtre vide, effectif 0 et moyenne NULL", () => {
    const g = grid(WINDOWS, 10);
    expect(g.map((w) => [w.from, w.tries])).toEqual([[0, 4], [5, 2], [10, 0]]);
    expect(mean(g[2])).toBeNull();
    expect(rate(g[2])).toBeNull();
    // An empty window changes neither the attempts nor the weighted mean.
    expect(weighted(g).mean).toBe(1750);
  });

  it("axe 1 : 8 + 8 + 12 = 28 DH après JOIN, 20 DH au grain commande", () => {
    expect(joined().map((r) => r.fee)).toEqual([8, 8, 12]);
    expect(feesAfterJoin()).toBe(28);
    expect(feesAtOrderGrain()).toBe(20);
  });

  it("axe 1 : 90, 90, 60 donnent ROW_NUMBER 1-2-3, RANK 1-1-3, DENSE_RANK 1-1-2", () => {
    const r = rankings(RANKED);
    expect(r.map((x) => x.rowNumber)).toEqual([1, 2, 3]);
    expect(r.map((x) => x.rank)).toEqual([1, 1, 3]);
    expect(r.map((x) => x.denseRank)).toEqual([1, 1, 2]);
  });

  it("axe 1 : NTILE(4) fait quatre paires de 180, 90, 0 et 0 DH", () => {
    const g = ntile(SEGMENTED, 4);
    expect(g.map((x) => x.group)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    const sums = [1, 2, 3, 4].map((k) => g.filter((x) => x.group === k).reduce((s, x) => s + x.dh, 0));
    expect(sums).toEqual([180, 90, 0, 0]);
    expect(sums.reduce((a, b) => a + b, 0)).toBe(270);
  });

  it("axe 1 : au 12 octobre, LAG lit le 10 et LEAD le 13 ; le 11 reste absent", () => {
    const { previous, next } = lagLead(DAILY, "2026-10-12");
    expect([previous?.date, previous?.dh, next?.date, next?.dh]).toEqual(["2026-10-10", 50, "2026-10-13", 80]);
    expect(CALENDAR.filter((d) => !DAILY.some((r) => r.date === d))).toEqual(["2026-10-11"]);
  });

  it("axe 1 : la CTE filtre, agrège puis classe ; EX-A seul au niveau 1 avec 50 DH", () => {
    const s = cteSteps();
    expect(s.admissibles).toHaveLength(3);
    expect(s.depenses).toEqual([{ customer: "EX-A", dh: 50 }, { customer: "EX-B", dh: 20 }]);
    expect(s.final).toEqual([{ customer: "EX-A", dh: 50, niveau: 1 }]);
  });

  it("axe 1 : sans index, 19 980 lignes écartées pour 20 retenues", () => {
    expect(planRemoved()).toBe(19980);
  });
});
