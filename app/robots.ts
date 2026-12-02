import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/**
 * /robots.txt. Mars is a search engine: its own pages are welcome to be indexed, but the result pages, the redirect
 * links and everything behind /api and the admin are not content, and crawling them would cost database reads.
 */
export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/search", "/lucky", "/go/", "/api/", "/admin/", "/crawl/"] },
    sitemap: base ? `${base}/sitemap.xml` : undefined,
  };
}
