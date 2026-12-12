/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
type LegalPageProps = {
  path: '/terms' | '/privacy' | '/about' | '/brand';
};

type LegalDocument = {
  title: string;
  eyebrow: string;
  sections: Array<{ heading: string; paragraphs: string[] }>;
};

const documents: Record<LegalPageProps['path'], LegalDocument> = {
  '/terms': {
    title: 'terms of use',
    eyebrow: 'MIDS / LEGAL 01',
    sections: [
      {
        heading: 'experimental service',
        paragraphs: [
          'MIDS is an experimental communication tool supplied as is. Delivery, availability, compatibility, and security are not guaranteed.',
          'Do not use MIDS for emergency, safety critical, or time sensitive communications.',
        ],
      },
      {
        heading: 'your responsibility',
        paragraphs: [
          'Use the service only where you have permission and only with people who agree to communicate with you. You are responsible for the keys you create, keep, and share.',
          'Do not use MIDS to threaten, harass, impersonate, or facilitate unlawful activity.',
        ],
      },
      {
        heading: 'security limits',
        paragraphs: [
          'Encryption protects message content in transit when used correctly. It does not conceal all connection metadata, protect a compromised device, or prevent recipients from copying messages.',
          'A lost room key cannot be recovered. Anyone with the key may be able to access messages for that room.',
        ],
      },
      {
        heading: 'changes and termination',
        paragraphs: [
          'Features and these terms may change as the project develops. Stop using the service if you do not accept an updated version.',
        ],
      },
    ],
  },
  '/privacy': {
    title: 'privacy notice',
    eyebrow: 'MIDS / LEGAL 02',
    sections: [
      {
        heading: 'browser storage',
        paragraphs: [
          'MIDS stores your terms acknowledgement in this browser using the localStorage key mids.terms.v1. Room keys remain in page memory and are not persisted by this application.',
          'Clearing site data removes the acknowledgement and any browser stored preferences.',
        ],
      },
      {
        heading: 'realtime traffic',
        paragraphs: [
          'When connected, the configured realtime provider receives the room topic, presence information, connection timing, and encrypted message envelopes needed to operate the service.',
          'Message content is encrypted in the browser before broadcast. The provider may still process delivery metadata and network information under its own policies.',
        ],
      },
      {
        heading: 'no advertising profile',
        paragraphs: [
          'This application does not load remote fonts or include an advertising profile. Do not send personal information in room names or callsigns.',
        ],
      },
      {
        heading: 'your choices',
        paragraphs: [
          'You can leave a room, clear local browser storage, or stop using the application at any time.',
        ],
      },
    ],
  },
  '/about': {
    title: 'about mids',
    eyebrow: 'MIDS / FIELD NOTES',
    sections: [
      {
        heading: 'two stations / one link',
        paragraphs: [
          'MIDS is a small, browser based, end to end encrypted room for two stations, with text and signal presenters designed around a compact terminal interface.',
          'The project is under active construction. Verify the software and its limitations before relying on it.',
        ],
      },
      {
        heading: 'protocol posture',
        paragraphs: [
          'Room secrets derive separate encryption and confirmation keys. Presence and signaling help two browsers find each other; message contents are sealed in the browser.',
          'Encryption does not replace operational security or protect a device that is already compromised.',
        ],
      },
    ],
  },
  '/brand': {
    title: 'brand and trademarks',
    eyebrow: 'MIDS / BRAND',
    sections: [
      {
        heading: 'marks identify the project',
        paragraphs: [
          'MIDS, its wordmark, and associated logos identify this project and its maintainer. Copyright licenses for code and documentation do not grant rights to these marks.',
          'You may refer to MIDS when accurately describing the unmodified project or identifying compatible independent work.',
        ],
      },
      {
        heading: 'no implied endorsement',
        paragraphs: [
          'Do not imply that a fork, service, product, or communication is official, approved, or supported by the project maintainer. Do not use the marks in a confusing way.',
          'See the full trademark notice in TRADEMARK.md. Source code is GPL-3.0-only; documentation is CC BY-SA 4.0.',
        ],
      },
    ],
  },
};

export function LegalPage({ path }: LegalPageProps) {
  const document = documents[path];
  return (
    <main className="legal-shell">
      <header className="legal-header">
        <a className="legal-brand" href="/" aria-label="MIDS home">
          MIDS<span> / </span>FIELD CONSOLE
        </a>
        <span className="legal-classification">{document.eyebrow}</span>
      </header>
      <article className="legal-document">
        <div className="legal-title-block">
          <span className="micro-label">DOCUMENT / PUBLIC</span>
          <h1>{document.title}</h1>
        </div>
        <div className="legal-sections">
          {document.sections.map((section, index) => (
            <section className="legal-section" key={section.heading}>
              <span className="legal-index">{String(index + 1).padStart(2, '0')}</span>
              <div>
                <h2>{section.heading}</h2>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
        <nav className="legal-links" aria-label="Legal pages">
          <a href="/terms">TERMS</a>
          <a href="/privacy">PRIVACY</a>
          <a href="/about">ABOUT</a>
          <a href="/brand">BRAND</a>
          <a href="/r">ROOM</a>
        </nav>
      </article>
      <footer className="legal-footer">
        <span>REVISION 01 / DEC 2026</span>
        <a href="/">RETURN TO CONSOLE</a>
      </footer>
    </main>
  );
}

export function RoomLanding() {
  return (
    <main className="legal-shell">
      <header className="legal-header">
        <a className="legal-brand" href="/" aria-label="MIDS home">
          MIDS<span> / </span>FIELD CONSOLE
        </a>
        <span className="legal-classification">ROOM / ACCESS</span>
      </header>
      <article className="legal-document room-landing">
        <div className="legal-title-block">
          <span className="micro-label">TWO STATIONS / ONE LINK</span>
          <h1>room access</h1>
        </div>
        <p>Room controls are initializing. Return to the console or review the operating terms.</p>
        <nav className="legal-links" aria-label="Room navigation">
          <a href="/">CONSOLE</a>
          <a href="/terms">TERMS</a>
          <a href="/privacy">PRIVACY</a>
        </nav>
      </article>
    </main>
  );
}
