"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { EventRanking } from "@/lib/types";
import { POWER_LIMIT_KW } from "@/lib/rules";

const fmtT = (n: number | null) =>
  n == null ? "—" : n.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export default function LeaderboardView({ rankings }: { rankings: EventRanking[] }) {
  const [active, setActive] = useState(0);

  if (rankings.length === 0) {
    return <div className="empty" style={{ marginTop: 24 }}>No timed runs recorded yet.</div>;
  }

  const cur = rankings[Math.min(active, rankings.length - 1)];

  return (
    <>
      <div className="tabs" style={{ marginTop: 20 }}>
        {rankings.map((r, i) => (
          <div
            key={r.event}
            className={`tab ${i === active ? "active" : ""}`}
            onClick={() => setActive(i)}
          >
            {r.event}
            <span className="count">{r.rows.length}</span>
          </div>
        ))}
      </div>

      <div className="section">
        <EventTable ranking={cur} />
        <p className="hint">
          Rank counts only power-legal runs (≤ {POWER_LIMIT_KW} kW, zero metered
          violations). “Best (any)” is a team’s outright fastest run; if it’s
          flagged <span className="badge none" style={{ marginLeft: 2 }}>over</span>{" "}
          that run broke the power limit and isn’t their ranking time. Legality is
          inferred by matching runs to recordings, so treat it as best-effort.
        </p>
      </div>
    </>
  );
}

function EventTable({ ranking }: { ranking: EventRanking }) {
  const router = useRouter();
  return (
    <table className="tbl">
      <thead>
        <tr>
          <th className="r" style={{ width: 48 }}>#</th>
          <th style={{ width: 64 }}>Car</th>
          <th>Team</th>
          <th className="r">Best Legal</th>
          <th className="r">Best (any)</th>
          <th className="r">Peak kW</th>
          <th className="r">Legal / Runs</th>
        </tr>
      </thead>
      <tbody>
        {ranking.rows.map((row, i) => {
          const ranked = row.bestLegalTime != null;
          const fastestIllegal = row.bestAnyLegal === false;
          const overKw = row.maxPeakKw != null ? row.maxPeakKw - POWER_LIMIT_KW : null;
          return (
            <tr
              key={row.carNum}
              className="clickable"
              onClick={() => router.push(`/team/${row.carNum}`)}
            >
              <td className="num r" style={{ color: ranked ? "var(--ink)" : "var(--ink-faint)" }}>
                {ranked ? i + 1 : "—"}
              </td>
              <td className="carcell">{row.carNum}</td>
              <td>
                <div>{row.school}</div>
                <div className="muted" style={{ fontSize: 12 }}>{row.team}</div>
              </td>
              <td className="num r" style={{ fontWeight: 600 }}>{fmtT(row.bestLegalTime)}</td>
              <td className="num r">
                {fmtT(row.bestAnyTime)}{" "}
                {fastestIllegal && <span className="badge none">over</span>}
              </td>
              <td className="num r" style={{ color: overKw && overKw > 0 ? "var(--bad)" : "inherit" }}>
                {row.maxPeakKw == null ? "—" : row.maxPeakKw.toFixed(1)}
              </td>
              <td className="num r muted">
                {row.runsLegal}/{row.runsTotal}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
