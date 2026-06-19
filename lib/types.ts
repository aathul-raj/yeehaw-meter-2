// Shared data shapes for the dashboard.

export interface Team {
  carNum: number;
  school: string; // "Texas A&M Univ"
  team: string; // "Texas A&M FSAE Electric Racing"
  display: string; // full "School - Team" string as shown on FSAE
  competitionId: string | null;
  teamId: string | null; // emeter TeamID GUID; null = no e-meter data
}

export interface DynamicResult {
  event: string; // "Acceleration (EV)"
  status: string; // "OK"
  position: string; // "" or "5"
  correctedTime: string;
  rawTime: string;
  offCourse: string;
  cones: string;
  emData: string; // "MISSING" or other
}

export interface StaticResult {
  event: string;
  score: string;
  status: string;
}

export interface Notice {
  scope: string; // "Static Events" | "Tech" | "Dynamic" ...
  activity: string;
  dateTime: string; // raw FSAE string
  ts: number | null; // parsed epoch ms (local interpreted)
  location: string;
  info: string;
}

export interface Recording {
  id: string; // RecordingID GUID
  startTime: string; // raw "6/19/2026 8:36 AM"
  ts: number | null; // parsed epoch ms
  filename: string;
  meter: string;
  signature: string;
  duration: number; // seconds
  violations: number;
  peakCurrent: number;
  peakPower: number;
  eventsRuns: string; // associated events text (often empty)
  tdms: string; // Download-TDMS URL
}

export interface TeamDetail {
  team: Team;
  dynamics: DynamicResult[];
  statics: StaticResult[];
  notices: Notice[];
  recordings: Recording[];
}

// Chart.js-shaped payload returned by the emeter API (passed through, trimmed).
export interface RecordingSeries {
  id: string;
  startDate: string;
  endDate: string;
  durationSec: number;
  summary: {
    peakVoltage: number | null;
    peakCurrent: number | null;
    peakPower: number | null;
    totalEnergy: number | null;
    peakTemp: number | null;
    violations: number | null;
  };
  datasets: {
    label: string;
    axis: string;
    points: { x: number; y: number | null }[];
  }[];
}

// A best-effort pairing between a timed run and an e-meter recording.
export interface MatchPair {
  event: string;
  runTime: string; // corrected time (seconds)
  runTs: number | null; // when the run happened (from notices), epoch ms
  recordingId: string | null;
  recordingStart: string | null;
  deltaSec: number | null; // |runTs - recordingTs| in seconds
  confidence: "high" | "medium" | "low" | "none";
  // Power legality, from the matched recording (null when unmatched).
  peakPowerW: number | null;
  violations: number | null;
  legal: boolean | null; // true legal, false over-limit, null unknown
}

// One team's row within a per-event ranking.
export interface RankRow {
  carNum: number;
  school: string;
  team: string;
  bestLegalTime: number | null; // fastest run with no metered violation
  bestAnyTime: number | null; // fastest run regardless of legality
  bestAnyLegal: boolean | null; // was that fastest run legal?
  runsLegal: number;
  runsTotal: number;
  maxPeakKw: number | null; // highest power touched across this event's runs
}

export interface EventRanking {
  event: string;
  rows: RankRow[]; // ranked: legal times ascending, then teams with no legal time
}
