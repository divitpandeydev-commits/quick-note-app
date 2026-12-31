// Crash-safe localStorage persistence for notes (system-design gaps G2/G3).
// Framework-free and storage-object-injected so it unit-tests with node:test
// against a fake. Two rules:
//  1. A corrupted blob is NEVER silently overwritten: the raw text is first
//     quarantined under `<key>:corrupt:<timestamp>`; only then do we seed /
//     keep the recoverable subset. If even the quarantine write fails
//     (quota), the raw text is handed back so the UI can offer a download
//     before the next persist overwrites the original key.
//  2. Every read/write is try/catch: quota/private-mode throws become a
//     result the UI can toast, not an uncaught error that loses the change.
import { createNote, seedNotes } from './store.js';

export function safeGet(storage, key) {
  try { return { ok: true, value: storage.getItem(key) }; }
  catch (error) { return { ok: false, value: null, error }; }
}
export function safeSet(storage, key, value) {
  try { storage.setItem(key, value); return { ok: true }; }
  catch (error) { return { ok: false, error }; }
}

// Parse a stored blob. Returns { notes, dropped } for a usable array
// (non-object entries are dropped and counted, never fatal), or null when
// the blob is not a JSON array at all.
export function parseStoredNotes(raw) {
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return null; }
  if (!Array.isArray(parsed)) return null;
  const notes = []; let dropped = 0;
  for (const item of parsed) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) { dropped += 1; continue; }
    notes.push(createNote(item));
  }
  return { notes, dropped };
}

export function quarantineKey(key, now) { return `${key}:corrupt:${now}`; }

// Load notes, quarantining anything damaged before the caller persists.
// Result: { notes, status: 'fresh'|'ok'|'recovered'|'seeded-after-corruption',
//           dropped, backupKey|null, rawBackup|null }
// rawBackup is set only when quarantine failed, so the UI can offer the
// original text as a download instead of losing it.
export function loadNotesFrom(storage, key, now = Date.now()) {
  const got = safeGet(storage, key);
  if (!got.ok || got.value == null || got.value === '') {
    // Unreadable storage behaves like a first run; persist errors surface
    // separately through saveNotesTo.
    return { notes: seedNotes(now), status: 'fresh', dropped: 0, backupKey: null, rawBackup: null };
  }
  const parsed = parseStoredNotes(got.value);
  if (parsed && parsed.dropped === 0) {
    return { notes: parsed.notes, status: 'ok', dropped: 0, backupKey: null, rawBackup: null };
  }
  // Damaged: preserve the raw blob BEFORE anything overwrites `key`.
  const backupKey = quarantineKey(key, now);
  const quarantined = safeSet(storage, backupKey, got.value);
  const usable = parsed?.notes ?? [];
  return {
    notes: usable.length ? usable : seedNotes(now),
    status: usable.length ? 'recovered' : 'seeded-after-corruption',
    dropped: parsed?.dropped ?? 0,
    backupKey: quarantined.ok ? backupKey : null,
    rawBackup: quarantined.ok ? null : got.value,
  };
}

export function saveNotesTo(storage, key, notes) {
  return safeSet(storage, key, JSON.stringify(notes));
}
