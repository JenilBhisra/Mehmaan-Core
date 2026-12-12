import type { ReactNode } from 'react';
import Link from 'next/link';
import styles from './landing.module.css';

const waveform = [
  10, 19, 15, 25, 45, 28, 46, 55, 39, 21, 29, 36, 56, 25, 16, 33, 47, 63, 38, 19,
  21, 35, 27, 20, 42, 55, 38, 31, 48, 26, 16, 24, 41, 59, 40, 27, 18, 28, 43, 30,
  25, 39, 58, 32, 48, 67, 51, 34, 23, 28, 18, 9,
];
export function BrandMark() {
  return <span className={styles.mark} aria-hidden="true">M</span>;
}

export function HomeBrand() {
  return <Link href="/" className={styles.brand}><BrandMark />Mehmaan</Link>;
}

export function VoiceWaveform() {
  return <svg className={styles.waveform} viewBox="0 0 416 76" aria-hidden="true">
    {waveform.map((bar, index) => {
      const x = 4 + index * 8;
      return <line key={index} x1={x} x2={x} y1={(76 - bar) / 2} y2={(76 + bar) / 2} />;
    })}
  </svg>;
}

export function VoiceArtwork({ children, decorative }: { children: ReactNode; decorative?: boolean }) {
  return <div className={`${styles.heroVisual} ${styles.heroGradient}`} aria-hidden={decorative}>
    <VoiceWaveform />
    {children}
  </div>;
}
