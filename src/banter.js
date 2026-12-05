// Banter system — 12-banter.md
// In-place May/Caddy dialog reusing the cutscene dialog box (#cutscene-dialog).
// Played after the loadout overlay closes, before the Hole 1 banner shows.
// Timing: typewriter at 20 cps, each box lingers 1000ms, next dialog starts at
// the end of the previous one (auto chain). Space/KeyR/Click fast-forwards a
// revealing box, pressing again advances immediately.
import { playTypeTick as audioTypeTick } from "./audio.js";
import { getSaveSlotStorageKey } from "./saveSlots.js";

export const BANTER_CPS = 20;
export const BANTER_LINGER_MS = 1000;
export const BANTER_FILE = './src/banter.json';
// Tutorial banters (fixed per-hole on The Proving Grounds) live in a separate
// file so src/banter.json contains exactly the random rotation pool.
export const TUTORIAL_BANTER_FILE = './src/tutorial-banter.json';
// Mobile tutorial variants (touch controls) for the control-referencing
// tutorial banters. Same schema; ids carry a -mobile suffix and are
// tutorial-only like the desktop ones (never in the random rotation pool).
export const MOBILE_TUTORIAL_BANTER_FILE = './src/tutorial-banter-mobile.json';
// Dimension-Y boss intros. Kept out of the campaign rotation pool and loaded
// alongside the other banter files so boss mode can play them on entry.
export const DIMENSION_Y_BANTER_FILE = './src/dimension-y-banter.json';
export const BANTER_STATE_KEY = 'golfVectorField.banter.v1';

export const SPEAKERS = {
  may: { name: 'May', portrait: './img/cutscenes/portrait-may.webp', side: 'left' },
  caddy: { name: 'Caddy', portrait: './img/cutscenes/portrait-caddy.webp', side: 'left' },
  slicer: { name: 'Slicer', portrait: './img/cutscenes/portrait-slicer.webp', side: 'right' },
  // Cortex has fully transformed by Dimension-Y: the demon portrait is canon here.
  cortex: { name: 'Cortex', portrait: './img/cutscenes/portrait-demon.webp', side: 'right' },
};

export function resolveSpeaker(ref) {
  if (!ref || typeof ref !== 'string') return null;
  const key = ref.trim().toLowerCase();
  return SPEAKERS[key] || null;
}

export function validateBanter(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    errors.push('banter file must be object');
    return { valid: false, errors };
  }
  if (data.version !== 1) errors.push('version must be 1');
  if (!Array.isArray(data.banters) || !data.banters.length) {
    errors.push('banters must be non-empty array');
    return { valid: false, errors };
  }
  const seen = new Set();
  const idRe = /^[a-z0-9][a-z0-9-_]{1,40}$/;
  for (let i = 0; i < data.banters.length; i++) {
    const b = data.banters[i];
    if (!b || typeof b !== 'object') { errors.push(`banters[${i}] must be object`); continue; }
    if (typeof b.id !== 'string' || !idRe.test(b.id)) errors.push(`banters[${i}].id must match ^[a-z0-9][a-z0-9-_]{1,40}$`);
    else if (seen.has(b.id)) errors.push(`duplicate banter id ${b.id}`);
    else seen.add(b.id);
    if (!Array.isArray(b.lines) || !b.lines.length || b.lines.length > 12) {
      errors.push(`banters[${i}].lines must be 1-12 entries`);
      continue;
    }
    for (let j = 0; j < b.lines.length; j++) {
      const ln = b.lines[j];
      if (!ln || typeof ln !== 'object') { errors.push(`banters[${i}].lines[${j}] must be object`); continue; }
      if (!resolveSpeaker(ln.speaker)) errors.push(`banters[${i}].lines[${j}].speaker must be may|caddy|slicer|cortex`);
      if (typeof ln.text !== 'string' || !ln.text.length || ln.text.length > 500) {
        errors.push(`banters[${i}].lines[${j}].text must be 1-500 chars`);
      }
    }
  }
  return { valid: errors.length === 0, errors };
}

// --- File loading (two JSON files: rotation pool + tutorial) ---
let banterCache = null;
let banterPromise = null;
// Ids of entries loaded from the rotation file (src/banter.json). The random
// shuffle bag draws from these; tutorial ids are always excluded as a guard.
let rotationIds = [];
// Ids of entries loaded from the tutorial file (src/tutorial-banter.json).
let tutorialIds = [];
// Ids loaded from src/dimension-y-banter.json (boss-only, never rotated).
let dimensionYIds = [];

async function fetchBanterJson(path) {
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) return null;
  const data = await res.json();
  const v = validateBanter(data);
  if (!v.valid) { console.warn(`[banter] invalid ${path}`, v.errors); return null; }
  return data;
}

export async function loadBanterFile() {
  if (banterCache) return banterCache;
  if (banterPromise) return banterPromise;
  banterPromise = (async () => {
    try {
      const [rotation, tutorial, mobileTutorial, dimensionY] = await Promise.all([
        fetchBanterJson(BANTER_FILE).catch(() => null),
        fetchBanterJson(TUTORIAL_BANTER_FILE).catch(() => null),
        fetchBanterJson(MOBILE_TUTORIAL_BANTER_FILE).catch(() => null),
        fetchBanterJson(DIMENSION_Y_BANTER_FILE).catch(() => null),
      ]);
      const merged = [];
      const seen = new Set();
      rotationIds = [];
      tutorialIds = [];
      dimensionYIds = [];
      // Rotation file first so its ids define the random pool.
      for (const b of (rotation && rotation.banters) || []) {
        if (!b || seen.has(b.id)) continue;
        seen.add(b.id);
        merged.push(b);
        rotationIds.push(b.id);
      }
      if (tutorial) {
        for (const b of tutorial.banters || []) {
          if (!b) continue;
          if (seen.has(b.id)) { console.warn(`[banter] duplicate id across files: ${b.id}`); continue; }
          seen.add(b.id);
          merged.push(b);
          tutorialIds.push(b.id);
        }
      }
      if (mobileTutorial) {
        for (const b of mobileTutorial.banters || []) {
          if (!b) continue;
          if (seen.has(b.id)) { console.warn(`[banter] duplicate id across files: ${b.id}`); continue; }
          seen.add(b.id);
          merged.push(b);
          tutorialIds.push(b.id);
        }
      }
      if (dimensionY) {
        for (const b of dimensionY.banters || []) {
          if (!b) continue;
          if (seen.has(b.id)) { console.warn(`[banter] duplicate id across files: ${b.id}`); continue; }
          seen.add(b.id);
          merged.push(b);
          dimensionYIds.push(b.id);
        }
      }
      if (!merged.length) return null;
      banterCache = { version: 1, banters: merged };
      return banterCache;
    } catch (e) {
      console.warn('[banter] load failed', e);
      return null;
    }
  })();
  return banterPromise;
}

export function preloadBanterFile() {
  try { loadBanterFile().catch(() => {}); } catch {}
}

export function getBanter(id) {
  if (!banterCache || !id) return null;
  return (banterCache.banters || []).find((b) => b.id === String(id)) || null;
}

// Random rotation pool = entries from src/banter.json. Falls back to the
// merged cache minus tutorial ids when the rotation file failed to load
// (e.g. legacy single-file deployments).
export function listBanterIds() {
  if (rotationIds.length) return [...rotationIds];
  if (!banterCache) return [];
  return (banterCache.banters || [])
    .map((b) => b.id)
    .filter((id) => !TUTORIAL_BANTER_IDS.includes(id));
}

// Tutorial banters = entries from src/tutorial-banter.json plus the mobile
// touch variants in src/tutorial-banter-mobile.json (fixed per-hole on
// The Proving Grounds, never in the random rotation).
export function listTutorialBanterIds() {
  if (tutorialIds.length) return [...tutorialIds];
  if (!banterCache) return [];
  return (banterCache.banters || [])
    .map((b) => b.id)
    .filter((id) => TUTORIAL_BANTER_IDS.includes(id));
}

export function listAllBanterIds() {
  if (!banterCache) return [];
  return (banterCache.banters || []).map((b) => b.id);
}

export function listDimensionYBanterIds() {
  if (dimensionYIds.length) return [...dimensionYIds];
  return [];
}

// --- Tutorial vs non-tutorial banter (2026-09-25, split 2026-09-28) ---
// Tutorial banters only play on The Proving Grounds (per-hole fixed) and live
// in src/tutorial-banter.json. They are excluded from the non-tutorial shuffle
// bag, which draws from src/banter.json (the random rotation pool).
export const TUTORIAL_BANTER_IDS = [
  'controls-first',
  'controls-first-mobile',
  'attempts-fourth',
  'tutorial-field-modifiers',
  'tutorial-field-modifiers-mobile',
  'stacking-third',
  'tutorial-rewards',
  'rewards-second',
  'tutorial-passives',
  'tutorial-hole2-gadgets-reminder',
  'tutorial-liquifier-reminder',
  'tutorial-hole1-liquifier-3',
  'tutorial-hole1-liquifier-10',
  'tutorial-hole3-rotator-reminder',
  'tutorial-hole4-complete',
];
// Legacy onboarding order kept for compat but no longer used for non-tutorial runs
export const ONBOARDING_BANTER_IDS = [
  'controls-first',
  'attempts-fourth',
  'stacking-third',
  'rewards-second',
];

function loadBanterState() {
  try {
    const raw = localStorage.getItem(getSaveSlotStorageKey(BANTER_STATE_KEY));
    if (!raw) return { count: 0, lastId: null, bag: null };
    const d = JSON.parse(raw);
    if (!d || d.version !== 1) return { count: 0, lastId: null, bag: null };
    return {
      count: Math.max(0, Math.floor(d.count || 0)),
      lastId: typeof d.lastId === 'string' && d.lastId ? d.lastId : null,
      bag: Array.isArray(d.bag) ? d.bag.filter((id) => typeof id === 'string' && id) : null,
    };
  } catch { return { count: 0, lastId: null, bag: null }; }
}

function loadBanterCount() {
  return loadBanterState().count;
}

function saveBanterState(state) {
  try {
    const payload = { version: 1, count: Math.max(0, Math.floor(state.count || 0)) };
    if (state.lastId) payload.lastId = state.lastId;
    if (Array.isArray(state.bag)) payload.bag = state.bag.filter((id) => typeof id === 'string' && id);
    localStorage.setItem(getSaveSlotStorageKey(BANTER_STATE_KEY), JSON.stringify(payload));
  } catch {}
}

function bumpBanterCount(lastId = null, bag = undefined) {
  try {
    const prev = loadBanterState();
    const next = { count: prev.count + 1, lastId: prev.lastId, bag: prev.bag };
    if (typeof lastId === 'string' && lastId) next.lastId = lastId;
    if (Array.isArray(bag)) next.bag = bag;
    saveBanterState(next);
    return next.count;
  } catch { return 0; }
}

// Fisher-Yates shuffle of ids (banter variety is UX, Math.random is fine).
export function shuffleBanterIds(ids) {
  const arr = Array.isArray(ids) ? [...ids] : [];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Repair a stored bag against the currently available ids: drop unknown
// ids, then append any missing ids in shuffled order. Returns a fresh array.
export function normalizeBanterBag(storedBag, restIds) {
  const valid = new Set(Array.isArray(restIds) ? restIds : []);
  const seen = new Set();
  const bag = [];
  for (const id of Array.isArray(storedBag) ? storedBag : []) {
    if (typeof id !== 'string' || !id || !valid.has(id) || seen.has(id)) continue;
    seen.add(id);
    bag.push(id);
  }
  const missing = [];
  for (const id of valid) {
    if (!seen.has(id)) missing.push(id);
  }
  return bag.concat(shuffleBanterIds(missing));
}

export function peekBanterBag() {
  const st = loadBanterState();
  return Array.isArray(st.bag) ? [...st.bag] : null;
}

// --- Playback state (in-place dialog, no cutscene takeover) ---
let active = null; // { entry, dialogs:[{speaker,text,portrait,start,reveal}], idx, elapsed, revealedOverride, onComplete }
let dlgEls = null;
let dlgClickBound = false;

function ensureDialogEls() {
  if (dlgEls) return dlgEls;
  const root = document.getElementById('cutscene-dialog');
  if (!root) return null;
  dlgEls = {
    root,
    box: root.querySelector('.cutscene-dialog-box'),
    portrait: root.querySelector('.cutscene-portrait'),
    speaker: root.querySelector('.cutscene-speaker'),
    text: root.querySelector('.cutscene-text'),
    hint: root.querySelector('.cutscene-hint'),
  };
  if (!dlgEls.box || !dlgEls.text) { dlgEls = null; return null; }
  return dlgEls;
}

function ensureDialogClickBinding() {
  const els = ensureDialogEls();
  if (!els || dlgClickBound) return;
  dlgClickBound = true;
  // Clicks land on the HTML overlay (above the canvas), so advance here.
  // No-op unless a banter is active; mutually exclusive with cutscene input.
  const advance = (e) => {
    try { if (isBanterActive()) handleBanterInput({ type: 'click', preventDefault: () => {}, stopPropagation: () => {} }); } catch {}
  };
  try {
    els.box.addEventListener('click', (e) => { advance(e); e.stopPropagation(); });
    els.root.addEventListener('click', (e) => { if (e.target === els.root) advance(e); });
  } catch {}
}

function buildDialogs(entry) {
  const dialogs = [];
  let t = 0;
  for (const ln of entry.lines) {
    const sp = resolveSpeaker(ln.speaker);
    const text = String(ln.text);
    const reveal = (text.length / BANTER_CPS) * 1000;
    dialogs.push({
      speaker: sp.name,
      portrait: sp.portrait,
      side: sp.side === 'right' ? 'right' : 'left',
      text,
      start: t,
      reveal,
      end: t + reveal + BANTER_LINGER_MS,
    });
    t += reveal + BANTER_LINGER_MS;
  }
  return dialogs;
}

function renderActive() {
  const els = ensureDialogEls();
  if (!els || !active) return;
  const d = active.dialogs[active.idx];
  if (!d) { els.root.classList.add('hidden'); return; }
  const fullLen = d.text.length;
  const autoRevealed = Math.max(0, Math.min(fullLen, Math.floor(((active.elapsed - d.start) * BANTER_CPS) / 1000)));
  const revealed = active.revealedOverride != null ? active.revealedOverride : autoRevealed;
  const clamped = Math.max(0, Math.min(fullLen, revealed));
  const isRevealing = clamped < fullLen;
  els.root.classList.remove('hidden');
  if (els.box) {
    els.box.classList.remove('no-portrait');
    els.box.classList.toggle('portrait-left', d.side !== 'right');
    els.box.classList.toggle('portrait-right', d.side === 'right');
  }
  if (els.portrait) {
    const src = d.portrait;
    if (src) {
      if (els.portrait.getAttribute('src') !== src) els.portrait.setAttribute('src', src);
      els.portrait.alt = d.speaker || '';
      els.portrait.classList.remove('hidden');
    } else {
      els.portrait.classList.add('hidden');
      els.portrait.removeAttribute('src');
    }
  }
  if (els.speaker) {
    els.speaker.textContent = d.speaker || '';
    els.speaker.style.display = d.speaker ? '' : 'none';
  }
  if (els.text) els.text.textContent = d.text.slice(0, clamped) + (isRevealing ? '▌' : '');
  if (isRevealing) {
    try {
      const k = active.idx + ':' + clamped;
      if (active._lastTickKey !== k) {
        active._lastTickKey = k;
        audioTypeTick();
      }
    } catch {}
  }
  if (els.hint) {
    els.hint.textContent = isRevealing ? '▸ fast-forward (Space/R/Click)' : '▼ next (Space/R/Click)';
    els.hint.style.opacity = isRevealing ? '0.7' : '1';
  }
}

function finishActive(completed) {
  if (!active) return;
  const cb = active.onComplete;
  active = null;
  try {
    const els = ensureDialogEls();
    if (els) els.root.classList.add('hidden');
  } catch {}
  try { window.dispatchEvent(new CustomEvent('banter:end', { detail: { completed } })); } catch {}
  if (cb) try { cb(completed); } catch {}
}

export function isBanterActive() { return !!active; }

export function getActiveBanterId() { return active ? active.entry.id : null; }

export function playBanter(idOrEntry, options = {}) {
  const els = ensureDialogEls();
  if (!els) return false;
  ensureDialogClickBinding();
  let entry = null;
  if (idOrEntry && typeof idOrEntry === 'object' && Array.isArray(idOrEntry.lines)) {
    entry = idOrEntry;
    const v = validateBanter({ version: 1, banters: [entry] });
    if (!v.valid) { console.warn('[banter] invalid entry', v.errors); return false; }
  } else if (typeof idOrEntry === 'string') {
    entry = getBanter(idOrEntry);
    if (!entry) { console.warn(`[banter] unknown id ${idOrEntry}`); return false; }
  } else {
    return false;
  }
  if (active && active.onComplete) try { active.onComplete(false); } catch {}
  active = {
    entry,
    dialogs: buildDialogs(entry),
    idx: 0,
    elapsed: 0,
    revealedOverride: null,
    onComplete: options.onComplete || null,
  };
  // Preload portraits so the first box shows its image immediately.
  try {
    for (const d of active.dialogs) {
      if (d.portrait) { const im = new Image(); im.src = d.portrait; }
    }
  } catch {}
  renderActive();
  try { window.dispatchEvent(new CustomEvent('banter:start', { detail: { id: entry.id } })); } catch {}
  return true;
}

export async function playRunStartBanter(options = {}) {
  const data = await loadBanterFile();
  if (!data || !Array.isArray(data.banters) || !data.banters.length) return false;
  const banters = data.banters;
  const byId = new Map(banters.map((b) => [b && b.id, b]));
  const { bag: storedBag } = loadBanterState();
  // Random rotation pool = entries from src/banter.json. Tutorial banters are
  // excluded as a guard so a legacy single-file banter.json can never leak a
  // tutorial scene into the shuffle bag.
  const rotationSet = new Set(listBanterIds());
  const rest = banters.filter((b) => b && rotationSet.has(b.id) && !TUTORIAL_BANTER_IDS.includes(b.id));
  const pool = rest.length ? rest : banters.filter((b) => b && !TUTORIAL_BANTER_IDS.includes(b.id));
  if (!pool.length) return false;
  const restIds = pool.map((b) => b.id);
  let bag = normalizeBanterBag(storedBag, restIds);
  if (!bag.length) bag = shuffleBanterIds(restIds);
  const nextId = bag.shift();
  const remainingBag = bag;
  const entry = (nextId && byId.get(nextId)) || pool[Math.floor(Math.random() * pool.length)] || banters[0];
  if (!entry) return false;
  const ok = playBanter(entry, {
    onComplete: (completed) => {
      try { bumpBanterCount(entry.id, remainingBag); } catch {}
      if (options.onComplete) try { options.onComplete(completed); } catch {}
    },
  });
  return ok;
}

export function updateBanter(dtSeconds) {
  if (!active) return;
  const dt = Number(dtSeconds) * 1000;
  if (!Number.isFinite(dt) || dt < 0) return;
  active.elapsed += dt;
  const d = active.dialogs[active.idx];
  if (!d) { finishActive(true); return; }
  // Auto-advance once this box has been fully revealed and lingered.
  if (active.elapsed >= d.end) {
    if (active.idx + 1 < active.dialogs.length) {
      active.idx += 1;
      active.revealedOverride = null;
    } else {
      finishActive(true);
      return;
    }
  }
  renderActive();
}

export function handleBanterInput(e) {
  if (!active) return false;
  const isKey = e && e.type === 'keydown';
  const isClick = e && (e.type === 'click' || e.type === 'mousedown');
  const okKey =
    isKey &&
    (e.code === 'Space' || e.key === ' ' || e.code === 'KeyR' || e.key === 'r' || e.key === 'R' || e.code === 'Escape' || e.code === 'Enter');
  if (!(okKey || isClick)) return false;
  if (e.preventDefault) try { e.preventDefault(); } catch {}
  if (e.stopPropagation) try { e.stopPropagation(); } catch {}
  const d = active.dialogs[active.idx];
  if (!d) { finishActive(true); return true; }
  const fullLen = d.text.length;
  const autoRevealed = Math.max(0, Math.min(fullLen, Math.floor(((active.elapsed - d.start) * BANTER_CPS) / 1000)));
  const revealed = active.revealedOverride != null ? active.revealedOverride : autoRevealed;
  if (revealed < fullLen) {
    // First press fast-forwards the typewriter.
    active.revealedOverride = fullLen;
    renderActive();
    return true;
  }
  // Fully revealed: advance immediately (skip remaining linger).
  if (active.idx + 1 < active.dialogs.length) {
    active.idx += 1;
    const nd = active.dialogs[active.idx];
    // Re-anchor the next dialog to now so chaining stays gapless.
    const shift = active.elapsed - nd.start;
    if (shift !== 0) {
      for (let i = active.idx; i < active.dialogs.length; i++) {
        active.dialogs[i].start += shift;
        active.dialogs[i].end += shift;
      }
    }
    active.revealedOverride = null;
    renderActive();
    return true;
  }
  finishActive(true);
  return true;
}

export function skipBanter() {
  if (!active) return false;
  finishActive(false);
  return true;
}

if (typeof window !== 'undefined') {
  window.__banter = {
    isBanterActive,
    getActiveBanterId,
    playBanter,
    playRunStartBanter,
    updateBanter,
    handleBanterInput,
    skipBanter,
    loadBanterFile,
    preloadBanterFile,
    validateBanter,
    listBanterIds,
    listTutorialBanterIds,
    listAllBanterIds,
    listDimensionYBanterIds,
    getBanter,
    TUTORIAL_BANTER_IDS,
    ONBOARDING_BANTER_IDS,
    shuffleBanterIds,
    normalizeBanterBag,
    peekBanterBag,
    SPEAKERS,
    BANTER_CPS,
    BANTER_LINGER_MS,
  };
  window.__isBanterActive = isBanterActive;
  window.isBanterActive = isBanterActive;
}
