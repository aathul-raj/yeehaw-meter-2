"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Team } from "@/lib/types";

type SortKey = "carNum" | "school";

export default function RosterTable({ teams }: { teams: Team[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [evOnly, setEvOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>("carNum");

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let r = teams.filter((t) => {
      if (evOnly && !t.teamId) return false;
      if (!needle) return true;
      return (
        t.display.toLowerCase().includes(needle) ||
        String(t.carNum) === needle ||
        String(t.carNum).includes(needle)
      );
    });
    r = [...r].sort((a, b) =>
      sort === "carNum"
        ? a.carNum - b.carNum
        : a.school.localeCompare(b.school) || a.carNum - b.carNum,
    );
    return r;
  }, [teams, q, evOnly, sort]);

  return (
    <>
      <div className="controls">
        <input
          className="search"
          placeholder="Search car # or team…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus
        />
        <button
          className={`btn ${evOnly ? "active" : ""}`}
          onClick={() => setEvOnly((v) => !v)}
          title="Show only teams with e-meter data"
        >
          E-Meter only
        </button>
      </div>

      <table className="tbl">
        <thead>
          <tr>
            <th
              className="sortable num"
              style={{ width: 80 }}
              onClick={() => setSort("carNum")}
            >
              Car{sort === "carNum" ? " ↓" : ""}
            </th>
            <th className="sortable" onClick={() => setSort("school")}>
              School{sort === "school" ? " ↓" : ""}
            </th>
            <th>Team</th>
            <th style={{ width: 110 }}>E-Meter</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr
              key={t.carNum}
              className="clickable"
              onClick={() => router.push(`/team/${t.carNum}`)}
            >
              <td className="carcell">{t.carNum}</td>
              <td>{t.school}</td>
              <td className="muted">{t.team}</td>
              <td>
                {t.teamId ? (
                  <span className="badge ev">Available</span>
                ) : (
                  <span className="badge missing">—</span>
                )}
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={4} className="empty">
                No teams match “{q}”.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </>
  );
}
