/**
 * The public address of this deployment, without a trailing slash: `SITE_URL` when set, otherwise the production
 * URL Vercel provides. Null when nothing says (a local run), so robots.txt and sitemap.xml never invent an address.
 */
export function siteUrl(): string | null {
  const own = process.env.SITE_URL?.trim();
  if (own) return own.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return vercel ? `https://${vercel}` : null;
}
