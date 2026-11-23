import { useEffect, useRef, useState } from "react";
import { animate, motion } from "motion/react";
import { Badge, Box, Button, Flex, NativeSelect, Tabs, Text } from "@chakra-ui/react";
import { observations, overall, reasons, sqlAmount, windows } from "./part2";
import { Icon } from "./icons";
import { EASE, useSize } from "./hooks";

const ROAD = "M20 120H80V45H155V100H220V35H290";
/** Stops of the fictitious GPS signal along the road (fractions of its length). */
const STOPS = [0, 0.42, 0.68, 1];

/** A fictitious GPS signal moving along a campus road (no sensor, no service). */
function Gps({ event, reduced }: { event: number; reduced: boolean }) {
  const road = useRef<SVGPathElement>(null);
  const dot = useRef<SVGGElement>(null);
  const at = useRef(0);
  useEffect(() => {
    const path = road.current;
    const g = dot.current;
    if (!path || !g) return;
    const len = path.getTotalLength();
    const to = event === 0 ? 0 : STOPS[1 + ((event - 1) % (STOPS.length - 1))];
    const place = (v: number) => {
      const pt = path.getPointAtLength(v * len);
      g.setAttribute("transform", `translate(${pt.x} ${pt.y})`);
    };
    if (reduced || event === 0) {
      place(to);
      at.current = to;
      return;
    }
    const from = to < at.current ? 0 : at.current;
    const c = animate(from, to, { duration: 1.1, ease: EASE, onUpdate: place, onComplete: () => (at.current = to) });
    return () => c.stop();
  }, [event, reduced]);
  return (
    <svg viewBox="0 0 310 150" role="img" aria-label="Trajet GPS fictif sur un schéma de campus" className="gps-board">
      <path d={ROAD} className="road" />
      <path ref={road} d={ROAD} className="road-line" />
      <g ref={dot} transform="translate(20 120)">
        {event > 0 && !reduced && <circle r="14" className="gps-ring" />}
        <circle r={event > 0 ? 9 : 6} className={event > 0 ? "gps-on" : "gps-off"} />
        {event > 0 && <circle r="3.2" className="gps-core" />}
      </g>
    </svg>
  );
}

const ev = overall(observations, "traiter_evenements");
const evWindows = windows(observations, "traiter_evenements")
  .map((x) => x.tries)
  .join(", ");
const ms = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(ev.mean ?? 0);

/** The proofs of section 9 of the subject: each one with its step in the experience. */
export const PROOFS = [
  { title: "Premier passage et rejeu", step: 7, initial: "MongoDB vide, contrats 1 à 20 acceptés.", input: "lot-000001, profil mixte, 10 lignes.", action: "Traiter le lot, puis le rejouer.", expected: "Premier passage : 6 validés, 6 insertions. Rejeu : 6 validés, 0 insertion. Mêmes clés finales.", limit: "Un seul consommateur de lots actif." },
  { title: "Copie et conflit d’événement", step: 7, initial: "Ligne 1 du lot insérée.", input: "Ligne 6, copie exacte ; ligne 7, même identité avec le type incident.", action: "Traiter le lot.", expected: "Original et copie : une seule insertion. Conflit tracé, première version conservée.", limit: "La comparaison porte sur le contenu normalisé." },
  { title: "Référence inconnue et date impossible", step: 7, initial: "Contrats acceptés : 1 à 20.", input: "Contrat 1000020 ; observed_at au 30 février.", action: "Traiter le lot.", expected: "Deux rejets avec motif ; les six événements valides restent conservés.", limit: "Aucun contrat n’est mis en quarantaine à cause d’un événement." },
  { title: "Deux événements de même date", step: 8, initial: "Contrat 1 : retrait sim-01 à 00:20.", input: "Retour sim-02 à 00:20, dans le lot 3.", action: "Lire le dernier événement.", expected: "Le retour sim-02 (device_id décroissant), à chaque lecture.", limit: "Départage par l’identité, jamais par l’ordre d’arrivée." },
  { title: "Arrivée tardive", step: 8, initial: "Contrat 3 : incident à 00:22. Contrat 4 : panne à 00:23.", input: "Retours de 00:15 (contrat 3) et de 00:23:30 (contrat 4), reçus dans le lot 3.", action: "Recalculer le dernier état.", expected: "Contrat 3 inchangé ; contrat 4 : le retour devient le dernier état.", limit: "Les deux retours restent dans l’historique." },
  { title: "Cache", step: 10, initial: "Clé du 3 novembre absente.", input: "Lectures à 0, 30 et 60 s, puis propre-2, puis Redis et PostgreSQL coupés.", action: "Lire, attendre, charger, couper.", expected: `MISS (${sqlAmount(false)}), HIT, MISS après expiration, DEL puis ${sqlAmount(true)}, repli signalé, erreur sans zéro.`, limit: "PostgreSQL reste la source du montant." },
  { title: "Incidents", step: 9, initial: "Classement : contrats 3 et 4.", input: "Lot 3.", action: "Reconstruire le classement.", expected: "« 12 » puis « 3 » ; le contrat 4 sort ; sa panne reste dans MongoDB.", limit: "Un classement reconstruisible, pas une file avec acquittement." },
  { title: "Panne après commit SQL", step: 11, initial: "propre-1 absent de la base.", input: "Arrêt du worker juste après le COMMIT.", action: "Laisser le retry s’exécuter.", expected: "Deuxième essai : DEJA_CHARGE, 0 ligne ajoutée, montants inchangés.", limit: "La signature du lot est écrite dans la même transaction que les données." },
  { title: "Panne Redis puis reprise", step: 11, initial: "Événements du lot conservés dans MongoDB.", input: "Redis indisponible pendant le run.", action: "Rétablir Redis, relancer les tâches en échec.", expected: "Échec visible, puis cache et classement reconstruits ; contrôle final conforme.", limit: "Aucune transaction globale entre les bases." },
  { title: "Surveillance", step: 11, initial: "lot-000001 et lot-000002 traités.", input: "Trois nouveaux lots publiés avec READY.", action: "Laisser les runs périodiques et leur scan.", expected: "Trois lots pris en charge sans relance manuelle ; les dossiers .pending ignorés.", limit: "Une seule campagne active, un seul consommateur." },
  { title: "Mesures temporelles", step: 12, initial: "Hypertable des tentatives vide.", input: "Trois runs : 09:00, 09:06 et 09:16.", action: "Calculer les fenêtres de cinq minutes.", expected: `traiter_evenements : ${evWindows} tentatives ; ${ev.errors} erreur sur ${ev.tries} ; ${ms} ms en moyenne pondérée.`, limit: "Une fenêtre vide reste visible, avec une moyenne NULL." },
] as const;

const SCALE = [
  {
    part: "Axes 1 et 2",
    when: "Remise le 21 novembre 2026",
    socle: [["Modèle, analyses, contrôles, chargement sans doublon", 10]],
    bonus: [
      ["Un index utile", 1],
      ["Une analyse plus loin", 1],
      ["Lire par morceaux", 1],
      ["Un signal IoT ou une API", 2],
    ],
  },
  {
    part: "Axes 3 et 4",
    when: "Remise et soutenance le 23 novembre 2026",
    socle: [
      ["Airflow et reprise", 3],
      ["Événements MongoDB", 2],
      ["Redis", 2],
      ["Tentatives et analyse temporelle", 2],
      ["Reproductibilité et explication", 1],
    ],
    bonus: [
      ["File avec acquittement", 1],
      ["Mesures et conservation", 2],
      ["Capteur local simulé", 1],
      ["Reprise approfondie", 1],
    ],
  },
] as const;

const BONUS2 = [
  ["1 pt", "File avec acquittement", "Mini-cas Redis Streams : pending, panne avant ACK, reprise idempotente. Distinguer ACK et suppression."],
  ["2 pts", "Mesures et conservation", "Agrégat durable, rétention, essai de compression sur un jeu séparé : résultats égaux, tailles mesurées."],
  ["1 pt", "Capteur local simulé", "Positions fictives identifiées, identité stable, unités, dates, rejet d’une coordonnée invalide."],
  ["1 pt", "Reprise approfondie", "Panne entre deux destinations, puis réconciliation prouvée, sans transaction globale supposée."],
] as const;

export interface ProofsProps {
  reduced: boolean;
  touch: boolean;
  onJump: (step: number) => void;
}

/** Step 13: the proofs to prepare, the scale of both parts, the bonuses and the oral defence. */
export function Proofs({ reduced, touch, onJump }: ProofsProps) {
  const area = useRef<HTMLDivElement>(null);
  const { w } = useSize(area);
  const roomy = w >= 640;
  const [tab, setTab] = useState("proofs");
  const [pick, setPick] = useState(0);
  const [gps, setGps] = useState<{ n: number; log: string[] }>({ n: 0, log: [] });
  const proof = PROOFS[pick];
  const card = (n: number) => ({ initial: reduced ? false : { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { delay: reduced ? 0 : 0.05 * n, duration: 0.3, ease: EASE } });

  function signal(valid: boolean) {
    const n = gps.n + 1;
    const latitude = valid ? Number((0.01 * n).toFixed(2)) : 91;
    const e = { device_id: "sim-gps-01", event_id: `gps-${String(n).padStart(4, "0")}`, contract_id: 3, event_type: "position", observed_at: `2026-11-01T00:${String(30 + n).padStart(2, "0")}:00Z`, payload: { latitude, longitude: 0.02 } };
    const why = reasons(e);
    setGps({ n: valid ? n : gps.n, log: [`${e.event_id} · lat ${latitude}° · ${why.length ? "rejeté : " + why[0] : "accepté, position fictive"}`, ...gps.log].slice(0, 3) });
  }

  const proofs = (
    <Flex gap="3" direction={roomy ? "row" : "column"} h="full" minH="0">
      {roomy ? (
        <ol className="proof-list" aria-label="Les onze preuves">
          {PROOFS.map((x, i) => (
            <li key={x.title}>
              <button type="button" className={i === pick ? "on" : undefined} aria-pressed={i === pick} onClick={() => setPick(i)}>
                <span className="n">{i + 1}</span> {x.title}
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <NativeSelect.Root size="sm">
          <NativeSelect.Field aria-label="Preuve" value={pick} onChange={(e) => setPick(Number(e.currentTarget.value))} minH={touch ? "44px" : undefined}>
            {PROOFS.map((x, i) => (
              <option key={x.title} value={i}>
                {i + 1}. {x.title}
              </option>
            ))}
          </NativeSelect.Field>
          <NativeSelect.Indicator />
        </NativeSelect.Root>
      )}
      <motion.div key={pick} className="proof-card" initial={reduced ? false : { opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, ease: EASE }}>
        <dl>
          <dt>État initial</dt>
          <dd>{proof.initial}</dd>
          <dt>Entrée</dt>
          <dd>{proof.input}</dd>
          <dt>Action</dt>
          <dd>{proof.action}</dd>
          <dt>Attendu, calculé avant</dt>
          <dd className="expected">{proof.expected}</dd>
          <dt>Observé</dt>
          <dd className="observed">À relever dans votre laboratoire. Jamais supposé.</dd>
          <dt>Limite</dt>
          <dd>{proof.limit}</dd>
        </dl>
        <Button size="xs" variant="outline" alignSelf="flex-start" minH={touch ? "44px" : undefined} onClick={() => onJump(proof.step)}>
          Revoir l’étape {proof.step} <Icon name="arrow" size={13} />
        </Button>
      </motion.div>
    </Flex>
  );

  const scale = (
    <Flex direction="column" gap="2">
      <div className={"scale-grid" + (roomy ? "" : " rows")}>
        {SCALE.map((s, k) => (
          <motion.div key={s.part} className="scale-card" {...card(k)}>
            <Flex justify="space-between" align="baseline" gap="2" wrap="wrap">
              <Text fontFamily="heading" fontWeight="semibold">
                {s.part}
              </Text>
              <Text fontSize="xs" color="app.muted">
                {s.when}
              </Text>
            </Flex>
            <div className="points-bar" role="img" aria-label={`Socle : ${s.socle.map(([l, n]) => `${l} ${n}`).join(", ")}`}>
              {s.socle.map(([l, n], i) => (
                <motion.span key={l} style={{ flexGrow: n }} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: reduced ? 0 : 0.15 + i * 0.08, duration: 0.4, ease: EASE }}>
                  {n}
                </motion.span>
              ))}
            </div>
            <ul className="scale-list">
              {s.socle.map(([l, n]) => (
                <li key={l}>
                  <span>{l}</span>
                  <b>{n}</b>
                </li>
              ))}
              <li className="bonus-line">
                <span>Bonus : {s.bonus.map(([l, n]) => `${l.toLowerCase()} (${n})`).join(", ")}</span>
                <b>+5</b>
              </li>
            </ul>
          </motion.div>
        ))}
      </div>
      <Text fontSize="xs" color="app.muted">
        Projet complet : 20 points de socle et 10 de bonus, soit 30/20 au maximum. Les points des missions de cours ne s’ajoutent pas. Chaque rubrique repose sur des preuves, pas sur le nom d’une technologie.
      </Text>
    </Flex>
  );

  const bonus = (
    <div className={"bonus2" + (roomy ? "" : " rows")}>
      <div className="bonus-grid two">
        {BONUS2.map(([pts, title, text], n) => (
          <motion.div key={title} className="bonus" {...card(n)}>
            <Badge variant="outline" colorPalette="brand">
              {pts}
            </Badge>
            <Text fontWeight="semibold" fontSize="sm">
              {title}
            </Text>
            <Text fontSize="xs" color="app.muted">
              {text}
            </Text>
          </motion.div>
        ))}
      </div>
      <motion.div className="iot" {...card(4)}>
        <Box flex="1" minW="11rem">
          <Badge variant="outline" colorPalette="saffron">
            Capteur local simulé
          </Badge>
          <Text fontSize="xs" color="app.muted" mt="1">
            event_type=position, même contrat d’événements. Aucune localisation réelle.
          </Text>
          <Flex gap="1.5" mt="2" wrap="wrap">
            <Button size="xs" colorPalette="brand" minH={touch ? "44px" : undefined} onClick={() => signal(true)}>
              <Icon name="pin" size={13} /> Simuler une position
            </Button>
            <Button size="xs" variant="outline" minH={touch ? "44px" : undefined} onClick={() => signal(false)}>
              Coordonnée invalide
            </Button>
          </Flex>
        </Box>
        <Box w={roomy ? "11rem" : "full"} flexShrink={0}>
          <Gps event={gps.n} reduced={reduced} />
          <code className="gps-log" role="status">
            {gps.log[0] ?? "Aucun signal reçu"}
          </code>
        </Box>
      </motion.div>
    </div>
  );

  const defence = (
    <Flex direction="column" gap="2">
      <motion.div className="defence" {...card(0)}>
        <Flex justify="space-between" align="baseline" gap="2" wrap="wrap">
          <Text fontFamily="heading" fontWeight="semibold">
            Lundi 23 novembre 2026 · 15 minutes
          </Text>
          <Text fontSize="xs" color="app.muted">
            Note commune au groupe
          </Text>
        </Flex>
        <div className="defence-bar" role="img" aria-label="8 minutes de démonstration, puis 7 minutes de questions">
          <motion.span className="demo" style={{ flexGrow: 8 }} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.5, ease: EASE }}>
            8 min · démonstration
          </motion.span>
          <motion.span className="qa" style={{ flexGrow: 7 }} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: reduced ? 0 : 0.2, duration: 0.5, ease: EASE }}>
            7 min · questions
          </motion.span>
        </div>
        <ol className="demo-steps">
          <li>Un premier passage</li>
          <li>Un rejeu sans duplication</li>
          <li>Une panne, puis sa reprise</li>
        </ol>
      </motion.div>
      <motion.div className="bonus" {...card(1)}>
        <Text fontWeight="semibold" fontSize="sm">
          Chacun parle
        </Text>
        <Text fontSize="xs" color="app.muted">
          Chaque membre présente une partie et répond seul à au moins une question sur une règle, un choix ou une reprise. Les points de reproductibilité exigent la participation de chacun.
        </Text>
      </motion.div>
      <motion.div className="bonus" {...card(2)}>
        <Text fontWeight="semibold" fontSize="sm">
          Le dossier local
        </Text>
        <Text fontSize="xs" color="app.muted">
          README, versions, schémas, fonctions Python, DAG, requêtes, tests, sources, rapports et preuves ; un rapport court ; journal_IA.md. Aucune interface web, aucun déploiement externe.
        </Text>
      </motion.div>
    </Flex>
  );

  return (
    <Box ref={area} className="proofs" h="full">
      <Tabs.Root value={tab} onValueChange={(e) => setTab(e.value)} variant="line" size="sm" colorPalette="brand" display="flex" flexDirection="column" h="full" minH="0">
        <Tabs.List flexShrink={0} overflowX="auto" overflowY="hidden">
          {(
            [
              ["proofs", "Preuves"],
              ["scale", "Barème"],
              ["bonus", "Bonus"],
              ["defence", "Soutenance"],
            ] as const
          ).map(([v, label]) => (
            <Tabs.Trigger key={v} value={v} minH={touch ? "44px" : undefined} whiteSpace="nowrap" flexShrink={0}>
              {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="proofs" className="future-panel">
          {proofs}
        </Tabs.Content>
        <Tabs.Content value="scale" className="future-panel">
          {scale}
        </Tabs.Content>
        <Tabs.Content value="bonus" className="future-panel">
          {bonus}
        </Tabs.Content>
        <Tabs.Content value="defence" className="future-panel">
          {defence}
        </Tabs.Content>
      </Tabs.Root>
    </Box>
  );
}
