'use client';

import { useState, type ReactNode } from 'react';
import theme from '../app/landing/landing.module.css';
import styles from './worker-day.module.css';
import { businessDate, dateOffset } from '../lib/workforce';
import type { WorkerView } from './useWorkforce';

const indicators = [
  ['completed', 'Completed'], ['pending', 'Pending'], ['overdue', 'Overdue or unresolved'],
  ['scheduled', 'Scheduled'], ['shifts', 'Shift recorded'],
] as const;
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const labelDate = (date: string) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'));
const timeLabel = (at: string, zone: string) => new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: zone }).format(new Date(at));
type Calendar = NonNullable<WorkerView['calendar']>;
type Props = {
  view: WorkerView; selected: string; page: number; now: number; error: string;
  select: (date: string) => void; setPage: (page: number) => void;
  navigate: (tab: string, id?: string) => void; children: ReactNode;
};
export type WorkerDaySelection = Pick<Props, 'selected' | 'page' | 'error' | 'select' | 'setPage'>;

function MonthArrow({ next = false }: { next?: boolean }) {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor"
    strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={next ? 'm6 4 4 4-4 4' : 'm10 4-4 4 4 4'} />
  </svg>;
}

function CalendarGrid({ today, selected, monthData, select }: {
  today: string; selected: string; monthData?: Calendar['days']; select: Props['select'];
}) {
  const [year, month, day] = selected.split('-').map(Number);
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const name = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(monthStart);
  const offset = (monthStart.getUTCDay() + 6) % 7;
  const dates = Array.from({ length: daysInMonth }, (_, index) => dateOffset(selected.slice(0, 7) + '-01', index));
  function moveMonth(amount: number) {
    const target = new Date(Date.UTC(year, month - 1 + amount, 1));
    const length = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    const first = target.toISOString().slice(0, 10);
    select(first.slice(0, 7) === today.slice(0, 7) ? today : dateOffset(first, Math.min(day, length) - 1));
  }
  return <section className={`worker-calendar ${theme.heroGradient} ${styles.calendar}`} aria-label="Work calendar">
    <div className="worker-calendar-header">
      <button type="button" aria-label="Previous month" disabled={selected.startsWith('1900-01')} onClick={() => moveMonth(-1)}><MonthArrow /></button>
      <h2 aria-live="polite">{name}</h2>
      <button type="button" aria-label="Next month" disabled={selected.startsWith('9998-12')} onClick={() => moveMonth(1)}><MonthArrow next /></button>
    </div>
    <button type="button" className="worker-calendar-today" onClick={() => select(today)}>Today</button>
    <div className="worker-calendar-grid">
      {weekdays.map(weekday => <span className="worker-calendar-weekday" key={weekday}>{weekday}</span>)}
      {Array.from({ length: offset }, (_, index) => <span key={index} aria-hidden="true" />)}
      {dates.map(date => {
        const counts = monthData?.[date];
        const markers = indicators.filter(([key]) => counts && (counts[key] > 0 || key === 'overdue' && counts.unresolved > 0));
        return <button type="button" key={date} aria-label={[labelDate(date), ...markers.map(([, text]) => text)].join(', ')}
          aria-pressed={date === selected} aria-current={date === today ? 'date' : undefined}
          onClick={() => select(date)}>
          {Number(date.slice(-2))}
          <span className="worker-calendar-markers" aria-hidden="true">
            {markers.map(([key]) => <span key={key} data-status={key} />)}
          </span>
        </button>;
      })}
    </div>
    <ul className="worker-calendar-legend" aria-label="Calendar key">
      {indicators.map(([key, title]) => <li key={key}><span data-status={key} aria-hidden="true" />{title}</li>)}
    </ul>
  </section>;
}

function RecentActivity({ data, current, now, zone, page, setPage, navigate, loadMessage }: {
  data?: Calendar; current: boolean; now: number; zone: string; page: number;
  setPage: Props['setPage']; navigate: Props['navigate']; loadMessage: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const entries = data?.activity ?? [];
  return <section className={styles.panel} aria-labelledby="worker-activity-heading">
    <h2 id="worker-activity-heading">Recent Activity</h2>
    {!data ? <p role="status">{loadMessage}</p> : !entries.length ? <p>No activity for this date.</p> :
      <ol className={styles.activity}>
        {(expanded || page > 0 ? entries : entries.slice(0, 5)).map(item => {
          const elapsed = Math.max(0, Math.floor((now - Date.parse(item.at)) / 60_000));
          const exact = timeLabel(item.at, zone);
          const label = item.detail || item.title;
          return <li key={item.id}>
            {item.target && current ? <button type="button" className="folio-link" onClick={() => navigate(item.target!.tab, item.target!.id)}>{label}</button> : <p>{label}</p>}
            <small>{item.kind} · {item.title !== label && item.title + ' · '}<time dateTime={item.at} title={exact}>
              {current && elapsed < 60 ? elapsed === 0 ? 'Just now' : elapsed + ' min ago' : exact}
            </time>{item.priority && ' · ' + item.priority}</small>
          </li>;
        })}
      </ol>}
    <div className={styles.actions}>
      {page > 0 && <button className="btn btn-secondary" type="button" onClick={() => setPage(page - 1)}>Previous activity</button>}
      {!expanded && page === 0 && entries.length > 5 && <button className="btn btn-secondary" type="button" onClick={() => setExpanded(true)}>View more activity</button>}
      {data && (expanded || page > 0) && (page + 1) * 8 < data.totalActivity &&
        <button className="btn btn-secondary" type="button" onClick={() => setPage(page + 1)}>Next activity</button>}
    </div>
  </section>;
}

export default function WorkerDayCalendar({ view, selected, page, now, error, select, setPage, navigate, children }: Props) {
  const current = selected === view.date;
  const calendar = view.calendar;
  const data = calendar?.date === selected && calendar.page === page ? calendar : undefined;
  const counts = data?.summary;
  const loadMessage = error ? 'Calendar data is temporarily unavailable.' : 'Loading selected date…';
  return <div className="worker-day-layout">
    <aside className="worker-day-overview" id="worker-day-calendar" aria-label="Calendar and activity" tabIndex={-1}>
      <CalendarGrid today={view.date} selected={selected} select={select}
        monthData={calendar?.month === selected.slice(0, 7) ? calendar.days : undefined} />
      <RecentActivity key={selected} {...{ data, current, now, zone: view.zone, page, setPage, navigate, loadMessage }} />
      <details className={styles.panel}>
        <summary>Date summary · {labelDate(selected)}</summary>
        {counts ? <>
          <dl className="worker-date-totals">
            <div><dt>Total</dt><dd>{counts.total}</dd></div><div><dt>Completed</dt><dd>{counts.completed}</dd></div>
            <div><dt>{selected > view.date ? 'Scheduled' : 'Remaining'}</dt><dd>{counts.pending + counts.scheduled}</dd></div>
            <div><dt>Overdue</dt><dd>{counts.overdue}</dd></div>
          </dl>
          {counts.total > 0 && selected <= view.date && <progress value={counts.completed} max={counts.total} aria-label="Daily completion" />}
          {selected < view.date && counts.unresolved > 0 && <small>{counts.unresolved} remain unresolved today.</small>}
        </> : <p role="status">{loadMessage}</p>}
      </details>
    </aside>
    <div className="worker-day-main">
      {current ? children : <section className="ops-delivery-sections" aria-label={selected < view.date ? 'Historical work' : 'Scheduled work'}>
        <div className="ops-panel workforce-card">
          <h2>{selected < view.date ? 'Historical work' : 'Scheduled work'}</h2>
          <p>{labelDate(selected)}</p>
          <button className="btn btn-secondary" type="button" onClick={() => select(view.date)}>Return to Today</button>
        </div>
        {!data ? <p role="status">{loadMessage}</p> : <>
          {selected < view.date && <section className="ops-panel workforce-card">
            <h3>Shift records</h3>
            {data.shifts.length ? data.shifts.map(shift => <div key={shift.id}>
              <p>{timeLabel(shift.startedAt, view.zone)}{shift.endedAt ? ' to ' + timeLabel(shift.endedAt, view.zone) : ' · Open'}</p>
              {shift.summary && <p>{shift.summary}</p>}
              {shift.handover && <p>{shift.handover.note}</p>}
            </div>) : <p>No shift recorded for this date.</p>}
          </section>}
          <section className="ops-panel workforce-card">
            <h3>{selected < view.date ? 'Recorded duties and requests' : 'Upcoming duties and reminders'}</h3>
            {!data.work.length && <p>{selected < view.date ? 'No work recorded for this date.' : 'Nothing is scheduled for this date.'}</p>}
            {data.work.map(row => <div className="worker-date-record" key={row.id}>
              <strong>{row.title}</strong>
              <p>{row.kind} · {row.status}{row.open && selected < view.date ? ' · Still unresolved' : ''}</p>
              {row.dueAt && <small>Due {labelDate(businessDate(row.dueAt, view.zone))} · {timeLabel(row.dueAt, view.zone)}</small>}
              {row.remindAt && <small>Reminder {timeLabel(row.remindAt, view.zone)}</small>}
            </div>)}
          </section>
        </>}
      </section>}
    </div>
  </div>;
}
