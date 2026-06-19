import { NextResponse } from "next/server";
import { getRecordingSeries } from "@/lib/data";

export const revalidate = 3600;
export const maxDuration = 60;

const GUID = /^[a-f0-9-]{36}$/i;

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!GUID.test(id)) {
    return NextResponse.json({ error: "bad id" }, { status: 400 });
  }
  const tick = Math.min(
    50,
    Math.max(1, Number(new URL(req.url).searchParams.get("tick") ?? 5)),
  );

  const series = await getRecordingSeries(id, tick);
  if (!series) {
    return NextResponse.json({ error: "unavailable" }, { status: 502 });
  }
  return NextResponse.json(series, {
    headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
  });
}
