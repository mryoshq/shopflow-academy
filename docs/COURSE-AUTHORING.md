# Format d'écriture du cours ShopFlow — `shopflow-course-md` v1

> Spécification partagée entre l'agent plateforme (Claude Code, qui écrit le compilateur) et l'agent contenu (le LLM qui rédige le cours). À committer dans le dépôt plateforme sous `docs/COURSE-AUTHORING.md`. Ce fichier ne contient aucune réponse : il peut être public.

## 1. Organisation retenue (simple)

- **Une seule classe** (les 10 étudiants `@ynov.com`), **un seul enseignant**, **un seul cours** : « Python Data Engineering & SQL Avancé ».
- Le cours est découpé en **modules**, eux-mêmes découpés en **blocs** d'environ 15 minutes que l'enseignant **ouvre un par un** pour toute la classe (module SQL = 6 blocs, module Python = 18 blocs). Aujourd'hui : module SQL analytique, puis module(s) Python ingestion et qualité ; les axes 3 (Airflow) et 4 (NoSQL, séries temporelles) s'ajouteront plus tard comme nouveaux modules du même cours.
- **Ton amusant, jamais pénalisant** : les étudiants peuvent réessayer autant qu'ils veulent ; la note retient leur meilleure tentative. Le feedback, les indices et l'explication sont là pour apprendre, pas pour sanctionner.
- **Bonus** : chaque module peut proposer des missions bonus (défis plus difficiles, souvent avec du code à exécuter), comptées à part de la note principale.

## 2. Fichiers et chaîne de traitement

La **source** du cours est un **dossier local** sur le Mac de l'enseignant, écrit par l'agent contenu (qui n'utilise pas GitHub) :

```
<dossier du cours>/
  cours/
    00-cours.md               en-tête du cours (titre, objectifs)
    10-module-sql.md          module SQL analytique
    20-module-python.md       module Python ingestion et qualité (peut être découpé en 20-, 21-, 22-…)
    experiences/              données exactes des expériences interactives (`voyage.json`, `data.kind: experience`)
    media/                    vidéos .mp4 (≤ 50 Mo), sous-titres .vtt (§ 6, `data.kind: video`) et images png/jpg/webp/svg (≤ 2 Mo, `data.kind: image`)
    datasets/
      shopflow-lab.sql        données fictives ShopFlow chargées dans la base de laboratoire (§ 7)
      01-shopflow.sql …       ou plusieurs fichiers *.sql, exécutés dans l'ordre des noms (schémas du kit, § 7)
      python/                 petits fichiers CSV/JSON fictifs utilisés par les extraits Python
    downloads/                fichiers à télécharger : pdf, docx, zip, csv, sql, py, md (≤ 20 Mo chacun, `data.kind: download`)
  COVERAGE.md                 objectif → missions → points → durée
  QUESTIONS.md                points à trancher par l'enseignant
  RETOURS-PLATEFORME.md       écrit par l'agent plateforme après chaque compilation (à lire, ne pas éditer)
```

- Les fichiers contiennent les corrigés : **jamais** dans le dépôt public de la plateforme, une issue publique, un gist ou un lien partagé.
- Un observateur (ADR-0025) voit le cours publié comme un étudiant ; il ne voit les corrigés que si l'enseignant l'autorise pour ce compte.
- Le compilateur lit les fichiers `.md` de `cours/` **dans l'ordre de leur nom** et les assemble en un seul cours. Il ignore `RETOURS-PLATEFORME.md`, `COVERAGE.md`, `QUESTIONS.md` et `README.md`.
- Commandes (agent plateforme, sur le Mac) : `python3 scripts/course_md.py compile "<dossier du cours>/cours"` puis `python3 scripts/course_md.py import "<dossier du cours>/cours" < .local/teacher-email.txt` (brouillon). Le rapport `RETOURS-PLATEFORME.md` est écrit dans `<dossier du cours>/` (le parent de `cours/`). Exemple complet et testé en CI : `docs/examples/demo-course/` du dépôt plateforme.
- Chaîne, quand l'enseignant annonce « le cours est prêt » : l'agent plateforme lance `scripts/course_md.py compile "<dossier du cours>/cours"` (validation, erreurs avec fichier et ligne), écrit ses retours dans `<dossier du cours>/RETOURS-PLATEFORME.md`, puis, à 0 erreur, importe **en brouillon** (`import`) → aperçu par l'enseignant → publication **sur son accord écrit seulement** → les modules s'ouvrent ensuite un par un depuis le suivi de classe.
- **Sauvegarde versionnée** : après chaque étape validée, l'agent plateforme copie `cours/` et les fichiers `.md` du dossier dans le dépôt GitHub **privé** `mryoshq/shopflow-courses`, après avoir vérifié qu'il est privé. Personne d'autre n'y pousse ; le dossier local reste la source.
- Ajouter un module plus tard = ajouter un fichier, recompiler, republier : la progression et les notes déjà obtenues sur les missions inchangées sont conservées.
- Reformuler une mission publiée (situation, consigne, explication, retours, indices, médias, libellés des choix) garde les réussites (ADR-0030). Changer la notation (bonne réponse, identifiants des choix, ordre attendu, `expected_sql`/`compare`, `points`, `scoring`, `bonus`, type) les remet à zéro : vérifiez avant de publier avec `python -m app.carryover --course <slug>`.

## 3. Syntaxe

En-tête du cours (`00-cours.md`) :

~~~~markdown
---
format: shopflow-course-md
version: 1
slug: python-data-engineering-sql
title: Python Data Engineering & SQL Avancé
description: Vous êtes l'équipe Data de ShopFlow. Chaque module est une journée de travail.
objectives:
  - code: SQL-GRAIN
    statement: Identifier le grain d'une table avant une jointure et éviter la duplication des indicateurs.
  - code: PY-DEDUP
    statement: Détecter et traiter les doublons par clé métier.
  - code: QUAL-RGPD
    category: Qualité et conformité
    statement: Repérer une donnée personnelle dans un fichier importé.
  - code: BLOC-JOINTURES
    statement: Expliquer pourquoi un total change après une jointure, puis le corriger.
---
~~~~

**Catégories d'objectifs** (champ `category` facultatif, 60 caractères au plus) : elles regroupent les objectifs dans le studio. Sans `category`, la catégorie est déduite du code : `SQL-` → SQL, `PY-` → Python, `BLOC-` → **Objectifs de bloc** (repliés par défaut dans le studio), sinon « Autres objectifs ». Le studio affiche pour chaque objectif son code, son énoncé, le nombre d'éléments qui le couvrent (cliquable pour filtrer le plan) et une alerte s'il n'est couvert par aucune mission.

**Côté étudiant, aucun code d'objectif n'est montré.** Sous le titre de chaque bloc ouvert, l'étudiant lit l'objectif du bloc en une phrase : l'énoncé d'un objectif `BLOC-` (ou de catégorie « Objectifs de bloc ») couvert par les missions du bloc, sinon celui du premier objectif qu'elles couvrent ; seule la première phrase est affichée. Écrivez donc des objectifs `BLOC-` courts, une phrase, du point de vue de l'étudiant.

Dans les fichiers de module (un fichier peut contenir un ou plusieurs modules) :
- `# Module : <titre>` (la **première ligne** non vide en dessous est l'introduction facultative, montrée aux étudiants dès qu'un bloc du module est ouvert ; les lignes suivantes sont des notes pour l'enseignant) ;
- `## Bloc : <titre>` (ou `## Chapitre : <titre>`, synonyme) : un **bloc** d'environ 15 minutes. L'enseignant ouvre les blocs un par un pour toute la classe ; un bloc nouvellement importé arrive **fermé** et les étudiants n'en voient que le titre (« Bientôt disponible ») ;
- `### Mission : <titre>`, `### Leçon : <titre>` ou `### Révision : <titre>` suivi d'**un seul** bloc ```` ```yaml ```` (fermé par une ligne ```` ``` ````) ;
- tout autre texte = note pour l'enseignant, jamais montrée aux étudiants.

Exemple de mission :

~~~~markdown
### Mission : Pourquoi 70 DH deviennent 100 DH ?

```yaml
slug: sql-01-frais-livraison
kind: single_choice
objectives: [SQL-GRAIN]
points: 5
duration: 15
scenario: |
  Lundi matin, Salma, responsable logistique de ShopFlow à Tanzar, compare deux rapports...
instructions: Quelle correction donne le bon total des frais de livraison ?
data:
  kind: code
  language: sql
  code: |
    SELECT SUM(o.shipping_fee)
    FROM orders o JOIN order_items i ON i.order_id = o.order_id;
run:
  - id: requete-actuelle
    label: Exécuter la requête actuelle
    sql: |
      SELECT SUM(o.shipping_fee) AS total FROM orders o JOIN order_items i ON i.order_id = o.order_id;
  - id: requete-corrigee
    label: Exécuter la version agrégée par commande
    sql: |
      SELECT SUM(shipping_fee) AS total FROM orders;
choices:
  - id: a
    label: Agréger les frais au niveau commande avant la jointure.
    correct: true
    feedback: Exactement, le grain de orders est la commande.
  - id: b
    label: Utiliser SUM(DISTINCT shipping_fee).
    feedback: Le total semble juste ici, mais deux commandes de même montant seraient fusionnées.
hints:
  - Combien de lignes produit la commande 1001 après la jointure ?
  - Quel est le grain de la table orders ? Et de order_items ?
explanation: |
  La jointure duplique chaque commande autant de fois qu'elle a d'articles...
```
~~~~

**Piège YAML fréquent** : une valeur qui contient « deux-points suivi d'un espace » (`Vrai ou faux : …`, `idempotent : relancer…`) doit être **entre guillemets** ou écrite sous `|` sur les lignes suivantes. Le compilateur le signale avec le numéro de ligne.

**Correspondance à l'import** : les modules sont reconnus par leur titre, les blocs par (module, titre), les missions par `slug`. Renommer un bloc crée un **nouveau bloc fermé**. Une mission déjà publiée ne peut pas disparaître du source (l'import est refusé) ; une mission modifiée reçoit une nouvelle version (sa progression repart de zéro) ; une mission inchangée garde progression et notes.

Règles générales : UTF-8, français, vouvoiement, contexte marocain **fictif** (DH, villes fictives comme Tanzar ou Oued Lmal, prénoms variés), sans caricature, aucune donnée personnelle réelle, aucun HTML (les `<` et `>` du SQL sont permis), retours à la ligne conservés à l'affichage.

## 4. Champs d'une mission

| Champ | Obligatoire | Règle |
|---|---|---|
| `slug` | oui | unique dans tout le cours, `a-z0-9-` |
| `kind` | oui | § 5 |
| `objectives` | oui | 1 à 20 codes déclarés dans `00-cours.md` |
| `prerequisites` | non | slugs de missions **précédentes** ; à utiliser rarement (le déblocage se fait surtout par module) |
| `points` | oui (sauf `lesson`) | 1 à 100 |
| `scoring` | non | `all_or_nothing` (défaut) ou `partial` (seulement `multiple_choice`, `reorder`, `matching`) |
| `duration` | oui | minutes indicatives (≈ 15), jamais un chronomètre |
| `bonus` | non | `true` = mission bonus, comptée à part |
| `scenario` | oui (sauf `lesson`) | 40 à 90 mots conseillés, ≤ 5000 caractères |
| `instructions` | oui (sauf `lesson`) | la question, ≤ 2000 caractères |
| `data` | non | § 6 |
| `run` | non | exécutions de code préconfigurées, § 7 |
| `choices` | oui (sauf `lesson` et `sql_challenge`) | 2 à 16 ; `id` court, `label` ≤ 500 caractères, `correct: true` sur la ou les bonnes réponses, `feedback` facultatif |
| `order` | `reorder` | ids dans l'ordre attendu |
| `targets` + `pairs` | `matching` | `targets` : `{id, label}` ; `pairs` : `{id_choix: id_cible}` |
| `hints` | non | 0 à 5, du plus vague au plus précis |
| `explanation` | conseillé | ≤ 3000 caractères ; montrée après une bonne réponse ou quelques essais |
| `resources` | non | 0 à 10 liens HTTPS |
| `body` | `lesson` (ou structure) | § 5 |
| `objective`, `hook`, `key_terms`, `example`, `practice` | non (`lesson` seulement) | leçon structurée, § 5 bis |
| `starter_sql`, `expected_sql`, `compare` | `sql_challenge` | § 5 |

Notation : **toutes les tentatives sont permises, la meilleure est retenue.** Aucun champ de pénalité.

## 5. Types d'activité (`kind`)

Disponibles : `single_choice`, `multiple_choice`, `true_false` (choix `true` et `false`), `reorder` (`order`), `matching` (`targets` + `pairs`), `data_interpretation`, `scenario_choice`, `lesson`, `sql_challenge`.

- `lesson` (titre `### Leçon :`) : courte leçon non notée (l'équivalent d'une slide). Champs : `slug`, `kind: lesson`, `objectives`, `duration`, puis **`body`** (texte libre, ≤ 4000 caractères) **ou** une **structure** (§ 5 bis), ou les deux ; `data` et `run` facultatifs. Pas de `points`, `choices`, `scenario` ni `instructions`. L'étudiant clique « J'ai compris » : la leçon compte dans la progression (bloc terminé), jamais dans la note.
- `sql_challenge` (bonus de préférence) : l'étudiant **modifie ou écrit** une requête `SELECT` sur la base de laboratoire ; le serveur l'exécute en lecture seule et compare **le résultat** au résultat attendu (`expected_sql`, privé, exécuté côté serveur). Champs : `starter_sql`, `expected_sql`, `compare: rows | rows_unordered | scalar` (défaut `rows`), `points`, `scenario`, `instructions` ; pas de `choices`. Notation tout ou rien. Requêtes acceptées : **une seule** instruction `SELECT` (avec `WITH`, `UNION`, ou précédée d'`EXPLAIN [ANALYZE]`) sur les tables du laboratoire, fonctions usuelles (agrégats, fenêtres `ROW_NUMBER`, `RANK`, `NTILE`, `LAG`, `LEAD`, `PERCENT_RANK`…, dates et texte courants) ; jamais d'écriture. Le résultat doit être identique à celui d'`expected_sql` (avec `compare: rows`, l'ordre des lignes compte : mettez un `ORDER BY` dans `expected_sql`). Vérifiez que `starter_sql` ne donne **pas** déjà le bon résultat.

`guided_simulation` reste réservé aux actions serveur déjà approuvées ; le compilateur le refuse.

- `review` (titre `### Révision :`, ADR-0028) : révision non notée par **cartes à retourner**. Champs : `slug`, `objectives`, `duration`, **`data` avec `kind: flashcards`** (obligatoire), `body` facultatif (une consigne courte). Pas de `points`, `choices`, `hints`, `explanation`, `scenario` ni `instructions`. Comme une leçon : « J'ai compris », compte dans la progression (bloc terminé, « leçons lues »), jamais dans la note.

### 5 bis. Leçon structurée (ADR-0022)

Tous les champs sont facultatifs et réservés aux leçons ; une leçon a au moins un `body`, un `hook`, des `key_terms`, un `example` ou un `practice`. L'ancien format (`body` seul) reste valable.

| Champ | Règle | Affichage |
|---|---|---|
| `objective` | **une phrase**, une ligne, ≤ 200 caractères | bandeau discret en haut : « Objectif : … » |
| `hook` | accroche, ≤ 600 caractères | texte d'introduction un peu plus grand |
| `key_terms` | 1 à 8 `{term (≤ 60), definition (≤ 300)}`, termes distincts | petites cartes « Vocabulaire » |
| `body` | texte libre, ≤ 4000 caractères, sous-titres `### ` permis | après le vocabulaire |
| `example` | exemple résolu, ≤ 3000 caractères | encadré « Exemple résolu » |
| `data` / `run` | média | **entre** l'exemple et « À vous » |
| `practice` | appel à l'action, ≤ 1000 caractères | encadré « À vous » |

Ordre d'affichage : objectif, accroche, vocabulaire, texte libre, exemple résolu, média, « À vous ». Visez des paragraphes courts : le compilateur avertit au-delà de **80 mots** par paragraphe (découpez en liste, sous-titre ou exemple) et si `objective` contient plus d'une phrase.

Exemple complet (extrait de `docs/examples/demo-course/10-module-demo.md`, étapes de l'animation abrégées) :

```yaml
slug: demo-lecon-jointure-animee
kind: lesson
objectives: [DEMO-GRAIN]
duration: 4
objective: Expliquer pourquoi une jointure peut gonfler un total, et le corriger.
hook: |
  La comptabilité attend **70 DH** de frais de livraison. Votre requête affiche **100 DH**. Aucune donnée n'est fausse : c'est la jointure qui a changé ce que compte une ligne.
key_terms:
  - term: Grain
    definition: Ce que représente une ligne d'une table (une commande, un article…).
  - term: Jointure
    definition: Associe les lignes de deux tables qui partagent une clé, ici `order_id`.
example: |
  C-101 coûte 30 DH de livraison et contient **deux** articles.
  1. Avant la jointure : une ligne pour C-101, donc 30 DH.
  2. Après `JOIN order_items` : deux lignes pour C-101, donc 30 + 30 = 60 DH.
  3. Avec C-102 (40 DH, un article), le total passe de 70 DH à **100 DH**.
practice: |
  Lancez l'animation et arrêtez-vous à l'étape 3 : quelles cellules sont comptées deux fois ?
data:
  kind: animation
  title: "Jointure orders et order_items : 70 DH deviennent 100 DH"
  description: |
    Animation en quatre étapes. 1. La table orders contient deux commandes… 4. Le total redevient 70 DH.
  steps:
    - caption: Deux commandes, une ligne chacune. Les frais attendus font 30 + 40 = 70 DH.
      scene: …
```

### 5 ter. Mise en forme légère des textes

Dans `body`, `scenario`, `instructions`, `explanation`, `hook`, `example`, `practice` (et la `description` d'un média) :

| Écrire | Résultat |
|---|---|
| `**mot**` | **gras** |
| `` `SUM(total)` `` | code en ligne |
| lignes commençant par `- ` | liste à puces |
| lignes commençant par `1. `, `2. `… | liste numérotée (commence au premier numéro) |
| `### Sous-titre` | sous-titre (**`body` seulement**) |
| ligne vide | nouveau paragraphe |
| lignes commençant par `\|` | tableau (voir ci-dessous, **prévu pour `body`**) |

**Tableaux dans `body`.** Un tableau Markdown simple, entouré de lignes vides :

1. une ligne d'en-tête ;
2. une ligne de séparation, une cellule `---` par colonne ;
3. les lignes de données, avec **autant de cellules que l'en-tête**.

Chaque ligne commence par `|`. L'alignement est facultatif, dans la ligne de séparation : `:---` à gauche, `---:` à droite, `:---:` centré. Les cellules acceptent `**gras**` et `` `code` `` ; `\|` écrit une barre dans une cellule. Au plus 12 colonnes et 100 lignes de données, comme un média `data.kind: table`.

```yaml
body: |
  Les contrats du mois :

  | contract_id | client | montant |
  | :--- | :---: | ---: |
  | 2001 | **Atlas** SARL | `1 200 DH` |
  | 2002 | Rif Nord | 950 DH |

  Le contrat 2001 est le plus élevé.
```

L'étudiant voit un vrai tableau : en-tête distinct, lignes alternées, qui défile horizontalement dans son cadre sur téléphone. Un tableau **mal formé** (pas de ligne de séparation, nombre de cellules différent de l'en-tête, limites dépassées) est affiché tel quel, en texte brut, sans erreur ; le compilateur donne alors un avertissement avec le fichier et la ligne. Pour des données à trier ou à décrire pour les lecteurs d'écran, préférez un média `data.kind: table` (§ 6).

Rien d'autre n'est interprété : le HTML est refusé par le compilateur, et le texte est toujours affiché comme du texte (jamais comme du HTML).

## 6. Données affichées (`data`)

- `table` : `columns` (≤ 12), `rows` (≤ 100), `title` facultatif.
- `bar_chart` : `title`, `labels` (≤ 20), `values`, `unit`.
- `line_chart` : `title`, `labels` (2 à 40), `series` : 1 ou 2 `{name, values}` (une valeur par libellé, `null` = point absent, affiché comme une interruption et jamais comme zéro), `unit`.
- `code` : `language` `sql` | `python` | `text`, `code` (≤ 60 lignes), `title` facultatif. À lire : jamais exécuté dans le navigateur.
- `comparison` : `items`, exactement deux blocs côte à côte, chacun `kind: code` (comme ci-dessus) ou `kind: table`, **chacun avec `title`**.
- **`description`** (tous les `data.kind`, facultatif, ≤ 3000 caractères, texte brut avec mise en forme légère) : description du média pour qui ne le voit pas. Elle n'apparaît **jamais** dans le corps de la leçon : les lecteurs d'écran la lisent (`aria-describedby`) et l'étudiant peut l'ouvrir avec le lien repliable « Description du média ». Recommandée pour `animation`, `mindmap`, `flow`, `video` et les graphiques.

Exemple :

```yaml
data:
  kind: comparison
  items:
    - kind: code
      language: sql
      title: Script de Hamza
      code: |
        INSERT INTO orders (order_id, total) VALUES (%s, %s);
    - kind: code
      language: sql
      title: Script d'Inès
      code: |
        INSERT INTO orders (order_id, total) VALUES (%s, %s)
        ON CONFLICT (order_id) DO UPDATE SET total = EXCLUDED.total;
```

### Médias codés (ADR-0018), utilisables dans les leçons et les missions

- `animation` : animation pas à pas **dessinée par la plateforme** (aucun fichier vidéo). `title`, `steps` (2 à 20) : `{caption, scene}`. Une `scene` contient `tables` (1 à 3 : `title`, `columns` ≤ 8, `rows` ≤ 12, `highlight: {rows: [i], cells: [[ligne, colonne]]}`), `arrows` facultatives (`{from: [table, ligne], to: [table, ligne], label?}`, indices **à partir de 0**, entre deux tables différentes), `counter` facultatif (`{label, value}`), `badge` facultatif (`{kind: ok | erreur | attention, text}`). L'étudiant a Lecture/Pause, étape par étape, Recommencer et une description textuelle complète.
- `mindmap` : `title`, `root: {label, children: [...]}` ; au plus **3 niveaux sous la racine** et **40 nœuds** ; libellés ≤ 80 caractères.
- `flow` : `title`, `input` (lignes en entrée), `unit` (défaut `lignes`), `steps` (2 à 8) : `{id, label, rejects?, note?}`. Un jeton parcourt le pipeline ; les compteurs acceptées / rejetées se mettent à jour. La somme des `rejects` ne dépasse pas `input`.
- `video` (toujours facultative, jamais requise pour la note) : soit `url` = lien **https d'intégration** `https://www.youtube-nocookie.com/embed/<id>` ou `https://player.vimeo.com/video/<id>` ; soit `file: media/<nom>.mp4` (≤ 50 Mo, dans le dossier `cours/media/`) avec `captions: media/<nom>.vtt` facultatif (sous-titres WebVTT, recommandés). Noms : lettres, chiffres, `-` et `_`.

- `flashcards` (ADR-0028, **leçons et révisions seulement**) : `title` facultatif (≤ 200 caractères), `cards` de **2 à 30** cartes `{front, back}` : `front` court (≤ 200 caractères), `back` ≤ 500 caractères, texte avec la mise en forme légère (`**gras**`, `` `code` ``). L'étudiant voit une carte à la fois, la retourne (clic, Espace, Entrée), passe d'une carte à l'autre (flèches), peut mélanger et noter « Je savais / À revoir » (gardé dans son navigateur, sans effet sur la note). **Les cartes sont visibles avant toute réponse : n'y mettez jamais le corrigé d'une mission.**

```yaml
data:
  kind: flashcards
  title: Mots de la qualité des données
  cards:
    - front: Doublon
      back: Deux lignes qui décrivent **la même chose**.
    - front: "`NOT NULL`"
      back: Une contrainte qui refuse les valeurs manquantes.
```

- `image` (ADR-0029, leçons et missions) : `file: media/<nom>.png|jpg|webp|svg` (dans le dossier `cours/media/`, **2 Mo au plus**, copié à l'import comme les vidéos), **`alt` obligatoire** (≤ 300 caractères : ce que montre l'image, lu par les lecteurs d'écran), `caption` facultative (≤ 300 caractères, mise en forme légère), `description` facultative comme tous les médias. L'étudiant clique sur l'image pour l'agrandir (Échap ou « Fermer » pour revenir). L'image est posée sur un fond blanc dans les deux thèmes : un schéma à traits sombres reste lisible en mode sombre. Les SVG sont des dessins : aucun script, attribut d'évènement (`onload`…), lien externe, entité ni HTML intégré (`foreignObject`) ; un SVG qui en contient est refusé à la compilation. Pas de GIF ni d'image distante.

```yaml
data:
  kind: image
  file: media/pipeline-schema.svg
  alt: "Schéma : le fichier source passe par le contrôle qualité, qui envoie les lignes valides vers la table propre et les autres vers les rejets."
  caption: Un pipeline sépare les lignes valides des rejets.
```

- `experience` (ADR-0033, ADR-0044, leçons) : ouvre une expérience interactive de l'Academy. Deux expériences : `experience: voyage` (« Le voyage d'une donnée », 9 scènes : 1 à 7 pour le pipeline, axes 2 à 4.1 ; 8 « Mesurer dans le temps », axe 4.2 ; 9 « Analyser en SQL », axe 1) et `experience: campusequip` (« Le voyage d'une location », 7 étapes, sujet CampusEquip axes 1 et 2). `scene` de départ facultative (1 à 9 pour une scène du voyage, 1 à 7 pour une étape de CampusEquip), `title` facultatif, `data_file: experiences/voyage.json` facultatif : valeurs exactes du cours (JSON objet, 200 Ko au plus), fusionnées avec les valeurs par défaut de l'expérience. Clés reconnues : `base` (état avant le lot : `orders`, `lines`, `revenue`…), `batch` (`source`, `accepted`, `rejected`, `duplicates`, `events`, `queue`, `cache`, `ttl`…), `files` (par nom : `count`, `description`, `content` des cartes sources). Une clé inconnue ou d'un autre type est ignorée. Les phrases du récit gardent les valeurs du cahier des charges (ADR-0033). `data_file` est réservé au voyage : CampusEquip a ses propres données (lots, référentiels, sujet PDF), et le compilateur refuse un `data_file` sur `experience: campusequip`.

```yaml
data:
  kind: experience
  experience: voyage
  scene: 3
  data_file: experiences/voyage.json
```

```yaml
data:
  kind: experience
  experience: campusequip
  scene: 3            # étape « La qualité »
```

- `download` (ADR-0032, leçons et missions) : fichiers du dossier `cours/downloads/` à télécharger (fiches, jeux de données, code de départ). `title` facultatif, `files` : 1 à 10 entrées `{file: downloads/<nom>, title}` ; formats **pdf, docx, zip, csv, sql, py, md**, **20 Mo au plus** par fichier (contenu vérifié : un `.pdf` doit être un PDF, `.csv/.sql/.py/.md` en UTF-8). Copiés à l'import, servis **seulement** aux étudiants inscrits dans une classe qui a le cours et à l'enseignant propriétaire, toujours en pièce jointe ; l'étudiant voit le titre, le type et la taille. Jamais de corrigé dans ces fichiers.

```yaml
data:
  kind: download
  title: Documents du bloc
  files:
    - file: downloads/fiche-sql-fenetres.pdf
      title: Fiche mémo des fonctions de fenêtre
    - file: downloads/commandes-octobre.csv
      title: Commandes d'octobre (jeu fictif)
```

Exemple (extrait de `docs/examples/demo-course/10-module-demo.md`) :

```yaml
data:
  kind: animation
  title: "Jointure orders et order_items : 70 DH deviennent 100 DH"
  steps:
    - caption: Deux commandes, une ligne chacune. Les frais attendus font 30 + 40 = 70 DH.
      scene:
        tables:
          - title: orders (grain commande)
            columns: [order_id, shipping_fee]
            rows: [[C-101, 30], [C-102, 40]]
        counter: {label: Total attendu, value: 70 DH}
    - caption: Après la jointure, une ligne par article. Les 30 DH de C-101 apparaissent deux fois.
      scene:
        tables:
          - title: Résultat de la jointure
            columns: [order_id, item_id, shipping_fee]
            rows: [[C-101, I-1, 30], [C-101, I-2, 30], [C-102, I-3, 40]]
            highlight: {cells: [[0, 2], [1, 2]]}
        counter: {label: SUM(shipping_fee), value: 100 DH}
        badge: {kind: erreur, text: Les frais de C-101 sont comptés deux fois}
```

## 7. Exécution de code préconfiguré (`run`)

Dans certaines missions, l'étudiant clique « Exécuter » et voit le **vrai résultat**, sans rien installer. La réponse notée reste un choix ; le code sert à observer et comprendre. `run` : 1 à 4 entrées, `id` unique dans la mission (`a-z0-9-`), `label` ≤ 120 caractères, code ≤ 60 lignes.

- **SQL** (`{id, label, sql}`) : exécutée **à la demande** sur la **base de laboratoire** (PostgreSQL 16, données de `datasets/shopflow-lab.sql`, lecture seule, 3 secondes, 200 lignes affichées au plus). Seules les requêtes écrites dans le cours sont exécutables ; l'écriture libre est réservée à `sql_challenge`. `EXPLAIN ANALYZE` est permis.
- **`datasets/shopflow-lab.sql`** : instructions `CREATE TABLE` / `INSERT` **sans préfixe de schéma** (le fichier est chargé dans le schéma `lab`, qui est vidé avant chaque import) ; pas de commande d'administration (`COPY … PROGRAM`, `ALTER ROLE`… sont refusés). Données **fictives** uniquement. Sans ce fichier, la base garde son contenu (au départ : un petit jeu de démonstration `orders`, `order_items`, `customers`).
- **Plusieurs schémas (ADR-0032)** : déclarez-les dans l'en-tête `00-cours.md` avec `lab_schemas: [shopflow, support, perf]` (8 au plus ; ni `public`, ni `lab`, ni `pg_…`). Placez autant de fichiers `datasets/*.sql` que nécessaire : ils sont exécutés **dans l'ordre des noms** (`01-shopflow.sql`, `02-support.sql`, `03-perf.sql`…), chacun avec `search_path = lab` au départ ; créez vos schémas (`CREATE SCHEMA IF NOT EXISTS shopflow;`) et préfixez les tables (`shopflow.orders`). Tous les schémas du cours sont **vidés avant chaque import**. Un schéma créé mais non déclaré refuse tout le jeu de données. Les requêtes des étudiants et des `run` cherchent d'abord dans `lab`, puis dans les schémas déclarés (`search_path`) : `SELECT * FROM orders` lit `lab.orders` si elle existe, sinon `shopflow.orders`. Une table du kit qui porte le même nom qu'une table du cours ne la masque donc jamais ; pour lire celle du kit, écrivez son schéma (`shopflow.orders`).
- **Index et partitions** : seules les données du cours peuvent en créer (`CREATE INDEX`, `PARTITION BY`, `ANALYZE` dans `datasets/*.sql`). Les étudiants ne peuvent ni créer d'index ni modifier une partition ; comparez les plans avec des `run` préconfigurés, par exemple `EXPLAIN (ANALYZE, BUFFERS) SELECT … FROM perf.events WHERE day = DATE '2026-10-03'`. Options d'`EXPLAIN` permises : `ANALYZE`, `BUFFERS`, `COSTS`, `VERBOSE`, `TIMING`, `SUMMARY`, `SETTINGS`, `WAL` (pas `FORMAT`). Le plan s'affiche en texte indenté.
- **Python** (`{id, label, python}`) : exécuté **une fois, lors de la compilation sur le Mac**, dans un conteneur jetable sans réseau (Python 3.12, pandas 2.2.3 ; mémoire 256 Mo, 20 secondes) dont le répertoire de travail est `datasets/python/` (en lecture seule : lisez `"clients.csv"`, n'écrivez que dans `/tmp`). Seule la **sortie standard** (`print`) est conservée (20 000 caractères au plus) ; l'étudiant la révèle en cliquant « Exécuter ». Pas de Python libre écrit par les étudiants : proposez des variantes sous forme de plusieurs extraits.
- Le compilateur exécute chaque requête et chaque extrait ; un échec est une **erreur avec fichier et ligne** (par exemple `relation "ordres" does not exist`).

## 8. Bonus

- Les missions `bonus: true` peuvent se placer dans n'importe quel bloc (disponibles dès que le bloc est ouvert) ou dans un dernier bloc `## Bloc : Bonus` du module.
- Les bonus ne pénalisent jamais la note principale ; ils rapportent des points bonus affichés à part.
- Pistes : `sql_challenge`, PERCENT_RANK, CTE récursives, index partiels PostgreSQL contre MySQL, partitionnement, variantes Python plus avancées.

## 9. Contrôles du compilateur

Erreurs avec **fichier et numéro de ligne** si : champ obligatoire manquant ; leçon sans `body` ni structure ; champ de leçon structurée sur une mission ; `objective` sur plusieurs lignes ; `key_terms` en double ; `kind` ou `data.kind` inconnu ou pas encore livré ; objectif non déclaré ; prérequis vers une mission suivante ; slug dupliqué ; clé de réponse incohérente ; HTML ou lien non HTTPS ; texte trop long ; requête `run` qui échoue sur la base de laboratoire ; extrait Python qui échoue ou dépasse le temps ; objectif déclaré mais couvert par aucune mission.

Résumé produit : modules, blocs, leçons, missions, bonus, points par module et par bloc (principal et bonus), durée estimée (missions principales et leçons), objectifs couverts.

Avertissements (non bloquants) : scénario hors de 40 à 90 mots, mission sans `explanation`, paragraphe de plus de 80 mots (`body`, `hook`, `example`, `practice`, `explanation`), `objective` de plus d'une phrase, tableau mal formé dans `body` (ligne exacte du tableau), bloc dont les missions principales ne font pas 10 à 20 minutes.

## 10. Journal des changements de syntaxe

| Date | Changement |
|---|---|
| 30/10/2026 | Tableaux Markdown simples dans `body` (en-tête, séparation `\| --- \|`, alignement facultatif, 12 colonnes, 100 lignes) ; avertissement pour un tableau mal formé. ADR-0022. |
| 28/10/2026 (sprint 2, M) | `data.kind: flashcards` (leçons et révisions, 2 à 30 cartes `{front, back}`, `title` facultatif) et nouvel élément non noté `### Révision :` (`kind: review`), compté comme une leçon. ADR-0028. |
| 28/10/2026 (sprint 2, N) | `data.kind: image` (`file: media/<nom>.png|jpg|webp|svg`, ≤ 2 Mo, `alt` obligatoire, `caption` facultative), copiée à l'import. Coloration Catppuccin des blocs `code`, des `run` et de l'éditeur du `sql_challenge` (aucun changement de syntaxe). ADR-0029. |
| 29/10/2026 (sprint 3, Q) | `data.kind: experience` (`experience: voyage`, `scene`, `data_file: experiences/voyage.json`). ADR-0033. |
| 29/10/2026 (sprint 3, Q2) | Application du voyage intégrée ; clés de `voyage.json` : `base`, `batch`, `files`. ADR-0033. |
| 31/10/2026 | `experience: campusequip` (« Le voyage d'une location », étapes 1 à 7, sans `data_file`). ADR-0044. |
| 08/11/2026 | `experience: voyage` : 9 scènes (8 « Mesurer dans le temps », 9 « Analyser en SQL »). `scene` de 1 à 9 pour le voyage, toujours 1 à 7 pour CampusEquip. ADR-0033. |
| 29/10/2026 (sprint 3, S) | En-tête `lab_schemas: [...]` et plusieurs `datasets/*.sql` (ordre des noms) ; `EXPLAIN (ANALYZE, BUFFERS, …)` ; nouveau `data.kind: download` (`cours/downloads/`, 20 Mo). ADR-0032. |
| 28/10/2026 (sprint 2, G2) | `category` facultatif pour chaque objectif de l'en-tête (sinon déduite du préfixe `SQL-`, `PY-`, `BLOC-`). L'étudiant voit l'objectif de chaque bloc ouvert en une phrase, jamais un code. ADR-0022b. |
| 28/10/2026 (sprint 2, G) | Leçon structurée : `objective`, `hook`, `key_terms`, `example`, `practice` (facultatifs, leçons seulement ; `body` seul reste valable). `data.description` pour tous les médias. Mise en forme légère (`**gras**`, `` `code` ``, listes `- ` et `1. `, `### ` dans `body`). ADR-0022. |
| 28/10/2026 (sprint 2, A) | `## Bloc : <titre>` accepté comme synonyme de `## Chapitre :`. Les blocs nouvellement importés arrivent fermés. |
| 28/10/2026 (sprint 2, C) | Exécution livrée : `run` SQL (base de laboratoire, à la demande), `run` Python (exécuté à la compilation sur le Mac, sortie stockée), `sql_challenge` (corrigé par comparaison de résultats). `datasets/shopflow-lab.sql` chargé à l'import ; `datasets/python/` = répertoire de travail des extraits. Les échecs d'exécution sont des erreurs avec fichier et ligne. |
| 28/10/2026 (sprint 2, F) | Livrés : `data.kind` `animation`, `mindmap`, `flow`, `video` (`url` youtube-nocookie.com / player.vimeo.com, ou `file` + `captions` dans `cours/media/`). |
| 28/10/2026 (sprint 2, D) | Livrés : `lesson` (`body`, « J'ai compris »), `data.kind` `line_chart`, `code`, `comparison` (avec `title` de chaque côté), `title` facultatif d'un `table`. `run` et `sql_challenge` acceptés et stockés (exécution en partie C). Introduction de module = première ligne sous `# Module :`. Fichiers réservés ignorés. |

## Règles contre le clic au hasard (ADR-0027)

Ces règles ne s'écrivent pas dans le cours : elles se règlent dans « Mon cours » → « Règles », par cours. Conséquences pour l'auteur : les points dégressifs ne touchent que les missions principales (jamais `bonus: true`) ; la lecture minimale se calcule sur les mots de la leçon (200 mots par minute, entre 10 et 60 s), d'où l'intérêt de leçons courtes ; une `explanation` et des indices utiles comptent davantage, car l'étudiant les voit pendant la pause après une erreur.
