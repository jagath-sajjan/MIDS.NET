export function LandingPage() {
  return (
    <main className="landing-shell">
      <header className="landing-strip">
        <span>PUBLIC NET</span>
        <span>CODE ONLY</span>
        <span>E2E</span>
      </header>
      <section className="landing-main" aria-labelledby="landing-title">
        <p className="micro-label">TWO STATIONS / ONE LINK</p>
        <h1 id="landing-title">MIDS</h1>
        <p className="landing-tagline">two stations. one link. code only.</p>
        <div className="landing-actions">
          <a className="button-primary" href="/r">
            ESTABLISH NET
          </a>
          <a className="button-outline" href="/practice">
            PRACTICE
          </a>
        </div>
      </section>
      <footer className="site-footer">
        <span>© 2026 JAGATH SAJJAN</span>
        <a href="/terms">TERMS</a>
        <a href="/privacy">PRIVACY</a>
      </footer>
    </main>
  );
}
