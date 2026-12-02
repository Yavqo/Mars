import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/** /sitemap.xml: the one page that is meant to be found, the home page. Result pages change with every search and are kept out of robots.txt. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return base ? [{ url: base, changeFrequency: "weekly", priority: 1 }] : [];
}
