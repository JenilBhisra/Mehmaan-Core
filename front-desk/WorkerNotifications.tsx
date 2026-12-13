'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from '../app/landing/Icon';
import theme from '../app/landing/landing.module.css';
import { businessDate, type Notice, type Preferences } from '../lib/workforce';
import { notificationLanguage, notificationLocales, notificationSample, type NotificationLocale } from '../lib/voice/notification-languages';
import { FolioDialog } from './RoomBilling';
import { NoticeMessage, useActions } from './WorkforcePanels';
import { requestAnchor } from './WorkerRequestQueue';
import type { SendWorkforce, useWorkforceSpeech, WorkerView } from './useWorkforce';
import orders from './reception-orders.module.css';
import queue from './worker-request-queue.module.css';
import styles from './worker-records.module.css';

type Speech = ReturnType<typeof useWorkforceSpeech>;
type Navigate = (tab: string, reference?: string) => void;
const filters = ['All', 'Unread', 'Urgent', 'Guest', 'Robot', 'Reception', 'Routine', 'Deadline', 'Shift', 'Archived'];
const pageSize = 25;
const icons: Record<Notice['category'], IconName> = {
  Guest: 'conversation', Robot: 'robot', Deadline: 'warning', Reception: 'bell', Routine: 'check-circle', Shift: 'layers',
};
const urgent = (row: Notice) => row.priority === 'High' || row.priority === 'Critical';
const canAcknowledge = (row: Notice) => !row.acknowledgedAt && (row.acknowledgement || urgent(row));

type PreferenceFields = Pick<Preferences, 'language' | 'enabled' | 'translatedText' | 'muted' | 'routine' | 'voice' | 'volume' | 'rate'>;

function NotificationSettings({ prefs, speech, send, close }: {
  prefs: Preferences; speech: Speech; send: SendWorkforce; close: () => void;
}) {
  const { busy, status, act } = useActions(send);
  const [changes, setChanges] = useState<Partial<PreferenceFields>>({});
  const { language, enabled, translatedText, muted, routine, voice, volume, rate } = { ...prefs, ...changes };
  const [translatedSample, setTranslatedSample] = useState<{ language: NotificationLocale; text?: string }>();
  const localSample = notificationSample[language];
  useEffect(() => {
    if (localSample) return;
    const controller = new AbortController();
    void fetch('/api/workforce?preview=' + encodeURIComponent(language), { signal: controller.signal })
      .then(async response => response.ok ? await response.json() as { text: string } : {})
      .catch(() => ({}))
      .then(result => {
        if (!controller.signal.aborted) setTranslatedSample({ language, text: 'text' in result && typeof result.text === 'string' ? result.text : undefined });
      });
    return () => controller.abort();
  }, [language, localSample]);

  const sample = localSample ?? (translatedSample?.language === language ? translatedSample.text : undefined);
  const previewStatus = translatedSample?.language === language ? 'A sample is unavailable for this language.' : 'Loading sample…';
  const voices = speech.voices.filter(option => option.lang.split('-')[0] === language.split('-')[0]);
  const selectedVoice = voices.some(option => option.voiceURI === voice) ? voice : '';
  function change<K extends keyof PreferenceFields>(key: K, value: PreferenceFields[K]) {
    setChanges(current => ({ ...current, [key]: value }));
  }

  return <FolioDialog label="Notification settings" closeLabel="Close notification settings" onClose={close} className={styles.drawer}>
    <header><h2>Notification settings</h2></header>
    <form onSubmit={async event => {
      event.preventDefault();
      if (await act({ kind: 'preferences', language, ...changes })) {
        if (enabled) speech.unlock();
        close();
      }
    }}>
      <div className={styles.drawerBody}>
        <fieldset disabled={busy}>
          <legend>Language</legend>
          <label className={styles.field}>Preferred notification language
            <select value={language} onChange={event => change('language', event.target.value as NotificationLocale)}>
              {notificationLocales.map(locale => {
                const option = notificationLanguage(locale);
                return <option key={locale} value={locale} lang={locale}>{option.nativeName} ({option.englishName})
                  {option.voice ? '' : ' · Text; voice depends on device'}</option>;
              })}
            </select>
          </label>
          <p>You can speak to the Worker Assistant in a different language from your notification language.</p>
          <label className={styles.switch}>Translated text notifications<input type="checkbox" role="switch"
            checked={translatedText} onChange={event => change('translatedText', event.target.checked)} /></label>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Voice notifications</legend>
          <label className={styles.switch}>Automatic voice notifications<input type="checkbox" role="switch"
            checked={enabled} onChange={event => change('enabled', event.target.checked)} /></label>
          <label className={styles.switch}>Mute notifications<input type="checkbox" role="switch"
            checked={muted} onChange={event => change('muted', event.target.checked)} /></label>
          <label className={styles.switch}>Routine announcements<input type="checkbox" role="switch"
            checked={routine} onChange={event => change('routine', event.target.checked)} /></label>
          <label className={styles.field}>Voice<select aria-label="Voice" value={selectedVoice} onChange={event => change('voice', event.target.value)}>
            <option value="">Default voice</option>
            {voices.map(option => <option key={option.voiceURI} value={option.voiceURI}>{option.name}</option>)}
          </select></label>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Audio preferences</legend>
          <label className={styles.field}>Volume<input aria-label="Volume" type="range" min="0" max="1" step=".1" value={volume}
            onChange={event => change('volume', Number(event.target.value))} /></label>
          <label className={styles.field}>Speaking speed<input aria-label="Speaking speed" type="range" min=".5" max="2" step=".1" value={rate}
            onChange={event => change('rate', Number(event.target.value))} /></label>
          <p lang={sample ? language : 'en-IN'} dir={sample ? notificationLanguage(language).dir : 'ltr'}>{sample ?? previewStatus}</p>
          <button type="button" className={theme.button} disabled={!sample}
            onClick={() => speech.replay(sample!, language, { voice: selectedVoice, rate, volume })}>
            <Icon name="volume" />Preview voice notification
          </button>
        </fieldset>
        {speech.issue && <p role="status">{speech.issue}</p>}
        {status && <p role="status">{status}</p>}
      </div>
      <footer><button type="submit" className={`${theme.button} ${theme.primary}`} disabled={busy}>{busy ? 'Saving…' : 'Save preferences'}</button></footer>
    </form>
  </FolioDialog>;
}

function NoticeRow({ row, zone, busy, speech, navigate, apply }: {
  row: Notice; zone: string; busy: boolean; speech: Speech; navigate: Navigate;
  apply: (row: Notice, action: 'read' | 'ack' | 'archive') => void;
}) {
  const [menu, setMenu] = useState<HTMLButtonElement | null>(null);
  const acknowledge = canAcknowledge(row);
  const directAck = acknowledge && urgent(row);
  const presentation = row.presentation;
  const message = presentation?.text.startsWith(presentation.title)
    ? presentation.text.slice(presentation.title.length).trim() : presentation?.text;
  const title = presentation?.title || (row.category === 'Guest' ? 'Guest request' : row.category);
  const timestamp = new Intl.DateTimeFormat('en-IN', {dateStyle: 'medium', timeStyle: 'short', timeZone: zone}).format(new Date(row.createdAt));
  return <article className={styles.notice} data-unread={!row.readAt && !row.archivedAt} id={requestAnchor(row.id)} tabIndex={-1}>
    <span className={styles.noticeIcon} data-category={row.category} data-event={row.content?.event} data-urgent={urgent(row)}><Icon name={icons[row.category]} /></span>
    <div className={styles.noticeBody}>
      <div lang={presentation?.locale} dir={presentation && notificationLanguage(presentation.locale).dir}>
        <h3>{title}</h3>
        {presentation ? message && <p>{message}</p> : <p><NoticeMessage row={row} /></p>}
      </div>
      <small><time dateTime={row.createdAt}>{timestamp}</time> · {row.category}
        {[row.deliveredAt && 'Delivered', row.announcedAt && 'Announced', row.acknowledgedAt && 'Acknowledged',
          row.resolvedAt && 'Resolved', row.archivedAt && 'Archived'].filter(Boolean).map(label => <span key={label}> · {label}</span>)}
      </small>
    </div>
    <div className={styles.noticeRight}>
      <div className={styles.states}>
        <span data-unread={!row.readAt}>{row.readAt ? 'Read' : 'Unread'}</span>
        {row.priority !== 'Normal' && <span data-priority={urgent(row)}>{row.priority}</span>}
      </div>
      <div className={styles.actions}>
        {directAck && <button type="button" className={theme.button} disabled={busy} onClick={() => apply(row, 'ack')}>Acknowledge</button>}
        {row.target && !row.resolvedAt && <button type="button" className={`${theme.button} ${theme.primary}`} onClick={() => {
          apply(row, 'read'); navigate(row.target!.tab, row.target!.id);
        }}>Open record</button>}
        <button type="button" className={theme.button} aria-label="Replay voice notification" title="Replay voice notification"
          onClick={() => speech.replay(row)}><Icon name="volume" /></button>
        {(!row.readAt || acknowledge && !directAck || !row.archivedAt) && <div className={styles.more}
          onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setMenu(null); }}
          onKeyDown={event => { if (event.key === 'Escape' && menu) { event.stopPropagation(); menu.focus(); setMenu(null); } }}>
          <button type="button" className={theme.button} aria-label="More notification actions" title="More notification actions"
            aria-expanded={Boolean(menu)} onClick={event => setMenu(menu ? null : event.currentTarget)}><Icon name="dots" /></button>
          {menu && <div className={styles.menu}>
            {!row.readAt && <button type="button" disabled={busy} onClick={() => { menu.focus(); setMenu(null); apply(row, 'read'); }}>Mark read</button>}
            {acknowledge && !directAck && <button type="button" disabled={busy} onClick={() => { menu.focus(); setMenu(null); apply(row, 'ack'); }}>Acknowledge</button>}
            {!row.archivedAt && <button type="button" disabled={busy} onClick={() => { menu.focus(); setMenu(null); apply(row, 'archive'); }}>Archive</button>}
          </div>}
        </div>}
      </div>
    </div>
  </article>;
}

export default function Notifications({ view, speech, navigate, send, focusedId }: {
  view?: WorkerView; speech: Speech; navigate: Navigate; send: SendWorkforce; focusedId?: string;
}) {
  const { status, busy, act } = useActions(send);
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [date, setDate] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const [settings, setSettings] = useState(focusedId === 'preferences');
  const settingsTrigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  function closeSettings() {
    setSettings(false);
    requestAnimationFrame(() => (settingsTrigger.current ?? heading.current)?.focus());
  }
  const all = view?.notices ?? [];
  const active = all.filter(row => !row.archivedAt);
  const source = filter === 'Archived' ? all.filter(row => row.archivedAt) : active;
  const rows = source.filter(row =>
    (['All', 'Archived'].includes(filter) || filter === row.category || filter === 'Unread' && !row.readAt ||
      filter === 'Urgent' && urgent(row)) &&
    (!date || view && businessDate(row.createdAt, view.zone) === date) &&
    [row.text, row.presentation?.text].some(text => text?.toLowerCase().includes(query.toLowerCase())))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const visibleCount = Math.max(limit, focusedId ? rows.findIndex(row => row.id === focusedId) + 1 : 0);
  const apply = (row: Notice, action: 'read' | 'ack' | 'archive') => void act({ kind: 'notice', action, ids: [row.id] });
  const stats = [
    ['Unread', active.filter(row => !row.readAt).length],
    ['Needs attention', active.filter(row => !row.resolvedAt && canAcknowledge(row)).length],
    ['Acknowledged', active.filter(row => row.acknowledgedAt).length],
    ['Archived', all.length - active.length],
  ] as const;
  const settingsButton = <button type="button" className={theme.button} aria-label="Notification settings" title="Notification settings"
    onClick={event => { settingsTrigger.current = event.currentTarget; setSettings(true); }}><Icon name="settings" /></button>;
  return <div className={`${orders.page} ${styles.page}`}>
    <div>
      <header className={`${orders.overview} ${styles.header}`}>
        <div><h1 ref={heading} tabIndex={-1}>Notifications</h1><p>Stay informed about guest requests, assignments and service updates.</p></div>
        {view && <div className={styles.actions}>{settingsButton}
          <button type="button" className={theme.button} disabled={busy}
            onClick={() => void act({ kind: 'notice', action: 'read-all', ids: [] })}>Mark all read</button>
        </div>}
      </header>
      {view && <dl className={`${queue.metrics} ${styles.noticeMetrics}`} aria-label="Notification totals">
        {stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>}
    </div>
    {view ? <>
      <div className={styles.summary} role="group" aria-label="Saved notification preferences">
        <span><Icon name="conversation" /> Language <strong>{notificationLanguage(view.preferences.language).englishName}</strong></span>
        <span>Voice <strong>{view.preferences.enabled ? (view.preferences.muted ? 'Muted' : 'Enabled') : 'Disabled'}</strong></span>
        <span>Translated text <strong>{view.preferences.translatedText ? 'On' : 'Off'}</strong></span>
        {settingsButton}
      </div>
      <section className={orders.panel} aria-labelledby="notification-feed-heading">
        <header className={`${orders.sectionHeading} ${styles.toolbar}`}>
          <h2 id="notification-feed-heading">Notification feed</h2>
          <div className={`${queue.filters} ${styles.filters}`}>
            <label>Show<select aria-label="Show" value={filter} onChange={event => { setFilter(event.target.value); setLimit(pageSize); }}>
              {filters.map(filter => <option key={filter}>{filter}</option>)}
            </select></label>
            <label>Date<input type="date" value={date} onChange={event => { setDate(event.target.value); setLimit(pageSize); }} /></label>
            <label>Search notifications<span className={queue.search}><Icon name="search" /><input type="search" value={query}
              onChange={event => { setQuery(event.target.value); setLimit(pageSize); }} /></span></label>
          </div>
        </header>
        {rows.length ? rows.slice(0, visibleCount).map(row =>
          <NoticeRow key={row.id} row={row} zone={view.zone} busy={busy} speech={speech} navigate={navigate} apply={apply} />) :
          <p className={queue.empty} role="status">{all.length ? 'No notifications match these filters.' : 'No notifications yet.'}</p>}
        {visibleCount < rows.length && <div className={styles.moreHistory}>
          <p role="status">Showing {visibleCount} of {rows.length}</p>
          <button type="button" className={theme.button} onClick={() => setLimit(visibleCount + pageSize)}>Load more</button>
        </div>}
      </section>
      {settings && <NotificationSettings key={view.worker} prefs={view.preferences} speech={speech} send={send} close={closeSettings} />}
    </> : <p role="status">Loading notifications…</p>}
    {speech.issue && !settings && <p role="status">{speech.issue}</p>}
    {status && <p role="status">{status}</p>}
  </div>;
}
