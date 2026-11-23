import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Box, Button, Flex, NativeSelect, Text } from "@chakra-ui/react";
import { DAG_ID, OBS_FROM, TASKS, WINDOW, fmtMs, fmtRate, hhmm, observations, overall, positions, runIds, storeAfter, utc, wall, windows, type TaskId } from "./part2";
import type { Metric } from "./content";
import { Icon } from "./icons";
import { Choice, useReport } from "./ui";
import { EASE, useSize } from "./hooks";

type View = "windows" | "journal" | "positions";
const VIEWS = [
  ["windows", "Fenêtres"],
  ["journal", "Observations"],
  ["positions", "Positions"],
] as const;
/** Sequence 1 reads the observations; 2 to 5 the windows (5 also the wall time). */
const PHASE_VIEW: View[] = ["journal", "windows", "windows", "windows", "windows"];
/** The window each sequence points at (index from 09:00), or none. */
const PHASE_WINDOW = [-1, -1, 1, 2, -1];
const measures = positions(storeAfter(3));
const runLabel = (r: string) => r.replace("scheduled__2026-11-08T", "").replace(":00+00:00", "");

export interface AttemptsProps {
  phase: number;
  reduced: boolean;
  touch: boolean;
  onMetrics: (m: Metric[]) => void;
}

/** Step 12: each attempt is a dated observation; five-minute windows per task, then the limits of a sum. */
export function Attempts(p: AttemptsProps) {
  const area = useRef<HTMLDivElement>(null);
  const { w } = useSize(area);
  const side = w >= 740;
  const [view, setView] = useState<View | null>(null);
  const [task, setTask] = useState<TaskId | "all">("traiter_evenements");
  const [run, setRun] = useState(runIds[2]);
  const [emitted, setEmitted] = useState(0);
  useEffect(() => {
    setView(null);
    setEmitted(0);
  }, [p.phase]);
  const v = view ?? PHASE_VIEW[Math.min(p.phase, PHASE_VIEW.length - 1)];
  const which = task === "all" ? null : task;
  const ws = useMemo(() => windows(observations, which), [which]);
  const all = useMemo(() => overall(observations, which), [which]);
  const mark = view ? -1 : PHASE_WINDOW[Math.min(p.phase, PHASE_WINDOW.length - 1)];
  const max = Math.max(1, ...ws.map((x) => x.tries));
  const time = wall(run);

  const metrics = useMemo<Metric[]>(
    () => [
      { label: "Observations", short: "Observations", value: observations.length, detail: "Hypertable des tentatives", id: "observations" },
      { label: "Tentatives", short: "Tentatives", value: all.tries, detail: which ?? "Toutes les tâches", id: "tries" },
      { label: "Taux d’erreur", short: "Erreurs", value: all.rate === null ? null : Math.round(all.rate * 100), detail: `${all.errors} erreur${all.errors > 1 ? "s" : ""} sur ${all.tries}`, format: (n) => `${n} %`, id: "rate" },
      { label: "Durée moyenne", short: "Moyenne", value: all.mean === null ? null : Math.round(all.mean), detail: "Pondérée par les tentatives", format: (n) => fmtMs(n), id: "mean" },
    ],
    [all, which],
  );
  useReport(p.onMetrics, metrics);

  const taskSelect = (
    <NativeSelect.Root size="xs" w={w >= 520 ? "14rem" : "full"}>
      <NativeSelect.Field aria-label="Tâche observée" value={task} onChange={(e) => setTask(e.currentTarget.value as TaskId | "all")} minH={p.touch ? "44px" : undefined}>
        <option value="all">Toutes les tâches</option>
        {TASKS.map((t) => (
          <option key={t.id} value={t.id}>
            {t.id}
          </option>
        ))}
      </NativeSelect.Field>
      <NativeSelect.Indicator />
    </NativeSelect.Root>
  );

  const chart = (
    <div className="win-chart" role="img" aria-label={`Tentatives par fenêtre de cinq minutes : ${ws.map((x) => `${hhmm(x.from)} ${x.tries}`).join(", ")}`}>
      {ws.map((x, i) => (
        <div key={x.from} className={"win" + (i === mark ? " focus" : "") + (x.tries === 0 ? " empty" : "")}>
          <span className="win-n">n = {x.tries}</span>
          <div className="win-bar">
            <motion.span className="ok-part" initial={p.reduced ? false : { height: 0 }} animate={{ height: `${((x.tries - x.errors) / max) * 100}%` }} transition={{ duration: 0.5, delay: p.reduced ? 0 : i * 0.08, ease: EASE }} />
            <motion.span className="bad-part" initial={p.reduced ? false : { height: 0 }} animate={{ height: `${(x.errors / max) * 100}%` }} transition={{ duration: 0.5, delay: p.reduced ? 0 : i * 0.08 + 0.2, ease: EASE }} />
          </div>
          <span className="win-t mono">{hhmm(x.from)}</span>
        </div>
      ))}
    </div>
  );
  const table = (
    <Box className="table-scroll" tabIndex={0} role="region" aria-label="Fenêtres de cinq minutes" minH="0" flexShrink={1}>
      <table className="ce-table">
        <thead>
          <tr>
            <th>Fenêtre [début, fin)</th>
            <th>Tentatives</th>
            <th>Erreurs</th>
            <th>Taux</th>
            <th>Moyenne</th>
          </tr>
        </thead>
        <tbody>
          {ws.map((x, i) => (
            <tr key={x.from} className={i === mark ? "on" : undefined}>
              <td className="mono">
                {hhmm(x.from)}–{hhmm(x.from + WINDOW)}
              </td>
              <td>{x.tries}</td>
              <td>{x.errors}</td>
              <td className={x.rate === null ? "null" : undefined}>{fmtRate(x.rate)}</td>
              <td className={x.mean === null ? "null" : undefined}>{fmtMs(x.mean)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Box>
  );
  const cards = (
    <Flex direction={side ? "column" : w >= 480 ? "row" : "column"} gap="2" w={side ? "17rem" : "full"} flexShrink={0}>
      <Box className={"read-card" + (p.phase === 4 ? " focus" : "")} flex="1">
        <Text className="read-k">Sur la matinée · {which ?? "toutes les tâches"}</Text>
        <Text fontSize="sm">
          {all.tries} tentatives, {all.errors} erreur{all.errors > 1 ? "s" : ""}, soit {fmtRate(all.rate)}.
        </Text>
        <Text fontSize="sm">
          Moyenne pondérée : <b>{fmtMs(all.mean)}</b>
        </Text>
        <Text fontSize="xs" color="app.muted">
          La moyenne des moyennes de fenêtre ({fmtMs(all.meanOfMeans)}) donnerait le même poids à 1 et à 2 tentatives.
        </Text>
      </Box>
      <Box className={"read-card" + (p.phase === 4 ? " focus" : "")} flex="1">
        <Flex align="center" justify="space-between" gap="2">
          <Text className="read-k">Un run · durée murale</Text>
          <NativeSelect.Root size="xs" w="6.5rem">
            <NativeSelect.Field aria-label="Run" value={run} onChange={(e) => setRun(e.currentTarget.value)} minH={p.touch ? "44px" : undefined}>
              {runIds.map((r) => (
                <option key={r} value={r}>
                  {runLabel(r)}
                </option>
              ))}
            </NativeSelect.Field>
            <NativeSelect.Indicator />
          </NativeSelect.Root>
        </Flex>
        <Text fontSize="sm">
          Durée murale <b>{fmtMs(time.wall)}</b> · somme des {time.tries} tentatives <b>{fmtMs(time.sum)}</b>
        </Text>
        <Text fontSize="xs" color="app.muted">
          {time.wall > time.sum ? "Attente, latence et retries : la somme sous-estime le run." : "Des tâches parallèles se chevauchent : la somme dépasse le run."}
        </Text>
      </Box>
    </Flex>
  );

  const journal = (
    <Flex direction="column" gap="2" flex="1" minH="0">
      <Box className="table-scroll" tabIndex={0} role="region" aria-label="Observations des tentatives" flex="1" minH="0">
        <table className="ce-table">
          <thead>
            <tr>
              <th>Instant UTC</th>
              {w >= 600 && <th>run_id</th>}
              <th>task_id</th>
              <th>try</th>
              <th>Statut</th>
              <th>Durée</th>
            </tr>
          </thead>
          <tbody>
            {observations
              .filter((o) => !which || o.task === which)
              .map((o) => (
                <tr key={o.run + o.task + o.try} className={o.try > 1 ? "on" : undefined}>
                  <td className="mono">{utc(o.at).slice(11, 19)}</td>
                  {w >= 600 && <td className="mono">{runLabel(o.run)}</td>}
                  <td className="mono">{o.task}</td>
                  <td>{o.try}</td>
                  <td>
                    <span className={"decision " + (o.status === "success" ? "accepted" : "rejected")}>{o.status}</span>
                  </td>
                  <td className="mono">{fmtMs(o.ms)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </Box>
      <Flex align="center" gap="2" wrap="wrap">
        <Button size="xs" variant="outline" minH={p.touch ? "44px" : undefined} onClick={() => setEmitted((n) => n + 1)}>
          <Icon name="reset" size={12} /> Réémettre la dernière observation
        </Button>
        <Text fontSize="xs" color="app.muted" role="status">
          {emitted
            ? `Réémise ${emitted} fois : même clé (instant, dag_id, run_id, task_id, try_number), ${observations.length} lignes, aucune ajoutée.`
            : `Dag ${DAG_ID}. Un retry reçoit un nouveau try_number : une nouvelle ligne.`}
        </Text>
      </Flex>
    </Flex>
  );

  const positionsView = (
    <Flex direction="column" gap="2" flex="1" minH="0">
      <Box className="table-scroll" tabIndex={0} role="region" aria-label="Mesures de position" minH="0">
        <table className="ce-table">
          <thead>
            <tr>
              <th>Instant UTC</th>
              <th>Capteur</th>
              <th>Contrat</th>
              <th>Latitude (°)</th>
              <th>Longitude (°)</th>
            </tr>
          </thead>
          <tbody>
            {measures.map((m) => (
              <tr key={m.id}>
                <td className="mono">{m.at.slice(11, 19)}</td>
                <td className="mono">{m.device}</td>
                <td>{m.contract}</td>
                <td className="mono">{m.lat}</td>
                <td className="mono">{m.lon}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Box>
      <Text fontSize="xs" color="app.muted">
        Positions fictives, en degrés décimaux, le 1er novembre. Identité (device_id, event_id), capteur, instant, unité. Par fenêtre de 10 minutes : 00:00 → 0, 00:10 → {measures.filter((m) => m.at < "2026-11-01T00:20").length}, 00:20 → {measures.filter((m) => m.at >= "2026-11-01T00:20").length}.
      </Text>
    </Flex>
  );

  return (
    <Flex ref={area} direction="column" gap="2" h="full" minH="0" className="attempts-stage">
      <Flex align="center" gap="2" wrap="wrap" justify="space-between">
        <Choice label="Vue" touch={p.touch} value={v} onChange={(x) => setView(x)} items={VIEWS} />
        {v !== "positions" && taskSelect}
      </Flex>
      {v === "journal" ? (
        journal
      ) : v === "positions" ? (
        positionsView
      ) : (
        <Flex flex="1" minH="0" gap="3" direction={side ? "row" : "column"}>
          <Flex direction="column" gap="2" flex="1" minW="0" minH="0">
            {chart}
            {table}
            <Text fontSize="2xs" color="app.muted">
              Fenêtres fixes depuis {utc(OBS_FROM).slice(11, 16)} UTC, le 8 novembre. Une fenêtre vide : effectif 0, taux et moyenne NULL (generate_series puis LEFT JOIN).
            </Text>
          </Flex>
          {cards}
        </Flex>
      )}
    </Flex>
  );
}
