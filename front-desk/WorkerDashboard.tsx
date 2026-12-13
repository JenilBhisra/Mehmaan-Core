'use client';
import { floorNames, floorView, robotForRoom, robots, type RobotId } from '../ROS2 Simulation/phase4b/routes';
import ArchitecturalView from '../ROS2 Simulation/phase4a/ArchitecturalView';
import { departments } from '../lib/service-departments';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useStore } from '../lib/store';
import type { RobotStatus } from '../lib/pal/contracts';
import { dispatchStatus, workerRequestNeedsAttention, type WorkerRequest, type WorkerUpdate } from '../lib/worker-requests';
import { FleetFrame, FleetHeading } from './FleetChrome';
import { resolutionNoteLimit, serviceCompletionError, serviceWorkOutstanding, type ServiceCompletion } from '../lib/service-resolution';
import Pal from './Pal';
import WorkforceHistory from './WorkforceHistory';
import DashboardLayout, { useDashboardNavigation } from './DashboardLayout';
import { WorkerDeliveryControls, WorkerDeliveryRecovery } from './WorkerDeliveryControls';
import { MyDay, NoticeMessage } from './WorkforcePanels';
import { useWorkerNotificationText, useWorkforce, useWorkforceSpeech, type WorkerView } from './useWorkforce';
import dayStyles from './worker-day.module.css';
import utility from './worker-utilities.module.css';
import { Icon } from '../app/landing/Icon';
import theme from '../app/landing/landing.module.css';
import WorkerRequestQueue, { describeRequest as description, requestAnchor, type QueueFilter } from './WorkerRequestQueue';
import WorkerCompleted from './WorkerCompleted';
import Notifications from './WorkerNotifications';
import records from './worker-records.module.css';
import { OrderReference, RequestStatus } from './RequestDisplay';
import queueStyles from './worker-request-queue.module.css';
import fleetStyles from './worker-fleet.module.css';

const tabs = { day: 'My Day', queue: 'Request Queue', prepare: 'Prepare & Load', fleet: 'Fleet & Deliveries',
  completed: 'Completed', notifications: 'Notifications', performance: 'Performance', history: 'Work History', voice: 'Assistant' } as const;
function SimulatedFleet({ statuses }: { statuses: RobotStatus[] }) {
  const [selected, setSelected] = useState<RobotId>();
  const floor = selected ?? robots.find(id => statuses.some(robot => robot.id === id && robot.room)) ?? 'robot_1';
  const current = statuses.find(robot => robot.id === floor);

  return <section className="ops-panel ops-robot" aria-label="Simulated fleet">
    <nav className="ops-delivery-actions" aria-label="Fleet floors">
      {robots.map(id => <button key={id} type="button" className="btn btn-secondary"
        aria-pressed={floor === id} onClick={() => setSelected(id)}>{floorNames[id]}</button>)}
    </nav>
    <ArchitecturalView view={floorView[floor]} robot={current?.simulatedSample ?? null} />
    <div className="ops-delivery-actions">
      <strong>Robot {floor.slice(-1)} · {floorNames[floor]}</strong>
      <span>{current?.label ?? 'Awaiting status'}{current?.room && ` · Room ${current.room}`}</span>
      {current?.progress !== undefined && <progress aria-label="Robot travel progress" value={current.progress} max={100} />}
      <Link href="/simulation/preview" prefetch={false}>Recorded delivery</Link>
    </div>
  </section>;
}

function ServiceResolution({ id, busy, onComplete }: { id: string; busy: boolean; onComplete: (completion: ServiceCompletion) => void }) {
  const [note, setNote] = useState('');
  const [completed, setCompleted] = useState(false);
  const outstanding = serviceWorkOutstanding(note);
  const completion = { note, completed };
  return <form className="field" onSubmit={(event) => {
    event.preventDefault();
    if (!busy && !serviceCompletionError(completion)) onComplete(completion);
  }}>
    <label htmlFor={`resolution-${id}`}>Resolution note</label>
    <textarea className="input" id={`resolution-${id}`} value={note} maxLength={resolutionNoteLimit}
      placeholder="Describe the completed work" required onChange={(event) => setNote(event.target.value)} />
    <label>
      <input type="checkbox" checked={completed} required onChange={(event) => setCompleted(event.target.checked)} />
      {' '}I confirm the issue is resolved.
    </label>
    {outstanding && <p role="status">Leave the request open until the work is complete.</p>}
    <button type="submit" className="btn btn-primary" disabled={busy || Boolean(serviceCompletionError(completion))}>Mark complete</button>
  </form>;
}

export default function WorkerDashboard({ workerId }: { workerId: string }) {
  const { state, actor, department, workerRequests, request, storageIssue, robotStatuses } = useStore();
  const [tab, setTab] = useState<keyof typeof tabs>('day');
  const [calendarDate, setCalendarDate] = useState<string>();
  const [activityPage, setActivityPage] = useState(0);
  const calendarQuery = tab === 'day' ? '?' + new URLSearchParams({
    calendar: '1', page: String(activityPage), ...(calendarDate && { date: calendarDate }),
  }) : '';
  const workforce = useWorkforce<WorkerView>(actor?.id, calendarQuery);
  const speech = useWorkforceSpeech(workforce.view, workforce.send, actor?.id);
  const [navigationOpen, setNavigationOpen] = useDashboardNavigation();
  const [focusedRequest, setFocusedRequest] = useState<string>();
  const [notificationReview, setNotificationReview] = useState(0);
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [search, setSearch] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const queue = workerRequests.filter(({ status }) => status !== 'Completed' && status !== 'Cancelled');
  const mine = queue.filter(({ claimedBy }) => claimedBy === workerId);
  const waiting = queue.filter(({ status }) => status === 'Waiting');
  const attention = queue.filter(workerRequestNeedsAttention);
  const completed = workerRequests.filter(({ status }) => status === 'Completed' || status === 'Cancelled').reverse();
  const interrupted = queue.filter((row) => row.type === 'order' && row.delivery?.interrupted);
  const workforceView = useWorkerNotificationText(workforce.view, actor?.id);
  const workforceReady = Boolean(workforceView);
  const unread = workforceView?.notices.filter(row => !row.readAt && !row.archivedAt).length ?? 0;
  const pendingAlerts = workforceView?.notices.filter(row => !row.archivedAt && !row.resolvedAt && !row.acknowledgedAt) ?? [];
  const urgent = pendingAlerts.find(row => row.priority === 'Critical') ?? pendingAlerts.find(row => row.priority === 'High');
  const onBreak = Boolean(workforceView?.shift?.breaks.at(-1) && !workforceView?.shift?.breaks.at(-1)?.end);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (focusedRequest) document.getElementById(requestAnchor(focusedRequest))?.focus();
  }, [focusedRequest, tab, workforceReady, notificationReview]);

  function navigate(destination: string, reference?: string) {
    if (!Object.hasOwn(tabs, destination)) return;
    setTab(destination as keyof typeof tabs);
    if (destination === 'day') { setCalendarDate(undefined); setActivityPage(0); }
    if (destination !== 'voice') speech.suspendAssistant(false);
    setFocusedRequest(reference);
    if (reference && destination === 'notifications') setNotificationReview(current => current + 1);
    if (reference && destination === 'queue') { setFilter('all'); setSearch(''); }
    setIssue('');
  }

  async function update(kind: WorkerUpdate['kind'], { type, id }: WorkerRequest, completion?: ServiceCompletion) {
    setBusy(true);
    setIssue('');
    const result = await request({ op: 'worker-request', requestId: crypto.randomUUID(), action: { kind, type, id, completion } });
    if (result.applied && kind === 'claim') navigate('prepare', id);
    if (result.applied && kind === 'complete') navigate('completed', id);
    if (!result.applied) setIssue(result.error ?? 'The request has changed. Check its current status and try again.');
    setBusy(false);
  }

  const filteredQueue = { all: queue, waiting, mine, attention }[filter].filter((row) => {
    const query = search.trim().toLowerCase();
    return [row.room, row.id, description(row)].some((value) => value.toLowerCase().includes(query));
  });
  const statusFor = (row: WorkerRequest) => row.type === 'order'
    ? dispatchStatus(row, robotStatuses.find(robot => robot.id === robotForRoom(row.room))) : row.status;
  const section = department && ['worker', 'worker-1'].includes(workerId) ? 'Worker 1' :
    department && workerId === 'worker-2' ? 'Worker 2' : 'Worker · ' + workerId;
  const shiftStatus = onBreak ? 'On break' : workforceView?.shift ? 'On shift' : 'No active shift';
  const voiceEnabled = speech.unlocked && workforceView?.preferences.enabled;
  const voiceAudible = voiceEnabled && !workforceView?.preferences.muted;
  const voiceAction = !voiceEnabled ? 'Enable voice notifications' : voiceAudible ? 'Mute voice' : 'Unmute voice';
  return <DashboardLayout section={section} title={tabs[tab]} navLabel="Worker dashboard"
    items={(Object.keys(tabs) as (keyof typeof tabs)[]).map(id => ({
      id, label: tabs[id], count: id === 'queue' ? queue.length : id === 'prepare' ? mine.length : undefined,
      select: () => navigate(id),
    }))} active={tab} open={navigationOpen} setOpen={setNavigationOpen}>
    <div className={`${utility.bar}${tab === 'fleet' ? ' ' + utility.fleetBar : ''}`} role="group" aria-label="Worker utilities">
      {department && <>
        <span className={utility.department} title={`${departments[department].name} · ${departments[department].preparation}`}>
          <Icon name={department === 'HOUSEKEEPING' ? 'housekeeping' : 'service'} />
          {department === 'HOUSEKEEPING' ? 'Housekeeping' : departments[department].name}
        </span>
        <select aria-label="Availability" title="Availability" disabled={workforceView?.availabilityLocked}
          value={state.workerAvailability?.[workerId] ?? 'AVAILABLE'} onChange={event => {
          const availability = event.target.value as 'AVAILABLE' | 'BUSY' | 'OFFLINE';
          void request({ op: 'worker-availability', availability }).then(result => {
            if (!result.applied) setIssue(result.error ?? 'Availability could not be updated.');
          });
        }}><option value="AVAILABLE">Available</option><option value="BUSY">Busy</option><option value="OFFLINE">Offline</option></select>
      </>}
      {workforceView && <>
        <div className={utility.metadata}>
          <span className={utility.shift} data-state={onBreak ? 'break' : workforceView.shift ? 'active' : 'inactive'}
            title={shiftStatus}>{workforceView.shift ? shiftStatus : 'Off shift'}</span>
          <time dateTime={new Date(now).toISOString()}>{new Intl.DateTimeFormat('en-IN', {
            timeZone: workforceView.zone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
          }).format(now)}</time>
        </div>
        <div className={utility.actions}>
          <button type="button" onClick={() => navigate('notifications')} aria-label={`Notifications, ${unread} unread`} title="Notifications">
            <Icon name="bell" />
            {unread > 0 && <span className={utility.unread} aria-hidden="true">{unread}</span>}
          </button>
          <button type="button" aria-label={voiceAction} title={voiceAction} data-audible={Boolean(voiceAudible)} onClick={() => {
            if (!voiceEnabled) {
              speech.replay('Voice notifications enabled.');
              void workforce.send({ kind: 'preferences', enabled: true, muted: false });
            } else void workforce.send({ kind: 'preferences', muted: !workforceView.preferences.muted });
          }}><Icon name={voiceAudible ? 'volume' : 'volume-off'} /></button>
          <button type="button" onClick={() => navigate('voice')} aria-label="Open Assistant" title="Open assistant"><Icon name="mic" /></button>
        </div>
      </>}
    </div>
    {workforceView && !workforceView.preferences.languageConfigured && tab === 'day' &&
      <div className={`ops-panel workforce-urgent ${dayStyles.banner}`}>
        <span>Choose your preferred notification language.</span>
        <button className="btn btn-secondary" onClick={() => navigate('notifications', 'preferences')}>Language &amp; Notifications</button>
      </div>}
    {speech.issue && tab !== 'notifications' && <p role="status">{speech.issue}</p>}
    {urgent && <div className={records.alert} role="status">
      <Icon name="warning" /><strong><NoticeMessage row={urgent} /></strong>
      <button type="button" className={theme.button} onClick={() => navigate('notifications', urgent.id)}>Review alert</button>
    </div>}
    {tab === 'voice' ? <h1 className="talk-sr">Talk to the Worker Assistant</h1> : tab === 'fleet' ? <FleetHeading worker /> :
      tab !== 'day' && tab !== 'queue' && tab !== 'notifications' && tab !== 'completed' && tab !== 'performance' && tab !== 'history' && <div className="ops-section-head"><h1>{tabs[tab]}</h1></div>}
    {(issue || storageIssue || workforce.error) && <p role="alert">{issue || storageIssue || workforce.error}</p>}
    {tab === 'voice' ? <Pal workerLabel={department ? departments[department].name : undefined} onNavigate={(destination, options) => navigate(destination, options?.reference)}
      onAssistantAudio={speech.suspendAssistant} /> :
      tab === 'day' ? workforceView ? <MyDay view={workforceView} now={now} navigate={navigate} send={workforce.send}
        calendar={{ selected: calendarDate ?? workforceView.date, page: activityPage, error: workforce.error, setPage: setActivityPage,
          select: date => { setCalendarDate(date === workforceView.date ? undefined : date); setActivityPage(0); } }} />
        : <p role="status">{workforce.error ? 'My Day is unavailable.' : 'Loading your work…'}</p> :
      tab === 'notifications' ? <Notifications key={notificationReview} view={workforceView} speech={speech}
        navigate={navigate} send={workforce.send} focusedId={focusedRequest} /> :
      tab === 'history' || tab === 'performance' ? workforceView && actor &&
        <WorkforceHistory key={tab} actor={actor.id} date={workforceView.date} zone={workforceView.zone} performance={tab === 'performance'} /> :
      tab === 'fleet' ? <>
      {state.simulatedDeliveries ? <SimulatedFleet statuses={robotStatuses} /> : <FleetFrame protectedViewer />}
      {interrupted.length > 0 ? <section className={fleetStyles.exceptions} aria-label="Interrupted deliveries">
        <header><h2>Needs attention</h2><span aria-label={`${interrupted.length} delivery exceptions`}>{interrupted.length}</span></header>
        {interrupted.map((order) => order.type === 'order' && <WorkerDeliveryRecovery key={order.id} order={order} />)}
      </section> : !storageIssue && <p className={fleetStyles.empty} role="status">
        <Icon name="check" />No deliveries need attention.
      </p>}
    </> : tab === 'prepare' ? <section className={`ops-delivery-sections ${queueStyles.details}`} aria-label="Claimed requests">
      {mine.length ? mine.map((row) => <article className={`ops-robot ${queueStyles.detail}`} key={`${row.type}:${row.id}`}
        id={requestAnchor(row.id)} tabIndex={-1}>
        <h2 className="card-title">Room {row.room} · {row.type === 'order' ? 'Delivery order' : 'Service request'}</h2>
        <div className="ops-delivery-actions"><RequestStatus label={row.status} />
          <OrderReference id={row.id} label={`${row.type === 'order' ? 'Order' : 'Request'} ${row.id.slice(0, 8)}`} /></div>
        {row.type === 'order' ? <>
          <ul>{row.items.map(({ name, quantity }, index) => <li key={`${name}:${index}`}>
            {quantity} × {name}
          </li>)}</ul>
          {row.preferences?.length ? <p>Preferences: {row.preferences.map(({ text }) => text).join(', ')}</p> : null}
        </> : <p>{description(row)}</p>}
        {row.type === 'order' && <>
          {row.service && <div className="ops-delivery-actions">
            <p>{row.service.pickup ?? 'Pickup unavailable'} · {row.service.robot?.replace('robot_', 'Robot ') ?? 'No robot'} · Parent {row.service.parentId}</p>
            <p>Due {new Date(row.service.dueAt).toLocaleTimeString()} · {Math.max(0, Math.ceil((Date.parse(row.service.dueAt) - now) / 1000))} s remaining</p>
            {row.service.warnedAt && <p role="status">{row.service.breachedAt ? 'Service deadline exceeded' : 'Service deadline approaching'}</p>}
            {!row.service.readyAt && !row.issue && !(state.simulatedDeliveries && row.service.preparedAt) && <button type="button" className="btn btn-primary" disabled={busy || !row.service.pickup && Boolean(row.service.preparedAt)}
              onClick={() => void update(row.service?.preparedAt ? 'handoff' : row.service?.preparingAt ? 'prepared' : 'prepare', row)}>
              {row.service.preparedAt ? 'Confirm items at pickup station' : row.service.preparingAt ? 'Mark preparation complete' : 'Start preparation'}
            </button>}
          </div>}
          {row.issue && <p role="status">Missing items reported.</p>}
          {(row.status === 'Claimed' || row.delivery?.phase === 'COLLECTING' && !row.delivery.loadConfirmed && !row.delivery.interrupted) &&
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void update(row.issue ? 'clear-issue' : 'report-missing', row)}>
              {row.issue ? 'Clear missing items' : 'Report missing items'}
            </button>}
          <WorkerDeliveryControls order={row} />
        </>}
        {row.status === 'Claimed' && <>
          {row.type === 'service' && <ServiceResolution id={row.id} busy={busy} onComplete={(completion) => void update('complete', row, completion)} />}
          {(row.type !== 'order' || !row.service) && <div className="ops-delivery-actions"><button type="button" className="btn btn-secondary" disabled={busy}
            onClick={() => void update('release', row)}>Return to queue</button></div>}
        </>}
      </article>) : <div className="ops-empty">Claim a request from the queue to see it here.</div>}
    </section> : tab === 'queue' ? <WorkerRequestQueue rows={filteredQueue}
      counts={{ waiting: waiting.length, mine: mine.length, attention: attention.length }}
      filter={filter} query={search} setFilter={setFilter} setQuery={setSearch} now={now} workerId={workerId}
      hasRequests={queue.length > 0} status={statusFor}
      claimDisabled={row => busy || row.type === 'order' && Boolean(row.service &&
        (row.service.assignedTo !== workerId || ['BUSY', 'OFFLINE'].includes(state.workerAvailability?.[workerId] ?? 'AVAILABLE')))}
      claim={row => void update('claim', row)} open={id => navigate('prepare', id)} /> :
    <WorkerCompleted rows={completed} workerId={workerId} zone={workforceView?.zone} unavailable={Boolean(storageIssue)}
      status={statusFor} />}
  </DashboardLayout>;
}
