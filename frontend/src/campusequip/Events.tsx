import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Box, Flex, Text } from "@chakra-ui/react";
import { baseDB, ingest, jsonl, kindLabels, lots, sha256, shortId, type Decided, type Decision } from "./part2";
import { money, totals } from "./model";
import type { Metric } from "./content";
import { Icon } from "./icons";
import { Choice, Count, useReport } from "./ui";
import { EASE, useSize } from "./hooks";

const first = ingest(new Map(), lots[1], 1);
const replay = ingest(first.store, lots[1], 1);
export const decisionText: Record<Decision, string> = { insert: "Insérée", known: "Déjà conservée", copy: "Copie", conflict: "Conflit", reject: "Rejet" };
export const decisionClass: Record<Decision, string> = { insert: "accepted", known: "accepted", copy: "duplicate", conflict: "rejected", reject: "rejected" };
/** What each sequence decides: 0 received, 1 insertions and the copy, 2 the conflict, 3 and 4 everything. */
const revealed = (phase: number, d: Decision) => phase >= 3 || (phase >= 1 && d !== "conflict" && d !== "reject") || (phase >= 2 && d === "conflict");
/** The line each sequence points at: the copy, the conflict, the unknown contract, a replayed line. */
const FOCUS = [1, 6, 7, 9, 1];
const badCell = (d: Decided) => (d.decision === "conflict" ? "type" : d.decision !== "reject" ? null : d.reasons.some((r) => r.includes("contrat")) ? "contract" : "date");

export interface EventsProps {
  phase: number;
  reduced: boolean;
  touch: boolean;
  onMetrics: (m: Metric[]) => void;
}

/** Step 7: lot-000001 of the kit (mixed profile), decided event by event, then replayed. */
export function Events(p: EventsProps) {
  const area = useRef<HTMLDivElement>(null);
  const { w } = useSize(area);
  const side = w >= 780;
  const wide = w >= 620;
  const [mode, setMode] = useState<"first" | "replay" | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => {
    setMode(null);
    setPick(null);
  }, [p.phase]);
  const m = mode ?? (p.phase >= 4 ? "replay" : "first");
  // Choosing a pass by hand shows every decision of that pass.
  const reveal = mode ? 4 : p.phase;
  const run = m === "replay" ? replay : first;
  const focus = pick ?? FOCUS[Math.min(p.phase, FOCUS.length - 1)];
  const line = run.decided[focus - 1];
  const [hash, setHash] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    sha256(jsonl(lots[1])).then((x) => live && setHash(x));
    return () => {
      live = false;
    };
  }, []);

  const shownRows = run.decided.filter((d) => revealed(reveal, d.decision));
  const count = (d: Decision) => shownRows.filter((x) => x.decision === d).length;
  const tiles = [
    ["Reçues", run.counts.received, ""],
    ["Validées", count("insert") + count("known"), ""],
    ["Copies", count("copy"), "dup"],
    ["Conflits", count("conflict"), "bad"],
    ["Autres rejets", count("reject"), "bad"],
    ["Insertions", count("insert"), "ok"],
  ] as const;

  const metrics = useMemo<Metric[]>(
    () => [
      { label: "Lignes reçues", short: "Reçues", value: run.counts.received, detail: "lot-000001 · profil mixte", id: "received" },
      { label: "Événements validés", short: "Validés", value: count("insert") + count("known"), detail: "Copies, conflits et rejets à part", id: "validated" },
      { label: "Insertions MongoDB", short: "Insertions", value: count("insert"), detail: m === "replay" ? "Rejeu : documents déjà présents" : "Pendant cette tentative", id: "inserted" },
      { label: "Montant retenu", short: "Montant", value: totals(baseDB).cents, detail: "Les événements ne le modifient pas", format: money, id: "money" },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [m, reveal],
  );
  useReport(p.onMetrics, metrics);

  const counters = (
    <div className={"ev-tiles" + (side ? "" : " row")} role="group" aria-label="Compteurs de la tentative">
      {tiles.map(([label, value, tone]) => (
        <div key={label} className={"ev-tile" + (tone ? " " + tone : "")}>
          <span>{label}</span>
          <strong>
            <Count value={value} reduced={p.reduced} />
          </strong>
        </div>
      ))}
    </div>
  );
  const detail = line && (
    <Box className={"ev-detail" + (side ? "" : " inline")} role="status">
      <Flex align="center" gap="2" wrap="wrap">
        <Text fontWeight="bold" fontSize="sm">
          Ligne {line.line}
        </Text>
        {revealed(reveal, line.decision) ? <span className={"decision " + decisionClass[line.decision]}>{decisionText[line.decision]}</span> : <span className="decision pending">À décider</span>}
      </Flex>
      <Text fontSize="xs" color="app.muted" mt="1" lineClamp={side ? 4 : 2}>
        {revealed(reveal, line.decision) ? line.reasons.join(" ") || "Nouvelle identité, valeurs valides : un document est inséré." : "La ligne attend sa comparaison."}
      </Text>
    </Box>
  );

  return (
    <Flex ref={area} direction="column" gap="2" h="full" minH="0" className="events-stage">
      <Flex align="center" justify="space-between" gap="2" wrap="wrap">
        <Flex align="center" gap="2" minW="0" className="manifest-chip">
          <Icon name="lock" size={15} />
          <Text fontSize="xs" truncate>
            <b>lot-000001</b> · READY · manifest : {lots[1].length} lignes{wide && <> · sha256 <code>{hash ? `${hash.slice(0, 8)}…${hash.slice(-4)}` : "…"}</code> vérifiée avant toute écriture</>}
          </Text>
        </Flex>
        <Choice
          label="Tentative"
          touch={p.touch}
          value={m}
          onChange={(v) => {
            setMode(v);
            setPick(null);
          }}
          items={[
            ["first", "Premier passage"],
            ["replay", "Rejeu du lot"],
          ]}
        />
      </Flex>
      {!side && counters}
      <Flex flex="1" minH="0" gap="3" direction={side ? "row" : "column"}>
        <Box className="table-scroll" tabIndex={0} role="region" aria-label="Les lignes du lot" flex="1" minW="0" minH="0">
          <table className={"ce-table ev-table" + (p.touch ? " touch" : "")}>
            <thead>
              <tr>
                <th>N°</th>
                {wide && <th>device_id</th>}
                <th>event_id</th>
                <th>contrat</th>
                <th>type</th>
                <th>{wide ? "observed_at" : "heure"}</th>
                <th>Décision</th>
              </tr>
            </thead>
            <tbody>
              {run.decided.map((d, i) => {
                const show = revealed(reveal, d.decision);
                const cell = show ? badCell(d) : null;
                return (
                  <tr key={d.line} className={(d.line === focus ? "on " : "") + "d-" + (show ? decisionClass[d.decision] : "pending")} onClick={() => setPick(d.line)}>
                    <td>
                      <button type="button" className="row-link" aria-label={`Ligne ${d.line}`} aria-pressed={d.line === focus}>
                        {d.line}
                      </button>
                    </td>
                    {wide && <td className="mono">{d.raw.device_id}</td>}
                    <td className="mono">{shortId(d.raw.event_id)}</td>
                    <td className={"mono" + (cell === "contract" ? " bad" : "")}>{String(d.raw.contract_id)}</td>
                    <td className={cell === "type" ? "bad" : undefined}>{kindLabels[d.raw.event_type] ?? d.raw.event_type}</td>
                    <td className={"mono" + (cell === "date" ? " bad" : "")}>{wide ? d.raw.observed_at : d.raw.observed_at.slice(11, 16)}</td>
                    <td>
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span
                          key={show ? m + d.decision : "pending"}
                          className={"decision " + (show ? decisionClass[d.decision] : "pending")}
                          initial={p.reduced ? false : { opacity: 0, scale: 0.85 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.9 }}
                          transition={{ duration: 0.25, delay: p.reduced ? 0 : i * 0.04, ease: EASE }}
                        >
                          {show ? decisionText[d.decision] : "À décider"}
                        </motion.span>
                      </AnimatePresence>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Box>
        {side ? (
          <Flex direction="column" gap="2" w="16rem" flexShrink={0} minH="0">
            {counters}
            {detail}
          </Flex>
        ) : (
          detail
        )}
      </Flex>
    </Flex>
  );
}
