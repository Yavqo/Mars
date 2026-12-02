import { NextRequest, NextResponse } from "next/server";
import { search } from "@/lib/search";
import { safeFrom } from "@/lib/safe";
import { limitFrom, visitorOf, withinRate } from "@/lib/throttle";
import { refused } from "@/lib/refuse";

export const dynamic = "force-dynamic";

/** GET /api/search?q=mars&page=1 -> the same results the search page shows, as JSON */
export async function GET(req: NextRequest) {
  // Counted before anything touches the database: SEARCH_PER_MINUTE searches per visitor per minute (0 = no limit).
  const rate = withinRate("search", visitorOf(req.headers), limitFrom("SEARCH_PER_MINUTE", 60));
  if (!rate.ok) return refused("Too many searches from this address in a minute. Try again shortly.", rate.retryAfter);
  const q = req.nextUrl.searchParams.get("q")?.trim().slice(0, 200) ?? "";
  const page = Math.min(Math.max(Number(req.nextUrl.searchParams.get("page")) || 1, 1), 10);
  if (!q) return NextResponse.json({ error: "Missing query" }, { status: 400 });
  try {
    return NextResponse.json(await search(q, page, safeFrom(req.cookies.get("safesearch")?.value)));
  } catch {
    return NextResponse.json({ error: "Search is unavailable right now" }, { status: 502 });
  }
}
