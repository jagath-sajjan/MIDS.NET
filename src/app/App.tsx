export function App() {
  return (
    <main className="shell">
      <header className="masthead">
        <p className="eyebrow">mids</p>
        <h1>two stations, one link</h1>
        <p className="lede">
          the encrypted room terminal arrives in a later stage. the scaffold is
          ready.
        </p>
      </header>
      <section className="panel" aria-labelledby="status-heading">
        <h2 id="status-heading">status</h2>
        <dl className="status-list">
          <div>
            <dt>build</dt>
            <dd>vite static output</dd>
          </div>
          <div>
            <dt>transport</dt>
            <dd>supabase realtime</dd>
          </div>
          <div>
            <dt>mode</dt>
            <dd>scaffold</dd>
          </div>
        </dl>
      </section>
    </main>
  )
}
