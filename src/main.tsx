import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import { Router } from './app/Router.tsx';

const root = document.getElementById('root');

if (root === null) {
  throw new Error('root element missing');
}

createRoot(root).render(
  <StrictMode>
    <Router />
  </StrictMode>,
);
