'use client';

import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { Icon } from './Icon';
import { HERO_THEME_KEY, HeroFrameSequence, PORTRAIT_FRAMES_QUERY, frameUrl, type HeroTheme } from './heroFrames';
import styles from './hero.module.css';

const sections = [
  { href: '#platform', label: 'Platform' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#about', label: 'About' },
];

// The stored theme, readable by React (useSyncExternalStore) and by the pre-paint script below.
const listeners = new Set<() => void>();
let memoryTheme: HeroTheme | null = null;

function readTheme(): HeroTheme {
  if (memoryTheme) return memoryTheme;
  try { return localStorage.getItem(HERO_THEME_KEY) === 'night' ? 'night' : 'day'; } catch { return 'day'; }
}

function writeTheme(theme: HeroTheme) {
  memoryTheme = theme;
  try { localStorage.setItem(HERO_THEME_KEY, theme); } catch { /* storage unavailable: keep the in-memory choice */ }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const serverTheme = (): HeroTheme => 'day';

// Runs while the HTML is parsed, so a stored night preference is painted before React hydrates.
const prePaintTheme = `(function(){try{var h=document.currentScript.parentElement;if(localStorage.getItem(${JSON.stringify(HERO_THEME_KEY)})==="night")h.setAttribute("data-theme","night")}catch(e){}})()`;

function InlineScript({ html }: { html: string }) {
  return <script type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'} suppressHydrationWarning
    dangerouslySetInnerHTML={{ __html: html }} />;
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function ArrowUpRight() {
  return <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 11 11 5M6 5h5v5" /></svg>;
}

function ThemeGlyph() {
  return <span className={styles.glyph} aria-hidden="true">
    <svg className={styles.moon} viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16.2 12.3A6.8 6.8 0 0 1 7.7 3.8a6.8 6.8 0 1 0 8.5 8.5Z" />
    </svg>
    <svg className={styles.sun} viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <circle cx="10" cy="10" r="3.4" />
      <path d="M10 1.8v1.8m0 12.8v1.8M1.8 10h1.8m12.8 0h1.8M4.2 4.2l1.3 1.3m9 9 1.3 1.3M4.2 15.8l1.3-1.3m9-9 1.3-1.3" />
    </svg>
  </span>;
}

function HeroNavigation({ theme, onToggle, onIntent }: { theme: HeroTheme; onToggle: () => void; onIntent: () => void }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const closeMenu = () => { if (menu.current) menu.current.open = false; };
  const next = theme === 'night' ? 'day' : 'night';

  return <header className={styles.header}>
    <nav className={styles.capsule} aria-label="Main navigation">
      <Link href="/" className={styles.brand}><span className={styles.mark} aria-hidden="true">M</span>Mehmaan</Link>
      <div className={styles.links}>
        {sections.map(({ href, label }) => <a key={href} href={href}>{label}</a>)}
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.toggle} onClick={onToggle} onPointerEnter={onIntent} onFocus={onIntent}
          aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}>
          <ThemeGlyph />
        </button>
        <Link href="/login" prefetch={false} className={styles.login}>Login</Link>
        <a href="#contact" className={styles.talk}>Talk to us<Icon name="arrow" /></a>
        <details className={styles.menu} ref={menu} onKeyDown={(event) => {
          if (event.key === 'Escape' && event.currentTarget.open) {
            event.currentTarget.open = false;
            event.currentTarget.querySelector('summary')?.focus();
          }
        }}>
          <summary aria-label="Page sections"><Icon name="menu" /></summary>
          <div className={styles.menuPanel}>
            {sections.map(({ href, label }) => <a key={href} href={href} onClick={closeMenu}>{label}</a>)}
            <a href="#contact" className={styles.menuTalk} onClick={closeMenu}>Talk to us<Icon name="arrow" /></a>
          </div>
        </details>
      </div>
    </nav>
  </header>;
}

export default function CinematicHero() {
  const hero = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sequence = useRef<HeroFrameSequence | null>(null);
  const theme = useSyncExternalStore(subscribe, readTheme, serverTheme);

  // Before paint: re-apply the stored theme (client navigations skip the inline script) and start the renderer.
  useLayoutEffect(() => {
    const host = hero.current!;
    host.dataset.theme = readTheme();
    const portrait = window.matchMedia(PORTRAIT_FRAMES_QUERY);
    const start = () => {
      sequence.current?.dispose();
      sequence.current = new HeroFrameSequence(canvas.current!, host, portrait.matches ? 'portrait' : '1280', readTheme());
    };
    start();
    // A rotated device switches frame sets; the poster underneath covers the canvas until the new frame decodes.
    portrait.addEventListener('change', start);
    return () => {
      portrait.removeEventListener('change', start);
      sequence.current?.dispose();
      sequence.current = null;
    };
  }, []);

  // Preload the remaining frames once the page has settled, unless the visitor asked to save data.
  useEffect(() => {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saveData) return;
    let idle = 0;
    let timer = 0;
    const begin = () => {
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(() => sequence.current?.preload(), { timeout: 2500 });
      else timer = window.setTimeout(() => sequence.current?.preload(), 1200);
    };
    if (document.readyState === 'complete') begin();
    else window.addEventListener('load', begin, { once: true });
    return () => {
      window.removeEventListener('load', begin);
      if (idle) window.cancelIdleCallback(idle);
      window.clearTimeout(timer);
    };
  }, []);

  // Another tab changed the theme: follow it.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== HERO_THEME_KEY) return;
      const next: HeroTheme = event.newValue === 'night' ? 'night' : 'day';
      memoryTheme = null;
      hero.current!.dataset.theme = next;
      sequence.current?.show(next, !reducedMotion());
      listeners.forEach((listener) => listener());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggle = useCallback(() => {
    const next: HeroTheme = readTheme() === 'night' ? 'day' : 'night';
    hero.current!.dataset.theme = next;
    writeTheme(next);
    sequence.current?.show(next, !reducedMotion());
  }, []);

  const preload = useCallback(() => sequence.current?.preload(), []);

  return <section ref={hero} className={styles.hero} aria-labelledby="hero-title" suppressHydrationWarning>
    <InlineScript html={prePaintTheme} />
    <div className={styles.media} aria-hidden="true">
      <picture>
        <source media={PORTRAIT_FRAMES_QUERY} srcSet={frameUrl('portrait', 0)} />
        <img className={styles.poster} src={frameUrl('1280', 0)} alt="" width={1280} height={720} fetchPriority="high" />
      </picture>
      <div className={styles.nightPoster} />
      <canvas ref={canvas} className={styles.canvas} data-ready="false" />
      <div className={styles.shade} />
    </div>

    <HeroNavigation theme={theme} onToggle={toggle} onIntent={preload} />

    <div className={styles.content}>
      <p className={styles.eyebrow}>Intelligent hospitality. Human experiences.</p>
      <h1 id="hero-title" className={styles.title}>
        <span>Less operational work.</span> <span>More hospitality.</span>
      </h1>
      <p className={styles.lede}>Human-like AI assistants, intelligent service orchestration and autonomous delivery. One connected hospitality experience.</p>
      <div className={styles.ctas}>
        <Link href="/login?tab=voice" prefetch={false} className={styles.primary} title="Open the existing voice assistant">
          Try it now<ArrowUpRight />
        </Link>
        <a href="#contact" className={styles.secondary}>Schedule a demo</a>
      </div>
    </div>

    <div className={styles.footer}>
      <span className={styles.footnote}>Mehmaan · AI-powered hospitality</span>
      <a href="#platform" className={styles.scrollCue}>
        <span>Discover the platform</span>
        <span className={styles.scrollLine} aria-hidden="true" />
      </a>
      <span className={styles.footnote}>Guests · Reception · Service teams</span>
    </div>
  </section>;
}
