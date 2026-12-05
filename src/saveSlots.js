const SAVE_SLOT_PREFIX = "golfVectorField.saveSlot";

let activeSaveSlot = null;

export function setActiveSaveSlot(slot) {
  const value = Number(slot);
  if (!Number.isInteger(value) || value < 1 || value > 3) {
    throw new RangeError("Save slot must be between 1 and 3");
  }
  activeSaveSlot = value;
}

export function getActiveSaveSlot() {
  return activeSaveSlot;
}

export function getSaveSlotStorageKey(key, slot = activeSaveSlot) {
  if (slot === null || slot === undefined) return key;
  const value = Number(slot);
  if (!Number.isInteger(value) || value < 1 || value > 3) {
    throw new RangeError("Save slot must be between 1 and 3");
  }
  const suffix = String(key).replace(/^golfVectorField\./, "");
  return `${SAVE_SLOT_PREFIX}${value}.${suffix}`;
}

export function clearSaveSlotStorage(slot) {
  const prefix = `${SAVE_SLOT_PREFIX}${slot}.`;
  const keys = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(prefix)) keys.push(key);
  }
  for (const key of keys) localStorage.removeItem(key);
}
