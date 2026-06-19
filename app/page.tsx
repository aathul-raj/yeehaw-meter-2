import { getRoster } from "@/lib/data";
import RosterTable from "@/components/RosterTable";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function Home() {
  const roster = await getRoster();
  const evCount = roster.filter((t) => t.teamId).length;

  return (
    <main>
      <div className="wrap">
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <h1 className="page-title">Teams</h1>
          <span className="label">
            {roster.length} cars · {evCount} with e-meter data
          </span>
        </div>
        <p className="muted" style={{ maxWidth: 620, marginTop: 6 }}>
          Browse every entry. Open a team to see its event results, full e-meter
          recordings, and a best-effort match between scored runs and telemetry.
        </p>
        <RosterTable teams={roster} />
      </div>
    </main>
  );
}
