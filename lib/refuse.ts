import { NextResponse } from "next/server";

/** "Asked too often" in one shape for every limited route: 429, a sentence, and Retry-After in seconds. */
export const refused = (message: string, retryAfter: number) => {
  const res = NextResponse.json({ error: message }, { status: 429 });
  res.headers.set("Retry-After", String(retryAfter));
  return res;
};
