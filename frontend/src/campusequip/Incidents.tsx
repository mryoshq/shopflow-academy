import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Box, Button, Flex, NativeSelect, Text } from "@chakra-ui/react";
import { RANKING_KEY, baseDB, clock, contracts, kindLabels, latest, ranking, stateKey, storeAfter, type Method } from "./part2";
import { money, totals } from "./model";
import type { Metric } from "./content";
import { Icon } from "./icons";
import { Choice, useReport } from "./ui";
import { EASE, useSize } from "./hooks";

const before = storeAfter(2);
const after = storeAfter(3);
const METHODS: [Method, string][] = [
  ["subject", "Dernier état, puis filtre (sujet)"],
  ["filter-first", "Erreur : filtrer d’abord"],
  ["with-position", "Erreur : garder les positions"],
];

export interface IncidentsProps {
  phase: number;
  reduced: boolean;
  touch: boolean;
  onMetrics: (m: Metric[]) => void;
}

/** Step 9: the Redis ranking of the contracts whose latest state is an incident or a failure. */
export function Incidents(p: IncidentsProps) {
  const area = useRef<HTMLDivElement>(null);
  const { w } = useSize(area);
  const side = w >= 720;
  const [withLot3, setWithLot3] = useState<boolean | null>(null);
  const [method, setMethod] = useState<Method>("subject");
  // Sequence 5 empties Redis, then rebuilds the ranking from the history.
  const [flushed, setFlushed] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    setWithLot3(null);
    setMethod("subject");
    setNote("");
    if (p.phase !== 4) {
      setFlushed(false);
      return;
    }
    if (p.reduced) {
      setFlushed(false);
      setNote("Redis a perdu le classement : reconstruit depuis MongoDB, à l’identique.");
      return;
    }
    setFlushed(true);
    setNote("Redis a perdu le classement.");
    const t = setTimeout(() => {
      setFlushed(false);
      setNote("Reconstruit depuis MongoDB : DEL puis ZADD, à l’identique.");
    }, 1400);
    return () => clearTimeout(t);
  }, [p.phase, p.reduced]);
  const lot3 = withLot3 ?? p.phase >= 2;
  const store = lot3 ? after : before;
  const built = p.phase >= 1 || withLot3 !== null || method !== "subject";
  const right = ranking(store, "subject");
  const shown = ranking(store, method);
  const correct = new Set(right.map((m) => m.member));
  const members = new Set(shown.map((m) => m.member));
  const missing = right.filter((m) => !members.has(m.member));
  const rows = contracts(store);

  const metrics = useMemo<Metric[]>(
    () => [
      { label: "Contrats suivis", short: "Suivis", value: rows.length, detail: "Au moins un événement conservé", id: "followed" },
      { label: "Incidents classés", short: "Classés", value: !built || flushed ? null : shown.length, detail: flushed ? "Clé perdue : à reconstruire" : "Sorted set reconstruisible", id: "incidents" },
      { label: "Documents MongoDB", short: "Documents", value: store.size, detail: "L’historique ne perd rien", id: "documents" },
      { label: "Montant retenu", short: "Montant", value: totals(baseDB).cents, detail: "Un incident ne le modifie pas", format: money, id: "money" },
    ],
    [rows.length, built, flushed, shown.length, store.size],
  );
  useReport(p.onMetrics, metrics);

  const table = (
    <Box className="table-scroll" tabIndex={0} role="region" aria-label="Dernier état de chaque contrat" flex="1" minH="0" minW="0">
      <table className="ce-table">
        <thead>
          <tr>
            <th>Contrat</th>
            <th>Dernier état (position écartée)</th>
            <th>Classé</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => {
            const l = latest(store, c, method !== "with-position");
            const ranked = members.has(String(c));
            const wrong = ranked && !correct.has(String(c));
            const lost = !ranked && correct.has(String(c));
            return (
              <tr key={c} className={ranked && built ? "on" : undefined}>
                <td className="mono">{c}</td>
                <td>
                  {l ? (
                    <>
                      <span className={"kind-dot k-" + l.event.event_type} aria-hidden="true" /> {kindLabels[l.event.event_type]} · {clock(l.event.observed_at)} · {l.event.device_id}
                    </>
                  ) : (
                    <Text as="span" color="app.muted">
                      Aucun : positions seulement
                    </Text>
                  )}
                </td>
                <td>{!built ? <span className="decision pending">À filtrer</span> : wrong ? <span className="decision rejected">À tort</span> : lost ? <span className="decision rejected">Manquant</span> : ranked ? <span className="decision accepted">Oui</span> : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Box>
  );

  const zset = (
    <Flex direction="column" gap="2" className="zset" w={side ? "17rem" : "full"} flexShrink={0} minH="0">
      <Text className="read-k">Sorted set · score = date de l’événement</Text>
      <code className="key-name">{RANKING_KEY}</code>
      <Box className={"zset-box" + (flushed ? " lost" : "")} aria-live="polite">
        {!built ? (
          <Text fontSize="sm" color="app.muted">
            Pas encore construit : le filtre vient après le dernier état.
          </Text>
        ) : flushed ? (
          <Text fontSize="sm">
            <Icon name="alert" size={14} /> Clé absente : Redis a perdu le classement.
          </Text>
        ) : shown.length === 0 ? (
          <Text fontSize="sm">Aucun contrat en incident.</Text>
        ) : (
          <ol className="zset-list">
            <AnimatePresence initial={false}>
              {shown.map((m, i) => (
                <motion.li key={m.member} layout={!p.reduced} initial={p.reduced ? false : { opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 14 }} transition={{ duration: 0.3, ease: EASE }} className={correct.has(m.member) ? undefined : "wrong"}>
                  <span className="rank">{i + 1}</span>
                  <b className="mono">« {m.member} »</b>
                  <span className="mono">{clock(m.doc.event.observed_at)}</span>
                  <small>{kindLabels[m.doc.event.event_type]}</small>
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        )}
        {built && !flushed && missing.length > 0 && (
          <Text fontSize="xs" className="form-error" mt="1">
            Manquant : {missing.map((m) => m.member).join(", ")}.
          </Text>
        )}
      </Box>
      {built && !flushed && shown.length > 1 && shown[0].score === shown[1].score && (
        <Text fontSize="xs" color="app.muted">
          Score égal : ordre textuel des identifiants, « {shown[0].member} » avant « {shown[1].member} ».
        </Text>
      )}
      <Flex gap="1.5" wrap="wrap">
        <Button size="xs" variant="outline" minH={p.touch ? "44px" : undefined} onClick={() => {
            setFlushed(true);
            setNote("Redis a perdu le classement. MongoDB garde l’historique.");
          }} disabled={flushed || !built}>
          Vider Redis
        </Button>
        <Button size="xs" colorPalette="brand" minH={p.touch ? "44px" : undefined} onClick={() => {
            setFlushed(false);
            setNote("Reconstruit depuis MongoDB : DEL puis ZADD, à l’identique.");
          }} disabled={!flushed}>
          <Icon name="reset" size={13} /> Reconstruire
        </Button>
      </Flex>
      {note && (
        <Text fontSize="xs" role="status" className="zset-note">
          {note}
        </Text>
      )}
      {built && !flushed && right[0] && (
        <Text fontSize="2xs" color="app.muted">
          Dernier état publié aussi : {stateKey(Number(right[0].member))} · TTL 60 s.
        </Text>
      )}
    </Flex>
  );

  return (
    <Flex ref={area} direction="column" gap="2" h="full" minH="0" className="incidents-stage">
      <Flex align="center" justify="space-between" gap="2" wrap="wrap">
        <NativeSelect.Root size="xs" w={w >= 520 ? "17rem" : "full"}>
          <NativeSelect.Field aria-label="Méthode de calcul" value={method} onChange={(e) => setMethod(e.currentTarget.value as Method)} minH={p.touch ? "44px" : undefined}>
            {METHODS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </NativeSelect.Field>
          <NativeSelect.Indicator />
        </NativeSelect.Root>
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
      {method !== "subject" && !lot3 && (
        <Text fontSize="xs" color="app.muted">
          Avec les lots 1 et 2, l’erreur ne se voit pas encore : ajoutez le lot 3.
        </Text>
      )}
      <Flex flex="1" minH="0" gap="3" direction={side ? "row" : "column"}>
        {table}
        {zset}
      </Flex>
    </Flex>
  );
}
