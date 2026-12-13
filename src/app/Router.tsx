/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { useEffect, useState } from 'react';
import { LandingPage } from './LandingPage.tsx';
import { LegalPage } from './LegalPages.tsx';
import { NetConsolePage } from './NetConsolePage.tsx';
import { PracticePage } from './PracticePage.tsx';
import { installPrivacyShield } from './privacyShield.ts';

const termsFlag = 'mids.terms.v1';

function hasAcknowledgedTerms(): boolean {
  try {
    return window.localStorage.getItem(termsFlag) === '1';
  } catch {
    return false;
  }
}

function TermsGate({ onAcknowledge }: { onAcknowledge: () => void }) {
  return (
    <div className="terms-backdrop">
      <section
        aria-labelledby="terms-gate-heading"
        aria-modal="true"
        className="terms-dialog"
        role="dialog"
      >
        <span className="micro-label">ACCESS CONTROL / FIRST RUN</span>
        <h1 id="terms-gate-heading">ACKNOWLEDGE TERMS TO PROCEED</h1>
        <p>
          MIDS is experimental and not for emergency use. Message delivery and security are not
          guaranteed. Review the terms and privacy notice before continuing.
        </p>
        <nav className="terms-reading-links" aria-label="Read legal notices">
          <a href="/terms">READ TERMS</a>
          <a href="/privacy">READ PRIVACY</a>
        </nav>
        <button className="terms-acknowledge" onClick={onAcknowledge} type="button">
          ACKNOWLEDGE TERMS TO PROCEED <span aria-hidden="true">↵</span>
        </button>
      </section>
    </div>
  );
}

export function Router() {
  const [acknowledged, setAcknowledged] = useState(hasAcknowledgedTerms);
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const requiresAcknowledgement = path === '/' || path === '/practice' || path === '/r';

  useEffect(() => {
    if (!requiresAcknowledgement) {
      return undefined;
    }
    return installPrivacyShield();
  }, [requiresAcknowledgement]);

  function acknowledge(): void {
    try {
      window.localStorage.setItem(termsFlag, '1');
    } catch {
      setAcknowledged(true);
      return;
    }
    setAcknowledged(true);
  }

  let page;
  switch (path) {
    case '/':
      page = <LandingPage />;
      break;
    case '/practice':
      page = <PracticePage />;
      break;
    case '/r':
      page = <NetConsolePage />;
      break;
    case '/terms':
    case '/privacy':
    case '/about':
    case '/brand':
    case '/abuse':
      page = <LegalPage path={path} />;
      break;
    default:
      page = (
        <main className="legal-shell">
          <h1>route not found</h1>
          <a href="/">RETURN TO CONSOLE</a>
        </main>
      );
  }

  return (
    <>
      {page}
      {requiresAcknowledgement && !acknowledged && <TermsGate onAcknowledge={acknowledge} />}
    </>
  );
}
