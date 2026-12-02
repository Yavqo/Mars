import { NextRequest, NextResponse } from "next/server";
import { suggestFor, trending } from "@/lib/queries";
import { safeFrom } from "@/lib/safe";
import { limitFrom, visitorOf, withinRate } from "@/lib/throttle";
import { refused } from "@/lib/refuse";
import { memoize } from "@/lib/cache";

export const dynamic = "force-dynamic";

const TTL = 60_000;

/** GET /api/suggest?q=tes   -> popular searches, people and page titles that match
 *  GET /api/suggest?trending=1 -> what people are searching for lately (shown when the box is focused and empty) */
export async function GET(req: NextRequest) {
  // The box asks after most keystrokes, so this limit is generous: SUGGEST_PER_MINUTE per visitor per minute (0 = no limit).
  const rate = withinRate("suggest", visitorOf(req.headers), limitFrom("SUGGEST_PER_MINUTE", 180));
  if (!rate.ok) return refused("Too many requests from this address in a minute. Try again shortly.", rate.retryAfter);
  const safe = safeFrom(req.cookies.get("safesearch")?.value);
  try {
    // Suggestions come from the search log, which changes with every search, but not enough to matter within a minute.
    if (req.nextUrl.searchParams.get("trending")) {
      return NextResponse.json({ items: await memoize(`suggest:trending:${safe}`, TTL, () => trending(safe)) });
    }
    const q = req.nextUrl.searchParams.get("q")?.trim().slice(0, 100) ?? "";
    const words = q.toLowerCase();
    return NextResponse.json({ items: q ? await memoize(`suggest:${safe}:${words}`, TTL, () => suggestFor(q, safe)) : [] });
  } catch {
    return NextResponse.json({ items: [] });
  }
}
