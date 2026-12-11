// Company pages that have been taken down. Their /search/company/<slug>
// routes return 404 and the coach list API returns nothing for them.
export const BLOCKED_COMPANY_SLUGS = new Set<string>(["pln"]);

export function isCompanyBlocked(slug: string | null | undefined): boolean {
  if (!slug) return false;
  return BLOCKED_COMPANY_SLUGS.has(decodeURIComponent(slug).trim().toLowerCase());
}
