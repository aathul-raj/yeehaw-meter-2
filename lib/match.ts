import type { TeamDetail, Recording, Notice, MatchPair, DynamicResult } from "./types";

// FSAE notices log each scored run as "Dynamic Event Run Recorded" with a
// precise timestamp and the event name. E-meter recordings carry a Start Time.
// A recording starts (staging) shortly BEFORE the run is recorded, so we pair
// each run with the nearest recording whose start precedes it within a window.

const WINDOW_SEC = 600; // max separation to consider a match at all

function runNotices(notices: Notice[]): Notice[] {
  return notices
    .filter(
      (n) =>
        n.ts != null &&
        /dynamic/i.test(n.scope) &&
        /run/i.test(n.activity),
    )
    .sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0));
}

function eventKey(s: string): string {
  return s.replace(/\s*\(EV\)\s*/i, "").trim().toLowerCase();
}

// Corrected times per event, in table order (which is run order within event).
function timesByEvent(dynamics: DynamicResult[]): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const d of dynamics) {
    const k = eventKey(d.event);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(d.correctedTime);
  }
  return m;
}

function confidenceFor(deltaSec: number, recBeforeRun: boolean): MatchPair["confidence"] {
  const a = Math.abs(deltaSec);
  if (a <= 150 && recBeforeRun) return "high";
  if (a <= 300) return "medium";
  if (a <= WINDOW_SEC) return "low";
  return "none";
}

export function matchRuns(detail: TeamDetail): MatchPair[] {
  const runs = runNotices(detail.notices);
  const recs = [...detail.recordings].sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0));
  const times = timesByEvent(detail.dynamics);
  const perEventIdx = new Map<string, number>();
  const usedRec = new Set<string>();

  const pairs: MatchPair[] = [];

  for (const run of runs) {
    const k = eventKey(run.info || "");
    const idx = perEventIdx.get(k) ?? 0;
    perEventIdx.set(k, idx + 1);
    const runTime = times.get(k)?.[idx] ?? "";

    // Find the best unused recording near this run's timestamp.
    let best: Recording | null = null;
    let bestDelta = Infinity;
    for (const r of recs) {
      if (r.ts == null || usedRec.has(r.id)) continue;
      const delta = (run.ts! - r.ts) / 1000; // >0 means rec started before run
      const score = delta >= 0 ? delta : Math.abs(delta) * 1.5; // prefer rec-before-run
      if (score < bestDelta && Math.abs(delta) <= WINDOW_SEC) {
        bestDelta = score;
        best = r;
      }
    }

    if (best) usedRec.add(best.id);
    const realDelta = best && best.ts != null ? (run.ts! - best.ts) / 1000 : null;

    pairs.push({
      event: run.info || "Dynamic",
      runTime,
      runTs: run.ts,
      recordingId: best?.id ?? null,
      recordingStart: best?.startTime ?? null,
      deltaSec: realDelta,
      confidence: realDelta == null ? "none" : confidenceFor(realDelta, realDelta >= 0),
      peakPowerW: best ? best.peakPower : null,
      violations: best ? best.violations : null,
      legal: best ? best.violations === 0 : null,
    });
  }

  return pairs.sort((a, b) => (a.runTs ?? 0) - (b.runTs ?? 0));
}

// Recordings that weren't paired to any scored run (practice, tech, etc.).
export function unmatchedRecordings(detail: TeamDetail, pairs: MatchPair[]): Recording[] {
  const used = new Set(pairs.map((p) => p.recordingId).filter(Boolean) as string[]);
  return detail.recordings.filter((r) => !used.has(r.id));
}
