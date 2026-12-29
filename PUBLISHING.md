# GameMonetize Publishing Kit: Globe Rush

## 1. Upload Checklist (3 Minutes)
- **GameMonetize Listing:** ID `103408` (Game ID / Hash: `pt2n9jk68z0ksvwsvfhwtsecgzmhmojy`)
- **Edit URL:** `https://gamemonetize.com/account/editgame.php?id=103408`
- **Game Archive:** `globe-rush-gamemonetize.zip` (335.1 KB, `index.html` directly at ZIP root, real Game ID embedded, local `Fraunces` & `Outfit` `.woff2` fonts bundled!)
- **Thumbnails Ready (100% official India borders rendered directly from game map):**
  - `assets/thumb-512x384.png` (4:3 listing thumbnail)
  - `assets/thumb-512x512.png` (square icon)
  - `assets/banner-1280x720.png` (16:9 showcase banner for GameDistribution / CrazyGames / Itch.io)
- **Final 3 Steps on GameMonetize:**
  1. Sign in to [GameMonetize Developer Dashboard](https://gamemonetize.com/) → **My Games → Add New Game**, and copy your unique **Game ID**.
  2. Replace `REPLACE_WITH_YOUR_GAMEMONETIZE_GAME_ID` in **ONE place**:
     - `index.html` (`window.SDK_OPTIONS.gameId`). `adAdapter.js` reads it automatically.
  3. Rebuild the root-level upload archive:
     ```bash
     node scripts/package-zip.mjs
     ```
     Upload **`globe-rush-gamemonetize.zip`**, upload the `512×384` and `512×512` thumbnails, click **Verify Game** (passes explicit `SDK_READY`, `SDK_GAME_PAUSE`, and `SDK_GAME_START` checks), and click **Request Activation**.

## 2. Ready-to-Paste Store Copy
- **Title:** Globe Rush: World Map Arcade
- **Category:** Puzzle / Educational / Arcade
- **Short Description:**
  Tap, snap, and connect the world! Race the clock across 4 addictive world-map modes: Pin Drop, Border Snap jigsaws, Border Link path puzzles, and Survival Rush with Daily Challenges & leaderboards!
- **Full Description:**
  Think you know the world map? **Globe Rush** is a crisp, collector's-edition atlas arcade game designed for players of every age!
  - **Pin Drop:** Race the clock to tap countries, flags, capitals, and famous landmarks across *Kids (7+)*, *Classic*, and *Master* tiers. Hot/cold radar ripples help younger players never get stuck!
  - **Border Snap:** Drag and magnetically snap regional map jigsaws (*South Asia*, *Europe Stars*, *Asia Giants*, *Americas*, *Africa Safari*, *World Icons*) to earn 3-star medals.
  - **Border Link:** Hop country-by-country across shared land borders in the fewest moves to beat Par!
  - **Survival Rush & Daily Challenge:** Survive escalating waves, 2× speed rounds, and blind-map twists. Climb the **Daily Per-Mode Leaderboard** podium and collect Passport stamps for every country you discover!
  Unlock 4 map themes (*Atlas Pastel*, *Vibrant Arcade*, *Treasure Map*, *Midnight Neon*) and 5 pin styles as you play!
- **Controls / Instructions:**
  - **Mouse / Touch:** Click or tap countries to guess, drag pieces in Border Snap, drag to pan, scroll or pinch to zoom.
  - **Desktop Shortcuts:** `M` = Mute, `R` = Reset View, `H` = Hint / Radar, `Esc` = Menu.
- **Suggested Tags:**
  geography, world map, quiz, puzzle, jigsaw, educational, countries, flags, capitals, trivia, arcade, kids, daily challenge, leaderboard, mobile
