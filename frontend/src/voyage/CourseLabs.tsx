/**
 * Panels for the frames that come from the course's worked examples (course.ts): the history and the
 * latest state (axis 3), the cache MISS and its invalidation (axis 3), the time windows (axis 4.2) and
 * the SQL examples (axis 1). Each figure is computed from the example's rows, never typed by hand.
 */
import { Fragment, type ReactNode } from "react";
import { LayoutGroup, motion } from "motion/react";
import { Icon } from "./icons";
import { BATCH, money, type Frame } from "./model";
import {
  CALENDAR,
  CTE_SOURCE,
  DAILY,
  FEES,
  HISTORY,
  HISTORY_ORDER,
  PLAN,
  RANKED,
  SEGMENTED,
  WINDOWS,
  WINDOW_MIN,
  clock,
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
  scanTime,
  weighted,
  type Scan,
} from "./course";
import { Head, ease, nf, useStage } from "./labKit";

export interface CourseLabProps {
  frame: Frame;
  compact: boolean;
  reduced: boolean;
  speed: number;
}

const appear = (reduced: boolean, delay = 0) =>
  reduced ? { initial: false as const } : { initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.35, delay, ease } };

const Null = () => <span className="null">NULL</span>;

/* ---- Axis 3: one order, three scans; the latest state follows occurred_at ---- */

const byTimeDesc = (a: Scan, b: Scan) => b.day * 24 + b.hour - (a.day * 24 + a.hour);
const ARRIVAL = [...HISTORY.filter((s) => !s.last), ...HISTORY.filter((s) => s.last)];

export function HistoryLab({ frame, compact, reduced, speed }: CourseLabProps) {
  const sorted = useStage(1, reduced, speed, frame.id, 0, 1300) === 1;
  const latest = latestScan(HISTORY);
  const rows = sorted ? [...HISTORY].sort(byTimeDesc) : ARRIVAL;
  return (
    <>
      <Head
        k={compact ? `MongoDB · commande ${HISTORY_ORDER}` : "MongoDB · exemple du cours"}
        title={sorted ? "Trié par occurred_at" : "Dans l’ordre d’arrivée"}
        right={!compact && <span className="lab-flag">commande {HISTORY_ORDER}</span>}
      />
      <LayoutGroup id="history">
        <ol className={"scans" + (compact ? " compact" : "")} aria-label={`Historique de la commande ${HISTORY_ORDER}`}>
          {rows.map((s) => {
            const on = sorted && s === latest;
            const arrival = ARRIVAL.indexOf(s) + 1;
            return (
              <motion.li key={s.status} layout={!reduced} className={"scan" + (on ? " on" : "")} transition={{ layout: { duration: 0.6, ease } }}>
                {compact ? (
                  <small className="scan-badge" aria-label={`arrivée ${arrival}`}>
                    {arrival}
                  </small>
                ) : (
                  <small className="scan-n">arrivée {arrival}</small>
                )}
                <b className="mono">{s.status}</b>
                <span>{scanTime(s)}</span>
                {on ? (
                  <span className="lab-flag ok">{compact ? "dernier" : "dernier état"}</span>
                ) : s.last && !compact ? (
                  <span className="lab-flag">arrivé en dernier</span>
                ) : null}
              </motion.li>
            );
          })}
        </ol>
      </LayoutGroup>
      <div className="lab-note">
        {compact ? "Pastille : ordre d’arrivée." : "L’historique garde les trois documents. Le dernier état suit occurred_at, pas l’ordre d’arrivée."}
      </div>
    </>
  );
}

const STAGES: [string, string][] = [
  ["$sort", "occurred_at décroissant"],
  ["$group", "par livraison, $first"],
  ["$match", "dernier état = exception"],
];

export function LatestLab({ frame, compact, reduced, speed }: CourseLabProps) {
  const stage = useStage(STAGES.length + 1, reduced, speed, frame.id, 600, 300);
  return (
    <>
      <Head k="load_events · agrégation MongoDB" title={compact ? "Le dernier état, puis le filtre" : "Chercher le dernier état, puis filtrer"} />
      <ol className={"stages" + (compact ? " compact" : "")}>
        {STAGES.map(([op, arg], i) => (
          <li key={op} className={"stage" + (stage > i ? " on" : "")}>
            <small>{i + 1}</small>
            <b className="mono">{op}</b>
            <span>{arg}</span>
          </li>
        ))}
      </ol>
      {stage > STAGES.length && (
        <motion.div className="kv" {...appear(reduced)}>
          <span>Livraisons en exception</span>
          <b>{[...BATCH.queue].sort((a, b) => a - b).join(", ")}</b>
        </motion.div>
      )}
      {!compact && (
        <div className="lab-note">
          <b>$match d’abord</b> : on garderait le dernier incident de chaque livraison, même livrée depuis.
        </div>
      )}
    </>
  );
}

/* ---- Axis 3: the cache key expires (MISS), or a durable write invalidates it ---- */

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
/** "8 octobre 2026" → "2026-10-08" (the course's key format); anything else is kept as is. */
export function isoDate(fr: string) {
  const [d, m, y] = fr.split(" ");
  const month = MONTHS.indexOf(m) + 1;
  return month && y ? `${y}-${String(month).padStart(2, "0")}-${d.padStart(2, "0")}` : fr;
}
export const cacheKey = (fr: string) => `shopflow:v1:revenue:${isoDate(fr)}`;

type Tone = "ok" | "miss" | "pg";
function CmdLog({ rows, shown, reduced, label }: { rows: { t?: string; cmd: string; text: string; tone: Tone }[]; shown: number; reduced: boolean; label: string }) {
  const timed = rows.some((r) => r.t);
  return (
    <ol className={"cmdlog" + (timed ? "" : " untimed")} aria-label={label}>
      {rows.slice(0, shown).map((r, i) => (
        <motion.li key={i} className={"tone-" + r.tone} {...appear(reduced)}>
          {timed && <span className="mono t">{r.t}</span>}
          <b className="cmd">{r.cmd}</b>
          <span className="txt">{r.text}</span>
        </motion.li>
      ))}
    </ol>
  );
}

const cached = () => BATCH.cache[BATCH.cache.length - 1];

export function CacheMissLab({ frame, compact, reduced, speed }: CourseLabProps) {
  const c = cached();
  const key = cacheKey(c.date);
  const v = `"${c.amount.toFixed(2)}"`;
  const half = Math.round(BATCH.ttl / 2);
  // Narrow panel: the same five commands, in a few words each.
  const rows: { t: string; cmd: string; text: string; tone: Tone }[] = [
    { t: "0 s", cmd: "SET", text: compact ? `${v} EX ${BATCH.ttl}` : `${key} ${v} EX ${BATCH.ttl}`, tone: "ok" },
    { t: `${half} s`, cmd: "GET", text: compact ? `HIT · TTL ${BATCH.ttl - half} s` : `HIT ${v} · TTL ${BATCH.ttl - half} s`, tone: "ok" },
    { t: `${BATCH.ttl} s`, cmd: "GET", text: compact ? "MISS (nil)" : "MISS (nil) : la clé a expiré", tone: "miss" },
    { t: `${BATCH.ttl} s`, cmd: "SELECT", text: compact ? "PostgreSQL" : `PostgreSQL, la source : ${money(c.amount)} MAD`, tone: "pg" },
    { t: `${BATCH.ttl} s`, cmd: "SET", text: compact ? `EX ${BATCH.ttl} : nouveau TTL` : `${v} EX ${BATCH.ttl} : nouveau TTL`, tone: "ok" },
  ];
  const shown = useStage(rows.length, reduced, speed, frame.id, 650, 250);
  const flag = shown === 0 ? null : shown < 3 ? `TTL ${shown === 1 ? BATCH.ttl : BATCH.ttl - half} s` : shown < 5 ? "MISS" : `TTL ${BATCH.ttl} s`;
  return (
    <>
      <Head
        k="refresh_cache · Redis"
        title={compact ? "MISS, puis relecture" : "La clé expire : MISS, puis relecture"}
        right={flag && <span className={"lab-flag" + (flag === "MISS" ? " warn" : "")}>{flag}</span>}
      />
      <CmdLog rows={rows} shown={shown} reduced={reduced} label="Commandes Redis et PostgreSQL" />
      {!compact && <div className="lab-note">Un MISS n’est pas une erreur : PostgreSQL garde le montant, Redis n’en garde qu’une copie.</div>}
    </>
  );
}

export function InvalidateLab({ frame, compact, reduced, speed }: CourseLabProps) {
  const c = cached();
  const key = cacheKey(c.date);
  const day = c.date.replace(/ \d{4}$/, "");
  const rows: { cmd: string; text: string; tone: Tone }[] = [
    { cmd: "COMMIT", text: compact ? `${day} modifié` : `PostgreSQL : le ${day} change`, tone: "pg" },
    { cmd: "DEL", text: compact ? `la clé du ${day}` : key, tone: "miss" },
    { cmd: "GET", text: compact ? "MISS (nil)" : "MISS (nil) : la clé vient d’être supprimée", tone: "miss" },
    { cmd: "SELECT", text: compact ? "PostgreSQL" : "PostgreSQL : le nouveau montant", tone: "pg" },
    { cmd: "SET", text: compact ? `EX ${BATCH.ttl}` : `nouveau montant EX ${BATCH.ttl}`, tone: "ok" },
  ];
  const shown = useStage(rows.length, reduced, speed, frame.id, 650, 250);
  return (
    <>
      <Head
        k="Écriture durable · Redis"
        title={compact ? "Invalider après le commit" : "Invalider la clé après le commit"}
        right={shown >= 2 && <span className="lab-flag warn">DEL</span>}
      />
      <CmdLog rows={rows} shown={shown} reduced={reduced} label="Commandes après l’écriture" />
      {!compact && (
        <div className="lab-note">
          Sans DEL : HIT sur l’ancien montant, {money(c.amount)} MAD, jusqu’à {BATCH.ttl} s.
        </div>
      )}
    </>
  );
}

/* ---- Axis 4.2: attempts per fixed window, a weighted mean, a visible empty window ---- */

export function MeasureLab({ frame, compact, reduced }: CourseLabProps) {
  const gaps = frame.id === "gaps";
  const rows = gaps ? grid(WINDOWS, WINDOWS[WINDOWS.length - 1].from + WINDOW_MIN) : WINDOWS;
  const all = weighted(WINDOWS);
  const max = Math.max(...WINDOWS.map((w) => w.tries));
  const means = WINDOWS.map(mean).filter((m): m is number => m !== null);
  const title = frame.id === "windows" ? "Des fenêtres fixes de cinq minutes" : frame.id === "weighted" ? "Pondérer par les tentatives" : "La grille garde la fenêtre vide";
  const note =
    frame.id === "windows"
      ? "Une ligne par tentative : un retry ajoute une ligne, il ne remplace pas la première."
      : frame.id === "weighted"
        ? "SUM(durée) / SUM(tentatives) : chaque tentative pèse autant, quelle que soit sa fenêtre."
        : "COUNT donne 0 pour une fenêtre vide ; SUM, la moyenne et le taux restent NULL. Afficher 0 ms inventerait une mesure.";
  return (
    <>
      <Head
        k="monitoring.task_attempts · jeu fictif du cours"
        title={title}
        right={<span className="lab-flag">{gaps ? "generate_series · LEFT JOIN" : `time_bucket('${WINDOW_MIN} minutes')`}</span>}
      />
      <table className="ctable">
        <thead>
          <tr>
            <th scope="col">Fenêtre</th>
            <th scope="col">Tentatives</th>
            {!compact && <th scope="col">Erreurs</th>}
            <th scope="col">Durée</th>
            <th scope="col">Moyenne</th>
            {!compact && <th scope="col">Taux d’erreur</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((w) => {
            const m = mean(w);
            const r = rate(w);
            return (
              <motion.tr key={w.from} className={w.tries === 0 ? "empty" : undefined} {...(w.tries === 0 ? appear(reduced, 0.3) : {})}>
                <th scope="row" className="mono">
                  {clock(w.from)}
                </th>
                <td>
                  <span className="tbar" aria-hidden="true">
                    <motion.i initial={reduced ? false : { width: 0 }} animate={{ width: `${(w.tries / max) * 100}%` }} transition={{ duration: 0.5, ease }} />
                  </span>
                  {w.tries}
                </td>
                {!compact && <td>{w.errors}</td>}
                <td>{w.tries === 0 ? <Null /> : `${nf(w.ms)} ms`}</td>
                <td>{m === null ? <Null /> : `${nf(m)} ms`}</td>
                {!compact && <td>{r === null ? <Null /> : `${nf(r * 100)} %`}</td>}
              </motion.tr>
            );
          })}
        </tbody>
      </table>
      {frame.id === "weighted" && (
        <div className="versus">
          <motion.div className="vs ok" {...appear(reduced, 0.2)}>
            <small>Moyenne pondérée</small>
            <b>
              {nf(all.ms)} / {all.tries} = {all.mean === null ? "NULL" : nf(all.mean)} ms
            </b>
          </motion.div>
          <motion.div className="vs bad" {...appear(reduced, 0.5)}>
            <small>Moyenne des moyennes, à éviter</small>
            <b>
              <s>
                ({means.map(nf).join(" + ")}) / {means.length} = {all.meanOfMeans === null ? "NULL" : nf(all.meanOfMeans)} ms
              </s>
            </b>
          </motion.div>
        </div>
      )}
      <div className="lab-note">{note}</div>
    </>
  );
}

/* ---- Axis 1: the grain, rankings with ties, neighbours, groups, named steps, the plan ---- */

export function GrainLab({ frame, reduced, speed }: CourseLabProps) {
  const stage = useStage(2, reduced, speed, frame.id, 900, 400);
  const rows = joined();
  return (
    <>
      <Head k="Axe 1 · exemple du cours" title="Le grain avant d’agréger" />
      <div className="duo">
        <div>
          <span className="duo-h">Au grain commande</span>
          <table className="ctable">
            <thead>
              <tr>
                <th scope="col">Commande</th>
                <th scope="col">Frais</th>
              </tr>
            </thead>
            <tbody>
              {FEES.map((o) => (
                <tr key={o.order}>
                  <th scope="row" className="mono">
                    {o.order}
                  </th>
                  <td>{o.fee} DH</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="sum ok">
                <th scope="row">SUM</th>
                <td>{feesAtOrderGrain()} DH</td>
              </tr>
            </tfoot>
          </table>
        </div>
        {stage >= 1 && (
          <motion.div {...appear(reduced)}>
            <span className="duo-h">Après JOIN sur les lignes</span>
            <table className="ctable">
              <thead>
                <tr>
                  <th scope="col">Commande</th>
                  <th scope="col">Ligne</th>
                  <th scope="col">Frais</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.order + r.line} className={r.line > 1 ? "repeat" : undefined}>
                    <th scope="row" className="mono">
                      {r.order}
                    </th>
                    <td>{r.line}</td>
                    <td>
                      {r.fee} DH{r.line > 1 && <small className="rep"> répétés</small>}
                    </td>
                  </tr>
                ))}
              </tbody>
              {stage >= 2 && (
                <tfoot>
                  <tr className="sum bad">
                    <th scope="row" colSpan={2}>
                      SUM
                    </th>
                    <td>{feesAfterJoin()} DH</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </motion.div>
        )}
      </div>
      <div className="lab-note">
        Agréger les frais par commande, puis joindre. Le lot d’octobre : {BATCH.accepted} lignes pour {BATCH.orderIds.length} commandes.
      </div>
    </>
  );
}

const RANK_COLS = [
  ["rowNumber", "ROW_NUMBER"],
  ["rank", "RANK"],
  ["denseRank", "DENSE_RANK"],
] as const;

export function RankLab({ frame, compact, reduced, speed }: CourseLabProps) {
  const shown = useStage(RANK_COLS.length, reduced, speed, frame.id, 750, 350);
  const rows = rankings(RANKED);
  const tie = (dh: number) => RANKED.filter((r) => r.dh === dh).length > 1;
  return (
    <>
      <Head k="Axe 1 · exemple du cours" title="Des ex aequo, trois numérotations" right={!compact && <span className="lab-flag">ORDER BY dépense DESC</span>} />
      <table className="ctable rank">
        <thead>
          <tr>
            <th scope="col">Client</th>
            <th scope="col">Dépense</th>
            {RANK_COLS.map(([k, l], i) => (
              <th key={k} scope="col" className={shown === i + 1 ? "cur" : undefined}>
                {l}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.client} className={tie(r.dh) ? "tie" : undefined}>
              <th scope="row">{r.client}</th>
              <td>{r.dh} DH</td>
              {RANK_COLS.map(([k], i) => (
                <td key={k} className={"mono" + (shown === i + 1 ? " cur" : "")}>
                  {shown > i && (
                    <motion.span className="cell" {...appear(reduced)}>
                      {r[k]}
                    </motion.span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="lab-note">ROW_NUMBER départage les ex aequo (ici par client) ; RANK saute le 2 ; DENSE_RANK ne laisse aucun trou.</div>
    </>
  );
}

const dayLabel = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

export function LagLab({ frame, compact, reduced, speed }: CourseLabProps) {
  const at = DAILY[1].date;
  const { previous, next } = lagLead(DAILY, at);
  const shown = useStage(2, reduced, speed, frame.id, 800, 500);
  const missing = CALENDAR.filter((d) => !DAILY.some((r) => r.date === d));
  return (
    <>
      <Head k="Axe 1 · exemple du cours" title="Le voisin observé, pas la veille" right={<span className="lab-flag">ORDER BY jour</span>} />
      <div
        className="strip"
        role="img"
        aria-label={`Du ${dayLabel(CALENDAR[0])} au ${dayLabel(CALENDAR[CALENDAR.length - 1])} : ${missing.map(dayLabel).join(", ")} sans ligne. Au ${dayLabel(at)}, LAG lit le ${dayLabel(previous?.date ?? at)} et LEAD le ${dayLabel(next?.date ?? at)}.`}
      >
        {CALENDAR.map((d) => {
          const row = DAILY.find((r) => r.date === d);
          const role = d === at ? "cur" : shown >= 1 && d === previous?.date ? "lag" : shown >= 2 && d === next?.date ? "lead" : "";
          return (
            <div key={d} className={"day" + (row ? "" : " none") + (role ? " " + role : "")}>
              <small>{dayLabel(d)}</small>
              <b>{row ? `${row.dh} DH` : compact ? "absent" : "aucune ligne"}</b>
              {role === "lag" && <span className="day-tag">LAG</span>}
              {role === "lead" && <span className="day-tag">LEAD</span>}
              {role === "cur" && <span className="day-tag">ligne lue</span>}
            </div>
          );
        })}
      </div>
      <table className="ctable">
        <thead>
          <tr>
            <th scope="col">Jour</th>
            <th scope="col">Montant</th>
            <th scope="col">LAG</th>
            <th scope="col">LEAD</th>
          </tr>
        </thead>
        <tbody>
          {DAILY.map((r) => {
            const n = lagLead(DAILY, r.date);
            return (
              <tr key={r.date} className={r.date === at ? "on" : undefined}>
                <th scope="row">{dayLabel(r.date)}</th>
                <td>{r.dh} DH</td>
                <td>{n.previous ? `${n.previous.dh} DH` : <Null />}</td>
                <td>{n.next ? `${n.next.dh} DH` : <Null />}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="lab-note">Pour lire la veille, joindre un calendrier : le {missing.map(dayLabel).join(", ")} serait alors une ligne sans montant.</div>
    </>
  );
}

export function NtileLab({ frame, compact, reduced, speed }: CourseLabProps) {
  const n = 4;
  const rows = ntile(SEGMENTED, n);
  const shown = useStage(n, reduced, speed, frame.id, 450, 350);
  const groups = Array.from({ length: n }, (_, i) => rows.filter((r) => r.group === i + 1));
  const total = rows.reduce((s, r) => s + r.dh, 0);
  return (
    <>
      <Head k="Axe 1 · exemple du cours" title={`NTILE(${n}) : quatre groupes de ${rows.length / n}`} right={!compact && <span className="lab-flag">ORDER BY dépense DESC, client</span>} />
      <div className={"tiles" + (compact ? " compact" : "")}>
        {groups.map((g, i) => (
          <div key={i} className={"tile" + (shown > i ? " on" : "")}>
            <span className="tile-h">
              Groupe {i + 1} <b>{shown > i ? `${g.reduce((s, r) => s + r.dh, 0)} DH` : ""}</b>
            </span>
            <ul aria-label={`Groupe ${i + 1}`}>
              {g.map((r) => (
                <li key={r.client}>
                  client {r.client} <b>{r.dh} DH</b>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="lab-note">
        Même effectif par groupe, pas même montant : {groups.map((g) => g.reduce((s, r) => s + r.dh, 0)).join(" + ")} = {total} DH.
      </div>
    </>
  );
}

export function CteLab({ frame, compact, reduced, speed }: CourseLabProps) {
  const s = cteSteps();
  const shown = useStage(4, reduced, speed, frame.id, 650, 300);
  const cards: { name: string; op: string; body: ReactNode }[] = [
    {
      name: "admissibles",
      op: "WHERE status = 'paid'",
      body: CTE_SOURCE.map((r, i) => (
        <li key={i} className={r.status === "paid" ? undefined : "out"}>
          {r.customer} <b>{r.dh} DH</b>
          {r.status !== "paid" && <small> {r.status}</small>}
        </li>
      )),
    },
    {
      name: "depenses",
      op: "SUM par client",
      body: s.depenses.map((d) => (
        <li key={d.customer}>
          {d.customer} <b>{d.dh} DH</b>
        </li>
      )),
    },
    {
      name: "classes",
      op: "DENSE_RANK",
      body: s.classes.map((d) => (
        <li key={d.customer}>
          {d.customer} <b>niveau {d.niveau}</b>
        </li>
      )),
    },
    {
      name: "SELECT",
      op: "WHERE niveau = 1",
      body: s.final.map((d) => (
        <li key={d.customer} className="win">
          {d.customer} <b>{d.dh} DH</b>
        </li>
      )),
    },
  ];
  return (
    <>
      <Head k="Axe 1 · exemple du cours" title="WITH : une étape nommée par calcul" />
      <ol className={"ctes" + (compact ? " compact" : "")}>
        {cards.map((c, i) => (
          <Fragment key={c.name}>
            {i > 0 && !compact && (
              <li className="cte-arrow" aria-hidden="true">
                <Icon name="arrow" size={12} />
              </li>
            )}
            <li className={"cte" + (shown > i ? " on" : "")}>
              <b className="mono">{c.name}</b>
              <small className="mono">{c.op}</small>
              {shown > i && (
                <motion.ul {...appear(reduced)} aria-label={c.name}>
                  {c.body}
                </motion.ul>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
      <div className="lab-note">Chaque étape se lit et se vérifie seule ; la commande annulée sort dès la première.</div>
    </>
  );
}

export function PlanLab({ frame, compact, reduced, speed }: CourseLabProps) {
  const shown = useStage(2, reduced, speed, frame.id, 900, 300);
  const plans = [
    { k: "seq", title: "Sans index", node: "Seq Scan", read: PLAN.rows, extra: `Rows Removed by Filter: ${planRemoved()}` },
    { k: "idx", title: "Avec l’index", node: "Index Scan", read: PLAN.review, extra: "aucune ligne écartée" },
  ];
  return (
    <>
      <Head k="Axe 1 · EXPLAIN ANALYZE" title="Un index change l’accès, pas le résultat" />
      <div className="plans">
        {plans.map((p, i) => (
          <div key={p.k} className={"plan p-" + p.k}>
            <div className="plan-h">
              <b>{p.title}</b> <span className="mono">{p.node}</span>
            </div>
            <span className="plan-bar" aria-hidden="true">
              <motion.i
                style={{ width: `${(p.read / PLAN.rows) * 100}%` }}
                initial={reduced ? false : { scaleX: 0 }}
                animate={{ scaleX: shown > i ? 1 : 0 }}
                transition={{ duration: 0.7, ease }}
              />
            </span>
            <div className="plan-v">
              <span>
                <b>{nf(p.read)}</b> lignes lues{!compact && <span className="mono"> · {p.extra}</span>}
              </span>
              <span className="plan-r">COUNT = {PLAN.review}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="lab-note">Même résultat, deux chemins : le plan mesuré dit lequel lit le moins de lignes.</div>
    </>
  );
}
