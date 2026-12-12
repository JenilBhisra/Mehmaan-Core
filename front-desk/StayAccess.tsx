'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { formatINR, outstanding, stayCharges } from '../lib/billing';
import { guestInviteCode, guestInviteLink } from '../lib/pal/guest-links';
import { useStore } from '../lib/store';
import { useGuestInviteHash } from './useGuestInviteHash';
import GuestEmailActivity from './GuestEmailActivity';
import CanonicalHotelView from './CanonicalHotelView';
import Housekeeping from './Housekeeping';
import type { RoomCommand } from '../lib/hotel/lifecycle';
import { floors, occupancy, roomFloor, rooms as roomIds, vacantRoom, type FloorId } from '../lib/hotel/layout';
import AuthShell from '../app/login/AuthShell';
import auth from '../app/login/auth.module.css';
import theme from '../app/landing/landing.module.css';
import { Icon } from '../app/landing/Icon';
import { FolioDialog } from './RoomBilling';
import { RoomsOverview } from './RoomsOverview';
import roomStyles from './rooms.module.css';

const signInRoles = { guest: 'Guest', reception: 'Reception', worker: 'Worker' } as const;
type SignInRole = keyof typeof signInRoles;
const signInDescriptions: Record<SignInRole, string> = {
  guest: 'Enter the check-in code issued by reception to access your stay.',
  reception: "Sign in to manage your hotel's operations and guest experiences.",
  worker: 'Sign in to manage assigned service requests and hotel operations.',
};
type Invite = { room: string; code: string; expiresAt?: number; guestOrigin?: string; sharedDatabase?: boolean };

async function access(body: { op: string; room?: string; stayId?: string; username?: string; password?: string; code?: string; email?: string; id?: string; destination?: string; reservation?: string }) {
  try {
    const response = await fetch('/api/pal', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const data: Partial<Omit<Invite, 'room'>> & { error?: string } = await response.json();
    return response.ok ? data : { error: data.error ?? 'The request could not be completed.' };
  } catch { return { error: 'Could not reach the hotel server. Try again.' }; }
}

export function GuestInviteSignIn({ hotel }: { hotel: boolean }) {
  const hash = useGuestInviteHash();
  const code = guestInviteCode(hash ?? '');
  if (hotel && hash === null) return <AuthShell><p role="status">Opening guest sign-in…</p></AuthShell>;
  if (hotel && code) return <StaySignIn key={code} inviteCode={code} />;
  return <AuthShell>
    <div className={auth.intro}>
      <h1 className={auth.heading}>Guest sign-in</h1>
      <p className={auth.error} role="alert">{hotel ? 'This guest link is incomplete. Ask Reception for a fresh QR code or enter your check-in code.' :
        'This address is running the demo. Ask Reception for the guest sign-in address for your stay.'}</p>
    </div>
    {hotel && <Link href="/login" className={theme.button}>Go to sign-in</Link>}
  </AuthShell>;
}

export function StaySignIn({ inviteCode, ended }: { inviteCode?: string; ended?: boolean } = {}) {
  const [role, setRole] = useState<SignInRole>('guest');
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const submitting = useRef(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setIssue('');
    const form = new FormData(event.currentTarget);
    const credential = String(form.get('credential') ?? '');
    const result = await access(role === 'guest' ? { op: 'guest-login', code: credential } :
      { op: `${role}-login`, password: credential, ...(role === 'worker' && { username: String(form.get('username')) }) });
    if (!result.error) { window.location.replace('/login'); return; }
    setIssue(result.error);
    submitting.current = false;
    setBusy(false);
  }

  return <AuthShell>
    <header className={auth.intro}>
      <h1 id="access-title" className={auth.heading}>Welcome back.</h1>
      <p id="access-description">{inviteCode ? 'Sign in to open the stay from this invitation.' : signInDescriptions[role]}</p>
      {ended && <p className={auth.notice} role="status">Your guest session has ended. Use a new check-in code to sign in again.</p>}
    </header>
    {!inviteCode && <div className={auth.roles} role="group" aria-label="Sign-in role">
      {(Object.keys(signInRoles) as SignInRole[]).map((option) =>
        <button key={option} type="button" aria-label={`${signInRoles[option]} sign-in`}
          aria-pressed={role === option} disabled={busy} onClick={() => { setRole(option); setIssue(''); }}>
          {signInRoles[option]}
        </button>)}
    </div>}
    <form className={auth.form} key={role} onSubmit={signIn} aria-busy={busy}
      aria-labelledby="access-title" aria-describedby="access-description">
      {role === 'worker' && <div className={auth.field}>
        <label htmlFor="worker-username">Worker username</label>
        <input id="worker-username" name="username" autoComplete="username" required maxLength={40} />
      </div>}
      <div className={auth.field}>
        <label htmlFor="stay-credential">{role === 'guest' ? 'Check-in code' : `${signInRoles[role]} password`}</label>
        <input id="stay-credential" name="credential" type="password" required maxLength={512}
          placeholder={role === 'guest' ? 'Enter your check-in code' : undefined}
          aria-invalid={issue ? true : undefined} aria-describedby={issue ? 'access-error' : undefined}
          defaultValue={role === 'guest' ? inviteCode : undefined} autoComplete={role === 'guest' ? 'one-time-code' : 'current-password'} />
      </div>
      {issue && <p id="access-error" className={auth.error} role="alert">{issue}</p>}
      <button className={`${theme.primary} ${theme.button} ${auth.submit}`} type="submit" disabled={busy}>
        {busy ? <><span className={auth.spinner} aria-hidden="true" />Signing in…</> : <>Sign in<Icon name="arrow" /></>}
      </button>
    </form>
    <p className={auth.assistance}>Need assistance? Contact {role === 'guest' ? 'reception.' : 'your administrator.'}</p>
  </AuthShell>;
}

export function SignOut({ className = 'btn btn-secondary' }: { className?: string }) {
  const [issue, setIssue] = useState('');
  const [busy, setBusy] = useState(false);
  return <>
    <button type="button" className={className} disabled={busy} onClick={async () => {
      setBusy(true);
      const result = await access({ op: 'sign-out' });
      if (result.error) { setIssue(result.error); setBusy(false); }
      else window.location.replace('/login');
    }}>{busy ? 'Signing out…' : 'Sign out'}</button>
    {issue && <span role="alert">{issue}</span>}
  </>;
}

function RoomDialog({ label, onClose, children, wide = false }: {
  label: string; onClose: () => void; children: ReactNode; wide?: boolean;
}) {
  return <FolioDialog label={label} onClose={onClose} closeLabel="Close"
    className={wide ? `${roomStyles.dialog} ${roomStyles.inviteDialog}` : roomStyles.dialog}>
    {children}
  </FolioDialog>;
}

function GuestInvite({ room, code, expiresAt, guestOrigin, sharedDatabase, onClose }: Invite & { onClose: () => void }) {
  const [message, setMessage] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const codeField = useRef<HTMLInputElement>(null);
  const linkField = useRef<HTMLInputElement>(null);
  const { url, localOnly } = guestInviteLink(code, window.location.origin, guestOrigin, sharedDatabase);
  const link = url.href;
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);

  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);

  async function copy(value: string, field: HTMLInputElement | null, name: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage(`${name} copied.`);
    } catch {
      field?.focus();
      field?.select();
      setMessage(`The ${name.toLowerCase()} is selected for copying.`);
    }
  }

  return <RoomDialog label={`Guest access for room ${room}`} onClose={onClose} wide>
    <div className={roomStyles.inviteBody}>
      <div className={`folio-flow ${roomStyles.inviteInfo}`}>
        <h2 ref={heading} tabIndex={-1}>Guest access for room {room}</h2>
        <p>The code, link, and QR all open the same one-time guest sign-in. {expiresAt ? `Expires ${new Intl.DateTimeFormat('en-IN', {
          dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
        }).format(expiresAt)} IST.` : 'Expires in 24 hours.'}</p>
        <div className="stay-copy-row">
          <div className="field"><label htmlFor="issued-code">Guest check-in code for room {room}</label>
            <input className="input stay-token" id="issued-code" ref={codeField} value={code} readOnly onFocus={(event) => event.currentTarget.select()} />
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => void copy(code, codeField.current, 'Code')}>Copy code</button>
        </div>
        <div className="stay-copy-row">
          <div className="field"><label htmlFor="issued-link">Guest sign-in link</label>
            <input className="input stay-token" id="issued-link" ref={linkField} value={link} readOnly onFocus={(event) => event.currentTarget.select()} />
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => void copy(link, linkField.current, 'Link')}>Copy link</button>
        </div>
        {localOnly && <p role="status">This QR uses Reception’s address because the stay is stored locally. To issue an invite for the hosted app, open Reception there or connect both apps to the same database.</p>}
        {loopback && <p>For guests scanning from another device, open Reception using an address their phones can reach.</p>}
        {message && <p role="status">{message}</p>}
      </div>
      <figure className={roomStyles.inviteQr}>
        <div className={roomStyles.qrSurface}>
          <QRCodeSVG value={link} size={180} level="M" marginSize={4} role="img" aria-label={`Guest sign-in QR code for room ${room}`} />
        </div>
        <figcaption>Scan to open guest sign-in</figcaption>
      </figure>
    </div>
  </RoomDialog>;
}

export function Rooms() {
  const { state, roomOperations, request } = useStore();
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const [notice, setNotice] = useState('');
  const [invite, setInvite] = useState<Invite>();
  const [issuance, setIssuance] = useState<{ room: string; stayId?: string; email?: string; reservation?: string }>();
  const [checkout, setCheckout] = useState<{ room: string; stayId: string; email?: string }>();
  const [transfer, setTransfer] = useState<{ room: string; stayId: string }>();
  const emailInput = useRef<HTMLInputElement>(null);
  const checkoutHeading = useRef<HTMLHeadingElement>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [floor, setFloor] = useState<FloorId | 'all'>('all');
  const [showHotel, setShowHotel] = useState(false);
  const [reservationRoom, setReservationRoom] = useState<string>();
  const [maintenance, setMaintenance] = useState<{ room: string; release: boolean }>();
  const stays = state.billing?.stays ?? {};
  const { rooms, formerRooms } = state.roomDirectory ?? { rooms: [], formerRooms: [] };
  const available = new Set(rooms.map(stay => stay.room));
  const totals = occupancy(stays);
  const displayedRooms = [...new Map([...rooms, ...formerRooms, ...roomIds.map(id => stays[id] ?? vacantRoom(id))]
    .map(stay => [stay.room, stay])).values()];
  const status = Object.fromEntries(displayedRooms.map(stay => [stay.room,
    roomOperations?.rooms.find(room => room.room === stay.room)?.status ?? (stay.checkedOutAt ? 'available' : 'occupied')]));
  const visible = displayedRooms.filter(({ room, checkedOutAt }) => room.includes(search.trim()) &&
    (floor === 'all' || roomFloor(room)?.id === floor) &&
    (filter === 'all' || Boolean(checkedOutAt) === (filter === 'vacant')));

  useEffect(() => { if (checkout) checkoutHeading.current?.focus({ preventScroll: true }); }, [checkout]);
  useEffect(() => { if (issuance) emailInput.current?.focus({ preventScroll: true }); }, [issuance]);

  function dismiss(close: () => void) {
    if (busy) return;
    close();
    setIssue('');
  }

  async function update(op: string, room: string, stayId?: string, email?: string, destination?: string, reservation?: string): Promise<boolean> {
    setBusy(true);
    setIssue('');
    setNotice('');
    const result = await access({ op, room, stayId, email, destination, reservation });
    setBusy(false);
    if (result.error) setIssue(result.error);
    else if (result.code) {
      setIssuance(undefined);
      setInvite({ room, code: result.code, expiresAt: result.expiresAt, guestOrigin: result.guestOrigin, sharedDatabase: result.sharedDatabase });
    }
    else if (op === 'close-stay') {
      setCheckout(undefined);
      if (invite?.room === room) setInvite(undefined);
      setNotice(`Room ${room} checked out.`);
    } else if (op === 'transfer-stay') {
      setTransfer(undefined);
      setNotice(`Stay transferred to room ${destination}.`);
    }
    return !result.error;
  }

  async function changeRoom(command: RoomCommand) {
    setBusy(true);
    setIssue('');
    const response = await request({ op: 'room-operation', command });
    setBusy(false);
    if (response.error) setIssue(response.error);
    else {
      setReservationRoom(undefined);
      setMaintenance(undefined);
    }
  }

  return <div className={`folio ${roomStyles.page}`}>
    <RoomsOverview hotelOpen={showHotel} onToggleHotel={() => setShowHotel(!showHotel)}
      capacity={totals.capacity} occupied={totals.occupied} percent={totals.percent}
      available={rooms.filter(stay => status[stay.room] === 'available').length} />
    {showHotel && <div id="rooms-hotel-view" className={roomStyles.hotelView}>
      <CanonicalHotelView status={status} onManage={room => { setFloor(roomFloor(room)!.id); setSearch(room); setFilter('all'); }} />
    </div>}
    <Housekeeping />
    {reservationRoom && <RoomDialog label={`Reserve room ${reservationRoom}`} onClose={() => dismiss(() => setReservationRoom(undefined))}>
      <h2>Reserve room {reservationRoom}</h2>
      <form className="folio-flow" onSubmit={event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        void changeRoom({ op: 'reserve', room: reservationRoom, id: crypto.randomUUID(),
          arrival: Date.parse(String(fields.get('arrival')) + '+05:30'), departure: Date.parse(String(fields.get('departure')) + '+05:30') });
      }}>
        <label className="field">Arrival (India time) <input className="input" name="arrival" type="datetime-local" required /></label>
        <label className="field">Departure (India time) <input className="input" name="departure" type="datetime-local" required /></label>
        <div className="ops-delivery-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>Confirm reservation</button>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => dismiss(() => setReservationRoom(undefined))}>Cancel</button>
        </div>
        {issue && <p className="stay-form-error" role="alert">{issue}</p>}
      </form>
    </RoomDialog>}
    {issuance && <RoomDialog label={`Guest email for room ${issuance.room}`} onClose={() => dismiss(() => setIssuance(undefined))}>
      <h2>{issuance.stayId ? 'Issue guest code' : 'Check in'} for room {issuance.room}</h2>
      <form className="folio-flow" onSubmit={(event) => {
        event.preventDefault();
        const email = String(new FormData(event.currentTarget).get('email') ?? '');
        void update(issuance.stayId ? 'guest-invite' : 'check-in', issuance.room, issuance.stayId, email, undefined, issuance.reservation);
      }}>
        <div className="field">
          <label htmlFor="stay-guest-email">Guest email</label>
          <input className="input" id="stay-guest-email" name="email" type="email" autoComplete="email" required maxLength={254}
            ref={emailInput} defaultValue={issuance.email} />
        </div>
        <div className="ops-delivery-actions">
          <button type="submit" className="btn btn-primary" disabled={busy || !available.has(issuance.room)}>{issuance.stayId ? 'Send new invite' : 'Check in and send email'}</button>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => dismiss(() => setIssuance(undefined))}>Cancel</button>
        </div>
        {issue && <p className="stay-form-error" role="alert">{issue}</p>}
      </form>
    </RoomDialog>}
    {invite && <GuestInvite key={invite.code} {...invite} onClose={() => setInvite(undefined)} />}
    {transfer && <RoomDialog label="Transfer guest stay" onClose={() => dismiss(() => setTransfer(undefined))}>
      <h2>Transfer stay from room {transfer.room}</h2>
      <form className="folio-flow" onSubmit={event => {
        event.preventDefault();
        const destination = String(new FormData(event.currentTarget).get('destination'));
        void update('transfer-stay', transfer.room, transfer.stayId, undefined, destination);
      }}>
        <label className="field">Available destination <select className="input" name="destination" required>
          <option value="">Choose a room</option>
          {rooms.filter(stay => status[stay.room] === 'available' && stay.room !== transfer.room).map(stay => <option key={stay.room} value={stay.room}>{stay.room}</option>)}
        </select></label>
        <div className="ops-delivery-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>Confirm transfer</button>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => dismiss(() => setTransfer(undefined))}>Cancel</button>
        </div>
        {issue && <p className="stay-form-error" role="alert">{issue}</p>}
      </form>
    </RoomDialog>}
    {checkout && <RoomDialog label={`Confirm checkout for room ${checkout.room}`} onClose={() => dismiss(() => setCheckout(undefined))}>
      <h2 ref={checkoutHeading} tabIndex={-1}>Check out room {checkout.room}?</h2>
      <p>The stay’s guest access will end immediately.{checkout.email ? ` The final bill will be emailed to ${checkout.email}.` : ' This stay has no guest email.'}</p>
      <div className="ops-delivery-actions">
        <button type="button" className="btn btn-primary" disabled={busy}
          onClick={() => void update('close-stay', checkout.room, checkout.stayId)}>Confirm checkout</button>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => dismiss(() => setCheckout(undefined))}>Cancel</button>
      </div>
      {issue && <p className="stay-form-error" role="alert">{issue}</p>}
    </RoomDialog>}
    {maintenance && <RoomDialog label={`Maintenance for room ${maintenance.room}`}
      onClose={() => dismiss(() => setMaintenance(undefined))}>
      <h2>{maintenance.release ? `Return room ${maintenance.room} to service?` : `Mark room ${maintenance.room} for maintenance?`}</h2>
      <p>{maintenance.release ? 'Confirm the room has been inspected and is ready for guests.' : 'The room will be unavailable for check-in until Reception returns it to service.'}</p>
      <div className="ops-delivery-actions">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void changeRoom(maintenance.release
          ? { op: 'release-maintenance', room: maintenance.room, inspected: true }
          : { op: 'maintenance', room: maintenance.room })}>
          {maintenance.release ? 'Confirm return to service' : 'Confirm maintenance'}
        </button>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => dismiss(() => setMaintenance(undefined))}>Cancel</button>
      </div>
      {issue && <p className="stay-form-error" role="alert">{issue}</p>}
    </RoomDialog>}
    <section className={roomStyles.directory} aria-label="Room directory">
      <div className={roomStyles.directoryHeader}>
        <div><h2>Room directory</h2>
          <p role="status">{state.hotelSimulation
            ? rooms.length ? 'Room directory synced with ROS 2.' : 'Waiting for a room list from ROS 2.'
            : 'Room directory loaded from the hotel layout.'}</p></div>
        {issue && !checkout && !issuance && !transfer && !reservationRoom && !maintenance &&
          <p className="stay-form-error" role="alert">{issue}</p>}
        {notice && <p role="status">{notice}</p>}
      </div>
      <div className={roomStyles.filters}>
        <div className="field"><label htmlFor="room-search">Find a room</label>
          <input className="input" id="room-search" type="search" inputMode="numeric" value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        <div className="field"><label htmlFor="room-status">Occupancy</label>
          <select className="input" id="room-status" value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">All rooms</option><option value="occupied">Occupied</option><option value="vacant">Vacant</option>
          </select>
        </div>
        <div className="field"><label htmlFor="room-floor">Floor</label>
          <select className="input" id="room-floor" value={floor} onChange={event => setFloor(event.target.value as typeof floor)}>
            <option value="all">All floors</option>
            {floors.map(floor => <option value={floor.id} key={floor.id}>{floor.name}</option>)}
          </select>
        </div>
      </div>
    {visible.length ? <div className="ops-table" tabIndex={0} aria-label="Room directory table"><table className="table">
      <thead><tr><th scope="col">Room</th><th scope="col">Status</th><th scope="col">Robot route</th><th scope="col">Room balance</th><th scope="col">Actions</th></tr></thead>
      <tbody>{visible.map((stay) => {
        const charges = stayCharges(state.billing, stay.id);
        const awaitingChoice = charges.some(({ status }) => status === 'choice');
        return <tr key={stay.room}>
        <td>{stay.room}</td><td><span className={roomStyles.roomStatus} data-room-state={status[stay.room]}>{status[stay.room][0].toUpperCase() + status[stay.room].slice(1)}</span></td>
        <td>{!available.has(stay.room) ? 'Unavailable' : state.hotelSimulation ? 'Reported by ROS 2' : 'In hotel layout'}</td>
        <td className={roomStyles.balance}>{stay.checkedOutAt ? '—' : <>
          <Link className="folio-link" href={`?tab=accounting&ledgerRoom=${encodeURIComponent(stay.room)}`}
            aria-label={`Open room ${stay.room} account`}>{formatINR(outstanding(charges))}</Link>
          {awaitingChoice && <small className="ops-record-meta">Payment choice pending</small>}
        </>}</td>
        <td>{stay.checkedOutAt ? <div className="ops-delivery-actions">
          {available.has(stay.room) && status[stay.room] === 'available' && <>
            <button type="button" className="btn btn-primary" disabled={busy}
              onClick={() => { setIssue(''); setCheckout(undefined); setIssuance({ room: stay.room }); }}>Check in</button>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => { setIssue(''); setReservationRoom(stay.room); }}>Reserve</button>
            <button type="button" className={`btn btn-secondary ${roomStyles.warning}`} disabled={busy}
              onClick={() => { setIssue(''); setMaintenance({ room: stay.room, release: false }); }}>Mark maintenance</button>
          </>}
          {status[stay.room] === 'maintenance' && <button type="button" className="btn btn-secondary" disabled={busy}
            onClick={() => { setIssue(''); setMaintenance({ room: stay.room, release: true }); }}>Confirm return to service</button>}
          {roomOperations?.reservations.filter(booking => booking.room === stay.room && booking.status === 'booked').map(booking =>
            <div className="stay-actions" key={booking.id}>
              <span>{new Date(booking.arrival).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} to {new Date(booking.departure).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</span>
              <button type="button" className="btn btn-primary" disabled={busy || !available.has(stay.room) || status[stay.room] !== 'reserved'}
                onClick={() => { setIssue(''); setIssuance({ room: stay.room, reservation: booking.id }); }}>Check in reservation</button>
              <button type="button" className="btn btn-secondary" disabled={busy}
                onClick={() => void changeRoom({ op: 'cancel-reservation', id: booking.id })}>Cancel reservation</button>
            </div>)}
        </div> : <>
          <div className="ops-delivery-actions">{available.has(stay.room) && <button type="button" className="btn btn-primary" disabled={busy}
            onClick={() => { setIssue(''); setCheckout(undefined); setIssuance({ room: stay.room, stayId: stay.id, email: stay.guestEmail }); }}>Issue guest code</button>}{' '}
          <button type="button" className="btn btn-secondary" disabled={busy}
            onClick={() => { setIssue(''); setCheckout(undefined); setIssuance(undefined); setTransfer({ room: stay.room, stayId: stay.id }); }}>Transfer stay</button>{' '}
          <button type="button" className={`btn btn-secondary ${roomStyles.warning}`} disabled={busy}
            onClick={() => { setIssue(''); setIssuance(undefined); setCheckout({ room: stay.room, stayId: stay.id, email: stay.guestEmail }); }}>Check out</button></div>
        </>}</td>
        </tr>;
      })}</tbody>
    </table></div> : <p className="ops-empty">No rooms match these filters.</p>}
    </section>
    <GuestEmailActivity onRetry={async (id) => (await access({ op: 'retry-guest-email', id })).error} />
  </div>;
}
