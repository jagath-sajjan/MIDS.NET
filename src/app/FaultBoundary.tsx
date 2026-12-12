/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { Component, type ReactNode } from 'react';

type FaultBoundaryProps = {
  children: ReactNode;
};

type FaultBoundaryState = {
  hasError: boolean;
};

export class FaultBoundary extends Component<FaultBoundaryProps, FaultBoundaryState> {
  override state: FaultBoundaryState = { hasError: false };

  static getDerivedStateFromError(): FaultBoundaryState {
    return { hasError: true };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <main aria-live="assertive" className="fault-page" role="alert">
          <span className="micro-label">MIDS / TERMINAL FAULT</span>
          <h1>STATION OFFLINE</h1>
          <p>THE CONSOLE CLOSED SAFELY. TRANSCRIPT AND KEYS ARE NOT SHOWN.</p>
          <a className="button-outline" href="/">
            RETURN TO LANDING
          </a>
        </main>
      );
    }

    return this.props.children;
  }
}
