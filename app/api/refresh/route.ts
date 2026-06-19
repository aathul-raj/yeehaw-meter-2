import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";

// Bust caches on demand. /api/refresh?team=98 refreshes one team; no arg
// refreshes the roster. Wired to the "Refresh" buttons in the UI.
export async function POST(req: Request) {
  const team = new URL(req.url).searchParams.get("team");
  if (team) {
    revalidateTag(`team-${team}`);
  } else {
    revalidateTag("roster");
  }
  return NextResponse.json({ ok: true, refreshed: team ?? "roster" });
}
