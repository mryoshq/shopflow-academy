import { frames, scenarios, snapshot, type Frame, type Scenario } from "./model";
import { sqlAmount } from "./part2";

/** Static files of the experience (CSV of the batches, provenance, subject PDF), served by the Academy. */
export const FILES = "/experiences/campusequip/";

/** Autoplay: time on each step at 1×. */
export const STEP_MS = 3400;
/** The continuous flow: time spent at each station at 1×. */
export const FLOW_MS = 1000;

export type Modal = "glossary" | "sources" | null;
export type Tab = "detail" | "rules" | "question";

/** The thirteen steps: part 1 (axes 1 and 2, owner's texts for steps 1 to 6), part 2 (axes 3 and 4), then the proofs. */
export const chapters = [
  {
    title: "Le territoire",
    sub: "Des campus aux guichets",
    icon: "route",
    headline: "D’un guichet à une donnée fiable.",
    intro: "Suivez une location à travers les campus, les contrôles Python et les résultats SQL. Observez, expérimentez, puis expliquez.",
    stage: "Le réseau CampusEquip",
    detail: "Une location, concrètement.",
    part: 1,
    axis: "Axe 1 · SQL",
    doc: "Sujet corrigé des axes 1 et 2 · pages 3–5",
  },
  {
    title: "Les sources",
    sub: "Un lot, quatre fichiers",
    icon: "file",
    headline: "Tout commence par un lot.",
    intro: "Avant les calculs, vous devez savoir ce que vous recevez et à quel moment vous pouvez le lire.",
    stage: "Le dossier du lot",
    detail: "Le contrat des sources.",
    part: 1,
    axis: "Axe 2 · Python",
    doc: "Sujet corrigé des axes 1 et 2 · pages 3–4",
  },
  {
    title: "La qualité",
    sub: "Décider au bon niveau",
    icon: "shield",
    headline: "Chaque ligne a son histoire.",
    intro: "Une copie, une erreur, une anomalie : ces situations ne déclenchent pas la même décision.",
    stage: "Le parcours du lot",
    detail: "Contrat",
    part: 1,
    axis: "Axe 2 · Python",
    doc: "Sujet corrigé des axes 1 et 2 · pages 4–6",
  },
  {
    title: "Le chargement",
    sub: "Une seule transaction",
    icon: "database",
    headline: "Charger une fois. Reprendre sans doubler.",
    intro: "Le journal et les données métier avancent ensemble. C’est la base d’un rejeu sans doublons.",
    stage: "La base PostgreSQL simulée",
    detail: "Avant et après le commit.",
    part: 1,
    axis: "Axes 1 et 2 · SQL et Python",
    doc: "Sujet corrigé des axes 1 et 2 · page 8",
  },
  {
    title: "Les indicateurs",
    sub: "Répondre avec les données",
    icon: "layers",
    headline: "Les données prennent du sens.",
    intro: "Choisissez un campus. Comparez les dates, les équipements et les unités de location.",
    stage: "Les résultats SQL",
    detail: "Lire le résultat.",
    part: 1,
    axis: "Axe 1 · SQL",
    doc: "Sujet corrigé des axes 1 et 2 · page 7",
  },
  {
    title: "Le flux continu",
    sub: "Un lot après l’autre",
    icon: "workflow",
    headline: "Le prochain lot arrive déjà.",
    intro: "Le générateur publie. Le surveilleur attend. Votre traitement prend en charge chaque nouveau lot.",
    stage: "La séquence automatique",
    detail: "Et dans le vrai kit ?",
    part: 1,
    axis: "Axe 2 · Python",
    doc: "Sujet corrigé des axes 1 et 2 · page 9",
  },
  {
    title: "Les événements",
    sub: "Six champs, une identité",
    icon: "pin",
    headline: "Le matériel raconte son voyage.",
    intro: "Retraits, retours, incidents et positions arrivent par lots. Chaque événement est comparé, puis inséré, ignoré ou rejeté seul.",
    stage: "Le lot d’événements",
    detail: "Le contrat des événements.",
    part: 2,
    axis: "Axe 3 · MongoDB",
    doc: "Sujet des axes 3 et 4 · sections 3 et 4",
  },
  {
    title: "L’historique",
    sub: "Un document par événement",
    icon: "stack",
    headline: "L’historique se complète. Il ne s’écrase pas.",
    intro: "MongoDB conserve chaque événement accepté. Trois lectures répondent : l’historique, le dernier événement, la vue enrichie.",
    stage: "Les documents MongoDB",
    detail: "Trois lectures.",
    part: 2,
    axis: "Axe 3 · MongoDB",
    doc: "Sujet des axes 3 et 4 · sections 3 et 5",
  },
  {
    title: "Les incidents",
    sub: "Un classement reconstruisible",
    icon: "alert",
    headline: "Le dernier état d’abord. Le filtre ensuite.",
    intro: "Le classement liste les contrats dont le dernier événement est un incident ou une panne. Un retour plus récent les en retire.",
    stage: "Le classement Redis",
    detail: "Construire le classement.",
    part: 2,
    axis: "Axe 3 · Redis",
    doc: "Sujet des axes 3 et 4 · section 6",
  },
  {
    title: "Le cache",
    sub: "Lire vite, sans inventer",
    icon: "bolt",
    headline: "Une copie rapide. Une source fiable.",
    intro: "Redis garde le montant d’une date pendant 60 secondes. PostgreSQL reste la source du montant.",
    stage: "Le cache Redis",
    detail: "La vie d’une clé.",
    part: 2,
    axis: "Axe 3 · Redis",
    doc: "Sujet des axes 3 et 4 · section 6",
  },
  {
    title: "L’orchestration",
    sub: "Sept tâches, des reprises",
    icon: "workflow",
    headline: "Chaque tâche attend ce dont elle a besoin.",
    intro: "Airflow appelle vos fonctions testables dans le bon ordre. Une panne passagère se réessaie ; les autres erreurs demandent une action.",
    stage: "Le DAG campus_evenements",
    detail: "Reprises et références.",
    part: 2,
    axis: "Axe 4.1 · Airflow",
    doc: "Sujet des axes 3 et 4 · section 7",
  },
  {
    title: "Les tentatives",
    sub: "Mesurer dans le temps",
    icon: "chart",
    headline: "Compter, puis mesurer, fenêtre par fenêtre.",
    intro: "Chaque tentative devient une observation datée. Les fenêtres de cinq minutes donnent les essais, les erreurs et la durée moyenne.",
    stage: "Les observations TimescaleDB",
    detail: "Lire une fenêtre.",
    part: 2,
    axis: "Axe 4.2 · Séries temporelles",
    doc: "Sujet des axes 3 et 4 · section 8",
  },
  {
    title: "Prouver et soutenir",
    sub: "Les preuves, le barème",
    icon: "check",
    headline: "Montrer ce qui est prouvé.",
    intro: "Chaque reprise se prouve par un attendu calculé avant l’exécution, puis observé. Viennent ensuite le barème et la soutenance du 23 novembre.",
    stage: "Les preuves et la soutenance",
    detail: "Votre cadre de travail.",
    part: 2,
    axis: "Les quatre axes",
    doc: "Sujet des axes 3 et 4 · sections 9 à 12",
  },
] as const;
/** Index of the first step of part 2 (step 7). */
export const PART2 = 6;
export const partOf = (scene: number) => (scene >= PART2 ? 2 : 1);

export const decisionLabels = { accepted: "Validée", rejected: "Quarantaine", duplicate: "Doublon" } as const;

/** Short labels of the scenarios for the segmented control (the model's labels in the menus). */
export const scenarioShort: Record<Scenario, string> = {
  normal: "Sans erreur",
  qualite: "Qualité",
  rejeu: "Rejeu",
  conflit: "Conflit",
  panne: "Panne",
  structure: "Structure",
};
/** Two scenarios are pedagogical changes to the generator's output (owner's wording). */
export const modified = (s: Scenario) => s === "conflit" || s === "structure";
export const scenarioOrigin = (s: Scenario, profile: string) =>
  modified(s)
    ? "Cas illustratif modifié à partir du générateur. Les règles sont celles du sujet actuel."
    : `Données produites par le générateur du kit · profil ${profile} · 20 contrats. Les règles sont celles du sujet actuel.`;

/** One question per step (owner's questions for part 1; part 2 follows the subject of the axes 3 and 4). */
export const questions = [
  { q: "Une location à l’heure doit-elle être convertie en jours ?", answers: ["Oui, avant le calcul.", "Non, la durée et le tarif ont déjà la même unité."], correct: 1, why: "Vous multipliez la quantité, la durée et le tarif de la ligne. Aucune conversion hour/day n’est nécessaire." },
  { q: "Le marqueur READY garantit-il que les données sont valides ?", answers: ["Oui, tous les contrôles ont réussi.", "Non, il signale que le lot complet peut être lu."], correct: 1, why: "Le surveilleur vérifie les empreintes. Les contrôles métier doivent encore être exécutés." },
  { q: "Une ligne a une quantité négative. Que faut-il isoler ?", answers: ["Cette ligne uniquement.", "Toutes les lignes reçues de ce contrat."], correct: 1, why: "La quarantaine protège la cohérence du contrat entier. Les autres contrats valides du lot peuvent être chargés." },
  { q: "Une panne après commit signifie-t-elle que rien n’est chargé ?", answers: ["Non, les données et le journal sont déjà conservés.", "Oui, toute panne annule le commit."], correct: 0, why: "Une reprise reconnaît la signature du lot et renvoie DEJA_CHARGE. Elle n’ajoute aucune ligne." },
  { q: "Un contrat draft valide doit-il disparaître de la base ?", answers: ["Oui, car son montant est exclu.", "Non, il est stocké mais ne contribue pas aux montants."], correct: 1, why: "Stockage et calcul d’indicateur sont distincts. Seuls paid et closed contribuent au montant retenu." },
  { q: "Après trois lots, faut-il redémarrer le traitement ?", answers: ["Non, le surveilleur peut attendre les suivants.", "Oui, pour chaque nouveau fichier."], correct: 0, why: "Le script réel tourne jusqu’à son arrêt. Cette séquence visuelle est volontairement limitée à trois lots." },
  { q: "Une copie exacte d’un événement crée-t-elle une deuxième insertion ?", answers: ["Non, elle est comptée comme copie, sans insertion.", "Oui, chaque ligne du fichier est insérée."], correct: 0, why: "La comparaison porte sur le contenu normalisé. Un conflit de clé, lui, est rejeté seul : la première version reste." },
  { q: "Un retrait observé à 09:00 arrive après un retour observé à 16:00. Quel est le dernier état ?", answers: ["Le retrait, car il est arrivé en dernier.", "Le retour, car son observed_at est plus récent."], correct: 1, why: "Le dernier événement suit observed_at, puis device_id et event_id décroissants. L’arrivée tardive enrichit l’historique." },
  { q: "Pour classer les incidents, faut-il filtrer incident et failure avant de chercher le dernier événement ?", answers: ["Oui, cela réduit les lectures.", "Non, le dernier événement d’abord, le filtre ensuite."], correct: 1, why: "Filtrer d’abord garderait un contrat dont le dernier événement est un retour. Les positions, elles, sont écartées avant le calcul." },
  { q: "Redis est indisponible, PostgreSQL répond. La tâche qui publie le cache a-t-elle réussi ?", answers: ["Oui, la valeur lue est correcte.", "Non, elle doit signaler son échec."], correct: 1, why: "Le repli de lecture est permis, il ne prouve pas la publication promise. Si PostgreSQL échoue aussi, aucun zéro n’est inventé." },
  { q: "Une empreinte incorrecte doit-elle être réessayée automatiquement ?", answers: ["Oui, avec des retries bornés.", "Non, elle demande une action explicite."], correct: 1, why: "Seule une panne temporaire, comme un délai réseau, se réessaie. Une structure invalide ou une empreinte incorrecte ne change pas en réessayant." },
  { q: "Trois tâches durent 2 secondes chacune. Le run a-t-il duré 6 secondes ?", answers: ["Pas forcément : attente, parallélisme et retries comptent.", "Oui, la somme des durées est la durée du run."], correct: 0, why: "La durée murale va du début à la fin du run. Deux tâches parallèles se chevauchent ; un capteur ou un retry ajoute de l’attente." },
  { q: "Une tâche verte suffit-elle à prouver une reprise ?", answers: ["Oui, le statut réussi est la preuve.", "Non, il faut comparer les clés et compteurs attendus."], correct: 1, why: "Calculez l’attendu avant l’exécution, puis relevez l’observé. Un résultat supposé n’est jamais présenté comme une exécution réelle." },
] as const;

/** « Les règles » of each step (owner's rules for steps 1 to 5, step 6 restates them; steps 7 to 13 restate the subject of the axes 3 and 4). */
export const rules: [string, string][][] = [
  [
    ["Le bon grain", "Une ligne représente un équipement loué dans un contrat. La quantité désigne des exemplaires."],
    ["Deux unités", "hour et day. Le tarif et la durée ont la même unité."],
    ["Le montant", "quantity × duration × unit_rate. Un tarif historique, une représentation décimale exacte."],
  ],
  [
    ["Quatre fichiers", "locations.csv, referentiels.json, manifest.json et READY."],
    ["Intégrité puis qualité", "Le marqueur et les empreintes préparent la lecture. Les contrôles métier viennent ensuite."],
    ["Une campagne", "Une nouvelle campagne utilise une autre base de démonstration pour ne pas mélanger les identifiants."],
  ],
  [
    ["Dédoublonner", "Une seule occurrence des lignes exactement identiques après normalisation."],
    ["Isoler le contrat", "Une erreur de ligne ou un conflit interne entraîne la quarantaine de tout le contrat."],
    ["Alerter sans rejeter", "quantity > 20 déclenche une anomalie ; le taux de rejet > 20 % déclenche une alerte. Les contrats valides peuvent être chargés."],
  ],
  [
    ["Tout ou rien", "Les données et la signature du lot sont dans la même transaction."],
    ["Reconnaître le rejeu", "Le journal fait foi, même après un redémarrage."],
    ["Refuser le conflit", "Un contenu nouveau ne peut pas écraser un contrat déjà chargé."],
  ],
  [
    ["Retenir les bons statuts", "paid et closed contribuent. draft et cancelled restent stockés s’ils sont valides."],
    ["Une date de référence", "Tout le montant est affecté à start_date. Il n’est pas réparti sur les journées."],
    ["Monnaie commune", "Les montants sont comparables en MAD. Les durées de deux unités ne s’additionnent pas directement."],
  ],
  [
    ["Le générateur publie", "Chaque lot arrive complet, avec ses empreintes et son marqueur READY."],
    ["Le surveilleur attend", "Le script tourne jusqu’à son arrêt : il prend en charge chaque nouveau lot sans redémarrer."],
    ["Aucun doublon", "La signature du lot, inscrite avec les données, permet de reconnaître un lot déjà chargé."],
  ],
  [
    ["Six champs, une identité", "device_id, event_id, contract_id, event_type, observed_at et payload. La clé est (device_id, event_id), deux chaînes ASCII."],
    ["Comparer le contenu normalisé", "Identifiants et type sans espaces périphériques, type en minuscules, clés JSON triées. Une copie exacte n’insère rien."],
    ["Rejeter une ligne, pas le lot", "Un conflit de clé garde la première version. Une référence inconnue ou une date impossible est rejetée avec son motif. Aucun contrat n’est mis en quarantaine."],
  ],
  [
    ["Un document par événement", "MongoDB conserve tous les événements acceptés et observed_at d’origine. Un conflit n’écrase jamais la première version."],
    ["Trois lectures", "L’historique ordonné d’un contrat, son dernier événement, une lecture enrichie qui associe PostgreSQL et MongoDB dans Python."],
    ["Le dernier événement", "observed_at décroissant, puis device_id et event_id décroissants. L’ordre d’arrivée ne compte pas."],
  ],
  [
    ["Le dernier état d’abord", "Écarter position, prendre le dernier événement de chaque contrat, puis garder incident et failure."],
    ["Un tri reproductible", "Score : date d’événement croissante. À score égal, l’ordre textuel des identifiants : 12 avant 3, comme 100 avant 20."],
    ["Un classement reconstruisible", "Il se reconstruit depuis l’historique. Ce n’est pas une file avec acquittement. Le dernier état est aussi publié, avec un TTL de 60 s."],
  ],
  [
    ["Un indicateur par date", "Le montant journalier, au même périmètre (paid et closed, à start_date), sous une clé préfixée, en décimal exact, TTL 60 s."],
    ["MISS, HIT, expiration, invalidation", "Un chargement qui modifie la date supprime la clé. La lecture suivante relit PostgreSQL, la source du montant."],
    ["Un repli sans invention", "Redis absent : PostgreSQL répond, mais la publication échoue et le signale. Les deux absents : une erreur, jamais un zéro."],
  ],
  [
    ["Sept tâches, des dépendances", "Source, intégrité, locations, événements, cache, incidents, vérification. Le cache attend les données commerciales ; les incidents, l’historique."],
    ["Des reprises par catégorie", "Panne temporaire : retry borné. Structure invalide ou empreinte incorrecte : action explicite. Le capteur attend ; il ne valide pas."],
    ["De petites références", "XCom transporte l’identifiant du lot, un chemin durable, l’empreinte, la version et des compteurs. Rien n’est chargé à l’analyse du fichier du DAG."],
  ],
  [
    ["Une tentative, une observation", "Instant UTC, dag_id, run_id, task_id, try_number, statut et durée en ms, dans une hypertable TimescaleDB."],
    ["Des fenêtres de cinq minutes", "Par tâche : tentatives, erreurs, taux et durée moyenne. Une fenêtre vide se montre : effectif 0, moyenne NULL."],
    ["La somme n’est pas la durée murale", "Attente, parallélisme et retries séparent la somme des durées et la durée d’un run. La moyenne globale se pondère par les tentatives."],
  ],
  [
    ["Des preuves, pas des noms", "Chaque preuve donne l’état initial, l’entrée, l’action, l’attendu calculé avant, l’observé et la limite."],
    ["Deux parties, un projet", "Axes 1 et 2 : 10 + 5 points, remise le 21 novembre. Axes 3 et 4 : 10 + 5 points, remise et soutenance le 23 novembre. Au maximum 30/20."],
    ["Une soutenance à plusieurs voix", "15 minutes : 8 de démonstration (premier passage, rejeu, panne et reprise), 7 de questions. Chacun explique une règle, un choix et un test."],
  ],
];

/** A step of the player: a frame of the model (steps 1 to 5 and 7 to 12), or an exploration step (6 and 13). */
export type Step = Frame & {
  key: string;
  /** Index of the frame in the model's timeline, for snapshot() (part 2 keeps the last one). */
  at: number;
  /** Steps 6 and 13: explored with their own controls, autoplay stops before them. */
  explore?: boolean;
};

const amountBefore = sqlAmount(false);
const amountAfter = sqlAmount(true);
const seq = (scene: number, list: [string, string][]): Frame[] => list.map(([title, text]) => ({ scene, title, text, node: 0 }));
/** The sequences of part 2 (steps 7 to 12): each one is a state of its step, also reachable by its own controls. */
export const part2Frames: Frame[] = [
  ...seq(6, [
    ["Un lot d’événements, six champs.", "device_id, event_id, contract_id, event_type, observed_at et payload. Le lot n’est lu que publié, avec READY et une empreinte vérifiée."],
    ["Normaliser, puis comparer.", "Identifiants et type sans espaces, type en minuscules, clés JSON triées. Une copie exacte ne crée aucune insertion."],
    ["Même identité, autre contenu : un conflit.", "La première version reste. La ligne en conflit est rejetée seule, avec son motif."],
    ["Une référence inconnue, une date impossible.", "Deux rejets individuels. Les autres événements du lot sont conservés : rien n’est mis en quarantaine."],
    ["Rejouer le lot : valider sans ajouter.", "Les six événements valides sont reconnus. Zéro insertion : les compteurs le montrent séparément."],
  ]),
  ...seq(7, [
    ["Un document par événement accepté.", "MongoDB garde l’identité composite et observed_at d’origine. Après deux lots : douze documents, aucun conflit écrasé."],
    ["L’historique ordonné d’un contrat.", "Contrat 3 : un incident à 00:12, un autre à 00:22, triés par observed_at quel que soit l’ordre d’arrivée."],
    ["Même instant : l’identité départage.", "Le lot 3 apporte un retour sim-02 à 00:20, l’instant du retrait sim-01. device_id décroissant : sim-02 l’emporte."],
    ["Une arrivée tardive, deux effets.", "Contrat 3 : un retour de 00:15 ne change rien. Contrat 4 : un retour de 00:23:30 devient le dernier état."],
    ["La lecture enrichie, jointe dans Python.", "Le contrat vient de PostgreSQL, son suivi de MongoDB. Un retour ne passe pas le contrat en closed et ne change aucun montant."],
  ]),
  ...seq(8, [
    ["D’abord le dernier état de chaque contrat.", "Les positions sont écartées, puis le dernier événement est pris, tous types confondus."],
    ["Puis garder incident et failure.", "Après les lots 1 et 2, les contrats 3 et 4 sont classés. Le dernier événement du contrat 1 est un retrait : il ne l’est pas."],
    ["Trier par date, départager par le texte.", "Le lot 3 ajoute un incident du contrat 12 à 00:22, comme le contrat 3. À score égal, « 12 » précède « 3 »."],
    ["Un retour plus récent retire le contrat.", "Le contrat 4 sort du classement. Sa panne de 00:23 reste dans l’historique MongoDB."],
    ["Un classement, pas une file.", "Redis perd le classement ? Il se reconstruit depuis l’historique, à l’identique. Rien n’est consommé ni acquitté."],
  ]),
  ...seq(9, [
    ["Une clé absente : MISS.", `Première lecture du montant du 3 novembre. PostgreSQL répond ${amountBefore} ; la valeur est publiée avec un TTL de 60 secondes.`],
    ["Trente secondes plus tard : HIT.", "Redis sert la même valeur sans requête SQL. Il reste 30 secondes avant l’expiration."],
    ["À 60 secondes, la clé expire.", "La lecture suivante est un MISS : PostgreSQL est relu, la clé republiée pour 60 secondes."],
    ["Un lot touche la date : invalider.", `propre-2 ajoute des contrats au 3 novembre. Après le commit, la clé est supprimée ; la lecture suivante donne ${amountAfter}.`],
    ["Redis tombe : un repli, signalé.", "La lecture revient à PostgreSQL et reste juste. La tâche qui promet de publier le cache échoue, et le dit."],
    ["Les deux tombent : rien n’est inventé.", "Sans PostgreSQL, la lecture renvoie une erreur. Afficher 0 serait une valeur fausse."],
  ]),
  ...seq(10, [
    ["Le capteur attend READY. Il ne valide rien.", "attendre_source vérifie que le lot est publié et visible des workers. Les contrôles commencent à la tâche suivante."],
    ["Chaque tâche attend ce qu’elle utilise.", "Les événements attendent les contrats, le cache les données commerciales, les incidents l’historique. Cache et événements avancent en parallèle."],
    ["XCom transporte des références.", "Identifiant du lot, chemin durable, empreinte, version des règles, compteurs. Jamais le fichier ni un DataFrame."],
    ["Une panne passagère se réessaie.", "MongoDB ne répond pas à temps : nouvel essai 30 secondes plus tard, deux retries au plus."],
    ["Une empreinte fausse arrête tout.", "Réessayer ne changerait rien : aucune écriture, les tâches suivantes ne démarrent pas, une action est requise."],
    ["Une panne après commit se reprend sans doublon.", "Le deuxième essai trouve la signature dans le journal : DEJA_CHARGE, aucun contrat doublé."],
    ["Redis tombe : le durable reste.", "Les événements sont dans MongoDB. Cache et classement échouent visiblement, puis se reconstruisent une fois Redis rétabli."],
    ["Le scan rattrape les lots oubliés.", "Chaque run périodique cherche les lots READY absents du journal durable. Un dossier .pending n’est jamais lu."],
  ]),
  ...seq(11, [
    ["Une tentative, une observation.", "Instant UTC, dag_id, run_id, task_id, try_number, statut, durée en ms. Un retry ajoute une ligne ; une réémission garde sa clé."],
    ["Des fenêtres de cinq minutes.", "De 09:00 à 09:20, par tâche : le nombre de tentatives et d’erreurs, leur taux, la durée moyenne."],
    ["Un taux se lit avec son dénominateur.", "traiter_evenements : 1 erreur sur 2 tentatives entre 09:05 et 09:10, soit 50 %. Sur la matinée : 1 sur 4."],
    ["Une fenêtre vide reste visible.", "Aucun run entre 09:10 et 09:15 : effectif 0, moyenne NULL. Ce n’est ni un zéro ni un succès."],
    ["Pondérer, et ne pas sommer.", "La moyenne globale divise la durée totale par les tentatives. La somme des durées n’est pas la durée murale d’un run."],
  ]),
];

/**
 * The player's steps for a scenario: the model's frames, the continuous flow, the sequences of part 2, then
 * the proofs. « Colonne manquante » stops at the quality step in the model: two closing steps (no transaction,
 * no indicator) keep every chapter reachable; they restate what the model computes (REJETE_STRUCTURE, empty base).
 * Part 2 does not depend on the scenario of part 1: its keys stay the same.
 */
export function timeline(s: Scenario): Step[] {
  const own = frames(s);
  const steps: Step[] = own.map((f, i) => ({ ...f, key: `${s}-${i}`, at: i }));
  if (s === "structure") {
    const at = own.length - 1;
    steps.push(
      { scene: 3, node: 4, at, key: "structure-load", title: "Aucune transaction n’est ouverte.", text: "REJETE_STRUCTURE : ni les données ni la signature du lot ne sont écrites. La base garde son état précédent." },
      { scene: 4, node: 5, at, key: "structure-sql", title: "Aucun nouveau montant à analyser.", text: "Aucun contrat n’a été chargé par ce lot. Les indicateurs ne changent pas." },
    );
  }
  const last = own.length - 1;
  steps.push({ scene: 5, node: 5, at: last, explore: true, key: "flow", title: chapters[5].headline, text: chapters[5].intro });
  part2Frames.forEach((f, k) => steps.push({ ...f, at: last, key: `p2-${f.scene}-${k}` }));
  const end = chapters.length - 1;
  steps.push({ scene: end, node: 0, at: last, explore: true, key: "proofs", title: chapters[end].headline, text: chapters[end].intro });
  return steps;
}

/** The figures under the stage (part 2 stages report their own). */
/** `live`: the value follows a running animation (the DAG clock), shown as is instead of counted up. */
export type Metric = { label: string; short: string; value: number | null; detail: string; format?: (n: number) => string; id?: string; live?: boolean };

export type State = ReturnType<typeof snapshot>;
export const scenarioOf = (id: Scenario) => scenarios.find((s) => s.id === id)!;
export const pad = (n: number) => String(n).padStart(2, "0");
/** Statuses that end a step in red. */
export const failed = (status: string) => status === "CONFLIT" || status === "ECHEC_APRES_COMMIT" || status === "REJETE_STRUCTURE";
