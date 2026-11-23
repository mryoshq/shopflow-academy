import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Box, Button, Flex, Text } from "@chakra-ui/react";
import { CACHE_KEY, TTL, cacheAt, cacheLoad, cachePg, cachePublish, cacheRead, cacheRedis, cacheStart, cacheWait, loadedContracts, sqlCents, ttlLeft, type Cache as CacheState } from "./part2";
import { money } from "./model";
import type { Metric } from "./content";
import { Icon } from "./icons";
import { useReport } from "./ui";
import { EASE, useSize } from "./hooks";

const FROM: Record<string, [string, string]> = { redis: ["HIT · Redis", "ok"], postgres: ["PostgreSQL", "miss"], none: ["Erreur", "bad"] };

export interface CacheProps {
  phase: number;
  reduced: boolean;
  touch: boolean;
  onMetrics: (m: Metric[]) => void;
}

/** Step 10: the daily amount of 3 November cached in Redis for 60 seconds; PostgreSQL stays the source. */
export function Cache(p: CacheProps) {
  const area = useRef<HTMLDivElement>(null);
  const { w } = useSize(area);
  const side = w >= 720;
  // Narrow stages (a phone, or a teacher page beside its rail): short labels keep the controls on two rows.
  const short = w > 0 && w < 460;
  const [own, setOwn] = useState<CacheState | null>(null);
  useEffect(() => setOwn(null), [p.phase]);
  const c = own ?? cacheAt(p.phase);
  const act = (f: (x: CacheState) => CacheState) => setOwn(f(c));
  const left = ttlLeft(c);
  const fallback = c.answer?.from === "postgres" && !c.redis;
  const hits = c.log.filter((l) => l.cmd === "GET" && l.tone === "ok").length;
  const btn = { size: "xs" as const, variant: "outline" as const, minH: p.touch ? "44px" : undefined };

  const metrics = useMemo<Metric[]>(
    () => [
      { label: "Contrats en base", short: "Contrats", value: loadedContracts(c.loaded), detail: c.loaded ? "Après propre-2 : la date a changé" : "PostgreSQL, la source du montant", id: "contracts" },
      { label: "Lectures HIT", short: "HIT", value: hits, detail: "Servies par Redis, sans SQL", id: "hits" },
      { label: "TTL restant", short: "TTL", value: c.redis ? left : null, detail: c.redis ? (c.value !== null && left > 0 ? "La clé est servie" : "Clé absente ou expirée") : "Redis indisponible", format: (n) => `${n} s`, id: "ttl" },
      { label: "Montant, 3 novembre", short: "3 novembre", value: c.pg ? sqlCents(c.loaded) : null, detail: c.pg ? "Lu dans PostgreSQL" : "PostgreSQL indisponible", format: money, id: "money" },
    ],
    [c.loaded, c.pg, c.redis, c.value, left, hits],
  );
  useReport(p.onMetrics, metrics);

  const keyCard = (
    <Box className={"key-card" + (c.stale ? " stale" : "")}>
      <Flex justify="space-between" align="baseline" gap="2">
        <code className="key-name">{CACHE_KEY}</code>
        <Text fontSize="xs" color="app.muted" whiteSpace="nowrap" className="mono">
          t = {c.t} s
        </Text>
      </Flex>
      <Flex align="baseline" gap="2" mt="1">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.strong key={c.redis ? (c.value ?? "absente") : "down"} className={"key-value" + (c.value !== null && left > 0 && c.redis ? "" : " off")} initial={p.reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25, ease: EASE }}>
            {!c.redis ? "Redis indisponible" : c.value !== null && left > 0 ? `"${c.value}"` : "clé absente"}
          </motion.strong>
        </AnimatePresence>
        {c.stale && <span className="decision rejected">périmée</span>}
      </Flex>
      <div className="ttl-bar" role="img" aria-label={`TTL restant : ${left} secondes sur ${TTL}`}>
        <motion.span animate={{ width: `${(left / TTL) * 100}%` }} transition={{ duration: p.reduced ? 0 : 0.6, ease: EASE }} />
      </div>
      <Text fontSize="2xs" color="app.muted" mt="1">
        TTL {left} s / {TTL} s · décimal exact, sans flottant
      </Text>
    </Box>
  );
  const systems = (
    <Flex gap="1.5" wrap="wrap" className="systems" role="group" aria-label="Services">
      <button type="button" className={"sys" + (c.redis ? " up" : " down")} aria-pressed={c.redis} onClick={() => act((x) => cacheRedis(x, !x.redis))}>
        <span className="sys-dot" /> Redis {short ? (c.redis ? "actif" : "coupé") : c.redis ? "disponible" : "indisponible"}
      </button>
      <button type="button" className={"sys" + (c.pg ? " up" : " down")} aria-pressed={c.pg} onClick={() => act((x) => cachePg(x, !x.pg))}>
        <span className="sys-dot" /> PostgreSQL {short ? (c.pg ? "actif" : "coupé") : c.pg ? "disponible" : "indisponible"}
      </button>
    </Flex>
  );
  const answer = (
    <Box className={"answer-card" + (c.answer ? " " + FROM[c.answer.from][1] : "")} role="status">
      <Text className="read-k">Réponse de la lecture</Text>
      {c.answer ? (
        <>
          <Flex align="baseline" gap="2" wrap="wrap">
            <Text fontFamily="heading" fontWeight="semibold" fontSize="lg">
              {c.answer.value ?? "Aucune valeur"}
            </Text>
            <span className={"from-tag " + FROM[c.answer.from][1]}>{fallback ? "Repli PostgreSQL · signalé" : c.answer.from === "postgres" ? "MISS · PostgreSQL" : FROM[c.answer.from][0]}</span>
          </Flex>
          <Text fontSize="xs" color="app.muted">
            {c.answer.text}
          </Text>
        </>
      ) : (
        <Text fontSize="sm" color="app.muted">
          Aucune lecture depuis la dernière action.
        </Text>
      )}
    </Box>
  );
  const log = (
    <Box className="table-scroll cache-log" tabIndex={0} role="log" aria-label="Journal des commandes" flex="1" minH="0" minW="0">
      {c.log.length === 0 ? (
        <Text fontSize="sm" color="app.muted" p="3">
          Aucune commande. Lisez le montant.
        </Text>
      ) : (
        <ol>
          <AnimatePresence initial={false}>
            {c.log.map((l, i) => (
              <motion.li key={i} className={"tone-" + l.tone + (i >= c.log.length - 3 ? " recent" : "")} initial={p.reduced ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, ease: EASE }}>
                <span className="mono t">{l.t} s</span>
                <span className="cmd">{l.cmd}</span>
                <span>{l.text}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      )}
    </Box>
  );
  const controls = (
    <Flex gap="1.5" wrap="wrap" align="center">
      <Button size="xs" colorPalette="brand" minH={btn.minH} onClick={() => act(cacheRead)} aria-label="Lire le montant">
        <Icon name="search" size={13} /> {short ? "Lire" : "Lire le montant"}
      </Button>
      <Button {...btn} onClick={() => act((x) => cacheWait(x, 30))}>
        <Icon name="clock" size={13} /> +30 s
      </Button>
      <Button {...btn} onClick={() => act(cacheLoad)} aria-label="Charger propre-2">
        <Icon name="database" size={13} /> {short ? "propre-2" : "Charger propre-2"}
      </Button>
      <Button {...btn} onClick={() => act(cachePublish)} aria-label="Publier le cache">
        <Icon name="bolt" size={13} /> {short ? "Publier" : "Publier le cache"}
      </Button>
      <Button {...btn} variant="ghost" onClick={() => setOwn(cacheStart())} aria-label="Recommencer le cache">
        <Icon name="reset" size={13} />
        {w >= 560 && " Recommencer"}
      </Button>
    </Flex>
  );

  return (
    <Flex ref={area} direction="column" gap={short ? "1.5" : "2"} h="full" minH="0" className="cache-stage">
      {controls}
      <Flex flex="1" minH="0" gap={short ? "1.5" : "3"} direction={side ? "row" : "column"}>
        <Flex direction="column" gap={short ? "1.5" : "2"} w={side ? "min(24rem, 48%)" : "full"} flexShrink={0}>
          {keyCard}
          {systems}
          {answer}
        </Flex>
        {log}
      </Flex>
    </Flex>
  );
}
