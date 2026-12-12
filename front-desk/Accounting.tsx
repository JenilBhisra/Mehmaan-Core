'use client';

import { useEffect, useRef, useState } from 'react';
import { accountingStatus, accountingStays, paymentTotal, remainingAfterCash, type AccountingStay } from '../lib/accounting';
import { currentStay, formatINR, type Charge } from '../lib/billing';
import { displayOrderItems } from '../lib/order-details';
import { orderStatus, useStore } from '../lib/store';
import { ChargeStatus, ConfirmCashButton, orderRef, paymentLabel, timestamp } from './RoomBilling';
import theme from '../app/landing/landing.module.css';
import styles from './accounting.module.css';

const money = formatINR;
const filters = ['All statuses', 'Outstanding', 'Awaiting cash confirmation', 'Settled'] as const;
type Filter = (typeof filters)[number];

function showTime(value?: string) {
  return value && Number.isFinite(Date.parse(value)) ? `${timestamp(value)} IST` : 'Date unavailable';
}

function stayDescription({ stay, current, orders }: AccountingStay) {
  if (stay.openedAt) return `Opened ${showTime(stay.openedAt)}`;
  if (stay.checkedOutAt) return `Checked out ${showTime(stay.checkedOutAt)}`;
  const first = orders.at(-1)?.createdAt;
  return first && Number.isFinite(Date.parse(first)) ? `First order ${showTime(first)}` : current ? 'Current stay' : 'Past stay';
}

function chargeItems(charge: Charge) {
  return charge.lines.map(({ name, quantity }) => `${quantity} × ${name}`).join(', ');
}

function StayStatus({ row }: { row: AccountingStay }) {
  const status = accountingStatus(row);
  return <span className={styles.status} data-status={status}>{status}</span>;
}

function StayDetail({ row, onClose }: { row: AccountingStay; onClose: () => void }) {
  const { state, request, localDemo } = useStore();
  const [notice, setNotice] = useState('');
  const [opening, setOpening] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  const chargesByOrder = new Map(row.charges.map((charge) => [charge.orderId, charge]));
  const chargesById = new Map(row.charges.map((charge) => [charge.id, charge]));
  return <section className={`${styles.panel} ${styles.ledger}`} aria-label={`Accounting detail for room ${row.stay.room}`}>
    <header className={styles.ledgerHeader}>
      <div>
        <h2 tabIndex={-1} ref={heading}>Room {row.stay.room}</h2>
        <small title={row.stay.id}>Stay {orderRef(row.stay.id)}</small>
        <small>{stayDescription(row)}</small>
        {row.stay.openedAt && row.stay.checkedOutAt && <small>Checked out {showTime(row.stay.checkedOutAt)}</small>}
        {!row.current && !row.stay.checkedOutAt && <small>Previous stay · checkout date unavailable</small>}
      </div>
      <button type="button" className={styles.secondaryButton} onClick={onClose}>Back to stays</button>
    </header>
    <section className={styles.breakdown} aria-label="Charges and payment summary">
      <dl className={styles.paymentFigures}>
        <div><dt>Total charges</dt><dd>{money(row.totalCharges)}</dd></div>
        <div><dt>Paid online</dt><dd>{money(row.paidOnline)}</dd></div>
        <div><dt>Confirmed cash</dt><dd>{money(row.confirmedCash)}</dd></div>
        <div className={styles.due}><dt>Remaining due</dt><dd aria-live="polite">{money(row.due)}</dd></div>
      </dl>
      <div className={styles.ledgerStatus}><StayStatus row={row} /></div>
    </section>
    {localDemo && row.stay.checkedOutAt && currentStay(state.billing, row.stay.room).id === row.stay.id &&
      <form className={styles.block} onSubmit={async (event) => {
        event.preventDefault();
        if (opening) return;
        setOpening(true);
        const outcome = await request({ op: 'manual', requestId: crypto.randomUUID(), action: {
          type: 'BILLING', action: { kind: 'new-stay', room: row.stay.room, stayId: row.stay.id,
            id: crypto.randomUUID(), now: new Date().toISOString() },
        } });
        setNotice(outcome.applied ? 'New demo stay opened.' : 'The new stay could not be opened.');
        setOpening(false);
      }}>
        <button type="submit" className="btn folio-primary" disabled={opening}>Open next stay</button>
      </form>}

    {row.pendingCash.length > 0 && <section className={styles.block} aria-label="Pending cash">
      <h3>Pending cash</h3>
      {row.pendingCash.map((request) => <div className={styles.cash} key={request.id}>
        <strong>{money(request.amountPaise)} requested</strong>
        <small>{showTime(request.createdAt)}</small>
        <span>{money(remainingAfterCash(row, request))} will remain due after confirmation.</span>
        <ConfirmCashButton attempt={request} onConfirmed={() => setNotice(`Confirmed ${money(request.amountPaise)} cash.`)} />
      </div>)}
    </section>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}

    {row.choices.length > 0 && <section className={styles.block}>
      <h3>Awaiting a payment choice</h3>
      <p>These orders block checkout until the guest chooses how to pay.</p>
      <ul className="folio-ledger">{row.choices.map((charge) => <li className="folio-line" key={charge.id}>
        <span><small title={charge.orderId}>Order {orderRef(charge.orderId)}</small><br />{chargeItems(charge)}</span>
        <strong>{money(charge.amountPaise)}</strong>
      </li>)}</ul>
    </section>}

    <section className={styles.block}>
      <h3>Order history</h3>
      {row.orders.length ? <ul className="folio-ledger">{row.orders.map((order) => {
        const charge = chargesByOrder.get(order.id);
        const paid = charge?.paymentId ? state.billing?.attempts[charge.paymentId] : undefined;
        return <li className="folio-line" key={order.id}>
          <div>
            <strong>{charge ? chargeItems(charge) : displayOrderItems(order)}</strong>
            <small title={order.id}>Order {orderRef(order.id)} · {showTime(order.createdAt)}</small>
            <div className={styles.entryLabels}>
              {charge ? <ChargeStatus charge={charge} billing={state.billing} /> :
                <span className="folio-status">{order.stayId && order.total === 0 ? 'Complimentary' : 'Payment status unknown'}</span>}
              {paid && <small>{paid.purpose === 'order' ? 'Paid at order' : 'Room bill settlement'}</small>}
            </div>
            <small>Delivery · {orderStatus(order)}</small>
          </div>
          <strong>{money(charge?.amountPaise ?? Math.round(order.total * 100))}</strong>
        </li>;
      })}</ul> : <p>No orders for this stay.</p>}
    </section>

    <section className={styles.block}>
      <h3>Payment history</h3>
      {row.payments.length ? <ul className="folio-ledger">{row.payments.map((payment) => <li className="folio-line" key={payment.id}>
        <div>
          <strong>{paymentLabel(payment.method)}</strong>
          <small>{showTime(payment.paidAt ?? payment.createdAt)}</small>
          <small className="folio-reference">Receipt {payment.receipt ?? 'unavailable'}</small>
          <div className={styles.coverage}>
            {payment.chargeIds.map((id) => {
              const charge = chargesById.get(id);
              return charge && <small key={id} title={charge.orderId}>
                Order {orderRef(charge.orderId)} · {chargeItems(charge)} · {money(charge.amountPaise)}
              </small>;
            })}
          </div>
          {payment.confirmedBy && <small>Confirmed by staff session {payment.confirmedBy.slice(0, 8)}</small>}
        </div>
        <strong>{money(payment.amountPaise)}</strong>
      </li>)}</ul> : <p>No payments recorded for this stay.</p>}
    </section>
  </section>;
}

export default function Accounting({ initialRoom = '' }: { initialRoom?: string }) {
  const { state, localDemo } = useStore();
  const [scope, setScope] = useState<'current' | 'past'>('current');
  const [query, setQuery] = useState(initialRoom);
  const [filter, setFilter] = useState<Filter>('All statuses');
  const [selectedId, setSelectedId] = useState('');
  const roomInput = useRef<HTMLInputElement>(null);
  const selectedButton = useRef<HTMLButtonElement>(null);
  const scoped = accountingStays(state).filter(({ current, stay }) =>
    current === (scope === 'current') && (localDemo || stay.openedAt));
  const rows = scoped.filter((row) => row.stay.room.includes(query.trim()) && (
    filter === 'All statuses' ||
    (filter === 'Outstanding' ? row.due > 0 : accountingStatus(row) === filter)
  ));
  const selected = scoped.find(({ stay }) => stay.id === selectedId);
  const totals = [
    ['Total outstanding', rows.reduce((sum, row) => sum + row.due, 0)],
    ['Collected online', rows.reduce((sum, row) => sum + row.paidOnline, 0)],
    ['Confirmed cash', rows.reduce((sum, row) => sum + row.confirmedCash, 0)],
    ['Pending cash', rows.reduce((sum, row) => sum + paymentTotal(row.pendingCash), 0)],
  ] as const;
  const empty = filter === 'Outstanding' && !query.trim() && scope === 'current'
    ? 'All current stays are settled or have no posted balance.'
    : 'No stays match the selected filters.';

  return <div className={`${theme.theme} ${styles.page}`}>
    <section className={styles.panel} aria-labelledby="accounting-heading">
      <header className={styles.overview}>
        <h1 id="accounting-heading">Accounting</h1>
        <p>Track stay balances, payment status and outstanding dues.</p>
      </header>
      <dl className={styles.totals} aria-label="Accounting totals">
        {totals.map(([label, amount]) => <div key={label}>
          <dt>{label}</dt><dd>{money(amount)}</dd>
          {label === 'Pending cash' && <small>Already included in outstanding</small>}
        </div>)}
      </dl>
    </section>
    <div className={styles.workspace}>
      <section className={styles.panel} aria-labelledby="accounting-balances">
        <header className={styles.balancesHeading}><h2 id="accounting-balances">Stay balances</h2></header>
        <div className={styles.filters}>
          <div>
            <label htmlFor="accounting-room">Find a room</label>
            <input id="accounting-room" ref={roomInput} type="search" inputMode="numeric" value={query} onChange={(event) => {
              setQuery(event.target.value);
              setSelectedId('');
            }} />
          </div>
          <div>
            <label htmlFor="accounting-scope">Stays</label>
            <select id="accounting-scope" value={scope} onChange={(event) => {
              setScope(event.target.value === 'past' ? 'past' : 'current');
              setSelectedId('');
            }}>
              <option value="current">Current stays</option>
              <option value="past">Checked-out stays</option>
            </select>
          </div>
          <div>
            <label htmlFor="accounting-status">Payment status</label>
            <select id="accounting-status" value={filter} onChange={(event) => {
              const value = event.target.value;
              setFilter(filters.find((option) => option === value) ?? 'All statuses');
            }}>
              {filters.map((option) => <option key={option}>{option}</option>)}
            </select>
          </div>
        </div>
        {rows.length ?
          <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Stay balance table">
            <table className={styles.table} aria-labelledby="accounting-balances" role="table">
              <thead role="rowgroup"><tr role="row"><th scope="col">Room / stay</th><th scope="col">Total charges</th><th scope="col">Paid online</th><th scope="col">Confirmed cash</th><th scope="col">Remaining due</th><th scope="col">Status</th></tr></thead>
              <tbody role="rowgroup">{rows.map((row) => <tr role="row" key={row.stay.id} data-current={row.stay.id === selectedId}>
                <th scope="row" role="rowheader">
                  <button type="button" className={styles.roomButton} aria-pressed={row.stay.id === selectedId}
                    onClick={(event) => {
                      selectedButton.current = event.currentTarget;
                      setSelectedId(row.stay.id);
                    }}>Room {row.stay.room}</button>
                  <small>{stayDescription(row)}</small>
                  <small title={row.stay.id}>Stay {orderRef(row.stay.id)}</small>
                </th>
                <td role="cell"><span className={styles.mobileLabel} aria-hidden="true">Total charges</span>{money(row.totalCharges)}</td>
                <td role="cell"><span className={styles.mobileLabel} aria-hidden="true">Paid online</span>{money(row.paidOnline)}</td>
                <td role="cell"><span className={styles.mobileLabel} aria-hidden="true">Confirmed cash</span>{money(row.confirmedCash)}</td>
                <td role="cell"><span className={styles.mobileLabel} aria-hidden="true">Remaining due</span><strong>{money(row.due)}</strong></td>
                <td role="cell"><StayStatus row={row} /></td>
              </tr>)}</tbody>
            </table>
          </div>
          : <p className={styles.empty} role="status">{empty}</p>}
      </section>
      {selected ? <StayDetail key={selected.stay.id} row={selected} onClose={() => {
        setSelectedId('');
        (selectedButton.current?.isConnected ? selectedButton.current : roomInput.current)?.focus();
      }} /> : <section className={`${styles.panel} ${styles.ledgerEmpty}`} aria-labelledby="accounting-empty-ledger">
        <h2 id="accounting-empty-ledger">Select a stay</h2>
        <p>Choose a room to open its ledger.</p>
      </section>}
    </div>
  </div>;
}
