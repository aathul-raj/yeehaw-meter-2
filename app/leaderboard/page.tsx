import { getLeaderboard } from "@/lib/data";
import { POWER_LIMIT_KW } from "@/lib/rules";
import LeaderboardView from "@/components/LeaderboardView";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function LeaderboardPage() {
  const rankings = await getLeaderboard();

  return (
    <main>
      <div className="wrap">
        <div className="crumb">
          <a href="/">Teams</a> / Leaderboard
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <h1 className="page-title">Event Leaderboards</h1>
          <span className="label">Legal runs only · ≤ {POWER_LIMIT_KW} kW</span>
        </div>
        <p className="muted" style={{ maxWidth: 640, marginTop: 6 }}>
          Best time per team, counting only runs the Energy Meter recorded with no
          power-limit violation. A team’s fastest run is flagged when it was over
          the limit (and therefore excluded from its ranking time).
        </p>
        <LeaderboardView rankings={rankings} />
      </div>
    </main>
  );
}
