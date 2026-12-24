/**
 * Remembered survey settings (owner approval, 2026-11-26): draft text, survey
 * link, assigned-group ticks and date order, in this browser only. Ticket rows,
 * names, directory records, matches and decisions are NEVER stored.
 */
import {DEFAULT_DRAFT, LIMITS} from './draft.mjs';

export const SETTINGS_KEY = 'bmc-customer-survey:settings:v1';
const text = (value, max, fallback) => typeof value === 'string' ? value.slice(0, max) : fallback;

export function normalizeSettings(raw) {
  let value = raw;
  if (typeof value === 'string') { try { value = JSON.parse(value); } catch { value = null; } }
  if (!value || typeof value !== 'object' || Array.isArray(value)) value = {};
  const draft = value.draft && typeof value.draft === 'object' ? value.draft : {};
  return {
    draft: {
      to: text(draft.to, LIMITS.to, DEFAULT_DRAFT.to),
      subject: text(draft.subject, LIMITS.subject, DEFAULT_DRAFT.subject),
      link: text(draft.link, LIMITS.link, DEFAULT_DRAFT.link),
      message: text(draft.message, LIMITS.message, DEFAULT_DRAFT.message),
    },
    // null = All groups; an array = only these Assigned Group values.
    groups: Array.isArray(value.groups) ? [...new Set(value.groups.filter((g) => typeof g === 'string').map((g) => g.slice(0, 200)))].slice(0, 200) : null,
    dateOrder: ['dmy', 'mdy'].includes(value.dateOrder) ? value.dateOrder : 'auto',
  };
}

// Storage can be full, blocked or missing (private windows, policies): never throw.
export function loadSettings(storage) {
  try { return normalizeSettings(storage?.getItem(SETTINGS_KEY) ?? null); } catch { return normalizeSettings(null); }
}
/** B24 (2026-12-23): with base (what this window last read or saved), only the values changed in this
 * window are written, so a second window cannot bring an old link or subject back. Groups are ticked one by
 * one, so only the ticks set and taken away here are applied. */
export function saveSettings(storage, settings, base = null) {
  try {
    const mine = normalizeSettings(settings);
    if (base) {
      const stored = loadSettings(storage), before = normalizeSettings(base), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      for (const key of Object.keys(mine.draft)) if (same(mine.draft[key], before.draft[key])) mine.draft[key] = stored.draft[key];
      if (same(mine.dateOrder, before.dateOrder)) mine.dateOrder = stored.dateOrder;
      const [ticked, was] = [mine.groups ?? [], before.groups ?? []];
      mine.groups = same(mine.groups, before.groups) ? stored.groups : [...new Set([...(stored.groups ?? []), ...ticked.filter((g) => !was.includes(g))])].filter((g) => ticked.includes(g) || !was.includes(g));
    }
    storage.setItem(SETTINGS_KEY, JSON.stringify(mine));
    return true;
  } catch { return false; }
}
export function forgetSettings(storage) {
  try { storage.removeItem(SETTINGS_KEY); return true; } catch { return false; }
}
