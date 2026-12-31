// screens.jsx — additional screens for the quick-note app (own design).
//
// All styling is via the `scr-*` classNames below (CSS lives in styles.css,
// added by the parent). The only inline styles are functional ones that must
// work regardless of CSS: theme CSS variables on preview tiles, a note's
// literal colour (when note.color is a CSS colour rather than a colour
// name), and `touch-action: none` on the pattern board so pointer dragging
// is not hijacked by scrolling.
//
// Callback contract (see also the report to the parent):
//   PatternLock      onComplete(pattern)  pattern = array of dot indices 0-8
//                    onCancel()
//   PinPad           onSubmit(pin)        pin = string of digits (4-8)
//                    onCancel()
//   CalendarView     onOpen(note)
//                    onToggleCheck(note, itemIndex, item, nextBodyOrNull)
//                    monthCursor = Date (any day in the shown month;
//                      timestamp / 'YYYY-MM' / {year, month:0-11} also read)
//                    setMonthCursor(date)  always a Date, 1st of the month
//   ChatCapture      onSend(text)         trimmed, non-empty
//                    onOpen(note)
//   JournalView      onOpen(note)
//   ChannelsDrawer   onPick(name, channel)  name = channel name string
//                    onAdd(name)            trimmed, non-empty
//                    onClose()
//                    channels = string[] | {id?, name, count?}[]
//                    active   = channel name (or id) string
//                    counts   = { [channelName]: number } | Map (optional)
//   ExportScreen     onExport(kind)       'json'|'text'|'csv'|'images'|'themes'
//                    onImport(file)       the chosen File
//                    counts   = { notes?, images?, themes?, channels?, ... }
//                    syncPanel = React node rendered verbatim (optional)
//   ThemePreviewGrid onPick(themeId, theme)
//                    themes = theme objects ({id, mascot, name, desc, vars})
//                    activeId = theme id string
//
// Notes are the store.js shape: {id, title, body, color, channel, tags,
// pinned, locked, photos, createdAt, updatedAt} with ms timestamps.
// `color` is normally a colour *name* ('sakura', 'sky', ...) rendered as
// the class `color-<name>` (matching App.jsx); a literal CSS colour
// ('#rrggbb', 'rgb(...)') is applied inline instead.

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  groupJournal,
  parseChecklist,
  toggleChecklist,
  calendarMonth,
  notesOnDate,
} from './features.js';
import { ThemeScene } from './scenes.jsx';
import { Mascot } from './mascots.jsx';

/* ---------------------------------------------------------------- helpers */

const asArray = (v) => (Array.isArray(v) ? v : []);

function noteTime(note) {
  const t = note?.createdAt ?? note?.updatedAt;
  const n = typeof t === 'number' ? t : Date.parse(t);
  return Number.isFinite(n) ? n : 0;
}

/** Calendar day/time of a note: its reminder if set, else creation
 *  (matches features.effectiveNoteTime). */
function effectiveTime(note) {
  const r = typeof note?.reminderAt === 'number' ? note.reminderAt : Date.parse(note?.reminderAt);
  return Number.isFinite(r) && r > 0 ? r : noteTime(note);
}

function fmtTime(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function fmtDay(date) {
  return date.toLocaleDateString([], {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

function sameLocalDay(a, b) {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

function dateKey(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/** Plain-text preview: drop markdown/checklist markers, collapse space. */
function previewText(note, max = 140) {
  const raw = String(note?.body || '')
    .replace(/^\s*[-*]\s*\[[ xX]\]\s*/gm, '')
    .replace(/[#>*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return raw.length > max ? `${raw.slice(0, max - 1)}…` : raw;
}

function noteTitle(note) {
  return String(note?.title || '').trim() || previewText(note, 60) || 'Untitled note';
}

/** Colour-bar props for a note: class for named colours, inline for literal. */
function colourBarProps(note) {
  const c = String(note?.color || '').trim();
  if (/^(#|rgb|hsl)/i.test(c)) return { className: 'scr-colour-bar', style: { background: c } };
  return { className: `scr-colour-bar color-${c || 'sakura'}` };
}

/* ------------------------------------------- features.js shape adapters
 * features.js is being written in parallel; these adapters accept the
 * plausible return shapes of each export and fall back to local logic, so
 * the screens render correctly whichever exact shape lands.              */

function checklistItems(note) {
  let raw = null;
  try { raw = parseChecklist(note?.body || ''); } catch { raw = null; }
  if (!Array.isArray(raw) || raw.length === 0) {
    try {
      const alt = parseChecklist(note);
      if (Array.isArray(alt) && alt.length) raw = alt;
    } catch { /* keep first result */ }
  }
  if (!Array.isArray(raw)) {
    // Local fallback: markdown task lines "- [ ] text" / "- [x] text".
    raw = String(note?.body || '').split('\n')
      .map((line, lineIndex) => {
        const m = line.match(/^\s*[-*]\s*\[([ xX])\]\s*(.*)$/);
        return m ? { text: m[2].trim(), done: m[1].toLowerCase() === 'x', lineIndex } : null;
      })
      .filter(Boolean);
  }
  return raw.map((item, i) => {
    if (typeof item === 'string') return { text: item, done: false, index: i };
    return {
      text: String(item?.text ?? item?.label ?? item?.title ?? ''),
      done: Boolean(item?.done ?? item?.checked ?? item?.completed),
      index: Number.isInteger(item?.index) ? item.index
        : Number.isInteger(item?.lineIndex) ? item.lineIndex : i,
    };
  }).filter((item) => item.text);
}

/** Best-effort next body after toggling, for parents that want it ready-made. */
function nextBodyAfterToggle(note, index) {
  try {
    const out = toggleChecklist(note?.body || '', index);
    if (typeof out === 'string') return out;
    if (out && typeof out.body === 'string') return out.body;
  } catch { /* try the note form below */ }
  try {
    const out = toggleChecklist(note, index);
    if (typeof out === 'string') return out;
    if (out && typeof out.body === 'string') return out.body;
  } catch { /* parent can toggle from (note, index) itself */ }
  return null;
}

function normaliseCursor(monthCursor) {
  if (monthCursor instanceof Date && !Number.isNaN(monthCursor)) {
    return new Date(monthCursor.getFullYear(), monthCursor.getMonth(), 1);
  }
  if (typeof monthCursor === 'number' && Number.isFinite(monthCursor)) {
    const d = new Date(monthCursor);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }
  if (typeof monthCursor === 'string') {
    const m = monthCursor.match(/^(\d{4})-(\d{1,2})/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, 1);
  }
  if (monthCursor && typeof monthCursor === 'object'
    && Number.isInteger(monthCursor.year) && Number.isInteger(monthCursor.month)) {
    return new Date(monthCursor.year, monthCursor.month, 1); // month: 0-11
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

function normaliseCell(cell, cursor) {
  if (!cell) return null;
  let date = null;
  if (cell instanceof Date) date = cell;
  else if (typeof cell === 'number') date = new Date(cell);
  else if (typeof cell === 'string') date = new Date(`${cell.slice(0, 10)}T00:00:00`);
  else if (cell.date instanceof Date) date = cell.date;
  else if (typeof cell.date === 'number') date = new Date(cell.date);
  else if (typeof cell.date === 'string') date = new Date(`${cell.date.slice(0, 10)}T00:00:00`);
  else if (typeof cell.dateKey === 'string') date = new Date(`${cell.dateKey.slice(0, 10)}T00:00:00`);
  else if (typeof cell.key === 'string') date = new Date(`${cell.key.slice(0, 10)}T00:00:00`);
  else if (Number.isInteger(cell.day)) {
    date = new Date(cursor.getFullYear(), cursor.getMonth(), cell.day);
  }
  if (!date || Number.isNaN(date)) return null;
  date = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const inMonth = typeof cell === 'object'
    ? (cell.inMonth ?? cell.currentMonth ?? cell.isCurrentMonth
      ?? (date.getMonth() === cursor.getMonth()))
    : date.getMonth() === cursor.getMonth();
  const count = typeof cell === 'object'
    ? (cell.count ?? (Array.isArray(cell.notes) ? cell.notes.length : undefined))
    : undefined;
  return { date, inMonth: Boolean(inMonth), count };
}

/**
 * Weeks x 7 cells (Sunday-first, matching features.calendarMonth).
 * calendarMonth(year, month /* 1-12 *\/, notes) returns weeks of
 * {dateKey, day, inMonth, notes}; notes sit on reminderAt || createdAt.
 */
function monthCells(cursor, notes) {
  const attempts = [
    () => calendarMonth(cursor.getFullYear(), cursor.getMonth() + 1, notes),
  ];
  for (const attempt of attempts) {
    try {
      const out = attempt();
      const flat = Array.isArray(out) ? out.flat(Infinity)
        : asArray(out?.weeks).flat(Infinity).length ? asArray(out.weeks).flat(Infinity)
          : asArray(out?.days).length ? out.days
            : asArray(out?.cells);
      const cells = flat.map((c) => normaliseCell(c, cursor)).filter(Boolean);
      // A real month grid is 28-42 unique consecutive days.
      if (cells.length >= 28 && cells.length <= 42) return cells;
    } catch { /* try next signature, then local build */ }
  }
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const lead = first.getDay(); // Sunday-first offset
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - lead);
  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    return { date, inMonth: date.getMonth() === cursor.getMonth(), count: undefined };
  });
}

function notesForDate(notes, date) {
  try {
    const out = notesOnDate(notes, date);
    if (Array.isArray(out)) return out;
  } catch { /* try key form */ }
  try {
    const out = notesOnDate(notes, dateKey(date));
    if (Array.isArray(out)) return out;
  } catch { /* local fallback */ }
  return asArray(notes).filter((n) => sameLocalDay(new Date(noteTime(n)), date));
}

function journalGroups(notes) {
  let raw = null;
  try { raw = groupJournal(notes); } catch { raw = null; }
  let groups = [];
  if (Array.isArray(raw)) {
    groups = raw.map((g) => {
      if (Array.isArray(g)) return { label: '', notes: g };
      return {
        label: String(g?.label ?? g?.title ?? g?.dateLabel ?? ''),
        date: g?.date ?? g?.key ?? g?.day,
        notes: asArray(g?.notes ?? g?.items ?? g?.entries),
      };
    });
  } else if (raw instanceof Map) {
    groups = [...raw.entries()].map(([date, list]) => ({ date, notes: asArray(list) }));
  } else if (raw && typeof raw === 'object') {
    groups = Object.entries(raw).map(([date, list]) => ({ date, notes: asArray(list) }));
  }
  groups = groups.filter((g) => g.notes.length);
  if (!groups.length && asArray(notes).length) {
    // Local fallback: group by local calendar day, newest day first.
    const byDay = new Map();
    for (const note of [...notes].sort((a, b) => noteTime(b) - noteTime(a))) {
      const key = dateKey(new Date(noteTime(note)));
      if (!byDay.has(key)) byDay.set(key, []);
      byDay.get(key).push(note);
    }
    groups = [...byDay.entries()].map(([date, list]) => ({ date, notes: list }));
  }
  return groups.map((g) => {
    let label = g.label;
    if (!label && g.date != null) {
      const d = g.date instanceof Date ? g.date
        : typeof g.date === 'number' ? new Date(g.date)
          : new Date(`${String(g.date).slice(0, 10)}T00:00:00`);
      label = Number.isNaN(d) ? String(g.date)
        : sameLocalDay(d, new Date()) ? `Today · ${fmtDay(d)}` : fmtDay(d);
    }
    return { label: label || 'Notes', notes: g.notes };
  });
}

function countFor(counts, name) {
  if (!counts) return undefined;
  if (counts instanceof Map) return counts.get(name);
  return counts[name];
}

/* ------------------------------------------------------------ PatternLock */

const DOT_POS = [50, 150, 250]; // centres in the 300x300 viewBox
const dotXY = (i) => ({ x: DOT_POS[i % 3], y: DOT_POS[Math.floor(i / 3)] });
export const PATTERN_MIN = 4;

export function PatternLock({ title = 'Draw your pattern', onComplete, onCancel }) {
  const [pattern, setPattern] = useState([]);
  const [pointer, setPointer] = useState(null); // {x, y} in viewBox units
  const boardRef = useRef(null);
  const draggingRef = useRef(false);
  const draggedRef = useRef(false); // moved across >1 dot: suppress the click

  const addDot = (i) => setPattern((prev) => (prev.includes(i) ? prev : [...prev, i]));

  const dotAtEvent = (e) => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect || !rect.width) return { dot: -1, x: 0, y: 0 };
    const x = ((e.clientX - rect.left) / rect.width) * 300;
    const y = ((e.clientY - rect.top) / rect.height) * 300;
    let dot = -1;
    let best = 46; // hit radius in viewBox units
    for (let i = 0; i < 9; i += 1) {
      const p = dotXY(i);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < best) { best = d; dot = i; }
    }
    return { dot, x, y };
  };

  const onPointerDown = (e) => {
    const { dot, x, y } = dotAtEvent(e);
    draggingRef.current = true;
    draggedRef.current = false;
    boardRef.current?.setPointerCapture?.(e.pointerId);
    setPointer({ x, y });
    if (dot >= 0) addDot(dot);
  };
  const onPointerMove = (e) => {
    if (!draggingRef.current) return;
    const { dot, x, y } = dotAtEvent(e);
    setPointer({ x, y });
    if (dot >= 0 && !pattern.includes(dot)) {
      draggedRef.current = true;
      addDot(dot);
    }
  };
  const endDrag = () => { draggingRef.current = false; setPointer(null); };

  // Click / keyboard sequence: tap dots one by one. Tapping the last dot
  // again removes it (undo). The click that ends a drag is ignored.
  const onDotClick = (i) => {
    if (draggedRef.current) { draggedRef.current = false; return; }
    setPattern((prev) => {
      if (prev[prev.length - 1] === i && prev.length > 1) return prev.slice(0, -1);
      return prev.includes(i) ? prev : [...prev, i];
    });
  };

  const linePoints = pattern.map((i) => { const p = dotXY(i); return `${p.x},${p.y}`; });
  if (pointer && pattern.length) linePoints.push(`${pointer.x},${pointer.y}`);

  return (
    <div className="scr-pattern" role="dialog" aria-modal="true" aria-label={title}>
      <h2 className="scr-pattern-title">{title}</h2>
      <p className="scr-pattern-hint" aria-live="polite">
        {pattern.length === 0
          ? `Drag across the dots, or tap them in order. At least ${PATTERN_MIN} dots.`
          : pattern.length < PATTERN_MIN
            ? `${pattern.length} of ${PATTERN_MIN} dots — keep going.`
            : `${pattern.length} dots selected.`}
      </p>
      <div
        ref={boardRef}
        className="scr-pattern-board"
        style={{ touchAction: 'none' }}
        role="group"
        aria-label="Pattern dots, 3 by 3"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <svg
          className="scr-pattern-lines"
          viewBox="0 0 300 300"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          {linePoints.length > 1 && (
            <polyline
              className="scr-pattern-line"
              points={linePoints.join(' ')}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>
        {Array.from({ length: 9 }, (_, i) => {
          const order = pattern.indexOf(i);
          return (
            <button
              key={i}
              type="button"
              className={`scr-pattern-dot${order >= 0 ? ' is-selected' : ''}`}
              aria-label={`Dot ${i + 1}, row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}${order >= 0 ? `, selected ${order + 1}` : ''}`}
              aria-pressed={order >= 0}
              onClick={() => onDotClick(i)}
            >
              <span className="scr-pattern-dot-core" aria-hidden="true" />
              {order >= 0 && <span className="scr-pattern-dot-order" aria-hidden="true">{order + 1}</span>}
            </button>
          );
        })}
      </div>
      <div className="scr-pattern-actions">
        {onCancel && (
          <button type="button" className="scr-btn scr-btn-ghost" onClick={onCancel}>Cancel</button>
        )}
        <button
          type="button"
          className="scr-btn scr-btn-ghost"
          disabled={pattern.length === 0}
          onClick={() => setPattern([])}
        >
          Clear
        </button>
        <button
          type="button"
          className="scr-btn scr-btn-primary"
          disabled={pattern.length < PATTERN_MIN}
          onClick={() => onComplete?.([...pattern])}
        >
          Done
        </button>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- PinPad */

export const PIN_MIN = 4;
export const PIN_MAX = 8;

export function PinPad({ title = 'Enter your PIN', onSubmit, onCancel }) {
  const [pin, setPin] = useState('');
  const press = (key) => {
    if (key === 'back') setPin((p) => p.slice(0, -1));
    else if (key === 'clear') setPin('');
    else setPin((p) => (p.length >= PIN_MAX ? p : p + key));
  };
  const onKeyDown = (e) => {
    if (/^[0-9]$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('back');
    else if (e.key === 'Enter' && pin.length >= PIN_MIN) onSubmit?.(pin);
    else if (e.key === 'Escape') onCancel?.();
  };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'];
  return (
    <div
      className="scr-pin"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      <h2 className="scr-pin-title">{title}</h2>
      <p className="scr-pin-hint">{PIN_MIN}–{PIN_MAX} digits.</p>
      <div className="scr-pin-dots" role="status" aria-label={`${pin.length} digits entered`}>
        {Array.from({ length: Math.max(PIN_MIN, pin.length) }, (_, i) => (
          <span key={i} className={`scr-pin-dot${i < pin.length ? ' is-filled' : ''}`} aria-hidden="true" />
        ))}
      </div>
      <div className="scr-pin-pad" role="group" aria-label="PIN keypad">
        {keys.map((key) => (
          <button
            key={key}
            type="button"
            className={`scr-pin-key${key === 'clear' || key === 'back' ? ' scr-pin-key-action' : ''}`}
            aria-label={key === 'back' ? 'Delete last digit' : key === 'clear' ? 'Clear PIN' : `Digit ${key}`}
            disabled={(key === 'back' || key === 'clear') && pin.length === 0}
            onClick={() => press(key)}
          >
            {key === 'back' ? '⌫' : key === 'clear' ? 'Clear' : key}
          </button>
        ))}
      </div>
      <div className="scr-pin-actions">
        {onCancel && (
          <button type="button" className="scr-btn scr-btn-ghost" onClick={onCancel}>Cancel</button>
        )}
        <button
          type="button"
          className="scr-btn scr-btn-primary"
          disabled={pin.length < PIN_MIN}
          onClick={() => onSubmit?.(pin)}
        >
          Unlock
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ CalendarView */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']; // Sunday-first

export function CalendarView({ notes = [], onOpen, onToggleCheck, monthCursor, setMonthCursor }) {
  const cursor = useMemo(() => normaliseCursor(monthCursor), [monthCursor]);
  const today = useMemo(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }, []);
  const [selected, setSelected] = useState(today);

  // If the shown month changes (nav or parent), keep the selection inside it:
  // today when it is the current month, otherwise the 1st.
  const cursorKey = `${cursor.getFullYear()}-${cursor.getMonth()}`;
  const lastCursorKey = useRef(cursorKey);
  useEffect(() => {
    if (lastCursorKey.current === cursorKey) return;
    lastCursorKey.current = cursorKey;
    setSelected((prev) => (prev.getFullYear() === cursor.getFullYear()
      && prev.getMonth() === cursor.getMonth()
      ? prev
      : (today.getFullYear() === cursor.getFullYear() && today.getMonth() === cursor.getMonth()
        ? today : cursor)));
  }, [cursor, cursorKey, today]);

  const cells = useMemo(() => monthCells(cursor, asArray(notes)), [cursor, notes]);
  const countByDay = useMemo(() => {
    const map = new Map();
    for (const note of asArray(notes)) {
      const key = dateKey(new Date(effectiveTime(note)));
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [notes]);

  const dayNotes = useMemo(
    () => [...notesForDate(asArray(notes), selected)]
      .sort((a, b) => effectiveTime(a) - effectiveTime(b)),
    [notes, selected],
  );
  const isTodaySelected = sameLocalDay(selected, today);
  const moveMonth = (delta) => {
    setMonthCursor?.(new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1));
  };
  const goToday = () => {
    setSelected(today);
    setMonthCursor?.(new Date(today.getFullYear(), today.getMonth(), 1));
  };
  const pickDay = (date) => {
    setSelected(date);
    if (date.getMonth() !== cursor.getMonth() || date.getFullYear() !== cursor.getFullYear()) {
      setMonthCursor?.(new Date(date.getFullYear(), date.getMonth(), 1));
    }
  };

  return (
    <section className="scr-calendar" aria-label="Calendar">
      <header className="scr-calendar-head">
        <button type="button" className="scr-btn scr-btn-ghost scr-calendar-nav"
          aria-label="Previous month" onClick={() => moveMonth(-1)}>‹</button>
        <h2 className="scr-calendar-title">
          {cursor.toLocaleDateString([], { month: 'long', year: 'numeric' })}
        </h2>
        <button type="button" className="scr-btn scr-btn-ghost scr-calendar-today"
          onClick={goToday}>Today</button>
        <button type="button" className="scr-btn scr-btn-ghost scr-calendar-nav"
          aria-label="Next month" onClick={() => moveMonth(1)}>›</button>
      </header>

      <div className="scr-calendar-weekdays" aria-hidden="true">
        {WEEKDAYS.map((d) => <span key={d} className="scr-calendar-weekday">{d}</span>)}
      </div>
      <div className="scr-calendar-grid" role="group"
        aria-label={cursor.toLocaleDateString([], { month: 'long', year: 'numeric' })}>
        {cells.map(({ date, inMonth, count }) => {
          const n = count ?? countByDay.get(dateKey(date)) ?? 0;
          const isToday = sameLocalDay(date, today);
          const isSelected = sameLocalDay(date, selected);
          return (
            <button
              key={dateKey(date)}
              type="button"
              className={[
                'scr-calendar-day',
                inMonth ? '' : 'is-outside',
                isToday ? 'is-today' : '',
                isSelected ? 'is-selected' : '',
                n ? 'has-notes' : '',
              ].filter(Boolean).join(' ')}
              aria-label={`${fmtDay(date)}${isToday ? ', today' : ''}${n ? `, ${n} note${n === 1 ? '' : 's'}` : ', no notes'}`}
              aria-pressed={isSelected}
              aria-current={isToday ? 'date' : undefined}
              onClick={() => pickDay(date)}
            >
              <span className="scr-calendar-day-num">{date.getDate()}</span>
              {n > 0 && (
                <span className="scr-calendar-day-count" aria-hidden="true">
                  {n > 1 ? n : '•'}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <h3 className="scr-calendar-list-title">
        {isTodaySelected ? 'Today' : fmtDay(selected)}
        <span className="scr-calendar-list-count">
          {dayNotes.length ? ` · ${dayNotes.length} note${dayNotes.length === 1 ? '' : 's'}` : ''}
        </span>
      </h3>
      {dayNotes.length === 0 ? (
        <p className="scr-empty">No notes on this day.</p>
      ) : (
        <ul className="scr-calendar-list">
          {dayNotes.map((note) => {
            const items = note.locked ? [] : checklistItems(note);
            return (
              <li key={note.id} className="scr-calendar-item">
                <span {...colourBarProps(note)} aria-hidden="true" />
                <div className="scr-calendar-item-main">
                  <button type="button" className="scr-calendar-item-open"
                    aria-label={`Open note ${noteTitle(note)}`}
                    onClick={() => onOpen?.(note)}>
                    <span className="scr-calendar-item-time">
                      {note.reminderAt ? '⏰ ' : ''}{fmtTime(effectiveTime(note))}
                    </span>
                    <span className="scr-calendar-item-title">
                      {note.locked ? '🔒 ' : ''}{noteTitle(note)}
                    </span>
                    {!note.locked && previewText(note) && !items.length && (
                      <span className="scr-calendar-item-preview">{previewText(note)}</span>
                    )}
                  </button>
                  {items.length > 0 && (
                    <ul className="scr-checklist" aria-label={`Checklist in ${noteTitle(note)}`}>
                      {items.map((item) => (
                        <li key={`${note.id}-${item.index}`} className="scr-checklist-item">
                          <label className="scr-checklist-label">
                            <input
                              type="checkbox"
                              className="scr-checklist-box"
                              checked={item.done}
                              aria-label={`${item.done ? 'Uncheck' : 'Check'}: ${item.text}`}
                              onChange={() => onToggleCheck?.(
                                note, item.index, item, nextBodyAfterToggle(note, item.index),
                              )}
                            />
                            <span className={`scr-checklist-text${item.done ? ' is-done' : ''}`}>
                              {item.text}
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------- ChatCapture */

export function ChatCapture({ notes = [], onSend, onOpen }) {
  const [draft, setDraft] = useState('');
  const listRef = useRef(null);
  const ordered = useMemo(
    () => [...asArray(notes)].sort((a, b) => noteTime(a) - noteTime(b)),
    [notes],
  );

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [ordered.length]);

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    onSend?.(text);
    setDraft('');
  };

  return (
    <section className="scr-chat" aria-label="Quick capture chat">
      <div className="scr-chat-list" ref={listRef} role="log" aria-label="Captured notes">
        {ordered.length === 0 ? (
          <p className="scr-empty">Nothing captured yet — type below and press Enter.</p>
        ) : ordered.map((note) => (
          <article key={note.id} className="scr-chat-row">
            <span {...colourBarProps(note)} aria-hidden="true" />
            <button
              type="button"
              className="scr-chat-bubble"
              aria-label={`Open note ${noteTitle(note)}`}
              onClick={() => onOpen?.(note)}
            >
              {String(note.title || '').trim() && (
                <span className="scr-chat-bubble-title">
                  {note.locked ? '🔒 ' : ''}{note.title}
                </span>
              )}
              <span className="scr-chat-bubble-body">
                {note.locked ? 'Locked note' : (previewText(note, 400) || noteTitle(note))}
              </span>
              <span className="scr-chat-bubble-meta">
                {note.channel ? `${note.channel} · ` : ''}{fmtTime(noteTime(note))}
              </span>
            </button>
          </article>
        ))}
      </div>
      <form
        className="scr-chat-composer"
        onSubmit={(e) => { e.preventDefault(); send(); }}
      >
        <label className="scr-chat-label" htmlFor="scr-chat-input">Capture a note</label>
        <textarea
          id="scr-chat-input"
          className="scr-chat-input"
          rows={1}
          value={draft}
          placeholder="Type a quick note… (Enter to send)"
          aria-label="Capture a note"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
          }}
        />
        <button
          type="submit"
          className="scr-btn scr-btn-primary scr-chat-send"
          aria-label="Send note"
          disabled={!draft.trim()}
        >
          Send
        </button>
      </form>
    </section>
  );
}

/* ------------------------------------------------------------- JournalView */

export function JournalView({ notes = [], onOpen }) {
  const groups = useMemo(() => journalGroups(asArray(notes)), [notes]);
  if (!groups.length) {
    return (
      <section className="scr-journal" aria-label="Journal">
        <p className="scr-empty">No journal entries yet.</p>
      </section>
    );
  }
  return (
    <section className="scr-journal" aria-label="Journal">
      {groups.map((group, gi) => (
        <div key={`${group.label}-${gi}`} className="scr-journal-group">
          <h2 className="scr-journal-date">{group.label}</h2>
          <ul className="scr-journal-list">
            {group.notes.map((note) => (
              <li key={note.id} className="scr-journal-item">
                <span {...colourBarProps(note)} aria-hidden="true" />
                <button
                  type="button"
                  className="scr-journal-open"
                  aria-label={`Open note ${noteTitle(note)}`}
                  onClick={() => onOpen?.(note)}
                >
                  <span className="scr-journal-time">{fmtTime(noteTime(note))}</span>
                  <span className="scr-journal-main">
                    <span className="scr-journal-title">
                      {note.locked ? '🔒 ' : ''}{noteTitle(note)}
                    </span>
                    {!note.locked && previewText(note) && (
                      <span className="scr-journal-preview">{previewText(note)}</span>
                    )}
                    {asArray(note.tags).length > 0 && (
                      <span className="scr-journal-tags">
                        {note.tags.map((t) => `#${t}`).join(' ')}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/* ---------------------------------------------------------- ChannelsDrawer */

export function ChannelsDrawer({ open, channels = [], active, onPick, onAdd, onClose, counts }) {
  const [draft, setDraft] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const list = asArray(channels).map((ch) => (typeof ch === 'string'
    ? { id: ch, name: ch, icon: '' }
    : {
      id: ch?.id ?? ch?.name,
      name: String(ch?.name ?? ch?.id ?? ''),
      icon: String(ch?.icon || ''),
      count: ch?.count,
    }))
    .filter((ch) => ch.name);

  const add = () => {
    const name = draft.trim().replace(/^#/, '').slice(0, 40);
    if (!name) return;
    onAdd?.(name);
    setDraft('');
    inputRef.current?.focus();
  };

  return (
    <div className="scr-drawer-wrap">
      <button
        type="button"
        className="scr-drawer-backdrop"
        aria-label="Close channels"
        onClick={() => onClose?.()}
      />
      <aside className="scr-drawer is-open" role="dialog" aria-modal="true" aria-label="Channels">
        <header className="scr-drawer-head">
          <h2 className="scr-drawer-title">Channels</h2>
          <button type="button" className="scr-btn scr-btn-ghost scr-drawer-close"
            aria-label="Close channels" onClick={() => onClose?.()}>✕</button>
        </header>
        {list.length === 0 ? (
          <p className="scr-empty">No channels yet — add your first one below.</p>
        ) : (
          <ul className="scr-drawer-list">
            {list.map((ch) => {
              const n = ch.count ?? countFor(counts, ch.name) ?? countFor(counts, ch.id);
              const isActive = active === ch.name || active === ch.id;
              return (
                <li key={String(ch.id)} className="scr-drawer-item">
                  <button
                    type="button"
                    className={`scr-drawer-channel${isActive ? ' is-active' : ''}`}
                    aria-label={`Open channel ${ch.name}${n != null ? `, ${n} notes` : ''}`}
                    aria-pressed={isActive}
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => onPick?.(ch.name, ch)}
                  >
                    <span className="scr-drawer-channel-hash" aria-hidden="true">{ch.icon || '#'}</span>
                    <span className="scr-drawer-channel-name">{ch.name}</span>
                    {n != null && <span className="scr-drawer-channel-count">{n}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <form
          className="scr-drawer-add"
          onSubmit={(e) => { e.preventDefault(); add(); }}
        >
          <label className="scr-drawer-add-label" htmlFor="scr-channel-input">
            New channel
          </label>
          <input
            id="scr-channel-input"
            ref={inputRef}
            className="scr-drawer-input"
            type="text"
            value={draft}
            maxLength={40}
            placeholder="e.g. Ideas"
            aria-label="New channel name"
            onChange={(e) => setDraft(e.target.value)}
          />
          <button
            type="submit"
            className="scr-btn scr-btn-primary scr-drawer-add-btn"
            aria-label="Add channel"
            disabled={!draft.trim()}
          >
            Add
          </button>
        </form>
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------ ExportScreen */

const EXPORT_OPTIONS = [
  { kind: 'json', label: 'JSON', desc: 'Backup', countKey: 'notes' },
  { kind: 'text', label: 'Text', desc: '.txt', countKey: 'notes' },
  { kind: 'csv', label: 'CSV', desc: 'Spreadsheet', countKey: 'notes' },
  { kind: 'images', label: 'Images', desc: 'Photos', countKey: 'images' },
  { kind: 'themes', label: 'Themes', desc: 'Choices', countKey: 'themes' },
];
export function ExportScreen({ onExport, onImport, counts, syncPanel }) {
  const fileRef = useRef(null);
  const countText = (key) => counts && counts[key] != null ? counts[key] + ' ' + key : '';
  return (
    <section className="scr-export" aria-label="Export and import">
      <h2 className="scr-export-title">Export</h2>
      <ul className="scr-export-list">
        {EXPORT_OPTIONS.map((opt) => (
          <li key={opt.kind} className="scr-export-item">
            <button
              type="button"
              className="scr-export-option"
              aria-label={`Export ${opt.label}`}
              onClick={() => onExport?.(opt.kind)}
            >
              <span className="scr-export-option-main">
                <span className="scr-export-option-label">{opt.label}</span>
                <span className="scr-export-option-desc">{opt.desc}</span>
              </span>
              {countText(opt.countKey) && (
                <span className="scr-export-option-count">{countText(opt.countKey)}</span>
              )}
              <span className="scr-export-option-arrow" aria-hidden="true">↓</span>
            </button>
          </li>
        ))}
      </ul>

      <h2 className="scr-export-title">Import</h2>
      <div className="scr-import">
        <p className="scr-import-desc">
          JSON / text / CSV
          
        </p>
        <input
          ref={fileRef}
          id="scr-import-file"
          className="scr-import-file"
          type="file"
          accept=".json,.txt,.csv,application/json,text/plain,text/csv"
          aria-label="Choose a file to import"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImport?.(file);
            e.target.value = ''; // allow re-picking the same file
          }}
        />
        <label className="scr-btn scr-btn-primary scr-import-btn" htmlFor="scr-import-file">
          Import file
        </label>
      </div>

      {syncPanel != null && (
        <>
          <h2 className="scr-export-title">Sync</h2>
          <div className="scr-export-sync">{syncPanel}</div>
        </>
      )}
    </section>
  );
}

/* -------------------------------------------------------- ThemePreviewGrid */

export function ThemePreviewGrid({ themes = [], activeId, onPick }) {
  const list = asArray(themes).filter((t) => t && t.id);
  if (!list.length) return <p className="scr-empty">No themes available.</p>;
  return (
    <div className="scr-theme-grid" role="group" aria-label="Themes">
      {list.map((theme) => {
        const vars = theme.vars || {};
        const isActive = theme.id === activeId;
        return (
          <button
            key={theme.id}
            type="button"
            className={`scr-theme-tile${isActive ? ' is-active' : ''}`}
            style={{
              ...vars,
              background: `linear-gradient(150deg, ${vars['--bg2'] || 'transparent'}, ${vars['--bg1'] || 'transparent'} 60%, ${vars['--bg3'] || 'transparent'})`,
              color: vars['--ink'],
              borderColor: isActive ? vars['--accent'] : undefined,
              borderRadius: vars['--radius'],
              fontFamily: vars['--font-body'],
            }}
            aria-label={`Use theme ${theme.name || theme.id}${theme.desc ? ` — ${theme.desc}` : ''}${isActive ? ' (current theme)' : ''}`}
            aria-pressed={isActive}
            onClick={() => onPick?.(theme.id, theme)}
          >
            <span className="scr-theme-scene" aria-hidden="true">
              <ThemeScene themeId={theme.id} className="scr-theme-scene-svg" />
            </span>
            <span className="scr-theme-mascot" aria-hidden="true">
              {theme.mascot && <Mascot id={theme.mascot} size={56} decorative />}
            </span>
            <span className="scr-theme-name">{theme.name || theme.id}</span>
            {theme.desc && <span className="scr-theme-desc">{theme.desc}</span>}
            {theme.who && <span className="scr-theme-who">{theme.who}</span>}
            <span className="scr-theme-swatches" aria-hidden="true">
              {['--accent', '--accent2', '--card'].map((v) => (
                vars[v] && (
                  <span key={v} className="scr-theme-swatch" style={{ background: vars[v] }} />
                )
              ))}
            </span>
            {isActive && <span className="scr-theme-active-badge">Current</span>}
          </button>
        );
      })}
    </div>
  );
}
