'use client';

import Link from 'next/link';
import { useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Icon } from '../app/landing/Icon';
import { BrandMark } from '../app/landing/SharedVisuals';
import theme from '../app/landing/landing.module.css';
import { SignOut } from './StayAccess';
import styles from './dashboard-layout.module.css';

const mobileMenu = '(max-width: 760px)';

export function useDashboardNavigation() {
  return useState(() => typeof window === 'undefined' || !window.matchMedia(mobileMenu).matches);
}

export function isMobileDashboard() {
  return window.matchMedia(mobileMenu).matches;
}

type DashboardItem = {
  id: string;
  label: string;
  icon?: string | ReactElement;
  count?: number;
} & ({ href: string; select?: () => void } | { href?: never; select: () => void });

export default function DashboardLayout({
  section, title, navLabel, items, active, open, setOpen, live, reception, className, navExtra, sidebarExtra, actions, children,
}: {
  section: string;
  title: string;
  navLabel: string;
  items: DashboardItem[];
  active: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  live?: boolean;
  reception?: boolean;
  className?: string;
  navExtra?: ReactNode;
  sidebarExtra?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const toggle = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);

  function closeMenu() {
    setOpen(false);
    toggle.current?.focus();
  }

  return <div className={`ops-container ${theme.theme} ${styles.dashboard}${className ? ' ' + className : ''}`}
    data-reception={reception ? '' : undefined}>
    <div className={`ops-shell${open ? ' ops-shell-sidebar' : ''}${live ? ' ops-shell-live' : ''}`}>
      {open && <aside ref={sidebar} className="ops-sidebar" id="ops-navigation" onKeyDown={event => {
        if (event.key === 'Escape') closeMenu();
      }}>
        <Link href="/login" className={`${styles.brand} ${theme.brand}`} prefetch={false} aria-label="Mehmaan dashboard">
          <BrandMark />Mehmaan
        </Link>
        <p className={styles.navigationLabel} aria-hidden="true">{section}</p>
        <nav className="ops-nav" aria-label={navLabel}>
          {items.map(item => {
            const current = active === item.id ? 'page' : undefined;
            const content = <>
              {typeof item.icon === 'string' ? <svg className="ops-icon" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={item.icon} />
              </svg> : item.icon}
              {item.label}
              {item.count !== undefined && <span className="ops-nav-count">{item.count}</span>}
            </>;
            return item.href !== undefined
              ? <Link key={item.id} href={item.href} prefetch={false} aria-current={current} onNavigate={event => {
                if (item.select) {
                  event.preventDefault();
                  item.select();
                }
                if (isMobileDashboard()) closeMenu();
              }}>{content}</Link>
              : <button key={item.id} type="button" aria-current={current} onClick={() => {
                item.select();
                if (isMobileDashboard()) closeMenu();
              }}>{content}</button>;
          })}
          {navExtra}
        </nav>
        {sidebarExtra}
      </aside>}

      <main className="ops-main">
        <header className={`ops-toolbar ${styles.toolbar}`}>
          <button ref={toggle} type="button" className="btn btn-secondary btn-icon" onClick={() => {
            setOpen(!open);
            if (!open && isMobileDashboard()) {
              window.requestAnimationFrame(() => sidebar.current?.querySelector('a')?.focus());
            }
          }} aria-label={open ? 'Hide menu' : 'Show menu'} aria-expanded={open}
            aria-controls={open ? 'ops-navigation' : undefined}>
            <Icon name="menu" />
          </button>
          {!open && <Link href="/login" className={`${styles.compactBrand} ${theme.brand}`}
            prefetch={false} aria-label="Mehmaan dashboard">
            <BrandMark /><strong>Mehmaan</strong>
          </Link>}
          <span className={styles.breadcrumb}>{section} <span aria-hidden="true">/</span> <strong>{title}</strong></span>
          {actions ?? <SignOut className={`${theme.button} ${theme.primary} ${styles.signOut}`} />}
        </header>
        {children}
      </main>
    </div>
  </div>;
}
