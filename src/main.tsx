/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import { FaultBoundary } from './app/FaultBoundary.tsx';
import { Router } from './app/Router.tsx';

const root = document.getElementById('root');

if (root === null) {
  throw new Error('root element missing');
}

createRoot(root).render(
  <StrictMode>
    <FaultBoundary>
      <Router />
    </FaultBoundary>
  </StrictMode>,
);
