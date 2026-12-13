'use client';

import { useState, type FormEvent } from 'react';
import { businessDate, closedDuty, delayReasons, isOverdue, issueCategories, localDeadline, priorities,
  type Duty, type Notice, type Priority, type Template } from '../lib/workforce';
import { notificationLanguage, notificationLocales, type NotificationLocale } from '../lib/voice/notification-languages';
import { departments } from '../lib/service-departments';
import WorkforceHistory from './WorkforceHistory';
import type { WorkforceCommand } from '../lib/pal/workforce-validation';
import type { ReceptionView, SendWorkforce, WorkerView } from './useWorkforce';
import { FolioDialog } from './RoomBilling';
import WorkerDayCalendar, { type WorkerDaySelection } from './WorkerDayCalendar';
import styles from './worker-day.module.css';

type Navigate = (tab: string, reference?: string) => void;

const dateTime = (value: string, zone: string) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: zone }).format(new Date(value));
const field = (form: FormData, name: string) => String(form.get(name) ?? '').trim();
const lines = (value: string) => value.split('\n').map(text => text.trim()).filter(Boolean);
const deadline = (value: string, zone: string) => value ? localDeadline(value.slice(0, 10), value.slice(11, 16), zone) : null;
const priorityOptions = priorities.map(priority => <option key={priority}>{priority}</option>);
const idFor = (id: string) => 'worker-request-' + id;

export function useActions(send: SendWorkforce) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function act(action: WorkforceCommand) {
    setBusy(true);
    const result = await send(action);
    setStatus(result.error ?? result.message ?? '');
    setBusy(false);
    return !result.error;
  }
  return { status, busy, act };
}

function TaskFields({ duty, zone }: { duty?: Duty; zone: string }) {
  function local(value?: string) {
    if (!value) return '';
    const time = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(value));
    return businessDate(value, zone) + 'T' + time;
  }
  return <>
    <label>Task title <input className="input" name="title" defaultValue={duty?.title} required maxLength={180} /></label>
    <label>Instructions <textarea className="input" name="description" defaultValue={duty?.description} maxLength={1500} /></label>
    <label>Priority <select className="input" name="priority" defaultValue={duty?.priority ?? 'Normal'}>{priorityOptions}</select></label>
    <label>Due in hotel time <input className="input" name="dueAt" type="datetime-local" defaultValue={local(duty?.dueAt)} /></label>
    <label>Remind in hotel time <input className="input" name="remindAt" type="datetime-local" defaultValue={local(duty?.remindAt)} /></label>
    <label>Subtasks, one per line <textarea className="input" name="subtasks" defaultValue={duty?.subtasks.map(row => row.title).join('\n')} /></label>
  </>;
}

function taskFields(data: FormData, zone: string) {
  return { title: field(data, 'title'), description: field(data, 'description') || null,
    priority: field(data, 'priority') as Priority, dueAt: deadline(field(data, 'dueAt'), zone),
    remindAt: deadline(field(data, 'remindAt'), zone), subtasks: lines(field(data, 'subtasks')) };
}

function DayDialog({ title, close, status, children }: { title: string; close: () => void; status?: string; children: React.ReactNode }) {
  return <FolioDialog label={title} closeLabel="Close dialog" className={styles.dialog} onClose={close}>
    <h2>{title}</h2>{children}
    {status && <p role="status">{status}</p>}
    <button type="button" className="btn btn-secondary" onClick={close}>Cancel</button>
  </FolioDialog>;
}

function DutyCard({ duty, worker, date, zone, now, act, busy, status }: { duty: Duty; worker: string; date: string; zone: string;
  now: number; act: ReturnType<typeof useActions>['act']; busy: boolean; status: string }) {
  const [dialog, setDialog] = useState<'details' | 'note' | 'edit'>();
  const record = { id: duty.id, version: duty.updatedAt };
  const update = (status: Duty['status']) => void act({ kind: 'status', ...record, status });
  const editable = duty.worker === worker && ['Personal', 'Follow-up'].includes(duty.source);
  const overdue = isOverdue(duty, now);
  const close = () => setDialog(undefined);
  return <article className={styles.row} id={idFor(duty.id)} tabIndex={-1}>
    <div>
      <h3>{duty.title}</h3>
      <div className={styles.meta}><span className={styles.status} data-status={duty.status}>{duty.status}</span>
        <span>{duty.source}</span>{duty.priority !== 'Normal' && <strong>{duty.priority} priority</strong>}
        {duty.date < date && !closedDuty(duty) && <span>Carried forward from {duty.date}</span>}
        {duty.subtasks.length > 0 && <span>{duty.subtasks.filter(item => item.done).length}/{duty.subtasks.length} subtasks</span>}
      </div>
      {duty.dueAt && <p className={styles.deadline} data-overdue={overdue}>{overdue ? 'Overdue since ' : 'Due '}{dateTime(duty.dueAt, zone)}</p>}
    </div>
    <div className={styles.actions}>
      {!duty.worker ? <button className="btn btn-primary" disabled={busy} onClick={() => update('Assigned')}>Claim duty</button> :
        !closedDuty(duty) ? <>
          {duty.status !== 'In progress' && <button className="btn btn-secondary" disabled={busy} onClick={() => update('In progress')}>Start work</button>}
          <button className="btn btn-primary" disabled={busy || duty.subtasks.some(item => !item.done)} onClick={() => update('Completed')}>Complete duty</button>
        </> : null}
      <details className={styles.more}>
        <summary aria-label={`More actions for ${duty.title}`}>···</summary>
        <div onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); }}>
          <button type="button" onClick={() => setDialog('details')}>View details</button>
          {duty.worker && !closedDuty(duty) && <>
            <button type="button" onClick={() => setDialog('note')}>Add note</button>
            {duty.status !== 'Blocked' && <button type="button" disabled={busy} onClick={() => update('Blocked')}>Mark blocked</button>}
            {editable && <>
              <button type="button" onClick={() => setDialog('edit')}>Edit duty</button>
              <button type="button" disabled={busy} onClick={() => update('Cancelled')}>Cancel duty</button>
            </>}
          </>}
          {duty.status === 'Completed' && duty.source === 'Routine' &&
            <button type="button" disabled={busy} onClick={() => update('Assigned')}>Reopen duty</button>}
        </div>
      </details>
    </div>
    {dialog === 'details' && <DayDialog title={duty.title} close={close} status={status}>
      <p>{duty.status} · {duty.priority} · {duty.source} · Assigned by {duty.assignedBy}</p>
      {duty.description && <p>{duty.description}</p>}
      <p>Created {dateTime(duty.createdAt, zone)}{duty.completedAt && ' · Completed ' + dateTime(duty.completedAt, zone)}</p>
      {duty.notes.map((note, index) => <p key={index}>{note.by} · {note.text}</p>)}
      {duty.subtasks.map((item, index) => <label key={index}>
        <input type="checkbox" checked={item.done} disabled={busy || closedDuty(duty) || !duty.worker}
          onChange={event => void act({ kind: 'subtask', ...record, index, done: event.target.checked })} /> {item.title}
      </label>)}
    </DayDialog>}
    {dialog === 'note' && !closedDuty(duty) && <DayDialog title="Add work note" close={close} status={status}><form className="workforce-form" onSubmit={async event => {
      event.preventDefault();
      if (await act({ kind: 'note', ...record, text: field(new FormData(event.currentTarget), 'note') })) close();
    }}><label>Work note <input className="input" name="note" required maxLength={1500} /></label>
      <button className="btn btn-primary" disabled={busy}>Save note</button></form></DayDialog>}
    {dialog === 'edit' && !closedDuty(duty) && <DayDialog title="Edit duty" close={close} status={status}><form className="workforce-form" onSubmit={async event => {
      event.preventDefault();
      if (await act({ kind: 'edit', ...record, ...taskFields(new FormData(event.currentTarget), zone) })) close();
    }}><TaskFields duty={duty} zone={zone} /><button className="btn btn-primary" disabled={busy}>Save duty</button></form></DayDialog>}
  </article>;
}

export function MyDay({ view, now, navigate, send, calendar }: {
  view: WorkerView; now: number; navigate: Navigate; send: SendWorkforce; calendar: WorkerDaySelection;
}) {
  const { act, busy, status } = useActions(send);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [handover, setHandover] = useState('');
  const [category, setCategory] = useState('All duties');
  const [dialog, setDialog] = useState<'duty' | 'issue'>();
  const [delayId, setDelayId] = useState<string>();
  const { zone, date, worker, department, shift, duties, next } = view;
  const current = calendar.selected === date;
  const eligible = view.requests.filter(row => row.claimedBy === worker ||
    row.type === 'order' && row.service?.assignedTo === worker && row.status !== 'On hold');
  const open = eligible.filter(row => row.status !== 'Completed' && row.status !== 'Cancelled');
  const todayCompleted = eligible.filter(row => row.type === 'order' && row.service?.completedAt &&
    businessDate(row.service.completedAt, zone) === date);
  const completed = duties.filter(row => row.status === 'Completed' && row.completedAt &&
    businessDate(row.completedAt, zone) === date).length + todayCompleted.length;
  const overdue = open.filter(row => row.type === 'order' &&
    row.service && Date.parse(row.service.dueAt) <= now).length;
  const urgent = view.notices.filter(row => !row.archivedAt && !row.resolvedAt && !row.acknowledgedAt && ['Critical', 'High'].includes(row.priority));
  const showDuty = (duty: Duty) => [duty.title, duty.description].join(' ').toLowerCase().includes(query.toLowerCase()) &&
    (filter === 'All' || filter === 'Overdue' && isOverdue(duty, now) || duty.status === filter);
  const onBreak = Boolean(shift?.breaks.at(-1) && !shift.breaks.at(-1)?.end);
  const categories = {
    'All duties': duties,
    'Reception-assigned': duties.filter(row => row.assignedBy === 'Reception'),
    'Daily checklist': duties.filter(row => row.source === 'Routine'),
    'Personal duties': duties.filter(row => row.assignedBy !== 'Reception' && row.source !== 'Routine'),
  };
  const rank = (duty: Duty) => closedDuty(duty) ? 4 : duty.assignedBy === 'Reception' && ['High', 'Critical'].includes(duty.priority) ? 0 :
    duty.status === 'In progress' ? 1 : duty.source === 'Routine' || duty.assignedBy === 'Reception' ? 2 : 3;
  const visibleDuties = categories[category as keyof typeof categories].filter(showDuty).sort((a, b) => rank(a) - rank(b));
  const requestRank = (row: typeof open[number]) => row.type === 'service' ? Number(!['high', 'emergency'].includes(row.urgency.toLowerCase())) :
    Number(!(row.service?.breachedAt || row.delivery?.interrupted || row.service && Date.parse(row.service.dueAt) <= now));
  const visibleRequests = [...open].sort((a, b) => requestRank(a) - requestRank(b));
  const shiftControls = <section className={styles.panel}>
      <h2>{worker} · {departments[department].name}</h2>
      <p>{date} · {shift ? `Shift started ${dateTime(shift.startedAt, zone)}${onBreak ? ' · On break' : ''}` : 'No active shift'}</p>
      <div className="ops-delivery-actions">
        {!shift ? <button className="btn btn-primary" disabled={busy} onClick={() => void act({ kind: 'shift', action: 'start' })}>Start shift</button> :
          <><button className="btn btn-secondary" disabled={busy}
            onClick={() => void act({ kind: 'shift', action: onBreak ? 'resume' : 'break' })}>{onBreak ? 'End break' : 'Start break'}</button>
            <button className="btn btn-secondary" disabled={busy} onClick={() => void act({ kind: 'shift', action: 'review' })}>Review shift</button></>}
      </div>
      {shift && <form className="workforce-inline" onSubmit={event => {
        event.preventDefault();
        void act({ kind: 'shift', action: 'end', note: handover.trim() || undefined }).then(ok => { if (ok) setHandover(''); });
      }}><label>Handover note <input className="input" value={handover} onChange={event => setHandover(event.target.value)} maxLength={1500} /></label>
        <button className="btn btn-secondary" disabled={busy}>End shift</button></form>}
    </section>;
  return <div className={styles.day}>
    <section className={styles.overview}>
      <header className={styles.header}>
        <div><h1>My Day</h1><p>Your daily responsibilities, guest requests and service progress.</p></div>
        <div className={styles.actions}>
          {current && <>
            <button className="btn btn-primary" type="button" onClick={() => setDialog('duty')}>Add duty</button>
            <button className="btn btn-secondary" type="button" onClick={() => setDialog('issue')}>Report issue</button>
          </>}
          <a className={`btn btn-secondary ${styles.calendarJump}`} href="#worker-day-calendar">Calendar and activity</a>
        </div>
      </header>
      {current && <dl className={styles.stats}>
        {Object.entries({ 'Active requests': open.length, 'Overdue requests': overdue,
          'Pending duties': duties.filter(row => !closedDuty(row)).length, 'Completed today': completed }).map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>}
    </section>
    {status && <p role="status" className={styles.feedback}>{status}</p>}
    <WorkerDayCalendar view={view} now={now} navigate={navigate} {...calendar}>
    <div className={styles.work}>
    {urgent.length > 0 && <section className={styles.panel}><h2>Requires immediate attention</h2>
      {urgent.slice(0, 5).map(row => <button className="btn btn-secondary" key={row.id}
        onClick={() => navigate(row.target?.tab ?? 'notifications', row.target?.id)}><NoticeMessage row={row} /></button>)}</section>}
    <section className={styles.panel}><h2>Active guest requests</h2>
      {next && <div className={styles.next}>
        <p>{next.title} · {next.reason}{next.dueAt && ' · ' + remaining(next.dueAt, now)}</p>
        <button className="btn btn-secondary" onClick={() => navigate(next.tab, next.id)}>Open next action</button>
      </div>}
      {!open.length && <p>No active assignments.</p>}
      {visibleRequests.map(row => {
        const order = row.type === 'order' ? row : undefined;
        const phase = order?.service?.status ?? row.status;
        return <div className={styles.row} key={row.id}>
          <div><h3>Room {row.room}</h3><div className={styles.meta}>
            <span className={styles.status} data-status={phase}>{phase}</span>
            {order?.service && <span className={styles.deadline} data-overdue={Date.parse(order.service.dueAt) <= now}>{remaining(order.service.dueAt, now)}</span>}
          </div></div>
          <div className={styles.actions}>
            <button className="btn btn-primary" onClick={() => navigate(row.claimedBy === worker ? 'prepare' : 'queue', row.id)}>Open request</button>
            {order?.service && <button className="btn btn-secondary" onClick={() => setDelayId(row.id)}>Record delay</button>}
          </div>
          {order?.service && delayId === row.id && <DayDialog title={`Record delay · Room ${row.room}`} close={() => setDelayId(undefined)} status={status}>
            <form className="workforce-form" onSubmit={async event => {
            event.preventDefault();
            const reason = field(new FormData(event.currentTarget), 'reason') as typeof delayReasons[number];
            if (reason && await act({ kind: 'delay', id: row.id, reason })) setDelayId(undefined);
          }}><label>Delay reason <select className="input" name="reason" required><option value="">Choose a reason</option>
            {delayReasons.map(reason => <option key={reason}>{reason}</option>)}</select></label>
            <button className="btn btn-primary" disabled={busy}>Record</button></form></DayDialog>}
        </div>;
      })}
      {open.some(row => row.type === 'order' && row.service?.readyAt) && <p>Waiting for a dependency · check each request’s robot or collection status above.</p>}
      {todayCompleted.length > 0 && <p>Guest collections today · {todayCompleted.map(row => 'Room ' + row.room).join(', ')}</p>}
    </section>
    <section className={styles.panel} aria-labelledby="worker-duties-heading">
      <h2 id="worker-duties-heading">Today’s duties</h2>
      <div className={styles.categories} role="group" aria-label="Duty categories">
        {Object.keys(categories).map(label => <button type="button" className="btn btn-secondary" key={label}
          aria-pressed={category === label} onClick={() => setCategory(label)}>{label}</button>)}
      </div>
      <div className={styles.filters}>
        <label>Search duties <input type="search" className="input" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <label>Duty status <select className="input" value={filter} onChange={event => setFilter(event.target.value)}>
          {['All', 'Overdue', 'Pending', 'Assigned', 'In progress', 'Blocked', 'Completed', 'Cancelled'].map(row => <option key={row}>{row}</option>)}</select></label>
      </div>
      {visibleDuties.length ? visibleDuties.map(duty => <DutyCard key={duty.id} {...{ duty, worker, date, zone, now, act, busy, status }} />) : <p>No matching duties.</p>}
    </section>
    {shiftControls}
    {view.issues.length > 0 && <details className={styles.panel}><summary>Reported issues</summary>
      {view.issues.map(row => <p key={row.id}>{row.category} · {row.text} · {row.resolvedAt ? 'Resolved' :
        row.acknowledgedAt ? 'Acknowledged by Reception' : 'Open'}</p>)}</details>}
    </div>
    </WorkerDayCalendar>
    {dialog === 'duty' && <DayDialog title="Add duty" close={() => setDialog(undefined)} status={status}>
      <form className="workforce-form" onSubmit={async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        if (await act({ kind: 'create', ...taskFields(data, zone), reference: field(data, 'reference') || undefined })) setDialog(undefined);
      }}><TaskFields zone={zone} />
        <label>Follow up on <select className="input" name="reference"><option value="">Personal duty</option>
          {open.map(row => <option key={row.id} value={row.id}>Room {row.room} · {row.id.slice(0, 8)}</option>)}
          {duties.filter(row => row.worker === worker).map(row => <option key={row.id} value={row.id}>{row.title}</option>)}
          {view.issues.filter(row => !row.resolvedAt).map(row => <option key={row.id} value={row.id}>{row.category} · {row.text}</option>)}
        </select></label><button className="btn btn-primary" disabled={busy}>Save duty</button></form>
    </DayDialog>}
    {dialog === 'issue' && <DayDialog title="Report issue" close={() => setDialog(undefined)} status={status}>
      <form className="workforce-form" onSubmit={async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        if (await act({ kind: 'issue', category: field(data, 'category') as typeof issueCategories[number],
          priority: field(data, 'priority') as Priority, text: field(data, 'text') })) setDialog(undefined);
      }}><label>Category <select name="category" className="input">{issueCategories.map(row => <option key={row}>{row}</option>)}</select></label>
        <label>Priority <select name="priority" className="input" defaultValue="Normal">{priorityOptions}</select></label>
        <label>Issue details <textarea name="text" className="input" required maxLength={1500} /></label>
        <button className="btn btn-primary" disabled={busy}>Send to Reception</button></form>
    </DayDialog>}
  </div>;
}

function remaining(at: string, now: number) {
  const seconds = Math.ceil(Math.abs(Date.parse(at) - now) / 1000);
  const duration = seconds >= 3600 ? `${Math.floor(seconds / 3600)}h ${Math.floor(seconds % 3600 / 60)}m` :
    seconds >= 60 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : `${seconds}s`;
  return Date.parse(at) <= now ? duration + ' overdue' : duration + ' remaining';
}

export function NoticeMessage({ row }: { row: Notice }) {
  const localized = row.presentation;
  return <span lang={localized?.locale ?? 'en-IN'} dir={localized && notificationLanguage(localized.locale).dir}>
    {localized?.text ?? row.text}
  </span>;
}

function TemplateEditor({ template, act, busy }: { template?: Template; act: ReturnType<typeof useActions>['act']; busy: boolean }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void act({ kind: 'template', id: template?.id, title: field(data, 'title'), description: field(data, 'description') || undefined,
      department: field(data, 'department') as Template['department'], priority: field(data, 'priority') as Priority,
      enabled: data.has('enabled'), days: data.getAll('days').map(Number), dueTime: field(data, 'dueTime') || undefined,
      subtasks: lines(field(data, 'subtasks')) });
  }
  return <details className="ops-panel workforce-card"><summary>{template?.title ?? 'New checklist template'}</summary>
    <form className="workforce-form" onSubmit={submit}>
      <label>Title <input className="input" name="title" defaultValue={template?.title} required maxLength={180} /></label>
      <label>Description <textarea className="input" name="description" defaultValue={template?.description} /></label>
      <label>Department <select className="input" name="department" defaultValue={template?.department}>
        <option value="FNB">Food &amp; Beverage</option><option value="HOUSEKEEPING">Housekeeping</option></select></label>
      <label>Priority <select className="input" name="priority" defaultValue={template?.priority ?? 'Normal'}>{priorityOptions}</select></label>
      <label>Due time <input type="time" className="input" name="dueTime" defaultValue={template?.dueTime} /></label>
      <label>Enabled <input name="enabled" type="checkbox" defaultChecked={template?.enabled ?? true} /></label>
      <fieldset><legend>Recurrence</legend>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, index) => <label key={day}>
        <input type="checkbox" name="days" value={index} defaultChecked={template?.days.includes(index) ?? true} /> {day} </label>)}</fieldset>
      <label>Subtasks, one per line <textarea className="input" name="subtasks" defaultValue={template?.subtasks.join('\n')} /></label>
      <button className="btn btn-primary" disabled={busy}>Save template</button>
    </form>
  </details>;
}

export function ReceptionWorkforce({ view, actor, send }: { view: ReceptionView; actor: string; send: SendWorkforce }) {
  const { status, busy, act } = useActions(send);
  const [mode, setMode] = useState<'message' | 'create'>('create');
  const [historyWorker, setHistoryWorker] = useState('');
  const [editingDuty, setEditingDuty] = useState('');
  const { zone } = view;
  return <div className="ops-delivery-sections">
    <section className="ops-panel workforce-card">
      <h2>Assign work or send an instruction</h2>
      {status && <p role="status">{status}</p>}
      <label>Action <select className="input" value={mode} onChange={event => setMode(event.target.value as typeof mode)}>
        <option value="create">Assign duty</option><option value="message">Send instruction</option></select></label>
      <form className="workforce-form" key={mode} onSubmit={async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const [target, value] = field(data, 'recipient').split(':');
        const recipient = target === 'worker' ? { worker: value } : { department: value as Template['department'] };
        const saved = await act(mode === 'create' ? { kind: mode, ...recipient, ...taskFields(data, zone) } :
          { kind: mode, ...recipient, text: field(data, 'text'), priority: field(data, 'priority') as Priority,
            acknowledgement: data.has('acknowledgement'), language: field(data, 'language') as NotificationLocale });
        if (saved) form.reset();
      }}>
        <label>Recipient <select name="recipient" className="input" required>
          <optgroup label="Workers">{view.workers.map(row => <option key={row.id} value={'worker:' + row.id}>{row.id}</option>)}</optgroup>
          <optgroup label="Departments">{Object.entries(departments).map(([id, row]) => <option key={id} value={'department:' + id}>{row.name}</option>)}</optgroup>
        </select></label>
        {mode === 'create' ? <TaskFields zone={zone} /> : <>
          <label>Instruction language <select className="input" name="language" defaultValue="en-IN">
            {notificationLocales.map(locale => <option value={locale} key={locale}>{notificationLanguage(locale).englishName}</option>)}
          </select></label>
          <label>Instruction <textarea className="input" name="text" required maxLength={1500} /></label>
          <label>Priority <select className="input" name="priority" defaultValue="Normal">{priorityOptions}</select></label>
          <label><input type="checkbox" name="acknowledgement" /> Request acknowledgement</label>
        </>}<button className="btn btn-primary" disabled={busy}>{mode === 'create' ? 'Assign duty' : 'Send instruction'}</button>
      </form>
    </section>
    {view.workers.map(row => <section className="ops-panel workforce-card" key={row.id}>
      <h2>{row.id} · {departments[row.department].name}</h2>
      <p>{row.availability} · {row.view.shift ? 'On shift since ' + dateTime(row.view.shift.startedAt, zone) : 'No active shift'}</p>
      <p>{row.view.duties.filter(duty => !closedDuty(duty)).length} open duties · {row.view.duties.filter(duty => duty.source === 'Routine' && duty.status === 'Completed').length} routine duties completed</p>
      {row.view.requests.filter(request => request.type === 'order' && request.service?.assignedTo === row.id &&
        !['Completed', 'Cancelled'].includes(request.status)).map(request => request.type === 'order' &&
        <p key={request.id}>Room {request.room} · {request.service?.status}{request.service?.breachedAt && ' · Overdue'}</p>)}
    </section>)}
    <details className="ops-panel workforce-card"><summary>Reception duties and acknowledgements</summary>
      {view.duties.filter(duty => duty.assignedBy === 'Reception').map(duty => <div key={duty.id}>
        <p>{duty.title} · {duty.worker ?? departments[duty.department].name} · {duty.status}</p>
        {!closedDuty(duty) && <button className="btn btn-secondary" onClick={() => setEditingDuty(editingDuty === duty.id ? '' : duty.id)}>Edit instructions</button>}
        {editingDuty === duty.id && !closedDuty(duty) && <form className="workforce-form" onSubmit={async event => {
          event.preventDefault();
          if (await act({ kind: 'edit', id: duty.id, version: duty.updatedAt, ...taskFields(new FormData(event.currentTarget), zone) })) setEditingDuty('');
        }}><TaskFields duty={duty} zone={zone} /><button className="btn btn-primary" disabled={busy}>Save changes</button></form>}
      </div>)}
      {view.notices.map(row => <p key={row.id}>{row.worker} · {row.text} · {row.acknowledgedAt ? 'Acknowledged ' + dateTime(row.acknowledgedAt, zone) :
        row.acknowledgement ? 'Awaiting acknowledgement' : row.readAt ? 'Read' : 'Unread'}</p>)}
    </details>
    <details className="ops-panel workforce-card"><summary>Operational issues</summary>
      {view.issues.map(row => <div key={row.id}><p>{row.worker} · {row.category} · {row.priority} · {row.text}</p>
        <p>{row.resolvedAt ? 'Resolved' : row.acknowledgedAt ? 'Acknowledged' : 'Open'}</p>
        {!row.acknowledgedAt && <button className="btn btn-secondary" onClick={() => void act({ kind: 'review', target: 'issue', id: row.id })}>Acknowledge</button>}
        {!row.resolvedAt && <button className="btn btn-secondary" onClick={() => void act({ kind: 'review', target: 'issue', id: row.id, resolve: true })}>Resolve issue</button>}</div>)}
    </details>
    <details className="ops-panel workforce-card"><summary>Service escalations and recorded delays</summary>
      {view.escalations.map(row => <div key={row.id}><p>Room {row.room} · {row.englishTranslation} · {row.status}
        {row.acknowledged && ' · Acknowledged ' + dateTime(row.acknowledged.at, zone)}</p>
        {!row.acknowledged && row.id && <button className="btn btn-secondary" onClick={() => void act({ kind: 'review', target: 'escalation', id: row.id! })}>Acknowledge</button>}</div>)}
      {view.service.flatMap(row => row.delays.map((delay, index) => <p key={row.id + index}>Room {row.room} · {row.worker} · {delay.reason} · {dateTime(delay.at, zone)}</p>))}
    </details>
    <details className="ops-panel workforce-card"><summary>Shift summaries and handovers</summary>
      {view.shifts.map(shift => <div key={shift.id}><p>{shift.worker} · {dateTime(shift.startedAt, zone)} · {shift.summary ?? 'Active'}</p>
        {shift.handover && <><p>{shift.handover.note} · {shift.handover.references.length} references</p>
          {shift.handover.acknowledgedAt ? <p>Acknowledged {dateTime(shift.handover.acknowledgedAt, zone)}</p> :
            <button className="btn btn-secondary" onClick={() => void act({ kind: 'review', target: 'handover', id: shift.id })}>Acknowledge handover</button>}</>}</div>)}
    </details>
    <details className="ops-panel workforce-card"><summary>Recurring checklist templates</summary>
      <TemplateEditor act={act} busy={busy} />
      {view.templates.map(template => <TemplateEditor key={template.id} template={template} act={act} busy={busy} />)}
    </details>
    <section className="ops-panel workforce-card"><h2>Worker history</h2>
      <label>Worker <select className="input" value={historyWorker} onChange={event => setHistoryWorker(event.target.value)}>
        <option value="">Choose a worker</option>{view.workers.map(row => <option key={row.id}>{row.id}</option>)}</select></label>
      {historyWorker && <WorkforceHistory key={historyWorker} actor={actor} zone={zone} date={view.date} worker={historyWorker} />}
    </section>
    {status && <p role="status">{status}</p>}
  </div>;
}
