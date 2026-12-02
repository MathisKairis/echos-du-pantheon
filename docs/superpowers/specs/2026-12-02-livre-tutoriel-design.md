# Livre tutoriel « Le Grimoire du Panthéon » — design

## Intention
Retour de test : après le choix du héros, trop d'informations non expliquées, on ne comprend pas comment jouer.
Le joueur veut des **mini-pages façon livre**, illustrées, qui vulgarisent les règles.

## Approches considérées
- A. Tout le livre d'un coup avant la 1re partie — simple, mais on oublie ce qu'on n'a pas encore vu.
- **B. Une page s'ouvre la première fois qu'on découvre la chose (choisi)** + C. bouton 📖 toujours accessible pour tout relire.
- C seul — un débutant ne l'ouvre jamais.

**Choix du joueur : B + bouton livre.**

## Comportement
- Chaque page a un **déclencheur** (1re fois qu'on voit l'écran / la mécanique). Elle s'ouvre par-dessus le jeu, le jeu attend.
- Si plusieurs pages se déclenchent ensemble (1er combat), elles s'enchaînent avec ◀ ▶ (max 3 d'affilée).
- Pages vues mémorisées (localStorage, dans la méta) → ne se rouvrent plus jamais automatiquement.
- Bouton **📖 Livre** dans le HUD et sur l'écran titre : sommaire de toutes les pages ; les pages pas encore découvertes sont visibles mais marquées « à découvrir » (contenu lisible quand même — pas de frustration).
- Option « Revoir le tutoriel » dans le livre (remet à zéro les pages vues).

## Contenu (phrases courtes, tutoiement, zéro jargon non expliqué)
| # | Page | Déclencheur | Illustration (sprites existants) |
|---|------|-------------|------|
| 1 | Ta quête | 1re carte du monde | Apophis |
| 2 | Le chemin | 1re carte du monde | icônes de la légende |
| 3 | Jouer des cartes | 1er combat | une carte + l'orbe d'énergie |
| 4 | Lire l'ennemi | 1er combat | ennemi + bulle d'intention ⚔ |
| 5 | L'armure | 1er combat | carte Parade + badge 🛡 |
| 6 | Les effets | 1er effet appliqué (Malédiction, Faiblesse…) | pastilles d'effets |
| 7 | Après le combat | 1er écran de victoire | carte + or |
| 8 | L'autel | 1er autel | autel |
| 9 | Le marchand | 1re boutique | marchand |
| 10 | L'oracle | 1er événement | puits |
| 11 | Reliques & potions | 1re relique ou potion gagnée | ankh + nectar |
| 12 | Mort & Éclats divins | 1re fin de partie | héros + éclats |

## Look
Livre ouvert sur parchemin : page gauche = illustration pixel art, page droite = titre + 2-4 phrases avec mots-clés colorés.
Pied : `◀  3 / 12  ▶   [Compris !]`. Pas de nouvelle génération SpriteCook (réutilise les sprites existants).

## Ce qu'on garde du brouillon déjà écrit
Nouveau contenu (cartes, ennemis, reliques, potions, événements) + aides de lisibilité (infobulles, mots-clés colorés,
dégâts réels, intention en clair, bannières de tour, raccourcis). **L'encart « Comment jouer » du combat est remplacé par le livre.**

## Non-objectifs
Pas de tutoriel interactif forcé (« clique ici »), pas de voix/animation complexe.

## Laissé au constructeur
Formulations exactes des pages, mise en page fine, ordre d'enchaînement.
