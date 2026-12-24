# Échos du Panthéon

**Deckbuilder rogue-like en pixel art où s'affrontent les mythes grecs, égyptiens, bouddhistes et japonais.**

▶ **Jouer dans le navigateur : https://mathiskairis.github.io/echos-du-pantheon/**

Pas d'installation, pas de compte : le jeu tourne sur ordinateur, tablette et téléphone. La progression est enregistrée dans le navigateur.

![Combat contre le Cobra royal et le Lion de Némée](docs/images/combat.png)

---

## Le principe

Vous choisissez un héros, puis vous montez étage par étage jusqu'au boss final. Chaque combat se joue avec un **deck de cartes** qui grandit au fil de la partie :

1. **Votre tour.** Vous avez 3 points d'énergie. Chaque carte coûte de l'énergie (le chiffre en haut à gauche) : attaquer, vous protéger avec de l'armure, affaiblir l'ennemi…
2. **Lisez l'ennemi.** Au-dessus de chaque ennemi, une icône annonce ce qu'il fera à son prochain tour (attaque et dégâts, armure, malédiction…). Préparez-vous en conséquence.
3. **Fin du tour.** Les ennemis agissent. Votre armure disparaît au début de votre tour suivant.
4. **Les cartes non jouées restent en main.** Au tour suivant, vous complétez votre main jusqu'à 5 cartes (10 cartes au maximum). Garder une carte pour plus tard est une vraie stratégie.

Entre les combats, vous choisissez votre chemin sur une carte à embranchements : élites, autels de repos, marchand, oracle (événements) et trésors. Si vous mourez, la partie recommence, mais vous gardez les **Éclats divins** gagnés.

Le **Grimoire** (bouton en haut de l'écran) explique chaque notion au moment où vous la découvrez. Vous pouvez le rouvrir à tout moment.

### Arène 2,5D de Chronos

Le combat final utilise des calques de décor, un sol en perspective, une horloge et des éléments de premier plan. La souris déplace légèrement les plans. Les impacts animent la caméra et la seconde phase modifie l'éclairage. Le réglage système de réduction des animations est respecté. Sur écran tactile étroit, la main de cartes défile horizontalement dans cette arène.

Cette présentation concerne actuellement Chronos. Les règles et les autres arènes restent inchangées.

| Choix du héros | Carte du monde | Boss final |
|---|---|---|
| ![Écran titre](docs/images/titre.png) | ![Carte à embranchements](docs/images/carte.png) | ![Chronos, Maître du ciel](docs/images/boss.png) |

## Contenu

### 5 héros

| Héros | Origine | PV | Style de jeu | Déblocage |
|---|---|---|---|---|
| **Hoplite d'Athéna** | Grèce | 90 | Armure épaisse, Force et coups dévastateurs | Dès le départ |
| **Prêtresse d'Anubis** | Égypte | 74 | Malédictions qui rongent les ennemis tour après tour | 8 Éclats divins |
| **Moine du Lotus** | Himalaya | 78 | Accumule la Sérénité (armure automatique) et l'énergie | 18 Éclats divins |
| **Samouraï du Soleil levant** | Japon | 84 | Ses coups grandissent avec le nombre de cartes gardées en main | 30 Éclats divins |
| **Berserker d'Odin** | Scandinavie | 76 | Paie ses cartes en PV ; plus il est blessé, plus il frappe fort | 45 Éclats divins |

### 3 actes, 21 étages

Le gardien de chaque acte est tiré au hasard à chaque partie.

| Acte | Étages | Boss possibles |
|---|---|---|
| **I. Les sables des dieux** | 8 étages + boss | Apophis, Serpent du Chaos · Hydre de Lerne |
| **II. Le monde des morts** | 6 étages + boss | Yama, Roi des Enfers · Spectre de Naraka |
| **III. Les cieux de Chronos** | 4 étages + boss | Chronos, Maître du ciel |

### Choix et découvertes

- Choisissez un protecteur divin sur l'écran titre : un bonus à chaque combat, contre 10 PV max.
- Jouez une carte en cliquant dessus, ou en la **glissant sur un ennemi** (sur votre héros pour l'armure et les pouvoirs).
- En combat, **glissez une carte sur une autre** : certaines paires fusionnent (1 énergie) en une carte plus puissante, jusqu'à la fin du combat. 20 recettes à découvrir, 4 par héros.
- Chez le marchand, fusionnez certaines paires de reliques contre de l'or.
- Les pactes échangent des PV maximum contre de l'or et des Éclats divins.
- Après l'acte I, chaque héros reçoit sa carte légendaire. Les boss changent d'intentions à mi-vie.
- Le Codex conserve les cartes, fusions, reliques, ennemis et succès découverts au fil des parties.

### En chiffres

- **88 cartes**, dont 5 légendaires, améliorables à l'autel
- **28 ennemis**, dont 5 boss
- **33 reliques**, dont 3 issues de fusion et 10 à combos (fusion gratuite, carte jouée deux fois, énergie gardée…), **5 potions**, **9 événements**
- **12 effets** : Force, Faiblesse, Vulnérable, Malédiction, Sérénité, Épines…

<details>
<summary>Liste des ennemis</summary>

| Type | Ennemis |
|---|---|
| Acte I | Harpie, Scarabée géant, Preta affamé, Momie, Satyre, Méduse, Tengu, Chacal des sables, Cobra royal, Lion de Némée |
| Acte II | Ombre errante, Oni de Naraka, Cerbère, Gashadokuro (et des revenants de l'acte I) |
| Acte III | Astrel des cieux, Moire céleste, Archonte solaire |
| Élites | Cyclope, Sphinx, Asura aux six bras, Ammit la Dévoreuse, Minotaure, Gardien des chaudrons (acte II seulement) |
| Boss | Acte I : Apophis ou Hydre de Lerne · Acte II : Yama ou Spectre de Naraka · Acte III : Chronos |

</details>

### Rejouabilité

- **Éclats divins** : gagnés à chaque partie, victoire ou défaite. Ils débloquent les héros et achètent des **Bénédictions** permanentes (PV en plus, or de départ, relique au départ).
- **Ascension** : après une victoire, 10 niveaux de difficulté cumulatifs se débloquent, un par un. Les élites, les ennemis et les boss deviennent plus coriaces. Chaque niveau rapporte des Éclats en plus.
- **Défi du jour** : la même partie pour tout le monde ce jour-là (même héros, même carte, mêmes tirages), sans Bénédictions. Le meilleur résultat du jour est retenu.

## Commandes

| Action | Souris / tactile | Clavier |
|---|---|---|
| Jouer une carte | Cliquer la carte, puis la cible | `1` à `9` ou `0` pour la carte, puis le numéro de la cible |
| Annuler une sélection | Clic droit ou appui long | `Échap` |
| Finir le tour | Bouton « Fin du tour » | `E` |
| Feuilleter le Grimoire | Flèches à l'écran | `←` `→`, `Échap` pour fermer |

Dans les **réglages** (⚙) : vitesse du tour ennemi (Normale, Rapide, Instantanée). Le bouton 🔊 coupe le son.

## Lancer le jeu en local

Le jeu est écrit en HTML, CSS et JavaScript, sans dépendance ni étape de build.

```bash
git clone https://github.com/MathisKairis/echos-du-pantheon.git
cd echos-du-pantheon
python3 -m http.server 8000   # puis ouvrir http://localhost:8000
```

Vous pouvez aussi ouvrir directement `index.html` dans le navigateur.

## Structure du projet

| Chemin | Rôle |
|---|---|
| `index.html` | Page unique ; charge les scripts dans l'ordre ci-dessous |
| `src/data.js` | Toutes les données de jeu : effets, cartes, héros, reliques, ennemis, rencontres, actes, Ascension, événements, potions, Bénédictions |
| `src/fusion.js` | Recettes de fusion et cartes créées |
| `src/book.js` | Les 12 pages du Grimoire et le moment où chacune s'ouvre |
| `src/sfx.js` | Sons synthétisés (Web Audio, aucun fichier audio) |
| `src/rules.js` | Calcul des dégâts et hasard reproductible |
| `src/game.js` | Moteur : combat, carte du monde, écrans, sauvegarde |
| `style.css` | Mise en page et animations (s'adapte du téléphone au grand écran) |
| `assets/sprites/` | Sprites pixel art (héros, ennemis, cartes, reliques, décors) |
| `spritecook-assets.json` | Identifiants SpriteCook de chaque sprite, pour régénérer ou décliner une image |
| `tests/` | Tests automatisés Playwright |
| `docs/` | Captures du README, spécifications et plans de développement |

**Sauvegarde.** Tout est stocké dans le `localStorage` du navigateur, sous la clé `edp-meta-v1` : Éclats, Bénédictions, Ascension, réglages, Défi du jour, pages du Grimoire lues. Une sauvegarde abîmée ou ancienne est corrigée au chargement au lieu de bloquer le jeu.

La partie en cours dispose aussi d'un point de reprise sous `edp-run-v1`, enregistré au retour sur la carte après chaque étape résolue. Le bouton « Reprendre la partie » restaure le deck, la carte et le hasard. Une interruption pendant un combat ou un choix reprend au dernier point enregistré.

## Ajouter du contenu

Presque tout se fait dans `src/data.js`, sans toucher au moteur.

**Une carte.** Ajoutez une entrée dans `CARDS` :

```js
lance: { name: 'Lance de Persée', cost: 1, type: 'attaque', rarity: 'commune', pool: 'hoplite', target: 'enemy',
  v: 9, vu: 12, desc: v => `Inflige ${v} dégâts.`, play: (g, v) => g.attack(v) },
```

- `v` est la valeur de base et `vu` la valeur après amélioration.
- `pool` est le héros qui peut obtenir la carte.
- `target` vaut `enemy`, `all` ou `self`.

L'image attendue est `assets/sprites/card_<id>.png`. Le champ `art: '<autre id>'` permet de réutiliser l'illustration d'une autre carte. Si l'image manque, une illustration de remplacement s'affiche.

**Un ennemi.** Ajoutez une entrée dans `ENEMIES` avec ses PV (`hp: [min, max]`) et sa liste d'intentions, jouées en boucle. Une intention peut contenir :
- `a` : dégâts, avec `h` pour le nombre de coups ;
- `b` : armure ;
- `s` : Force ;
- `heal` : soin ;
- `weak`, `vuln`, `poison` : effets appliqués au héros.

Placez-le ensuite dans une rencontre (`ENCOUNTERS` pour l'acte I, `ACTS[1]` pour l'acte II). Le sprite attendu est `assets/sprites/enemy_<id>.png`, avec l'ennemi tourné vers la gauche.

**L'équilibrage.** Tous les réglages sont commentés en haut de leur bloc dans `src/data.js` :
- `SCALING` : montée en puissance par étage ;
- `SHARDS` : gain d'Éclats ;
- `ASCENSION` : niveaux de difficulté.

## Tests

Les tests lancent le vrai jeu dans Chromium, avec Playwright, et jouent des parties automatiques.

```bash
cd tests
npm install
npx playwright install chromium
npm test            # suite complète, quelques minutes
npm run test:long   # 10 parties complètes jusqu'au boss final, environ 15 minutes
npm run balance -- 2 # deux simulations par héros avec un bot simple
```

| Fichier | Ce qu'il vérifie |
|---|---|
| `smoke.js` | Parties aléatoires complètes, sans erreur JavaScript ni écran bloqué |
| `book-data.js`, `book.js`, `qa-book.js` | Le Grimoire : contenu cohérent avec les données, ouverture au bon moment |
| `layout.js` | Pas de chevauchement, du téléphone au grand écran |
| `juice.js` | Animations et retours visuels |
| `confort.js` | Annulation, vitesse du tour ennemi, statistiques de fin |
| `rejouabilite.js` | Montée en puissance, Ascension, acte II, Défi du jour, anciennes sauvegardes |
| `main.js` | Cartes gardées en main d'un tour à l'autre |
| `combos.js` | Cartes combo (Réserve de guerre, Contagion, Patience, Dernier souffle) |
| `boss.js` | Boss tiré au hasard par acte, stable pendant l'acte et identique pour un même Défi du jour |
| `checkpoint.js`, `status.js` | Reprise, annulation des dépenses et durée des statuts |

Pour déboguer, ajoutez `#debug` à l'adresse du jeu. L'objet `window.__edp` est alors exposé dans la console : `debugCombat(['cyclope'])`, `act2()`, `yama()`…

## Publication

Le site est publié par **GitHub Pages** depuis la branche `main`. Chaque push sur `main` met le jeu en ligne en une minute environ. Le développement se fait sur des branches dédiées, fusionnées dans `main` une fois les tests passés.

## Crédits

- Conception et direction : [MathisKairis](https://github.com/MathisKairis)
- Sprites : générés avec [SpriteCook](https://spritecook.ai) ; les identifiants sont listés dans `spritecook-assets.json`
- Code, équilibrage et tests : développés avec Claude Code
