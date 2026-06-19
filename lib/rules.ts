// FSAE Electric tractive-system power limit. The Energy Meter enforces this and
// records a "Violation" whenever a run exceeds it, so the violation count is the
// authoritative legality signal; peak power is the human-readable "how far over".
export const POWER_LIMIT_W = Number(process.env.FSAE_POWER_LIMIT_W ?? 80_000);
export const POWER_LIMIT_KW = POWER_LIMIT_W / 1000;

export interface PowerVerdict {
  legal: boolean; // true = no metered violation
  peakKw: number | null;
  overKw: number | null; // peak above the limit, if any
}

// A run is legal when the meter logged zero violations. Peak power is reported
// for context (a brief peak alone is not a violation under the integrated rule).
export function powerVerdict(
  peakPowerW: number | null | undefined,
  violations: number | null | undefined,
): PowerVerdict {
  const peakKw = peakPowerW == null ? null : peakPowerW / 1000;
  const overKw = peakKw == null ? null : Math.max(0, peakKw - POWER_LIMIT_KW);
  const legal = (violations ?? 0) === 0;
  return { legal, peakKw, overKw };
}

// Parse a corrected/raw time string ("3.96650") to a sortable number.
export function parseTime(s: string | null | undefined): number | null {
  if (!s) return null;
  const n = parseFloat(s.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

// Group key for an event, dropping the "(EV)" suffix.
export function eventName(s: string): string {
  return s.replace(/\s*\(EV\)\s*/i, "").trim();
}
