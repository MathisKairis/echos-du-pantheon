# Livre tutoriel + passe visuelle — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un joueur débutant comprend comment jouer grâce à un livre illustré qui s'ouvre au bon moment, et l'interface ne se chevauche jamais, s'adapte à l'écran et donne une sensation fluide et satisfaisante.

**Architecture:** Jeu HTML/JS vanilla sans build. Les pages du livre sont des données (`src/book.js`), l'UI et les déclencheurs vivent dans `src/game.js`. Les tests sont des scripts Playwright (Chromium headless) dans `tests/` qui pilotent `index.html` en `file://`.

**Tech Stack:** HTML, CSS, JavaScript ES2020, Playwright 1.49.1 (dev uniquement), WebAudio pour les sons.

**Spec:** `docs/superpowers/specs/2026-12-02-livre-tutoriel-design.md` + demande joueur (2e phase) : « rien ne se chevauche, tout s'adapte, fluide, trop cool ».

## Global Constraints

- Aucune dépendance runtime, aucune étape de build : `index.html` doit marcher ouvert directement et sur GitHub Pages.
- Pas de nouvelle génération SpriteCook : le livre réutilise les sprites de `assets/sprites/`.
- Textes en français, tutoiement dans le livre, phrases courtes, mots-clés colorés via la fonction `kw()` existante.
- Pages vues persistées dans la méta localStorage (`edp-meta-v1`, champ `book: string[]`) ; tout accès localStorage reste dans try/catch.
- L'encart `.tuto` du brouillon est supprimé (remplacé par le livre).

## Review Focus

- Plusieurs déclencheurs simultanés (1er combat = pages 3, 4, 5) : elles s'enchaînent dans **une seule** fenêtre, jamais empilées.
- Livre ouvert pendant le tour ennemi ou une animation : le jeu ne doit pas accepter de clics derrière (modale bloque) et ne pas planter.
- localStorage indisponible (navigation privée) : le livre s'ouvre quand même, simplement à chaque partie.
- Petit écran (390×844) et écran bas (1024×640) : main, ennemis et HUD sans chevauchement ni scroll horizontal.
- Main pleine (10 cartes) et combat à 2 ennemis + boss : aucune carte ni barre de vie ne sort de l'écran.

---

### Task 1: Valider et commiter le brouillon (contenu + lisibilité)

**Files:**
- Create: `tests/package.json` (devDependency `playwright@1.49.1`, script `"test": "node smoke.js && node book.js && node layout.js"`)
- Create: `tests/smoke.js`
- Modify: `.gitignore` (ajouter `tests/node_modules/`)
- Modify: `src/game.js` (retirer le bloc `.tuto` et `meta.tuto`), `style.css` (retirer `.tuto`)

**Interfaces:**
- Produces: `tests/helpers.js` → `async function openGame(viewport, meta?)` renvoie `{ browser, page, errors }` (errors = pageerror + console.error) ; `async function botStep(page)` joue une action aléatoire valide sur l'écran courant (logique de `bot.js` du scratchpad).

- [ ] **Step 1: Écrire `tests/smoke.js`** : 3 parties bot (hoplite, prêtresse, moine, méta `earned: 100`), assertions : `errors.length === 0`, aucun `.spr-ph` rencontré sur aucun écran (= aucun sprite manquant), au moins une fois chacun des écrans `combat, reward, map, end`.
- [ ] **Step 2: Lancer** `cd tests && npm i && node smoke.js` → attendu : FAIL tant que `.tuto` existe (pas d'erreur) — sinon PASS ; corriger toute erreur trouvée.
- [ ] **Step 3: Supprimer `.tuto`** (HTML dans `renderCombat`, handler `tuto-ok`, champ `tuto` de `META0`, CSS).
- [ ] **Step 4: Relancer** `node smoke.js` → PASS (0 erreur, 0 placeholder).
- [ ] **Step 5: Commit** `feat: nouveau contenu (cartes, ennemis, reliques, potions, événements) + aides de lisibilité`.

### Task 2: Données du livre

**Files:**
- Create: `src/book.js` ; Modify: `index.html` (charger `src/book.js` après `data.js`, avant `game.js`)

**Interfaces:**
- Produces: `const BOOK = [{ id: string, title: string, art: string[] /* ids de sprites */, html: string, trigger: string }]` — 12 entrées dans l'ordre de la spec, ids : `quete, chemin, cartes, ennemi, armure, effets, recompense, autel, marchand, oracle, tresors, eclats`. Triggers : `map` (quete, chemin), `combat` (cartes, ennemi, armure), `status` (effets), `reward`, `rest`, `shop`, `event`, `loot` (tresors), `end` (eclats).

- [ ] **Step 1:** Rédiger les 12 pages (2-4 phrases, tutoiement, chiffres concrets : 3 énergie, 5 cartes, ⚔ 8 = 8 dégâts, l'armure disparaît au début de ton tour, etc.).
- [ ] **Step 2:** Vérifier `node -e` : charger data.js + book.js dans un `vm`, assert `BOOK.length === 12`, ids uniques, chaque sprite de `art` existe dans `assets/sprites/`.
- [ ] **Step 3: Commit** `feat: contenu du livre tutoriel`.

### Task 3: Livre — UI, déclencheurs, bouton 📖

**Files:**
- Modify: `src/game.js`, `style.css` ; Create: `tests/book.js`

**Interfaces:**
- Consumes: `BOOK` (Task 2), `openGame` (Task 1).
- Produces dans `game.js` : `bookTrigger(trigger: string, then?: () => void)` — ouvre en une seule fenêtre toutes les pages non vues de ce trigger puis appelle `then` à la fermeture (immédiatement si rien à montrer) ; `openBook(startId?: string)` — mode lecture avec sommaire ; `meta.book: string[]`. Élément racine : `.book` (modale), boutons `#book-prev`, `#book-next`, `#book-ok`, `#btn-book` (HUD + titre), `#book-reset`.

- [ ] **Step 1: Écrire `tests/book.js`** : (a) méta vierge → choisir hoplite → `.book` visible avec titre « Ta quête », `#book-next` → « Le chemin », `#book-ok` ferme ; (b) recharger la page et relancer une partie → pas de `.book` auto sur la carte ; (c) entrer en combat → une seule `.book` avec 3 pages (`3 / 3` visible en dernière page) ; (d) `#btn-book` ouvre le sommaire listant 12 titres ; (e) avec `localStorage` qui throw (`page.addInitScript` qui remplace `Storage.prototype.setItem` par un throw) → le livre s'ouvre, 0 erreur.
- [ ] **Step 2: Lancer** `node tests/book.js` → FAIL (`.book` introuvable).
- [ ] **Step 3: Implémenter** la modale livre (double page parchemin : gauche = sprites `art`, droite = titre + `kw(html)` ; pied `◀ n / N ▶ [Compris !]`), `bookTrigger` appelé dans `showMap` (map), `startCombat` après rendu (combat, bloque les clics via la modale), `G.apply` 1er statut sur le joueur ou un ennemi (status), `winCombat` (reward), `showRest/showShop/showEvent`, `addRelic`/`givePotion` hors relique de départ (loot), `endRun` (end). Sommaire : pages non vues marquées « à découvrir » mais lisibles. `#book-reset` vide `meta.book`.
- [ ] **Step 4: Relancer** `node tests/book.js` et `node tests/smoke.js` (le bot ferme `.book` via `#book-ok`) → PASS.
- [ ] **Step 5: Commit** `feat: livre tutoriel illustré (pages au bon moment + bouton 📖)`.

### Task 4: Mise en page sans chevauchement, adaptative

**Files:**
- Modify: `style.css`, `src/game.js` (calcul d'overlap de la main selon la largeur réelle) ; Create: `tests/layout.js`

**Interfaces:**
- Consumes: `openGame` (Task 1).

- [ ] **Step 1: Écrire `tests/layout.js`** : pour chaque viewport `1920×1080, 1280×800, 1024×640, 390×844`, forcer via `page.evaluate` un combat boss puis un combat 2 ennemis avec main de 10 cartes (hook de debug `window.__edp.debugCombat(ids, handSize)` exposé seulement si `location.hash === '#debug'`). Assertions : `document.documentElement.scrollWidth <= innerWidth` ; aucune intersection de rectangles entre `.hand`, chaque `.foe`, `.player`, `.hud`, `.bottom .side` ; chaque `.card`, `.bar`, `.intent` entièrement dans le viewport (sauf carte survolée) ; écran titre, carte, boutique : aucun élément interactif hors viewport sans scroll vertical possible.
- [ ] **Step 2: Lancer** → FAIL attendu sur 1024×640 et 390×844.
- [ ] **Step 3: Corriger** : tailles fluides avec `clamp()` et unités `vh/vw` (sprites, cartes, orbe), arène en grille qui réduit les unités quand la hauteur manque, overlap de main calculé depuis `hand.clientWidth`, HUD sur 2 lignes sous 860 px, sommaire du livre et boutique scrollables.
- [ ] **Step 4: Relancer** `node tests/layout.js` → PASS aux 4 tailles ; captures d'écran sauvegardées pour relecture visuelle.
- [ ] **Step 5: Commit** `fix: mise en page adaptative sans chevauchement`.

### Task 5: Fluidité et « juice »

**Files:**
- Create: `src/sfx.js` (WebAudio, sons synthétisés, pas de fichiers) ; Modify: `src/game.js`, `style.css`, `index.html`

**Interfaces:**
- Produces: `SFX.play(name: 'card'|'hit'|'block'|'heal'|'poison'|'coin'|'page'|'win'|'lose'|'click')`, `SFX.muted: boolean` persisté dans la méta (`meta.mute`), bouton `#btn-mute` dans le HUD et le titre.

- [ ] **Step 1:** Animations : carte jouée qui vole vers la cible (clone positionné en `fixed`, 250 ms) avant l'effet ; secousse d'écran proportionnelle aux gros dégâts (≥ 15) ; barre de vie avec traînée blanche qui rattrape ; ennemi vaincu qui se dissout ; pioche distribuée en éventail (stagger 40 ms) ; transitions d'écran en fondu 180 ms ; boutons avec feedback sonore. Respecter `prefers-reduced-motion` (désactive secousse/vol).
- [ ] **Step 2:** Le rendu de combat ne doit pas rejouer les animations d'entrée à chaque action (ne les déclencher que sur les nouvelles cartes / nouveaux états).
- [ ] **Step 3: Vérifier** `cd tests && npm test` → PASS (smoke, book, layout) ; relire les captures 1280×800 et 390×844.
- [ ] **Step 4: Commit + push** `feat: animations, sons et transitions` ; vérifier que `https://mathiskairis.github.io/echos-du-pantheon/` sert la nouvelle version (curl, recherche de `book.js`).
