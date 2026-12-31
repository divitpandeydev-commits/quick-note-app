// Calendar + Widgets screens (own design matching Divit's references,
// 31 Dec 2026). Calendar: clean white month, coloured event bars with
// multi-day spans, today outlined, simple day list below. Widgets: a
// phone-home-screen style board over the theme wallpaper with a blue
// icon bar and pastel sticky-note cards. Short labels only, line icons,
// no explanatory text. Dark themes get the dark surface/tints.
import { useMemo, useRef, useState } from 'react';
import { parseChecklist } from './features.js';
import { cardTint, fmtCardDate, plainPreview } from './homeDesign.js';
import {
  eventColor, noteEvents, monthWeeks, layoutWeek, eventsOnDay,
  eventTimeLabel, widgetNotes, normalizeWidgetSize, WIDGET_LINES,
  WIDGET_SIZES, dateKey, MAX_LANES,
} from './calendarWidgets.js';
import { ThemeScene } from './scenes.jsx';

const PATHS = {
  calendar: 'M5 6h14v14H5z M5 10h14 M8 3v4 M16 3v4',
  pencil: 'M5 19l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L9 18z M14.5 6.5l3 3',
  checkCircle: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z M8.5 12.5l2.5 2.5 4.5-5',
  alarm: 'M12 8a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M12 11v3l2 1.5 M5.5 3.5L3 6 M18.5 3.5L21 6',
  prev: 'M14.5 5.5L8 12l6.5 6.5',
  next: 'M9.5 5.5L16 12l-6.5 6.5',
  plus: 'M12 5v14 M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3 M6 11h12v9H6z M12 15v2',
};
function LineIcon({ name, className = '' }) {
  return (
    <svg className={`cw-icon ${className}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} fill="none" stroke="currentColor" strokeWidth="1.8"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const asArray = (v) => (Array.isArray(v) ? v : []);
const sameDay = (a, b) => a.getFullYear() === b.getFullYear()
  && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
function noteLabel(note) {
  if (note?.locked) return 'Locked';
  return String(note?.title || '').trim()
    || plainPreview(note?.body, 1).split('\n')[0]
    || 'Untitled';
}
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/* ------------------------------------------------------------ CalendarView */

export function CalendarView({
  notes = [], onOpen, onToggleDone, monthCursor, setMonthCursor, dark = false,
}) {
  const cursor = useMemo(() => {
    const d = monthCursor instanceof Date && !Number.isNaN(monthCursor)
      ? monthCursor : new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }, [monthCursor]);
  const today = useMemo(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }, []);
  const [selected, setSelected] = useState(today);
  const touchX = useRef(null);
  const swipedAt = useRef(0);

  const events = useMemo(() => noteEvents(asArray(notes)), [notes]);
  const weeks = useMemo(() => monthWeeks(cursor), [cursor]);
  const dayEvents = useMemo(() => eventsOnDay(events, selected), [events, selected]);
  const viewingCurrentMonth = cursor.getFullYear() === today.getFullYear()
    && cursor.getMonth() === today.getMonth();

  const moveMonth = (delta) => {
    const next = new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1);
    setMonthCursor?.(next);
    setSelected(sameDay(next, new Date(today.getFullYear(), today.getMonth(), 1))
      ? today : next);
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
    <section className={`cal${dark ? ' cal-dark' : ''}`} aria-label="Calendar">
      <header className="cal-head">
        <h2 className="cal-title">
          {cursor.toLocaleDateString([], { month: 'long', year: 'numeric' })}
        </h2>
        <div className="cal-head-actions">
          <button type="button" className="cal-nav" aria-label="Previous month"
            onClick={() => moveMonth(-1)}><LineIcon name="prev" /></button>
          <button type="button" className="cal-nav" aria-label="Next month"
            onClick={() => moveMonth(1)}><LineIcon name="next" /></button>
          <button type="button" className="cal-month-btn" aria-label="Go to today"
            onClick={goToday}>
            <LineIcon name="calendar" className="cal-month-icon" />
            <span>Today</span>
          </button>
        </div>
      </header>

      <div className="cal-weekdays" aria-hidden="true">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <span key={i} className={`cal-weekday${viewingCurrentMonth && i === today.getDay() ? ' is-today' : ''}`}>{d}</span>
        ))}
      </div>

      <div
        className="cal-grid"
        role="group"
        aria-label={cursor.toLocaleDateString([], { month: 'long', year: 'numeric' })}
        onClickCapture={(e) => {
          if (Date.now() - swipedAt.current < 350) { e.preventDefault(); e.stopPropagation(); }
        }}
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touchX.current == null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 56) { swipedAt.current = Date.now(); moveMonth(dx < 0 ? 1 : -1); }
        }}
      >
        {weeks.map((week) => {
          const { bars, overflow } = layoutWeek(week, events);
          const hasOverflow = Object.keys(overflow).length > 0;
          return (
            <div key={dateKey(week[0])} className={`cal-week${hasOverflow ? ' has-overflow' : ''}`}>
              {week.map((date, col) => {
                const isToday = sameDay(date, today);
                const isSelected = sameDay(date, selected);
                const count = eventsOnDay(events, date).length;
                return (
                  <button
                    key={dateKey(date)}
                    type="button"
                    style={{ gridColumn: col + 1 }}
                    className={[
                      'cal-day',
                      date.getMonth() === cursor.getMonth() ? '' : 'is-outside',
                      isToday ? 'is-today' : '',
                      isSelected ? 'is-selected' : '',
                    ].filter(Boolean).join(' ')}
                    aria-label={`${DAYS_SHORT[date.getDay()]} ${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}${isToday ? ', today' : ''}${count ? `, ${count} note${count === 1 ? '' : 's'}` : ''}`}
                    aria-pressed={isSelected}
                    aria-current={isToday ? 'date' : undefined}
                    onClick={() => pickDay(date)}
                  >
                    <span className="cal-day-num">{date.getDate()}</span>
                  </button>
                );
              })}
              {bars.map(({ event, lane, colStart, colEnd, isStart, isEnd }) => (
                <button
                  key={`${event.note.id}-${dateKey(week[0])}`}
                  type="button"
                  className={`cal-bar${isStart ? ' is-start' : ''}${isEnd ? ' is-end' : ''}${event.note.done ? ' is-done' : ''}`}
                  style={{
                    gridColumn: `${colStart + 1} / ${colEnd + 2}`,
                    gridRow: lane + 2,
                    background: eventColor(event.note),
                  }}
                  aria-label={`Open ${noteLabel(event.note)}`}
                  onClick={() => onOpen?.(event.note)}
                >
                  <span>{noteLabel(event.note)}</span>
                </button>
              ))}
              {week.map((date, col) => (overflow[dateKey(date)] ? (
                <span
                  key={`more-${dateKey(date)}`}
                  className="cal-more"
                  style={{ gridColumn: col + 1, gridRow: MAX_LANES + 2 }}
                  aria-hidden="true"
                >...</span>
              ) : null))}
            </div>
          );
        })}
      </div>

      <h3 className="cal-list-title">
        {sameDay(selected, today)
          ? 'Today'
          : `${DAYS_SHORT[selected.getDay()]} ${selected.getDate()} ${MONTHS_SHORT[selected.getMonth()]}`}
      </h3>
      {dayEvents.length === 0 ? (
        <p className="cal-empty">No notes</p>
      ) : (
        <ul className="cal-list">
          {dayEvents.map((event) => {
            const { note } = event;
            const time = eventTimeLabel(event);
            return (
              <li key={note.id} className={`cal-row${note.done ? ' is-done' : ''}`}>
                <input
                  type="checkbox"
                  className="cal-check"
                  checked={Boolean(note.done)}
                  disabled={Boolean(note.locked)}
                  aria-label={`${note.done ? 'Not done' : 'Done'}: ${noteLabel(note)}`}
                  onChange={() => onToggleDone?.(note)}
                />
                <button type="button" className="cal-row-title"
                  aria-label={`Open ${noteLabel(note)}`}
                  onClick={() => onOpen?.(note)}>
                  {note.locked ? 'Locked note' : noteLabel(note)}
                </button>
                {time && (
                  <span className="cal-row-time">
                    {note.reminderAt ? <LineIcon name="alarm" className="cal-alarm" /> : null}
                    {time}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------- WidgetsView */

export function WidgetsView({
  notes = [], dark = false, wallpaper = null, themeId,
  onOpen, onNew, onCalendar, onToggleWidget, onWidgetSize, onToggleCheck,
  tintFor,
}) {
  const [choosing, setChoosing] = useState(false);
  const live = useMemo(
    () => asArray(notes).filter((n) => n && !n.trashed && !n.archived),
    [notes],
  );
  const shown = useMemo(() => widgetNotes(live), [live]);
  const shownIds = useMemo(() => new Set(shown.map((n) => n.id)), [shown]);
  const chooser = useMemo(
    () => [...live].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
    [live],
  );

  return (
    <section
      className={`widgets${dark ? ' widgets-dark' : ''}`}
      aria-label="Widgets"
      style={wallpaper ? { backgroundImage: wallpaper } : undefined}
    >
      {themeId && (
        <span className="widgets-scene" aria-hidden="true">
          <ThemeScene themeId={themeId} />
        </span>
      )}
      <div className="widgets-shade" aria-hidden="true" />
      <div className="widgets-inner">
        <h2 className="widgets-title">Widgets</h2>
        <div className="widgets-bar" role="group" aria-label="Widgets">
          <button type="button" aria-label="New note" onClick={() => onNew?.()}>
            <LineIcon name="pencil" />
          </button>
          <button type="button" aria-label="Choose widgets" aria-pressed={choosing}
            className={choosing ? 'is-active' : ''}
            onClick={() => setChoosing((v) => !v)}>
            <LineIcon name="checkCircle" />
          </button>
          <button type="button" aria-label="Calendar" onClick={() => onCalendar?.()}>
            <LineIcon name="calendar" />
          </button>
        </div>

        {choosing && (
          <ul className="widgets-chooser" aria-label="Choose widgets">
            {chooser.map((note) => {
              const on = shownIds.has(note.id);
              return (
                <li key={note.id} className="widgets-chooser-row">
                  <span className="widgets-chooser-title">{noteLabel(note)}</span>
                  <button
                    type="button"
                    className={`widgets-toggle${on ? ' is-on' : ''}`}
                    aria-pressed={on}
                    aria-label={`${on ? 'Remove widget' : 'Add widget'}: ${noteLabel(note)}`}
                    onClick={() => onToggleWidget?.(note, on)}
                  >
                    <LineIcon name={on ? 'check' : 'plus'} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {shown.length === 0 && !choosing ? (
          <button type="button" className="widgets-add" aria-label="Add widgets"
            onClick={() => setChoosing(true)}>
            <LineIcon name="plus" />
          </button>
        ) : (
          <div className="widgets-grid">
            {shown.map((note) => {
              const size = normalizeWidgetSize(note.widgetSize);
              const lines = WIDGET_LINES[size];
              const tint = tintFor ? tintFor(note) : cardTint(note, null, dark);
              const items = note.locked ? [] : parseChecklist(note.body);
              const preview = note.locked ? '' : plainPreview(note.body, lines);
              return (
                <article
                  key={note.id}
                  className={`widget-card widget-${size}`}
                  style={{
                    '--card-bg': tint.bg, '--card-bar': tint.bar,
                    '--card-ink': tint.ink, '--card-muted': tint.muted,
                  }}
                  onClick={(e) => {
                    if (choosing) return;
                    if (!e.target.closest('button,input,label')) onOpen?.(note);
                  }}
                >
                  <h3>
                    <button type="button" className="widget-title"
                      aria-label={`Open ${noteLabel(note)}`}
                      onClick={() => { if (!choosing) onOpen?.(note); }}>
                      {noteLabel(note)}
                    </button>
                  </h3>
                  <p className="widget-date">{fmtCardDate(note.reminderAt || note.updatedAt)}</p>
                  {note.locked ? (
                    <div className="widget-locked" aria-label="Locked note">
                      <LineIcon name="lock" />
                    </div>
                  ) : items.length > 0 ? (
                    <ul className="widget-checklist">
                      {items.slice(0, lines).map((item) => (
                        <li key={item.lineIndex}>
                          <label className={item.done ? 'done' : ''}>
                            <input
                              type="checkbox"
                              checked={item.done}
                              aria-label={`${item.done ? 'Uncheck' : 'Check'} ${item.text}`}
                              onChange={() => onToggleCheck?.(note, item)}
                            />
                            <span>{item.text}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  ) : preview ? (
                    <p className="widget-preview">{preview}</p>
                  ) : null}
                  {choosing && (
                    <div className="widget-controls" role="group"
                      aria-label={`Widget size for ${noteLabel(note)}`}>
                      {WIDGET_SIZES.map((s) => (
                        <button key={s} type="button"
                          className={size === s ? 'is-active' : ''}
                          aria-pressed={size === s}
                          aria-label={`Size ${s}`}
                          onClick={() => onWidgetSize?.(note, s)}>{s}</button>
                      ))}
                      <button type="button" className="widget-remove"
                        aria-label={`Remove widget: ${noteLabel(note)}`}
                        onClick={() => onToggleWidget?.(note, true)}>✕</button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
