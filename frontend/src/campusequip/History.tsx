import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Box, Flex, Text } from "@chakra-ui/react";
import { baseDB, clock, contracts, enriched, history, kindLabels, latest, shortId, storeAfter, type Doc, type Store } from "./part2";
import { money, totals } from "./model";
import type { Metric } from "./content";
import { Choice, useReport } from "./ui";
import { EASE, useSize } from "./hooks";

const before = storeAfter(2);
const after = storeAfter(3);
const SHOWN = [1, 2, 3, 4, 5, 12];
const DEFAULT_CONTRACT = [3, 3, 1, 4, 4];
const latestKey = (s: Store, c: number) => {
  const d = latest(s, c);
  return d ? d.event.event_id + d.event.device_id : "";
};
/** Minutes after midnight on 1 November (all events of the demonstration fall in the first half hour). */
const minutes = (iso: string) => (Date.parse(iso) - Date.parse("2026-11-01T00:00:00Z")) / 60_000;
const SPAN = 27;
/** Narrow stages show one read at a time; each sequence opens the read it talks about. */
type Read = "1" | "2" | "3";
const PHASE_READ: Read[] = ["1", "1", "2", "2", "3"];

function Timeline({ docs, last, width, reduced }: { docs: Doc[]; last: Doc | undefined; width: number; reduced: boolean }) {
  const h = 92;
  const x = (iso: string) => 28 + (minutes(iso) / SPAN) * (width - 44);
  const lane = (device: string) => (device === "sim-02" ? 66 : 38);
  return (
    <svg className="ev-timeline" width={width} height={h} role="img" aria-label={`Frise de ${docs.length} événements, de 00:00 à 00:${SPAN}`}>
      <text x="4" y="42" className="lane-label">sim-01</text>
      <text x="4" y="70" className="lane-label">sim-02</text>
      {[0, 5, 10, 15, 20, 25].map((m) => (
        <g key={m}>
          <line x1={x(`2026-11-01T00:${String(m).padStart(2, "0")}:00Z`)} x2={x(`2026-11-01T00:${String(m).padStart(2, "0")}:00Z`)} y1="20" y2="80" className="tick-line" />
          <text x={x(`2026-11-01T00:${String(m).padStart(2, "0")}:00Z`)} y="12" className="tick-label" textAnchor="middle">
            00:{String(m).padStart(2, "0")}
          </text>
        </g>
      ))}
      {docs.map((d, i) => {
        const e = d.event;
        const on = last && last.event.event_id === e.event_id && last.event.device_id === e.device_id;
        return (
          <motion.g
            key={e.device_id + e.event_id}
            initial={reduced ? false : { opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, delay: reduced ? 0 : d.lot === 3 ? 0.25 + i * 0.05 : 0, ease: EASE }}
            style={{ transformBox: "fill-box", transformOrigin: "center" }}
          >
            {on && <circle cx={x(e.observed_at)} cy={lane(e.device_id)} r="11" className="latest-ring" />}
            {e.event_type === "position" ? (
              <rect x={x(e.observed_at) - 5} y={lane(e.device_id) - 5} width="10" height="10" transform={`rotate(45 ${x(e.observed_at)} ${lane(e.device_id)})`} className="k-position" />
            ) : (
              <circle cx={x(e.observed_at)} cy={lane(e.device_id)} r="6.5" className={"k-" + e.event_type + (d.lot === 3 ? " late" : "")} />
            )}
          </motion.g>
        );
      })}
    </svg>
  );
}

export interface HistoryProps {
  phase: number;
  reduced: boolean;
  touch: boolean;
  onMetrics: (m: Metric[]) => void;
}

/** Step 8: MongoDB keeps every accepted event; three reads answer from it. */
export function History(p: HistoryProps) {
  const area = useRef<HTMLDivElement>(null);
  const { w } = useSize(area);
  const side = w >= 760;
  const [pick, setPick] = useState<number | null>(null);
  const [withLot3, setWithLot3] = useState<boolean | null>(null);
  const [read, setRead] = useState<Read | null>(null);
  useEffect(() => {
    setPick(null);
    setWithLot3(null);
    setRead(null);
  }, [p.phase]);
  const shownRead = read ?? PHASE_READ[Math.min(p.phase, PHASE_READ.length - 1)];
  const lot3 = withLot3 ?? p.phase >= 2;
  const store = lot3 ? after : before;
  const contract = pick ?? DEFAULT_CONTRACT[Math.min(p.phase, DEFAULT_CONTRACT.length - 1)];
  const docs = history(store, contract);
  const last = latest(store, contract);
  const info = enriched(store, contract);
  const changed = (c: number) => lot3 && latestKey(before, c) !== latestKey(after, c);
  const timelineWidth = Math.max(240, (side ? w - 16 * 16 - 12 : w) - 2);

  const metrics = useMemo<Metric[]>(
    () => [
      { label: "Documents MongoDB", short: "Documents", value: store.size, detail: lot3 ? "Lots 1 et 2, puis le lot 3" : "Lots 1 et 2 du kit", id: "documents" },
      { label: `Contrat ${contract}`, short: `Contrat ${contract}`, value: docs.length, detail: "Événements, lecture 1 : historique", id: "history" },
      { label: "Contrats suivis", short: "Contrats", value: contracts(store).length, detail: `Sur ${totals(baseDB).contracts} contrats acceptés`, id: "followed" },
      { label: "Montant retenu", short: "Montant", value: totals(baseDB).cents, detail: "Un retour ne le modifie pas", format: money, id: "money" },
    ],
    [store, contract, docs.length, lot3],
  );
  useReport(p.onMetrics, metrics);

  const read2 = (
    <Box className={"read-card" + (p.phase === 2 || p.phase === 3 ? " focus" : "")} flex={side ? "1" : "none"}>
      <Text className="read-k">Lecture 2 · dernier événement</Text>
      {last ? (
        <>
          <Text fontWeight="semibold" fontSize="sm">
            <span className={"kind-dot k-" + last.event.event_type} /> {kindLabels[last.event.event_type]} à {clock(last.event.observed_at)}
          </Text>
          <Text fontSize="xs" color="app.muted">
            {last.event.device_id} · {shortId(last.event.event_id)}
            {changed(contract) && <b className="changed"> · modifié par le lot 3</b>}
          </Text>
        </>
      ) : (
        <Text fontSize="sm">Aucun dernier état : ce contrat n’a que des positions, écartées de ce calcul.</Text>
      )}
      <Text fontSize="2xs" color="app.muted" mt="1">
        observed_at, puis device_id, puis event_id, décroissants.
      </Text>
    </Box>
  );
  const read3 = (
    <Box className={"read-card" + (p.phase === 4 ? " focus" : "")} flex={side ? "1" : "none"}>
      <Text className="read-k">Lecture 3 · vue enrichie</Text>
      <dl className="mini-dl">
        <dt>PostgreSQL</dt>
        <dd>
          {info.status} · {info.start.slice(8)}/11 · {info.counted ? money(info.cents) : "non retenu"}
        </dd>
        <dt>MongoDB</dt>
        <dd>
          {info.events} événement{info.events > 1 ? "s" : ""}
          {last ? ` · ${kindLabels[last.event.event_type].toLowerCase()}` : ""}
        </dd>
      </dl>
      <Text fontSize="2xs" color="app.muted" mt="1">
        Jointure sur contract_id, dans Python. Le statut commercial ne change pas.
      </Text>
    </Box>
  );
  const read1 = (
    <>
      <Text className="read-k" mt="0.5">
        Lecture 1 · historique ordonné du contrat {contract}
      </Text>
      <Box className="table-scroll" tabIndex={0} role="region" aria-label={`Historique du contrat ${contract}`} flex="1" minH="0">
        <table className="ce-table">
          <thead>
            <tr>
              <th>observed_at</th>
              <th>type</th>
              <th>device_id</th>
              {w >= 560 && <th>event_id</th>}
              <th>reçu</th>
            </tr>
          </thead>
          <tbody>
            {docs.map((d) => {
              const on = last && d.event.event_id === last.event.event_id && d.event.device_id === last.event.device_id;
              return (
                <tr key={d.event.device_id + d.event.event_id} className={on ? "on" : undefined}>
                  <td className="mono">{clock(d.event.observed_at)}</td>
                  <td>
                    <span className={"kind-dot k-" + d.event.event_type} aria-hidden="true" /> {kindLabels[d.event.event_type]}
                    {on && <b className="latest-tag"> dernier</b>}
                  </td>
                  <td className="mono">{d.event.device_id}</td>
                  {w >= 560 && <td className="mono">{shortId(d.event.event_id)}</td>}
                  <td>{d.lot === 3 ? <b className="changed">lot 3</b> : `lot ${d.lot}`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Box>
    </>
  );

  return (
    <Flex ref={area} direction="column" gap="2" h="full" minH="0" className="history-stage">
      <Flex align="center" justify="space-between" gap="2" wrap="wrap">
        <div className="contract-chips" role="group" aria-label="Contrat lu">
          {SHOWN.map((c) => {
            const l = latest(store, c);
            const none = history(store, c).length === 0;
            return (
              <button key={c} type="button" className={"chip" + (c === contract ? " on" : "")} aria-pressed={c === contract} onClick={() => setPick(c)} disabled={none}>
                <span className={"kind-dot k-" + (l?.event.event_type ?? "none")} aria-hidden="true" />
                {c}
                {changed(c) && <span className="chip-flag" aria-label="dernier état modifié par le lot 3" />}
              </button>
            );
          })}
        </div>
        <Flex align="center" gap="2">
          {w >= 520 && (
            <Text fontSize="xs" color="app.muted" role="status">
              {store.size} documents
            </Text>
          )}
          <Choice
            label="Lots conservés"
            touch={p.touch}
            value={lot3 ? "3" : "2"}
            onChange={(v) => setWithLot3(v === "3")}
            items={[
              ["2", "Lots 1 et 2"],
              ["3", "+ lot 3"],
            ]}
          />
        </Flex>
      </Flex>
      <Flex flex="1" minH="0" gap="3">
        <Flex direction="column" flex="1" minW="0" minH="0" gap="1.5">
          <Box className="timeline-box">{w > 0 && <Timeline docs={docs} last={last} width={timelineWidth} reduced={p.reduced} />}</Box>
          {!side && (
            <Choice
              label="Lecture affichée"
              touch={p.touch}
              value={shownRead}
              onChange={(v) => setRead(v)}
              items={[
                ["1", w >= 520 ? "Lecture 1 · historique" : "Lecture 1"],
                ["2", w >= 520 ? "Lecture 2 · dernier" : "Lecture 2"],
                ["3", w >= 520 ? "Lecture 3 · enrichie" : "Lecture 3"],
              ]}
            />
          )}
          {side || shownRead === "1" ? read1 : shownRead === "2" ? read2 : read3}
        </Flex>
        {side && (
          <Flex direction="column" gap="2" w="16rem" flexShrink={0}>
            {read2}
            {read3}
          </Flex>
        )}
      </Flex>
    </Flex>
  );
}
