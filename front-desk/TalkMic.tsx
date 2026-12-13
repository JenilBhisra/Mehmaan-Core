'use client';

import type { Ref } from 'react';
import { Icon } from '../app/landing/Icon';
import { VoiceWaveform } from '../app/landing/SharedVisuals';
import theme from '../app/landing/landing.module.css';
import styles from './reception.module.css';

export type WaveformGreeting = { greeting: string; description: string; language: string; assistant: string };
export type CapturePhase = 'idle' | 'permission' | 'listening' | 'processing' | 'paused';

export default function TalkMic({ phase, label, status, onClick, disabled, meter, waveform }: {
  phase: 'ready' | 'permission' | 'recording' | 'processing' | 'speaking';
  label: string; status: string; onClick: () => void; disabled?: boolean; meter?: Ref<HTMLButtonElement>;
  waveform?: WaveformGreeting;
}) {
  if (waveform) {
    const iconOnly = phase === 'ready';
    const title = {
      ready: waveform.greeting,
      permission: 'Microphone access',
      recording: 'I’m listening.',
      processing: 'One moment.',
      speaking: waveform.assistant + ' is speaking.',
    }[phase];
    return <div className={styles.voiceControl} data-waveform="" data-phase={phase}>
      <div className={styles.greeting}>
        <p lang={phase === 'ready' ? waveform.language : undefined}>{title}</p>
        {phase === 'ready' && <p lang={waveform.language}>{waveform.description}</p>}
      </div>
      <div className={styles.waveformTrack}>
        <VoiceWaveform />
        <button ref={meter} className={`talk-mic ${theme.voiceButton}`} type="button" data-phase={phase} onClick={onClick} disabled={disabled}
          data-icon-only={iconOnly ? '' : undefined} aria-label={iconOnly ? label : undefined}>
          {phase === 'recording'
            ? <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="4" width="8" height="8" rx="1" fill="currentColor" /></svg>
            : <Icon name="mic" />}
          {!iconOnly && label}
        </button>
      </div>
      <p className={styles.voiceStatus} role="status">{status}</p>
    </div>;
  }
  return <div className="talk-control">
    <button ref={meter} className="talk-mic" type="button" data-phase={phase}
      onClick={onClick} disabled={disabled} aria-label={label}>
      <svg aria-hidden="true" width="35" height="35" viewBox="0 0 32 32" fill="none">
        <rect x="12" y="3" width="8" height="15" rx="4" fill="currentColor" />
        <path d="M8 14v2a8 8 0 0 0 16 0v-2M16 24v5m-5 0h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </button>
    <strong aria-hidden="true">{label}</strong>
    <p role="status">{status}</p>
  </div>;
}
