// Calendar + widgets logic (own design, 31 Dec 2026).
// Pure helpers: event spans/lanes for the month grid, the day list,
// and which notes appear as widgets. Unit-tested in
// calendarWidgets.test.js, including WCAG contrast of the bar colours.

import { autoColor } from './homeDesign.js';

// Saturated event-bar colours per note colour. White label text on every
// one of these is >= 4.5:1 (checked in the test), on light and dark
// calendar surfaces alike.
export const EVENT_COLORS = {
  sakura: '#c2185b',
  sky: '#0b76d1',
  mint: '#15803d',
  lemon: '#a16207',
  grape: '#7c3aed',
  peach: '#c2410c',
  ink: '#4338ca',
};
export function eventColor(note) {
  return EVENT_COLORS[autoColor(note)] || EVENT_COLORS.sakura;
}

// Calendar surfaces: clean white by day, clean dark for dark themes.
// Text colours are contrast-checked against both in the test.
export const CALENDAR_SURFACE = {
  light: { bg: '#ffffff', ink: '#1c1e24', muted: '#5b5f66', faded: '#6b7078', line: '#eef0f3', today: '#0b76d1', selected: '#eaf3fd' },
  dark: { bg: '#141519', ink: '#f2f3f7', muted: '#b9bdc7', faded: '#9aa0ab', line: '#26282f', today: '#7aa7ff', selected: '#1d2f3d' },
};

const DAY_MS = 86400000;
export const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export function dateKey(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}
const toTime = (v) => {
  const n = typeof v === 'number' ? v : Date.parse(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** When a note sits on the calendar: its reminder, else creation. */
export function eventStart(note) {
  return toTime(note?.reminderAt) ?? toTime(note?.createdAt) ?? toTime(note?.updatedAt);
}
/** Optional end (multi-day span). Null when unset or not after start. */
export function eventEnd(note) {
  const start = eventStart(note);
  const end = toTime(note?.endsAt) ?? toTime(note?.reminderEndAt);
  return start != null && end != null && end > start ? end : null;
}

/**
 * One calendar event per live note:
 * { note, start, end, startDay, endDay } with startDay/endDay at local
 * midnight. Spans are capped at 62 days so a stray far-off end date
 * cannot flood the grid.
 */
export function noteEvents(notes) {
  const out = [];
  for (const note of Array.isArray(notes) ? notes : []) {
    if (!note || note.trashed) continue;
    const start = eventStart(note);
    if (start == null) continue;
    const startDay = startOfDay(new Date(start));
    let endDay = startDay;
    const end = eventEnd(note);
    if (end != null) {
      endDay = startOfDay(new Date(end));
      const max = new Date(startDay.getTime() + 61 * DAY_MS);
      if (endDay > max) endDay = max;
      if (endDay < startDay) endDay = startDay;
    }
    out.push({ note, start, end, startDay, endDay });
  }
  const tod = (e) => {
    const label = eventTimeLabel(e);
    if (!label) return Infinity;
    const [h, m] = label.split(':').map(Number);
    return h * 60 + m;
  };
  return out.sort((a, b) => a.startDay - b.startDay
    || (b.endDay - b.startDay) - (a.endDay - a.startDay)
    || tod(a) - tod(b)
    || a.start - b.start
    || String(a.note.title || '').localeCompare(String(b.note.title || '')));
}

/** Weeks (Sunday-first) covering the month, as arrays of 7 Dates. */
export function monthWeeks(cursor) {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay());
  const weeks = [];
  let day = start;
  do {
    const week = Array.from({ length: 7 }, (_, i) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + i));
    weeks.push(week);
    day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 7);
  } while (day.getMonth() === cursor.getMonth());
  return weeks;
}

export const MAX_LANES = 4;

/**
 * Lay one week's events into lanes (greedy, longest spans first within
 * the noteEvents order). Returns:
 *   bars:     [{ event, lane, colStart, colEnd, isStart, isEnd }]
 *             colStart/colEnd are 0-6 inclusive day columns.
 *   overflow: { [dateKey]: count } events hidden past MAX_LANES that day.
 */
export function layoutWeek(week, events) {
  const weekStart = week[0];
  const weekEnd = week[6];
  const inWeek = events.filter((e) => e.startDay <= weekEnd && e.endDay >= weekStart);
  const lanes = []; // per lane: last occupied column
  const bars = [];
  const overflow = {};
  for (const event of inWeek) {
    const colStart = Math.max(0, Math.round((event.startDay - weekStart) / DAY_MS));
    const colEnd = Math.min(6, Math.round((event.endDay - weekStart) / DAY_MS));
    let lane = lanes.findIndex((lastCol) => lastCol < colStart);
    if (lane === -1) lane = lanes.length;
    if (lane >= MAX_LANES) {
      for (let c = colStart; c <= colEnd; c += 1) {
        const key = dateKey(week[c]);
        overflow[key] = (overflow[key] || 0) + 1;
      }
      continue;
    }
    lanes[lane] = colEnd;
    bars.push({
      event,
      lane,
      colStart,
      colEnd,
      isStart: event.startDay >= weekStart,
      isEnd: event.endDay <= weekEnd,
    });
  }
  return { bars, overflow };
}

/** Events touching one day, in day-list order: by time of day
 *  (09:00, 12:00, 14:00...), notes with no time last, then title. */
export function eventsOnDay(events, day) {
  const d = startOfDay(day);
  const tod = (e) => {
    const label = eventTimeLabel(e);
    if (!label) return Infinity;
    const [h, m] = label.split(':').map(Number);
    return h * 60 + m;
  };
  return events
    .filter((e) => e.startDay <= d && e.endDay >= d)
    .sort((a, b) => tod(a) - tod(b) || a.start - b.start
      || String(a.note.title || '').localeCompare(String(b.note.title || '')));
}

/**
 * Day-list time label: "09:00" (24h, like the reference). A note with
 * no reminder created at exactly midnight has no time to show ("").
 */
export function eventTimeLabel(event) {
  const reminder = toTime(event?.note?.reminderAt);
  const t = reminder ?? event?.start;
  if (t == null) return '';
  const d = new Date(t);
  if (reminder == null && d.getHours() === 0 && d.getMinutes() === 0) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/* -------------------------------------------------------------- widgets */

export const WIDGET_SIZES = ['S', 'M', 'L'];
export const normalizeWidgetSize = (s) => (WIDGET_SIZES.includes(s) ? s : 'M');
// Preview lines per size on the widgets screen.
export const WIDGET_LINES = { S: 3, M: 6, L: 10 };

/**
 * Which notes show as widgets: notes the user explicitly chose
 * (widget === true); when none are chosen yet, pinned notes stand in
 * (unless explicitly removed with widget === false). Archived/trashed
 * notes never show. Pinned first, then most recently edited.
 */
export function widgetNotes(notes) {
  const live = (Array.isArray(notes) ? notes : [])
    .filter((n) => n && !n.trashed && !n.archived);
  const chosen = live.filter((n) => n.widget === true);
  const list = chosen.length ? chosen : live.filter((n) => n.pinned && n.widget !== false);
  return [...list].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))
    || (b.updatedAt || 0) - (a.updatedAt || 0));
}
export const isWidgetNote = (notes, note) => widgetNotes(notes).some((n) => n.id === note?.id);
