import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { animate, motion } from "motion/react";
import { Box, Button, Code, Flex, NativeSelect, Text } from "@chakra-ui/react";
import { DAG_ID, RETRIES, RETRY_DELAY, SCAN, TASKS, dagScenarios, runEnd, runs, stateAt, stateLabels, type Attempt, type DagScenario, type TaskId, type TaskState } from "./part2";
import type { Metric } from "./content";
import { Icon } from "./icons";
import { Choice, useReport } from "./ui";
import { EASE, useSize } from "./hooks";

/** The scenario of each sequence of the step. */
const PHASES: DagScenario[] = ["premier", "premier", "premier", "reseau", "empreinte", "commit", "redis", "scan"];
/** The task each sequence points at. */
const FOCUS: TaskId[] = ["attendre_source", "traiter_evenements", "controler_integrite", "traiter_evenements", "controler_integrite", "traiter_locations", "actualiser_cache", "attendre_source"];
/** Grid of the graph: column, then row (0 top, 0.5 middle, 1 bottom). */
const PLACE: Record<TaskId, [number, number]> = {
  attendre_source: [0, 0.5],
  controler_integrite: [1, 0.5],
  traiter_locations: [2, 0.5],
  traiter_evenements: [3, 0],
  actualiser_cache: [3, 1],
  reconstruire_incidents: [4, 0],
  verifier: [5, 0.5],
};
const TONE: Record<TaskState, string> = { none: "", running: "run", success: "ok", up_for_retry: "retry", failed: "bad", upstream_failed: "up" };
/** Narrow stages show one panel at a time: the graph, the run log or the task in focus (XCom, scan). */
type Panel = "graph" | "journal" | "task";
const PANELS = [
  ["graph", "Graphe"],
  ["journal", "Journal"],
  ["task", "Tâche"],
] as const;
const PHASE_PANEL: Panel[] = ["graph", "graph", "task", "graph", "graph", "graph", "graph", "task"];
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const ANIM_S = 2.8;
const retryText = (n: number) => (n === 0 ? "Aucun nouvel essai" : n === 1 ? "1 nouvel essai" : `${n} nouveaux essais`);

export interface OrchestrationProps {
  phase: number;
  reduced: boolean;
  touch: boolean;
  onMetrics: (m: Metric[]) => void;
}

/** Step 11: the DAG campus_evenements, its dependencies, its retries by category and its resumptions. */
export function Orchestration(p: OrchestrationProps) {
  const area = useRef<HTMLDivElement>(null);
  const graph = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(area);
  const gsize = useSize(graph);
  const drawn = w >= 640;
  const [panel, setPanel] = useState<Panel | null>(null);
  const [pick, setPick] = useState<DagScenario | null>(null);
  const [task, setTask] = useState<TaskId | null>(null);
  const [cleared, setCleared] = useState(false);
  const [replay, setReplay] = useState(0);
  const [t, setT] = useState(0);
  useEffect(() => {
    setPick(null);
    setTask(null);
    setCleared(false);
    setPanel(null);
  }, [p.phase]);
  const shown = panel ?? PHASE_PANEL[Math.min(p.phase, PHASE_PANEL.length - 1)];
  const id = pick ?? PHASES[Math.min(p.phase, PHASES.length - 1)];
  const run = runs[id];
  const attempts: Attempt[] = useMemo(() => (cleared && run.action ? [...run.attempts, ...run.action.attempts] : run.attempts), [run, cleared]);
  const end = runEnd(attempts);
  const from = cleared && run.action ? Math.min(...run.action.attempts.map((a) => a.start)) - 1 : 0;
  // The run plays once, compressed (the retry delays too); reduced motion shows its end at once.
  useEffect(() => {
    if (p.reduced) {
      setT(end);
      return;
    }
    setT(from);
    const c = animate(from, end, { duration: ANIM_S, ease: "linear", onUpdate: setT });
    return () => c.stop();
  }, [id, cleared, replay, end, from, p.reduced]);
  const focus = task ?? FOCUS[Math.min(p.phase, FOCUS.length - 1)];
  const states = Object.fromEntries(TASKS.map((x) => [x.id, stateAt(attempts, x.id, t)])) as Record<TaskId, TaskState>;
  const started = attempts.filter((a) => a.start <= t).sort((a, b) => a.start - b.start || a.task.localeCompare(b.task));
  const failedNow = Object.values(states).some((s) => s === "failed");
  const done = t >= end - 0.01;

  const metrics = useMemo<Metric[]>(
    () => [
      { label: "Tâches réussies", short: "Réussies", value: Object.values(states).filter((s) => s === "success").length, detail: `Sur ${TASKS.length} tâches du DAG`, id: "tasks", live: true },
      { label: "Tentatives", short: "Tentatives", value: started.length, detail: retryText(started.filter((a) => a.try > 1).length), id: "tries", live: true },
      { label: "Échecs visibles", short: "Échecs", value: Object.values(states).filter((s) => s === "failed" || s === "upstream_failed").length, detail: failedNow ? "Action ou rétablissement requis" : "Aucune tâche bloquée", id: "failed", live: true },
      { label: "Temps simulé", short: "Temps", value: Math.floor(t), detail: `Retry après ${RETRY_DELAY} s, ${RETRIES} au plus`, format: mmss, id: "clock", live: true },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(states), started.length, failedNow, Math.floor(t)],
  );
  useReport(p.onMetrics, metrics);

  // Graph geometry, in pixels of the measured box.
  const gw = gsize.w;
  const gh = h > 0 && h < 420 ? 124 : 148;
  const colW = gw / 6;
  const nodeW = Math.min(colW - 12, 150);
  const nodeH = 56;
  const box = (k: TaskId) => {
    const [c, r] = PLACE[k];
    return { x: c * colW + (colW - nodeW) / 2, y: 4 + r * (gh - nodeH - 8), w: nodeW, h: nodeH };
  };
  const edges = TASKS.flatMap((x) => (x.deps as readonly TaskId[]).map((d) => [d, x.id] as const));

  const node = (k: TaskId, style?: CSSProperties) => {
    const def = TASKS.find((x) => x.id === k)!;
    const s = states[k];
    const tries = started.filter((a) => a.task === k).length;
    return (
      <motion.button
        key={k}
        type="button"
        className={"dag-node " + TONE[s] + (k === focus ? " focus" : "")}
        style={style}
        onClick={() => setTask(k)}
        aria-pressed={k === focus}
        aria-label={`${def.label} : ${stateLabels[s]}${tries > 1 ? `, essai ${tries}` : ""}`}
        animate={s === "running" && !p.reduced ? { scale: [1, 1.03, 1] } : { scale: 1 }}
        transition={s === "running" ? { duration: 0.8, repeat: Infinity } : { duration: 0.2 }}
      >
        <b>{def.label}</b>
        <small>
          {stateLabels[s]}
          {tries > 1 ? ` · essai ${tries}` : ""}
        </small>
      </motion.button>
    );
  };

  const focusDef = TASKS.find((x) => x.id === focus)!;
  const focusTries = started.filter((a) => a.task === focus);
  const side = (
    <Flex direction="column" gap="2" flex="1" minW="0" minH="0" overflowY="auto" tabIndex={0} role="region" aria-label="Tâche sélectionnée">
      <Box className={"read-card" + (p.phase === 2 ? " focus" : "")} flexShrink={0}>
        <Text className="read-k">{focusDef.label} · attend : {focusDef.needs.toLowerCase()}</Text>
        <Text fontSize="xs" color="app.muted" mt="0.5">
          XCom (petite référence) :
        </Text>
        <Code display="block" whiteSpace="pre-wrap" fontSize="2xs" p="1.5" mt="0.5">
          {states[focus] === "success" ? run.xcom[focus] ?? "—" : "Aucune valeur tant que la tâche n’a pas réussi."}
        </Code>
        {focusTries.at(-1) && (
          <Text fontSize="xs" mt="1" role="status">
            Essai {focusTries.at(-1)!.try} : {focusTries.at(-1)!.note}
          </Text>
        )}
      </Box>
      {id === "scan" && (
        <Box className="read-card focus" flexShrink={0}>
          <Text className="read-k">Scan du dossier de campagne</Text>
          <ul className="scan-list">
            {SCAN.map((f) => (
              <li key={f.name}>
                <code>{f.name}</code>
                <span className={"decision " + (!f.ready ? "duplicate" : f.journal ? "accepted" : "pending")}>{!f.ready ? "Ignoré" : f.journal ? "Déjà traité" : "À traiter"}</span>
              </li>
            ))}
          </ul>
        </Box>
      )}
    </Flex>
  );
  const journal = (
    <Box className="table-scroll" tabIndex={0} role="region" aria-label="Journal du run" flex="1.3" minW="0" minH="0">
      <table className="ce-table">
        <thead>
          <tr>
            <th>t</th>
            <th>task_id</th>
            <th>try</th>
            <th>Résultat</th>
          </tr>
        </thead>
        <tbody>
          {started.map((a) => {
            const live = t < a.start + a.ms / 1000;
            return (
              <tr key={a.task + a.try} className={a.task === focus ? "on" : undefined}>
                <td className="mono">{mmss(a.start)}</td>
                <td className="mono">{a.task}</td>
                <td>{a.try}</td>
                <td>{live ? <span className="decision pending">En cours</span> : <span className={"decision " + (a.ok ? "accepted" : "rejected")}>{a.ok ? "success" : "failed"}</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Box>
  );

  return (
    <Flex ref={area} direction="column" gap="2" h="full" minH="0" className="dag-stage">
      <Flex align="center" gap="2" wrap="wrap">
        <NativeSelect.Root size="xs" w={w >= 520 ? "15rem" : "auto"} flex={w >= 520 ? undefined : "1"} minW="0">
          <NativeSelect.Field aria-label="Scénario du run" value={id} onChange={(e) => setPick(e.currentTarget.value as DagScenario)} minH={p.touch ? "44px" : undefined}>
            {dagScenarios.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label} · {r.hint}
              </option>
            ))}
          </NativeSelect.Field>
          <NativeSelect.Indicator />
        </NativeSelect.Root>
        <Button size="xs" variant="outline" minH={p.touch ? "44px" : undefined} minW={p.touch ? "44px" : undefined} aria-label={w >= 520 ? undefined : "Relancer le run"} onClick={() => {
            if (cleared) setCleared(false);
            else setReplay((n) => n + 1);
          }}>
          <Icon name="play" size={12} />
          {w >= 520 && " Relancer le run"}
        </Button>
        {run.action && !cleared && done && failedNow && (
          <Button size="xs" colorPalette="brand" minH={p.touch ? "44px" : undefined} onClick={() => setCleared(true)}>
            <Icon name="reset" size={12} /> {w >= 640 ? run.action.label : "Rétablir Redis"}
          </Button>
        )}
        {w >= 520 && (
          <Text fontSize="xs" color="app.muted" ms="auto" className="mono" role="timer" aria-label="Temps simulé du run">
            {DAG_ID} · {run.lot} · {mmss(t)}
          </Text>
        )}
      </Flex>
      {drawn ? (
        <Box ref={graph} className="dag-graph" h={`${gh}px`} flexShrink={0} position="relative">
          {gw > 0 && (
            <>
              <svg width={gw} height={gh} className="dag-edges" aria-hidden="true">
                {edges.map(([a, b]) => {
                  const s = box(a);
                  const d = box(b);
                  const x1 = s.x + s.w;
                  const y1 = s.y + s.h / 2;
                  const x2 = d.x;
                  const y2 = d.y + d.h / 2;
                  const mid = (x1 + x2) / 2;
                  return <path key={a + b} d={`M${x1} ${y1}C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`} className={"edge " + (states[a] === "success" ? "on" : states[a] === "failed" || states[a] === "upstream_failed" ? "off" : "")} />;
                })}
              </svg>
              {TASKS.map((x) => {
                const b = box(x.id);
                return node(x.id, { position: "absolute", left: b.x, top: b.y, width: b.w, height: b.h });
              })}
            </>
          )}
        </Box>
      ) : (
        <Choice label="Panneau affiché" touch={p.touch} value={shown} onChange={(x) => setPanel(x)} items={PANELS} />
      )}
      {drawn ? (
        <Flex flex="1" minH="0" gap="3">
          {journal}
          {side}
        </Flex>
      ) : shown === "graph" ? (
        <Box ref={graph} className="dag-list" flex="1" minH="0" overflowY="auto" alignContent="start">
          {TASKS.map((x) => node(x.id))}
        </Box>
      ) : shown === "journal" ? (
        journal
      ) : (
        side
      )}
      {done && (
        <motion.p className="flow-done dag-done" role="status" initial={p.reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }}>
          <Icon name={failedNow ? "alert" : "check"} size={14} />{" "}
          {failedNow
            ? id === "empreinte"
              ? "Échec sans retry : corriger la source, puis relancer explicitement."
              : "Échec visible : MongoDB garde les événements. Rétablissez Redis, puis relancez."
            : id === "commit"
              ? "Reprise : DEJA_CHARGE, aucune ligne doublée."
              : id === "rejeu"
                ? "Rejeu : tout est vert, et rien n’est ajouté. Comparez les compteurs."
                : "Toutes les productions promises sont vérifiées."}
        </motion.p>
      )}
    </Flex>
  );
}
