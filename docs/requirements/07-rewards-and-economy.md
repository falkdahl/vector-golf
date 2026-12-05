# 07 — Rewards, Points & Journal

- **ID:** 07-rewards-and-economy
- **Supersedes:** 08-rewards-and-progression; 10-progression §3–§5 (points/summary/persistence); 15-journal
- **Type:** Functional + UI + persistence
- **References:** `05-modifiers-and-bag.md` (grants/bag-full); `06-run-rules.md` (attempts/Game Over); `08-campaign-and-menus.md` (determinism, best); `09-tutorial.md` (fixed triples)

> Reward pool/card count are canonical here. Removed per decisions 2026-10-03: owned-only filter (`personalSupply`, `countOwnedKinds`, `ceil(unique/2)`), `PROGRESSION_KEY`/`LOADOUT_KEY`, shop/coins, short-course restricted pool, `{1,1,1,1,0}` fixed supply, `Total: Y`, attempt-based best.

## 1. Win & advance

- Hole `radius:14` (12–16 tunable). Win checked every tick (grazing counts).
- Non-final win: `vel=0`, clear board without refund, `currentHoleIndex++`, `holeAttempts=0` (keep `totalAttempts`/`totalPoints` run totals), disarm free shot, fresh uncollected treasure, `loadLevel(next)` → `AIMING` + per-hole summary (below) + save. No `WIN` overlay, no `Next` button.
- Final win: `vel=0`, `gameState='WIN'` (no Victory overlay) → per-hole `Hole Complete` summary (§5) → `Course Cleared` overlay (§5b) → cutscene if due (see `10-story.md`) else `clearProgress()` → menu. Only full completion updates `bestTotal` (points, higher wins; see `08-campaign-and-menus.md`). `End Run`/`Game Over` never update `bestTotal`, but `commitRunJournal(false)` still saves a journal best candidate when the course has no record yet (holes-reached based).

## 2. Reward triggers

- State: `rewardPending`, `rewardOffered[3]`, `rewardRerolled`, `rewardMenuVisible`, per-hole treasure(s).
- Hole 1: `Hole 1` banner → `AIMING`, no reward. Holes 2..N: `Hole N` banner → auto `maybeShowRewardMenu()` (`Choose an Upgrade`) before first attempt; `rewardRerolled=false`.
- Treasure: ground-shadow hit while low (see `03-physics.md`) → `isCollected=true`, `rewardPending=true`, `maybeShowRewardMenu()` immediately even mid-`FLYING` (freezes physics); once per chest; never costs an attempt; waits if reward/`WIN`/`GAME_OVER`/pause/menu active. Tutorial multi-chest and fixed triples: see `09-tutorial.md`.

## 3. Reward menu (always 3 cards)

- Reward sampling (`sampleRewardTriple`, seeded `mulberry32(campaignSeed:rewardSeedCounter)`, see `08-campaign-and-menus.md`): with probability `PASSIVE_MENU_RATE=0.5` offer exactly 1 passive picked uniformly among `freeShot/fieldExtender/powerCell` + 2 distinct spatials (order shuffled); otherwise offer 3 distinct spatials. Never 2+ passives in one menu; every passive has the same drop rate (~1/6 of menus each). Same sampler for re-rolls. Tutorial fixed triples bypass sampling (see `09-tutorial.md`).
- Overlay `#reward-overlay` (z10, dim `0.55`): title `Choose an Upgrade` (`700 22px` white stroke `5px`); three `150×195` buttons (`520×360` gap 18, icon `88×88` `img ./img/<type>-icon.png` with text fallback, `20px` icon-label gap, `0.28` tinted backgrounds, no icon gradient, white `4px`-stroke labels). Hints: spatial `+1 to bag`, `freeShot` `+3 Free Shots`, `fieldExtender` `+20% area`, `powerCell` `+20% strength`. Bag-full spatial claim: `pendingRewardType` + `Bag full — destroy one to take X`, no in-overlay bag cards (`#reward-bag-row` absent), spatial slots get `.discard-target`, `Skip (take nothing) [Esc]`; click/hotkey `1–3` discards then grants; passives never trigger bag-full.
- Blocking: aim/charge/launch/placement ignored; `1`/`2`/`3` (offered order) or click claims; hotbar visible but disabled; gold glow hidden.
- Claim (once): spatial → bag slot (`+1`); `freeShot` → `+3` charges; `fieldExtender` → `fieldExtenderCount+1`; `powerCell` → `powerCellCount+1` (both retroactive + toggle-aware); then `rewardPending=false`, `rewardMenuVisible=false`, `rewardOffered=[]`, UI+save. No `Max Attempts`, no bouncy.

## 4. Re-roll (once per menu, 1 counted attempt)

- Button `190×30` below cards: `↻ Re-roll (1 attempt) [R]` when available; disabled (`disabled`, `opacity 0.06/0.35`, `not-allowed`) when rerolled, on last attempt (`attemptsLeft<=1`), or on tutorial fixed-triple menus. `R`/click then no-ops (no cost, no Game Over).
- Otherwise `R`/click: `holeAttempts++`, `holeRerolls++`, `totalAttempts++`, UI+save; if `left<=0` → Game Over, else `rewardRerolled=true` + fresh seeded triple. The attempt cost counts for `attemptsLeft`/Game Over/Last Attempt, but `holeRerolls` is excluded from `failuresBeforeWin` — re-rolling never spoils the Hole-in-One bonus. Never free, never touches `maxAttempts`/free stock. Cleared on next fresh menu / run end. `Digit0` never rerolls.

## 5. Points (replace coins; HUD `Points: N`)

- `POINTS_PER_HOLE=10`, `POINTS_PER_MODIFIER=10` (distinct bubbles entered **on the clearing shot** only), `POINTS_FIRST_ATTEMPT_BONUS=50` (0 failed **shots** before win — re-roll costs excluded via `holeRerolls`), `POINTS_PER_ATTEMPT=-1` applied as `-failuresBeforeWin` at clear (re-rolls excluded). No course-completion bonus (removed; final hole scores like any other hole).
- Per cleared hole (including final): `holePoints = 10 + traversedOnClearingShot*10 + (first?50:0) - failuresBeforeWin` where `failuresBeforeWin = max(0, (holeAttempts - holeStartAttempts) - (winWasFreeFlight?0:1) - holeRerolls)`. A hole-in-one (first shot wins, however many re-rolls were bought) always pays the `50p` bonus. `totalPoints` changes only on clear (HUD `#hud-total = Points: N`, may be negative). Persisted for resume (`holeRerolls` in `STORAGE_KEY`).
- End-of-hole summary (`#coin-summary-overlay` id kept, points content): after every win (non-final before `loadLevel`, final before `Course Cleared`; also on `End Run`/`Game Over` with current totals): overlay `absolute inset:0 flex center rgba(0,0,0,0.55) z14` over the level; transparent card; title always `Hole Complete`; big row `+X points`; breakdown rows with `p` suffix (`10p - Cleared hole`, `20p - Modifier Bonus (x2)`, `50p - Hole-in-One`, `-3p - Failed Attempts (x3)`), no `💰`; no unlock texts. `Continue (#coin-summary-ok)` advances or (final) opens `Course Cleared`. Two-phase dismiss (fast-forward then close) allowed.

## 5b. Course Cleared overlay (after final Hole Complete, before cutscenes)

- Overlay `#course-cleared-overlay` (`absolute inset:0 flex center rgba(0,0,0,0.55) z14`, card `≤380px`): title exactly `Course Cleared`; big row `+N points` (`#course-cleared-amount`, run `totalPoints`); record line `#course-cleared-record` only when this clear beats the course `bestTotal` (or first clear): text exactly `New Record` with dancing-letters animation (per-letter `recordDance` bounce in place); `Continue (#course-cleared-ok)` → end cutscene if due else main menu. Dismiss via click/Escape/Enter/Space/R. Blocks input/placement/launch like reward/summary; hidden on tutorial (banter + menu return instead).
- Record rule: `bestTotal` updates only on full clear (higher points wins; see `08-campaign-and-menus.md`). Journal still commits partial runs via `commitRunJournal(false)` so a course with no record yet saves its best by holes reached.

## 6. Journal (best run per course)

- `JOURNAL_KEY="golfVectorField.journal.v1"` (`{version:1, best:{[holeCount]:entry}}`), never cleared except storage clear/regeneration. Entry: `{version:1, holeCount, courseName, cleared, holesReached, totalPoints, startingItems, holes:[{n, cleared, points, attempts, startReward:null|string|'skipped', chest:null|{reward}, clearing:string[]}], savedAt}`.
- Best: uncleared → highest `holesReached` (points tiebreak); cleared → highest `totalPoints` (cleared always beats uncleared; ties keep existing).
- Recording: `journalStartRun(startingItems)` (starting-overlay picks; empty otherwise, never wiping on direct starts); persisted in `STORAGE_KEY` (`runJournal`, `runJournalActive`) across reloads; `loadLevel` bumps `maxHole`; reward source tracked per menu (chest vs hole-start, incl. tutorial hole-4 passive menu); `claimReward`/`discardBagSlotAndClaimReward` record grants, `closeRewardMenuWithoutReward` records `skipped`; on clear store `clearing` (modifiers entered on the clearing shot only) + points/attempts per §5 formulas. Commit via `commitRunJournal(cleared)` on final win / `endRun` / Game Over return (`finishReturnToMainMenu` safety net).
- Icon & panel: `#journal-wrapper` bottom-left (79px circle, golfbag theme, `📖 44px`, `J` badge top-right, collapsed `translateX(-45px)` default); `#journal-panel` above (internal scroll, z9). On desktop, both are anchored to the centered 16:9 canvas, and the journal wrapper remains inset-clipped at the canvas left/bottom edges during collapse/expand animations; on mobile, it retains safe-area offsets without desktop clipping. Toggle click/`Enter`/`J` (ignored typing/modifiers/repeat/menus; works in `AIMING`/`CHARGING`/`FLYING` + reward open; focus blurred so `Space` shoots; always hidden + disabled on tutorial). Visibility follows `#bottom-bar` rules. Panel header `Best Run — {courseName}` (or `No best run yet — finish a run to record it.`); one row per hole (`Hole N ✓ +pts` / `— reached`; hole 1 `Start:` = starting picks, others = hole-start reward; always `Chest:`; cleared holes `Cleared with:` with icons). Rows rebuild on data change only; no horizontal scroll. Help lists `J`.

## Acceptance

- [ ] Hole 1 no reward; holes 2+ show `Choose an Upgrade`; treasure collects mid-flight, once per chest.
- [ ] Every non-tutorial offer is 3 distinct: ~50% with exactly 1 passive (uniform among the 3) + 2 spatials, else 3 spatials; never 2 passives; claim grants `+1` / `+3` / diminishing stacks; bag-full discard via hotbar + Skip; no `#reward-bag-row`.
- [ ] Re-roll once, costs 1 counted attempt (attemptsLeft/Game Over) but excluded from Hole-in-One/points, disabled on last attempt / rerolled / tutorial-fixed; `Total` 11 after one reroll off last attempt.
- [ ] Points `10 + traversed*10 + 50 first-shot − failures` (re-rolls excluded; hole-in-one after any re-rolls still pays `50p`; no course bonus, final hole same); HUD `Points:` only on clear; per-hole summary always `Hole Complete` with `p` rows, no `💰`, no unlock text.
- [ ] Course Cleared after final Hole Complete, before cutscenes: title `Course Cleared`, total points, `New Record` dance only on record, Continue → cutscene/menu.
- [ ] Journal records/commits/replaces per §6; panel rows correct; hidden on tutorial.

## File paths

- `src/main.js:1` (win/advance, `reward*`, `claimReward`, `rerollReward`, points, summary, journal), `src/render.js:1` (`drawTreasure`, `drawFreeShotEdgeGlow`), `src/levels.js:1`, `src/terrain.js:1`, `index.html:1`, `style.css:1`
