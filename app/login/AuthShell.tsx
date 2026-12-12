import type { ReactNode } from 'react';
import Link from 'next/link';
import { Icon } from '../landing/Icon';
import { BrandMark, HomeBrand, VoiceArtwork } from '../landing/SharedVisuals';
import theme from '../landing/landing.module.css';
import styles from './auth.module.css';

export default function AuthShell({ children }: { children: ReactNode }) {
  return <div className={`${theme.landing} ${styles.shell}`}>
    <header className={theme.header}>
      <nav className={theme.navbar} aria-label="Main navigation">
        <HomeBrand />
        <Link href="/" className={styles.homeLink}><Icon name="arrow" />Back to home</Link>
      </nav>
    </header>
    <main className={`${theme.frame} ${styles.layout}`}>
      <div className={styles.panel}>{children}</div>
      <VoiceArtwork decorative>
        <div className={styles.visualBrand}><BrandMark />Mehmaan</div>
        <div className={styles.statement}>
          <h2>More hospitality.</h2>
          <p>One connected experience.</p>
        </div>
      </VoiceArtwork>
    </main>
    <footer className={styles.footer}>
      <div className={styles.footerContent}>
        <span>Mehmaan · AI-powered hospitality</span>
        <span>Secure sign-in</span>
      </div>
    </footer>
  </div>;
}
