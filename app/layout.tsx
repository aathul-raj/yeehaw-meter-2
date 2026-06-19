import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Yeehaw Meter — FSAE EV 2026 E-Meter Dashboard",
  description:
    "Every team's event results and e-meter telemetry from Formula SAE Electric 2026, in one place.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="masthead">
          <div className="wrap masthead-inner">
            <a href="/" className="brand">
              Yeehaw Meter<span className="dot">.</span>
            </a>
            <nav style={{ display: "flex", gap: 18, alignItems: "baseline" }}>
              <a href="/" className="masthead-meta nav-link">Teams</a>
              <a href="/leaderboard" className="masthead-meta nav-link">Leaderboard</a>
              <span className="masthead-meta">FSAE Electric · 2026</span>
            </nav>
          </div>
        </header>
        {children}
        <footer className="foot">
          <div className="wrap">
            Unofficial mirror of public results from results.fsaeonline.com and
            emeter.fsaeonline.com. Not affiliated with SAE International.
          </div>
        </footer>
      </body>
    </html>
  );
}
