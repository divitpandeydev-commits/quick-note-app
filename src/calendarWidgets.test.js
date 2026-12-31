// Calendar + widgets logic guards: spans, lanes, overflow, day list,
// widget choice, and contrast of bar/surface colours.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EVENT_COLORS, CALENDAR_SURFACE, MAX_LANES, noteEvents, monthWeeks,
  layoutWeek, eventsOnDay, eventTimeLabel, widgetNotes, isWidgetNote,
  normalizeWidgetSize, dateKey,
} from './calendarWidgets.js';
import { contrastRatio } from './homeDesign.js';

const at = (y, m, d, h = 9, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const note = (partial) => ({
  id: partial.id || Math.random().toString(36).slice(2),
  title: '', body: '', color: 'sky', createdAt: at(2026, 12, 1),
  updatedAt: at(2026, 12, 1), ...partial,
});

test('event bars: white label text is >= 4.5:1 on every bar colour', () => {
  for (const [name, hex] of Object.entries(EVENT_COLORS)) {
    assert.ok(contrastRatio('#ffffff', hex) >= 4.5, `${name} ${hex} ${contrastRatio('#ffffff', hex)}`);
  }
});

test('calendar surfaces: ink/muted/faded text >= 4.5:1, light and dark', () => {
  for (const [mode, s] of Object.entries(CALENDAR_SURFACE)) {
    for (const key of ['ink', 'muted', 'faded']) {
      assert.ok(contrastRatio(s[key], s.bg) >= 4.5, `${mode}.${key}`);
    }
    assert.ok(contrastRatio(s.ink, s.selected) >= 4.5, `${mode} selected`);
  }
});

test('noteEvents: reminder wins over creation, trashed skipped', () => {
  const events = noteEvents([
    note({ id: 'a', createdAt: at(2026, 12, 2), reminderAt: at(2026, 12, 20, 14) }),
    note({ id: 'b', createdAt: at(2026, 12, 3), trashed: true }),
    note({ id: 'c', createdAt: at(2026, 12, 4) }),
  ]);
  assert.deepEqual(events.map((e) => e.note.id), ['c', 'a']);
  assert.equal(dateKey(events[1].startDay), '2026-12-20');
});

test('noteEvents: multi-day span, bad end ignored, span capped', () => {
  const [span] = noteEvents([note({ createdAt: at(2026, 12, 28), endsAt: at(2027, 1, 2, 18) })]);
  assert.equal(dateKey(span.startDay), '2026-12-28');
  assert.equal(dateKey(span.endDay), '2027-01-02');
  const [bad] = noteEvents([note({ createdAt: at(2026, 12, 28), endsAt: at(2026, 12, 27) })]);
  assert.equal(dateKey(bad.endDay), '2026-12-28');
  const [capped] = noteEvents([note({ createdAt: at(2026, 1, 1), endsAt: at(2027, 6, 1) })]);
  assert.ok((capped.endDay - capped.startDay) / 86400000 <= 61);
});

test('monthWeeks: Sunday-first, covers the month, 4-6 rows', () => {
  const dec = monthWeeks(new Date(2026, 11, 1)); // Dec 2026, 1st is Tuesday
  assert.equal(dec[0][0].getDay(), 0);
  assert.equal(dateKey(dec[0][0]), '2026-11-29');
  assert.equal(dateKey(dec.at(-1)[6]), '2027-01-02');
  assert.ok(dec.flat().some((d) => dateKey(d) === '2026-12-31'));
  const jan = monthWeeks(new Date(2027, 0, 1));
  assert.equal(jan.length, 6);
  assert.ok(jan.flat().some((d) => dateKey(d) === '2027-01-31'));
});

test('layoutWeek: span bar covers its columns, lanes stack, overflow counted', () => {
  const week = monthWeeks(new Date(2026, 11, 1)).at(-1); // 27 Dec - 2 Jan
  const notes = [
    note({ id: 'span', title: 'Work', createdAt: at(2026, 12, 29), endsAt: at(2027, 1, 1, 18) }),
    note({ id: 'a', title: 'A', createdAt: at(2026, 12, 31, 10) }),
    note({ id: 'b', title: 'B', createdAt: at(2026, 12, 31, 11) }),
    note({ id: 'c', title: 'C', createdAt: at(2026, 12, 31, 12) }),
    note({ id: 'd', title: 'D', createdAt: at(2026, 12, 31, 13) }),
    note({ id: 'e', title: 'E', createdAt: at(2026, 12, 31, 14) }),
  ];
  const { bars, overflow } = layoutWeek(week, noteEvents(notes));
  const span = bars.find((b) => b.event.note.id === 'span');
  assert.deepEqual([span.colStart, span.colEnd, span.lane], [2, 5, 0]);
  assert.equal(bars.length, MAX_LANES); // span + 3 stacked on the 31st, 2 hidden
  assert.equal(overflow['2026-12-31'], 2);
  const lanesOn31 = bars.filter((b) => b.colStart <= 4 && b.colEnd >= 4).map((b) => b.lane);
  assert.deepEqual([...lanesOn31].sort(), [0, 1, 2, 3]);
});

test('layoutWeek: a span crossing weeks is clipped with open ends', () => {
  const weeks = monthWeeks(new Date(2026, 11, 1));
  const events = noteEvents([note({ createdAt: at(2026, 12, 24), endsAt: at(2026, 12, 30) })]);
  const first = layoutWeek(weeks[3], events).bars[0]; // 20-26 Dec
  assert.deepEqual([first.colStart, first.colEnd, first.isStart, first.isEnd], [4, 6, true, false]);
  const second = layoutWeek(weeks[4], events).bars[0]; // 27 Dec - 2 Jan
  assert.deepEqual([second.colStart, second.colEnd, second.isStart, second.isEnd], [0, 3, false, true]);
});

test('eventsOnDay + time label: span days included, midnight has no time', () => {
  const events = noteEvents([
    note({ id: 'span', title: 'Work', createdAt: at(2026, 12, 29, 9), endsAt: at(2027, 1, 1, 18) }),
    note({ id: 'shop', title: 'Shopping', createdAt: at(2026, 12, 30), reminderAt: at(2026, 12, 31, 14) }),
    note({ id: 'yoga', title: 'Yoga', createdAt: at(2026, 12, 31, 0, 0) }),
    note({ id: 'other', title: 'Other', createdAt: at(2026, 12, 25) }),
  ]);
  const day = eventsOnDay(events, new Date(2026, 11, 31));
  assert.deepEqual(day.map((e) => e.note.id), ['span', 'shop', 'yoga']); // by time, no-time last
  assert.equal(eventTimeLabel(day.find((e) => e.note.id === 'shop')), '14:00');
  assert.equal(eventTimeLabel(day.find((e) => e.note.id === 'span')), '09:00');
  assert.equal(eventTimeLabel(day.find((e) => e.note.id === 'yoga')), '');
});

test('widgetNotes: chosen wins, pinned stands in, removed stays out', () => {
  const pinned = note({ id: 'p', pinned: true });
  const plain = note({ id: 'n' });
  assert.deepEqual(widgetNotes([pinned, plain]).map((n) => n.id), ['p']);
  const chosen = note({ id: 'c', widget: true });
  assert.deepEqual(widgetNotes([pinned, chosen]).map((n) => n.id), ['c']);
  const removed = note({ id: 'r', pinned: true, widget: false });
  assert.deepEqual(widgetNotes([removed, plain]), []);
  const gone = note({ id: 'g', widget: true, archived: true });
  assert.deepEqual(widgetNotes([gone]), []);
  assert.equal(isWidgetNote([pinned], pinned), true);
  assert.equal(isWidgetNote([plain], plain), false);
});

test('normalizeWidgetSize: only S/M/L, default M', () => {
  assert.equal(normalizeWidgetSize('S'), 'S');
  assert.equal(normalizeWidgetSize('L'), 'L');
  assert.equal(normalizeWidgetSize('XL'), 'M');
  assert.equal(normalizeWidgetSize(undefined), 'M');
});
