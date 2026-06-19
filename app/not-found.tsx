export default function NotFound() {
  return (
    <main>
      <div className="wrap">
        <h1 className="page-title" style={{ marginTop: 40 }}>
          Not found
        </h1>
        <p className="muted">
          That car or page doesn’t exist. <a href="/" style={{ color: "var(--accent)" }}>Back to teams</a>.
        </p>
      </div>
    </main>
  );
}
