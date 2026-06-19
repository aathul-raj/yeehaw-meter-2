# Yeehaw Meter

A dashboard for **Formula SAE Electric 2026** event results and e-meter telemetry —
every team, every recording, in one place. Mirrors the public data from
`results.fsaeonline.com` and `emeter.fsaeonline.com` and adds a best-effort match
between scored runs and the telemetry that captured them.

## What it does

- **Roster** (`/`) — every car/team, searchable, with an e-meter availability flag.
- **Team page** (`/team/[carnum]`) — three tabs:
  - **Results** — dynamic + static event results (corrected/raw times, cones, etc.).
  - **E-Meter** — all recordings (start, duration, violations, peak A/W) with a one-
    click plot and a raw `.tdms` download link.
  - **Matched** — scored runs aligned to their telemetry recording by timestamp.
- **Plot** — stacked Voltage / Current / Power / Energy / Temperature panels
  (Chart.js, pan + zoom), replicating the official RecordingData view, with a
  hi-res toggle for full-resolution data.

## How the data is sourced

All endpoints are public (no login). See `lib/fsae.ts`:

| Data | Source |
| --- | --- |
| Roster (car #, school, team, e-meter TeamID) | `results.fsaeonline.com/MyResults.aspx?carnum=N` (scanned 1…`FSAE_MAX_CAR`) |
| Dynamic / static results, run timestamps | same page, `tab=dynamics` / `tab=static` / `tab=notices` |
| Recordings list | `emeter.fsaeonline.com/TeamData.aspx?CompetitionID=…&TeamID=…` |
| Time-series telemetry | `emeter-api.fsaeonline.com/RecordingDetails/{id}` (`X-API-Key` from the recording page) |

**Matching** (`lib/match.ts`): the official run→recording link requires login, so we
infer it. FSAE logs each scored run as `Dynamic Event Run Recorded` with a precise
timestamp; each recording has a start time. We pair each run with the nearest
recording that started shortly before it. Confidence is graded by the gap (Δ).

## Caching & freshness (Vercel-free-tier friendly)

No database. `lib/data.ts` wraps every scrape in `unstable_cache`:
roster 10 min, team detail 60 s, telemetry 1 h. Pages render dynamically and read
from that cache, so the build needs no network. `POST /api/refresh?team=98` (the
**Refresh** button) busts a team's cache on demand as new results post.

## Run

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

## Deploy

Push to a Git repo and import into Vercel — zero config. Optional env var
`FSAE_MAX_CAR` (default `199`) bounds the roster scan.

---
Unofficial. Not affiliated with SAE International.
