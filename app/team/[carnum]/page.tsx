import { notFound } from "next/navigation";
import { getTeamDetail } from "@/lib/data";
import { matchRuns, unmatchedRecordings } from "@/lib/match";
import TeamView from "@/components/TeamView";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function TeamPage({
  params,
}: {
  params: Promise<{ carnum: string }>;
}) {
  const { carnum } = await params;
  const carNum = Number(carnum);
  if (!Number.isInteger(carNum)) notFound();

  const detail = await getTeamDetail(carNum);
  if (!detail) notFound();

  const matches = matchRuns(detail);
  const unmatched = unmatchedRecordings(detail, matches);

  return (
    <main>
      <div className="wrap">
        <div className="crumb">
          <a href="/">Teams</a> / Car {detail.team.carNum}
        </div>
        <div className="team-head">
          <div className="team-num">{detail.team.carNum}</div>
          <div className="team-id">
            <div className="school">{detail.team.school}</div>
            <div className="name">{detail.team.team}</div>
          </div>
        </div>

        <TeamView detail={detail} matches={matches} unmatched={unmatched} />
      </div>
    </main>
  );
}
