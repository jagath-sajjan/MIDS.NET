/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { useEffect, useRef, useState } from 'react';
import { PROTOCOL_VERSION } from '../core/version.ts';
import type { TranscriptEntry } from './room/types.ts';

export const abuseEmail = 'ABUSE_EMAIL';

type ReportDialogProps = {
  callsigns: string;
  entries: TranscriptEntry[];
  netId: string;
  onClose: () => void;
};

function reportBody(
  netId: string,
  utc: string,
  callsigns: string,
  entries: TranscriptEntry[],
  includeTranscript: boolean,
): string {
  const lines = [
    'MIDS ABUSE REPORT',
    `NET ID: ${netId}`,
    `UTC: ${utc}`,
    `CALLSIGNS: ${callsigns}`,
    `PROTOCOL: V${String(PROTOCOL_VERSION)}`,
    includeTranscript ? 'LAST 20 DECRYPTED LINES:' : 'TRANSCRIPT: OMITTED',
  ];
  if (includeTranscript) {
    const messages = entries
      .filter((entry) => entry.kind === 'message')
      .slice(-20)
      .map(
        (entry) =>
          `${entry.at.toISOString()} ${entry.sender} ${entry.code.toUpperCase()} / ${entry.output.toUpperCase()} / ${entry.decoded}`,
      );
    lines.push(...(messages.length > 0 ? messages : ['(NO MESSAGES)']));
  }
  return lines.join('\n');
}

export function ReportDialog({ callsigns, entries, netId, onClose }: ReportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previewRef = useRef<HTMLTextAreaElement>(null);
  const [utc] = useState(() => new Date().toISOString());
  const [includeTranscript, setIncludeTranscript] = useState(false);
  const [copied, setCopied] = useState(false);
  const body = reportBody(netId, utc, callsigns, entries, includeTranscript);
  const mailto = `mailto:${abuseEmail}?subject=${encodeURIComponent('MIDS abuse report')}&body=${encodeURIComponent(body)}`;

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog?.open) {
        dialog.close();
      }
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, []);

  async function copyReport(): Promise<void> {
    try {
      await navigator.clipboard.writeText(body);
      setCopied(true);
    } catch {
      const preview = previewRef.current;
      if (preview !== null) {
        preview.focus();
        preview.select();
      }
      setCopied(false);
    }
  }

  return (
    <dialog
      aria-labelledby="report-dialog-heading"
      className="report-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      ref={dialogRef}
    >
      <header className="report-dialog-heading">
        <span className="micro-label">LOCAL ONLY / NOTHING SENT</span>
        <h2 id="report-dialog-heading">ABUSE REPORT</h2>
      </header>
      <dl className="report-facts">
        <div>
          <dt>NET ID</dt>
          <dd>{netId}</dd>
        </div>
        <div>
          <dt>UTC</dt>
          <dd>{utc}</dd>
        </div>
        <div>
          <dt>CALLSIGNS</dt>
          <dd>{callsigns}</dd>
        </div>
        <div>
          <dt>PROTOCOL</dt>
          <dd>V{String(PROTOCOL_VERSION)}</dd>
        </div>
      </dl>
      <label className="report-transcript-option">
        <input
          checked={includeTranscript}
          onChange={(event) => {
            setIncludeTranscript(event.currentTarget.checked);
            setCopied(false);
          }}
          type="checkbox"
        />
        <span>Include the last 20 decrypted lines (off by default)</span>
      </label>
      <textarea
        aria-label="Report preview"
        className="report-preview"
        readOnly
        ref={previewRef}
        rows={includeTranscript ? 8 : 5}
        value={body}
      />
      <p className="report-limit-note">
        OPERATORS CANNOT READ NETS. REPORTING DOES NOT TRANSMIT YOUR NET OR CREATE MODERATION
        ACTION.
      </p>
      <div className="report-dialog-actions">
        <button className="button-outline" onClick={onClose} type="button">
          CLOSE
        </button>
        <button className="button-outline" onClick={() => void copyReport()} type="button">
          {copied ? 'COPIED' : 'COPY REPORT'}
        </button>
        <a className="button-outline" href={mailto}>
          OPEN EMAIL
        </a>
      </div>
    </dialog>
  );
}
