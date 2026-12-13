/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
type LegalPageProps = {
  path: '/terms' | '/privacy' | '/about' | '/brand' | '/abuse';
};

type LegalDocument = {
  title: string;
  eyebrow: string;
  legalReview?: boolean;
  sections: Array<{ heading: string; paragraphs: string[] }>;
};

const documents: Record<LegalPageProps['path'], LegalDocument> = {
  '/terms': {
    title: 'terms of use',
    eyebrow: 'MIDS / LEGAL 01',
    legalReview: true,
    sections: [
      {
        heading: 'experimental service',
        paragraphs: [
          'MIDS is an experimental communication tool provided as is and as available, without warranties of any kind to the maximum extent allowed by law. Delivery, availability, compatibility, and security are not guaranteed.',
          'Do not use MIDS for emergency, safety critical, or time sensitive communications. MIDS is not certified for military or government communications.',
        ],
      },
      {
        heading: 'acceptable use',
        paragraphs: [
          'Use the service only where you have permission and only with people who agree to communicate with you. You are responsible for the keys you create, keep, and share.',
          'Do not use MIDS to threaten, harass, impersonate, violate another person’s rights, or facilitate unlawful activity. Do not send links, attachments, files, or non text payloads.',
        ],
      },
      {
        heading: 'security and delivery limits',
        paragraphs: [
          'Encryption protects message content in transit when used correctly. It does not conceal all connection metadata, protect a compromised device, or prevent recipients from copying messages. Anyone with a net link may be able to join that net.',
          'A lost net key cannot be recovered. The service has no message delivery guarantee, and messages are not automatically resent after a connection failure.',
        ],
      },
      {
        heading: 'suspension and termination',
        paragraphs: [
          'The operator may suspend access or the entire service, including by enabling the public status halt, and may discontinue the service without notice. A suspension does not grant the operator access to encrypted message content.',
          'You may stop using MIDS at any time. Close or wipe a net to disconnect and clear its in page transcript and keys.',
        ],
      },
      {
        heading: 'warranty and liability limit',
        paragraphs: [
          'To the maximum extent permitted by law, the operator disclaims implied warranties, including merchantability, fitness for a particular purpose, and non infringement.',
          'To the maximum extent permitted by law, the operator will not be liable for indirect, incidental, special, consequential, exemplary, or punitive damages. Aggregate liability for a claim is limited to the amount you paid to use MIDS during the twelve months before the event; if you paid nothing, the limit is zero. Nothing here limits liability that cannot legally be limited.',
        ],
      },
      {
        heading: 'source and license',
        paragraphs: [
          'The source code is available under GPL-3.0-only. Documentation is licensed under CC BY-SA 4.0. See the project source, privacy notice, and brand notice before use.',
        ],
      },
    ],
  },
  '/privacy': {
    title: 'privacy notice',
    eyebrow: 'MIDS / LEGAL 02',
    legalReview: true,
    sections: [
      {
        heading: 'browser data',
        paragraphs: [
          'MIDS stores the terms acknowledgement in this browser using localStorage key mids.terms.v1. Net secrets, message transcripts, and code keys are kept in page memory by this application and are not written to application storage.',
          'The transcript is cleared when you close or wipe a net. Nets close after fifteen minutes without accepted activity or four hours total. On console routes, MIDS intercepts copy, paste, drag, context menu, print, and common screen capture shortcuts, and covers the app with a privacy curtain when the window loses focus. These are best effort local controls. An instant full screen capture of a focused window, browser extensions, the operating system, external cameras, and other software may still observe browser data.',
        ],
      },
      {
        heading: 'network metadata and providers',
        paragraphs: [
          'The configured realtime provider receives a derived topic, station presence identifiers and timing, key confirmation proofs, and encrypted message envelopes. Network and hosting providers may also process IP addresses, request timing, and technical logs under their own policies.',
          'MIDS operators do not receive net secrets and cannot decrypt message content. This application does not control provider logging or retention periods; consult the configured provider’s current privacy terms for details.',
        ],
      },
      {
        heading: 'service status and reporting',
        paragraphs: [
          'The browser requests public status.json on load and every five minutes. These requests may appear in hosting logs. The status document contains a halt flag and optional public message.',
          'The abuse report dialog is local only. It includes metadata in a preview, omits transcript lines by default, and opens an email draft only after you choose to do so. Copying or sending a report is your action.',
        ],
      },
      {
        heading: 'cookies and analytics',
        paragraphs: [
          'MIDS does not intentionally set advertising cookies, load remote fonts, or include an analytics profile. The realtime provider and hosting platform may use necessary technical mechanisms to deliver their services.',
        ],
      },
      {
        heading: 'your choices',
        paragraphs: [
          'You can leave a net, clear local browser storage, or stop using the application. Do not send personal information in room links, messages, or screenshots.',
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
      {
        heading: 'classical codes are not encryption',
        paragraphs: [
          'Morse, NATO, binary, hex, Caesar, Atbash, and Vigenere are field codes for practice and slow conversation. They are not secure encryption and must not be used to protect secrets.',
          'The encrypted envelope protects traffic in transit. Anyone who can read a coded payload can also try to decode it, especially when a key or shift is short or guessable. Share keys out of band and treat them as disposable.',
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
  '/abuse': {
    title: 'abuse reporting',
    eyebrow: 'MIDS / LEGAL 03',
    legalReview: true,
    sections: [
      {
        heading: 'limits of moderation',
        paragraphs: [
          'MIDS nets are end to end encrypted. Operators cannot read net messages, identify their meaning, or verify a report against encrypted content. There is no keyword scanning, automated content moderation, or AI moderation.',
          'The operator may suspend or halt service access, but cannot promise to identify or remove a particular net based on its content. Availability and responses are not guaranteed.',
        ],
      },
      {
        heading: 'prepare a report locally',
        paragraphs: [
          'Use the /report command to open a local report preview containing the net identifier, UTC time, callsigns, and protocol version. The last twenty coded payloads are optional and off by default.',
          'The dialog can copy the preview or open a prefilled email to ABUSE_EMAIL. Nothing is sent automatically. Review the content and decide whether to send it yourself; your email provider will handle any message you send.',
        ],
      },
      {
        heading: 'what not to send',
        paragraphs: [
          'Do not publish a live net link, secret, personal data, or decrypted messages in a public issue. Share only information you have the right to disclose and remove details that are not needed.',
          'The placeholder ABUSE_EMAIL must be replaced with a monitored address before an operator can receive email reports. No response time or investigation outcome is promised.',
        ],
      },
      {
        heading: 'immediate danger',
        paragraphs: [
          'MIDS is not an emergency service. If someone may be in immediate danger, contact local emergency services using a reliable channel outside MIDS.',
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
          {document.legalReview && (
            <p className="legal-review" role="status">
              DRAFT / LEGAL REVIEW REQUIRED
            </p>
          )}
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
          <a href="/abuse">ABUSE</a>
          <a href="/brand">BRAND</a>
          <a href="https://github.com/jagath-sajjan/MIDS.NET">SOURCE</a>
          <a href="https://www.gnu.org/licenses/gpl-3.0.html">CODE LICENSE</a>
          <a href="https://creativecommons.org/licenses/by-sa/4.0/">DOCS LICENSE</a>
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
