import { fetchRoster, fetchTeamDetail } from "./fsae";
import { matchRuns } from "./match";
import { parseTime, eventName } from "./rules";
import type { EventRanking, RankRow, Team } from "./types";

// Preferred display order for the dynamic events.
const EVENT_ORDER = ["Acceleration", "Skidpad", "Skid Pad", "Autocross", "Endurance"];

function eventRank(name: string): number {
  const i = EVENT_ORDER.findIndex((e) => name.toLowerCase().startsWith(e.toLowerCase()));
  return i === -1 ? 99 : i;
}

async function pool<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

// Aggregate every EV team's matched runs into per-event rankings that count
// only power-legal runs. Best-effort: legality comes from timestamp matching,
// so runs we can't tie to a recording are reported as legal-unknown.
export async function buildLeaderboard(): Promise<EventRanking[]> {
  const roster = await fetchRoster();
  const evTeams = roster.filter((t) => t.teamId && t.competitionId);

  const perTeam = await pool(evTeams, 8, async (team: Team) => {
    const detail = await fetchTeamDetail(team.carNum);
    if (!detail) return null;
    const pairs = matchRuns(detail);
    return { team, pairs };
  });

  // event -> carNum -> accumulator
  const byEvent = new Map<string, Map<number, RankRow>>();

  for (const entry of perTeam) {
    if (!entry) continue;
    const { team, pairs } = entry;
    for (const p of pairs) {
      const t = parseTime(p.runTime);
      if (t == null) continue; // only scored, timed runs
      const ev = eventName(p.event);
      if (!byEvent.has(ev)) byEvent.set(ev, new Map());
      const teamMap = byEvent.get(ev)!;
      let row = teamMap.get(team.carNum);
      if (!row) {
        row = {
          carNum: team.carNum,
          school: team.school,
          team: team.team,
          bestLegalTime: null,
          bestAnyTime: null,
          bestAnyLegal: null,
          runsLegal: 0,
          runsTotal: 0,
          maxPeakKw: null,
        };
        teamMap.set(team.carNum, row);
      }
      row.runsTotal++;
      const isLegal = p.legal === true; // unknown (null) is not counted as legal
      if (isLegal) row.runsLegal++;
      if (row.bestAnyTime == null || t < row.bestAnyTime) {
        row.bestAnyTime = t;
        row.bestAnyLegal = p.legal;
      }
      if (isLegal && (row.bestLegalTime == null || t < row.bestLegalTime)) {
        row.bestLegalTime = t;
      }
      if (p.peakPowerW != null) {
        const kw = p.peakPowerW / 1000;
        if (row.maxPeakKw == null || kw > row.maxPeakKw) row.maxPeakKw = kw;
      }
    }
  }

  const rankings: EventRanking[] = [];
  for (const [event, teamMap] of byEvent) {
    const rows = [...teamMap.values()].sort((a, b) => {
      // Teams with a legal time rank first, by that time ascending.
      if (a.bestLegalTime != null && b.bestLegalTime != null)
        return a.bestLegalTime - b.bestLegalTime;
      if (a.bestLegalTime != null) return -1;
      if (b.bestLegalTime != null) return 1;
      // Neither has a legal time: order by their best (any) time.
      return (a.bestAnyTime ?? Infinity) - (b.bestAnyTime ?? Infinity);
    });
    rankings.push({ event, rows });
  }

  rankings.sort((a, b) => eventRank(a.event) - eventRank(b.event) || a.event.localeCompare(b.event));
  return rankings;
}
