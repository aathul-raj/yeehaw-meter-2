"use client";

import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import type { TeamDetail, Recording, MatchPair } from "@/lib/types";
import { powerVerdict, POWER_LIMIT_KW } from "@/lib/rules";

// Plot pulls in chartjs-plugin-zoom -> hammerjs, which touches `window` at
// import time, so it must stay out of the server bundle.
const RecordingPlot = dynamic(() => import("./RecordingPlot"), {
  ssr: false,
  loading: () => <div className="loading">Loading plot…</div>,
});

type TabId = "results" | "emeter" | "matched";

export default function TeamView({
  detail,
  matches,
  unmatched,
}: {
  detail: TeamDetail;
  matches: MatchPair[];
  unmatched: Recording[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>(detail.recordings.length ? "emeter" : "results");
  const [active, setActive] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const recById = new Map(detail.recordings.map((r) => [r.id, r]));

  async function refresh() {
    setRefreshing(true);
    await fetch(`/api/refresh?team=${detail.team.carNum}`, { method: "POST" });
    router.refresh();
    setTimeout(() => setRefreshing(false), 600);
  }

  const openPlot = (id: string) => setActive((cur) => (cur === id ? null : id));

  const matchCount = matches.filter((m) => m.recordingId).length;
  const overCount = detail.recordings.filter((r) => r.violations > 0).length;

  return (
    <>
      <div className="tabs">
        <div className={`tab ${tab === "results" ? "active" : ""}`} onClick={() => setTab("results")}>
          Results<span className="count">{detail.dynamics.length}</span>
        </div>
        <div className={`tab ${tab === "emeter" ? "active" : ""}`} onClick={() => setTab("emeter")}>
          E-Meter<span className="count">{detail.recordings.length}</span>
        </div>
        <div className={`tab ${tab === "matched" ? "active" : ""}`} onClick={() => setTab("matched")}>
          Matched<span className="count">{matchCount}</span>
        </div>
        <div style={{ marginLeft: "auto", alignSelf: "center", display: "flex", gap: 12, alignItems: "center" }}>
          {overCount > 0 && (
            <span className="badge bad-badge" title="Recordings with a power-limit violation">
              {overCount} over limit
            </span>
          )}
          <button className="btn" onClick={refresh} disabled={refreshing}>
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      {tab === "results" && <ResultsTab detail={detail} />}
      {tab === "emeter" && (
        <EmeterTab recordings={detail.recordings} active={active} onPlot={openPlot} recById={recById} />
      )}
      {tab === "matched" && (
        <MatchedTab
          matches={matches}
          unmatched={unmatched}
          active={active}
          onPlot={openPlot}
          recById={recById}
        />
      )}
    </>
  );
}

function PlotRow({
  colSpan,
  recording,
  onClose,
}: {
  colSpan: number;
  recording: Recording;
  onClose: () => void;
}) {
  return (
    <tr>
      <td colSpan={colSpan} style={{ padding: 0, background: "var(--paper)" }}>
        <div style={{ padding: "16px 12px 8px" }}>
          <RecordingPlot recording={recording} onClose={onClose} />
        </div>
      </td>
    </tr>
  );
}

// Renders kW + an "over" badge with how far above the limit.
function PowerCell({ peakPowerW, violations }: { peakPowerW: number | null; violations: number | null }) {
  const v = powerVerdict(peakPowerW, violations);
  if (v.peakKw == null) return <>—</>;
  const over = !v.legal;
  return (
    <span style={{ color: over ? "var(--bad)" : "inherit", fontWeight: over ? 600 : 400 }}>
      {v.peakKw.toFixed(1)}
      {over && v.overKw != null && v.overKw > 0 ? ` (+${v.overKw.toFixed(1)})` : ""}
    </span>
  );
}

function LegalBadge({ legal }: { legal: boolean | null }) {
  if (legal == null) return <span className="badge none">unknown</span>;
  return legal ? (
    <span className="badge high">legal</span>
  ) : (
    <span className="badge bad-badge">over</span>
  );
}

function ResultsTab({ detail }: { detail: TeamDetail }) {
  const { dynamics, statics } = detail;
  return (
    <>
      <div className="section">
        <h3 className="section-title">Dynamic Events</h3>
        {dynamics.length === 0 ? (
          <div className="empty">No dynamic results posted yet.</div>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Event</th>
                <th>Status</th>
                <th className="r">Pos</th>
                <th className="r">Corrected</th>
                <th className="r">Raw</th>
                <th className="r">Off Crs</th>
                <th className="r">Cones</th>
                <th>E-Meter</th>
              </tr>
            </thead>
            <tbody>
              {dynamics.map((d, i) => (
                <tr key={i}>
                  <td>{d.event}</td>
                  <td className="muted">{d.status}</td>
                  <td className="num r">{d.position || "—"}</td>
                  <td className="num r">{d.correctedTime}</td>
                  <td className="num r">{d.rawTime}</td>
                  <td className="num r">{d.offCourse}</td>
                  <td className="num r">{d.cones}</td>
                  <td>
                    {/missing/i.test(d.emData) ? (
                      <span className="badge missing">Missing</span>
                    ) : d.emData ? (
                      <span className="badge ev">{d.emData}</span>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {statics.length > 0 && (
        <div className="section">
          <h3 className="section-title">Static Events</h3>
          <table className="tbl">
            <thead>
              <tr>
                <th>Event</th>
                <th className="r">Score</th>
              </tr>
            </thead>
            <tbody>
              {statics.map((s, i) => (
                <tr key={i}>
                  <td>{s.event}</td>
                  <td className="num r">{s.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function EmeterTab({
  recordings,
  active,
  onPlot,
  recById,
}: {
  recordings: Recording[];
  active: string | null;
  onPlot: (id: string) => void;
  recById: Map<string, Recording>;
}) {
  if (recordings.length === 0) {
    return <div className="section empty">No e-meter recordings for this team.</div>;
  }
  const COLS = 8;
  return (
    <div className="section">
      <h3 className="section-title">
        Recordings · newest first · power limit {POWER_LIMIT_KW} kW
      </h3>
      <table className="tbl">
        <thead>
          <tr>
            <th>Start</th>
            <th>Filename</th>
            <th className="r">Dur</th>
            <th className="r">Peak kW</th>
            <th className="r">Viol</th>
            <th>Legal</th>
            <th className="r">Peak A</th>
            <th style={{ width: 150 }}></th>
          </tr>
        </thead>
        <tbody>
          {recordings.map((r) => (
            <Fragment key={r.id}>
              <tr>
                <td className="num">{r.startTime}</td>
                <td className="muted" style={{ fontFamily: "var(--mono)", fontSize: 12 }}>
                  {r.filename}
                </td>
                <td className="num r">{r.duration}s</td>
                <td className="num r">
                  <PowerCell peakPowerW={r.peakPower} violations={r.violations} />
                </td>
                <td className="num r">{r.violations || "—"}</td>
                <td>
                  <LegalBadge legal={r.violations === 0} />
                </td>
                <td className="num r">{r.peakCurrent}</td>
                <td className="r" style={{ whiteSpace: "nowrap" }}>
                  <button className={`btn ${active === r.id ? "active" : ""}`} onClick={() => onPlot(r.id)}>
                    {active === r.id ? "Hide" : "Plot"}
                  </button>{" "}
                  <a className="btn" href={r.tdms} target="_blank" rel="noreferrer">
                    TDMS
                  </a>
                </td>
              </tr>
              {active === r.id && <PlotRow colSpan={COLS} recording={r} onClose={() => onPlot(r.id)} />}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MatchedTab({
  matches,
  unmatched,
  active,
  onPlot,
  recById,
}: {
  matches: MatchPair[];
  unmatched: Recording[];
  active: string | null;
  onPlot: (id: string) => void;
  recById: Map<string, Recording>;
}) {
  const COLS = 6;
  return (
    <>
      <div className="section">
        <h3 className="section-title">Scored Runs ↔ Telemetry</h3>
        {matches.length === 0 ? (
          <div className="empty">No scored runs recorded yet.</div>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Event</th>
                <th className="r">Run Time</th>
                <th className="r">Peak kW</th>
                <th>Legal</th>
                <th>Match</th>
                <th style={{ width: 90 }}></th>
              </tr>
            </thead>
            <tbody>
              {matches.map((m, i) => {
                const rec = m.recordingId ? recById.get(m.recordingId) : undefined;
                const open = active && active === m.recordingId;
                return (
                  <Fragment key={i}>
                    <tr>
                      <td>{m.event}</td>
                      <td className="num r" style={{ fontWeight: 600 }}>{m.runTime || "—"}</td>
                      <td className="num r">
                        <PowerCell peakPowerW={m.peakPowerW} violations={m.violations} />
                      </td>
                      <td>
                        <LegalBadge legal={m.legal} />
                      </td>
                      <td>
                        {m.recordingId ? (
                          <span title={`recording started ${m.recordingStart}`}>
                            <span className={`badge ${m.confidence}`}>{m.confidence}</span>
                            <span className="muted num" style={{ marginLeft: 8, fontSize: 12 }}>
                              {m.deltaSec == null ? "" : `Δ${Math.round(m.deltaSec)}s`}
                            </span>
                          </span>
                        ) : (
                          <span className="badge none">no match</span>
                        )}
                      </td>
                      <td className="r">
                        {m.recordingId && (
                          <button
                            className={`btn ${open ? "active" : ""}`}
                            onClick={() => onPlot(m.recordingId!)}
                          >
                            {open ? "Hide" : "Plot"}
                          </button>
                        )}
                      </td>
                    </tr>
                    {open && rec && <PlotRow colSpan={COLS} recording={rec} onClose={() => onPlot(rec.id)} />}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
        <p className="hint">
          Matching is inferred from run timestamps in the FSAE notices log and
          recording start times — the official link requires login. Legal =
          recording had zero power-limit violations. Peak kW shows how high the run
          reached (limit {POWER_LIMIT_KW} kW); “+x” is the amount over.
        </p>
      </div>

      {unmatched.length > 0 && (
        <div className="section">
          <h3 className="section-title">
            Unmatched Recordings · {unmatched.length} (practice / tech / unscored)
          </h3>
          <table className="tbl">
            <thead>
              <tr>
                <th>Start</th>
                <th className="r">Dur</th>
                <th className="r">Peak kW</th>
                <th>Legal</th>
                <th style={{ width: 90 }}></th>
              </tr>
            </thead>
            <tbody>
              {unmatched.map((r) => (
                <Fragment key={r.id}>
                  <tr>
                    <td className="num">{r.startTime}</td>
                    <td className="num r">{r.duration}s</td>
                    <td className="num r">
                      <PowerCell peakPowerW={r.peakPower} violations={r.violations} />
                    </td>
                    <td>
                      <LegalBadge legal={r.violations === 0} />
                    </td>
                    <td className="r">
                      <button className={`btn ${active === r.id ? "active" : ""}`} onClick={() => onPlot(r.id)}>
                        {active === r.id ? "Hide" : "Plot"}
                      </button>
                    </td>
                  </tr>
                  {active === r.id && <PlotRow colSpan={5} recording={r} onClose={() => onPlot(r.id)} />}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
