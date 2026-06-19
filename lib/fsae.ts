import * as cheerio from "cheerio";
import type {
  Team,
  TeamDetail,
  DynamicResult,
  StaticResult,
  Notice,
  Recording,
  RecordingSeries,
} from "./types";

const RESULTS = "https://results.fsaeonline.com";
const EMETER = "https://emeter.fsaeonline.com";
const EMETER_API = "https://emeter-api.fsaeonline.com";

// Static key embedded in their RecordingData.aspx page. We re-extract it per
// request when possible (extractApiKey) and fall back to this.
const FALLBACK_API_KEY = "3CAFC482-7D7D-4F30-964D-EAC1633ED72C";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

// Highest car number we probe when building the roster.
export const MAX_CAR = Number(process.env.FSAE_MAX_CAR ?? 199);

async function getText(url: string, timeoutMs = 15000): Promise<string | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "text/html" },
      signal: ctrl.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

// Run async tasks with bounded concurrency.
async function pool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return out;
}

function parseTs(s: string | undefined | null): number | null {
  if (!s) return null;
  const t = Date.parse(s.trim());
  return Number.isNaN(t) ? null : t;
}

function num(s: string | undefined): number {
  const n = parseFloat((s ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function clean($: cheerio.CheerioAPI, el: any): string {
  return $(el).text().replace(/ /g, " ").replace(/\s+/g, " ").trim();
}

// ---------- Roster ----------

// Parse a single MyResults page into a Team (or null if no real car there).
function parseTeamPage(carNum: number, html: string): Team | null {
  const $ = cheerio.load(html);
  const display = $("#MainContent_lblTeamAndSchoolName").text().replace(/\s+/g, " ").trim();
  if (!display || display === "-") return null;

  const [school, team] = display.includes(" - ")
    ? [display.slice(0, display.indexOf(" - ")).trim(), display.slice(display.indexOf(" - ") + 3).trim()]
    : [display, display];

  let competitionId: string | null = null;
  let teamId: string | null = null;
  $("a").each((_, a) => {
    const href = $(a).attr("href") ?? "";
    if (href.includes("TeamData.aspx")) {
      competitionId = /CompetitionID=([a-f0-9-]+)/i.exec(href)?.[1] ?? competitionId;
      teamId = /TeamID=([a-f0-9-]+)/i.exec(href)?.[1] ?? teamId;
    }
  });

  return { carNum, school, team, display, competitionId, teamId };
}

export async function fetchTeam(carNum: number): Promise<Team | null> {
  const html = await getText(`${RESULTS}/MyResults.aspx?carnum=${carNum}&tab=notices`);
  if (!html) return null;
  return parseTeamPage(carNum, html);
}

export async function fetchRoster(): Promise<Team[]> {
  const nums = Array.from({ length: MAX_CAR }, (_, i) => i + 1);
  const results = await pool(nums, 24, (n) => fetchTeam(n));
  return results.filter((t): t is Team => t !== null).sort((a, b) => a.carNum - b.carNum);
}

// ---------- Results tabs ----------

function parseDynamics(html: string): DynamicResult[] {
  const $ = cheerio.load(html);
  const rows: DynamicResult[] = [];
  $("#MainContent_GridViewDynamicResults tr").each((_, tr) => {
    const tds = $(tr).find("td");
    if (tds.length < 8) return;
    const c = (i: number) => clean($, tds[i]);
    rows.push({
      event: c(0),
      status: c(1),
      position: c(2),
      correctedTime: c(3),
      rawTime: c(4),
      offCourse: c(5),
      cones: c(6),
      emData: c(7),
    });
  });
  return rows;
}

function parseStatics(html: string): StaticResult[] {
  const $ = cheerio.load(html);
  const rows: StaticResult[] = [];
  // Static tab grid id is not guaranteed; pick the first grid under the static panel.
  $("#MainContent_pnlTabStatics table tr, table[id*='Static'] tr").each((_, tr) => {
    const tds = $(tr).find("td");
    if (tds.length < 2) return;
    const c = (i: number) => clean($, tds[i]);
    rows.push({ event: c(0), score: c(1), status: tds.length > 2 ? c(2) : "" });
  });
  return rows;
}

function parseNotices(html: string): Notice[] {
  const $ = cheerio.load(html);
  const rows: Notice[] = [];
  $("table tr").each((_, tr) => {
    const tds = $(tr).find("td");
    if (tds.length < 5) return;
    const c = (i: number) => clean($, tds[i]);
    const dt = c(2);
    // Only keep rows that look like notice rows (have a date/time).
    if (!/\d{1,2}\/\d{1,2}\/\d{4}/.test(dt)) return;
    rows.push({
      scope: c(0),
      activity: c(1),
      dateTime: dt,
      ts: parseTs(dt),
      location: c(3),
      info: c(4),
    });
  });
  return rows;
}

// ---------- E-meter recordings ----------

function parseRecordings(html: string): Recording[] {
  const $ = cheerio.load(html);
  const recs: Recording[] = [];
  $("tr[id^='recording-']").each((_, tr) => {
    const id = ($(tr).attr("id") ?? "").replace("recording-", "");
    const tds = $(tr).find("td");
    if (tds.length < 8) return;
    const c = (i: number) => clean($, tds[i]);
    const tdms = $(tr).find("a[href*='RecordingDL']").attr("href") ?? "";
    recs.push({
      id,
      startTime: c(0),
      ts: parseTs(c(0)),
      filename: c(1),
      meter: c(2),
      signature: c(3),
      duration: num(c(4)),
      violations: num(c(5)),
      peakCurrent: num(c(6)),
      peakPower: num(c(7)),
      eventsRuns: tds.length > 8 ? c(8) : "",
      tdms,
    });
  });
  // Newest first.
  return recs.sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0));
}

export async function fetchRecordings(team: Team): Promise<Recording[]> {
  if (!team.teamId || !team.competitionId) return [];
  const html = await getText(
    `${EMETER}/TeamData.aspx?CompetitionID=${team.competitionId}&TeamID=${team.teamId}`,
  );
  if (!html) return [];
  return parseRecordings(html);
}

export async function fetchTeamDetail(carNum: number): Promise<TeamDetail | null> {
  const noticesHtml = await getText(`${RESULTS}/MyResults.aspx?carnum=${carNum}&tab=notices`);
  if (!noticesHtml) return null;
  const team = parseTeamPage(carNum, noticesHtml);
  if (!team) return null;

  const [dynHtml, statHtml, recordings] = await Promise.all([
    getText(`${RESULTS}/MyResults.aspx?carnum=${carNum}&tab=dynamics`),
    getText(`${RESULTS}/MyResults.aspx?carnum=${carNum}&tab=static`),
    fetchRecordings(team),
  ]);

  return {
    team,
    dynamics: dynHtml ? parseDynamics(dynHtml) : [],
    statics: statHtml ? parseStatics(statHtml) : [],
    notices: parseNotices(noticesHtml),
    recordings,
  };
}

// ---------- Recording time-series ----------

function extractHidden(html: string, id: string): string | null {
  const $ = cheerio.load(html);
  return $(`#${id}`).attr("value") ?? null;
}

export async function fetchRecordingSeries(
  recordingId: string,
  tick = 5,
): Promise<RecordingSeries | null> {
  const page = await getText(`${EMETER}/RecordingData.aspx?RecordingID=${recordingId}`);
  if (!page) return null;

  const apiKey = extractHidden(page, "hfApiKey") ?? FALLBACK_API_KEY;
  const startDate = extractHidden(page, "hfStartDate");
  const endDate = extractHidden(page, "hfEndDate");
  if (!startDate || !endDate) return null;

  const url =
    `${EMETER_API}/RecordingDetails/${recordingId}` +
    `?StartDate=${encodeURIComponent(startDate)}` +
    `&EndDate=${encodeURIComponent(endDate)}&Tick=${tick}`;

  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 30000);
  let raw: any;
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json", "X-API-Key": apiKey, "User-Agent": UA },
      signal: ctrl.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    raw = await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }

  const datasets = (raw.datasets ?? []).map((ds: any) => ({
    label: ds.label as string,
    axis: ds.yAxisID as string,
    points: (ds.data ?? []).map((p: any) => ({
      x: typeof p.x === "string" ? parseFloat(p.x) : p.x,
      y: p.y == null ? null : typeof p.y === "string" ? parseFloat(p.y) : p.y,
    })),
  }));

  // Derive summary peaks from the trimmed datasets.
  const peak = (label: string) => {
    const ds = datasets.find((d: any) => d.label.startsWith(label));
    if (!ds) return null;
    let best: number | null = null;
    for (const p of ds.points) {
      if (p.y == null) continue;
      if (best == null || p.y > best) best = p.y;
    }
    return best;
  };

  // Peak magnitude (current/power swing negative during discharge/regen).
  const peakMag = (label: string) => {
    const ds = datasets.find((d: any) => d.label.startsWith(label));
    if (!ds) return null;
    let best: number | null = null;
    for (const p of ds.points) {
      if (p.y == null) continue;
      const a = Math.abs(p.y);
      if (best == null || a > best) best = a;
    }
    return best;
  };

  const tempPeak = () => {
    let best: number | null = null;
    for (const d of datasets) {
      if (!d.label.startsWith("Sensor")) continue;
      for (const p of d.points) {
        if (p.y == null || p.y <= -1) continue; // -1 = sensor not present
        if (best == null || p.y > best) best = p.y;
      }
    }
    return best;
  };

  const violationDs = datasets.find((d: any) => d.label === "Violation");
  const violations = violationDs
    ? violationDs.points.filter((p: any) => p.y != null && p.y !== 0).length
    : null;

  return {
    id: recordingId,
    startDate,
    endDate,
    durationSec: (Date.parse(endDate) - Date.parse(startDate)) / 1000,
    summary: {
      peakVoltage: peak("Voltage"),
      peakCurrent: peakMag("Current"),
      peakPower: peakMag("Power"),
      totalEnergy: (() => {
        const ds = datasets.find((d: any) => d.label.startsWith("Energy"));
        if (!ds) return null;
        for (let i = ds.points.length - 1; i >= 0; i--)
          if (ds.points[i].y != null) return ds.points[i].y;
        return null;
      })(),
      peakTemp: tempPeak(),
      violations,
    },
    datasets,
  };
}
