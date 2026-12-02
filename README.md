# Échos du Panthéon

Deckbuilder rogue-like en pixel art où se mêlent les mythologies grecque, égyptienne et bouddhiste.
HTML + JavaScript, sans dépendance ni étape de build.

## Lancer le jeu

Ouvrir `index.html` dans un navigateur, ou servir le dossier :

```bash
python3 -m http.server 8000   # puis http://localhost:8000
```

## Contenu (V1)

- **3 héros** : Hoplite d'Athéna (armure / force), Prêtresse d'Anubis (malédiction = poison), Moine du Lotus (sérénité / énergie)
- **34 cartes**, améliorables à l'autel ou via certains événements
- **Carte à embranchements** : 8 étages + boss (combat, élite, autel, marchand, oracle, trésor)
- **10 ennemis** dont 3 élites (Cyclope, Sphinx, Asura) et un boss : Apophis, Serpent du Chaos
- **14 reliques**, 5 événements
- **Méta-progression** (localStorage) : les Éclats divins débloquent les héros et achètent des Bénédictions

## Structure

| Fichier | Rôle |
|---|---|
| `src/data.js` | Toutes les données : cartes, héros, ennemis, reliques, événements |
| `src/game.js` | Moteur : combat, carte, écrans, méta |
| `style.css` | Style |
| `assets/sprites/` | Sprites pixel art générés avec SpriteCook |
| `spritecook-assets.json` | Manifeste des `asset_id` SpriteCook (pour régénérer / dériver des sprites) |

Ajouter une carte : une entrée dans `CARDS` (`src/data.js`) + une image `assets/sprites/card_<id>.png`
(un placeholder s'affiche si l'image manque).
