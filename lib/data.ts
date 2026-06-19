import { unstable_cache } from "next/cache";
import { fetchRoster, fetchTeamDetail, fetchRecordingSeries } from "./fsae";
import { buildLeaderboard } from "./leaderboard";

// Caching tuned for a live competition on Vercel's free tier:
// - roster (which cars exist) changes rarely -> 10 min
// - per-team results/recordings update during the day -> 60 s
// - heavy time-series payloads are immutable once recorded -> 1 h
// All are revalidated on demand by /api/refresh as well.

export const getRoster = unstable_cache(async () => fetchRoster(), ["roster"], {
  revalidate: 600,
  tags: ["roster"],
});

export const getTeamDetail = (carNum: number) =>
  unstable_cache(async () => fetchTeamDetail(carNum), ["team", String(carNum)], {
    revalidate: 60,
    tags: ["team", `team-${carNum}`],
  })();

export const getLeaderboard = unstable_cache(async () => buildLeaderboard(), ["leaderboard"], {
  revalidate: 300,
  tags: ["leaderboard", "roster"],
});

export const getRecordingSeries = (id: string, tick: number) =>
  unstable_cache(
    async () => fetchRecordingSeries(id, tick),
    ["recording", id, String(tick)],
    { revalidate: 3600, tags: ["recording", `recording-${id}`] },
  )();
