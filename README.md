# 🌍 Globe Rush: World Map Arcade

[![Play Live on GitHub Pages](https://img.shields.io/badge/Play%20Live-GitHub%20Pages-2563eb?style=for-the-badge)](https://manish-rin.github.io/globe-rush/)

![Globe Rush Gameplay](./assets/preview.jpg)

A fast, mobile and desktop friendly HTML5 world map arcade game featuring official Survey of India borders (PoK / Gilgit-Baltistan, Siachen Glacier, Shaksgam Valley, Aksai Chin, and Arunachal Pradesh unified inside India and clipped out of Pakistan and China), bundled custom fonts (`Fraunces` and `Outfit`), Web Audio sound effects, and daily per-mode leaderboards.

## Game Modes
- **Pin Drop:** Tap countries, flags, capitals, and landmarks against the clock (*Kids 7+*, *Classic Ramp*, *World Master*) with hot/cold radar ripples and streak multipliers.
- **Border Snap:** Drag and drop regional map jigsaws (*South Asia*, *Europe Stars*, *Asia Giants*, *Americas*, *Africa Safari*, *World Icons*) with magnetic snapping and 3-star medals.
- **Border Link:** Hop country to country across shared land borders to beat optimal Par (including *Northern Gateway: India to Afghanistan*, *Delhi to Paris*, and more).
- **Survival Rush and Daily Challenge:** 3 lives, escalating waves, 2x speed rounds, blind map twists, daily streaks, and shareable score cards.

## Features
- **Daily Per-Mode Leaderboard** with a 3-column medal podium, editable player name, and automatic midnight reset (`localStorage`).
- **4 Unlockable Map Themes:** *Atlas Pastel*, *Vibrant Arcade*, *Treasure Map*, and *Midnight Neon*.
- **5 Unlockable Pin Styles:** *Classic Pin*, *Compass*, *Jet*, *Rocket*, and *Crown*.
- **Digital Passport:** Collect flag stamps across 170+ playable countries (240 total territories rendered).
- **Zero Build Dependencies:** Pure ES Modules, HTML5 Canvas 2D, and local `.woff2` fonts (~335 KB zipped).

## Controls
- **Mouse / Touch:** Click or tap nations, drag jigsaw pieces in Border Snap, drag to pan, scroll or pinch to zoom.
- **Keyboard Shortcuts:** `M` Mute · `R` Reset View · `H` Hint / Radar · `Esc` Menu.

## Run Locally or Package for GameMonetize
```bash
node scripts/package-zip.mjs
python3 -m http.server 4173 --directory dist
```
`scripts/package-zip.mjs` outputs `globe-rush-gamemonetize.zip` with `index.html` at the ZIP root. See [PUBLISHING.md](./PUBLISHING.md) for GameMonetize submission details.

## Map Data Attribution
- Base world polygons: [Natural Earth](https://www.naturalearthdata.com/) 1:50m (public domain)
- Official India composite boundary: [DataMeet Maps](https://github.com/datameet/maps) (`CC BY 4.0`)
