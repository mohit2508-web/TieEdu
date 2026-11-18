// LinkedIn share step for course certificates (CNS_EXAM_COURSE_PLAN.md §9).

/**
 * Accepts only real LinkedIn post URLs: /posts/… or /feed/update/urn:li:(activity|share|ugcPost):….
 * We can check the link is a LinkedIn post; LinkedIn gives no public API to read
 * the post, so the @TiEEdu tag itself cannot be verified.
 */
export function isLinkedInPostUrl(raw: string): boolean {
  let u: URL;
  try { u = new URL(String(raw || '').trim()); } catch { return false; }
  if (u.protocol !== 'https:') return false;
  if (!/^(www\.|[a-z]{2}\.)?linkedin\.com$/i.test(u.hostname)) return false;
  return /^\/posts\/[^/]+/.test(u.pathname) || /^\/feed\/update\/urn:li:(activity|share|ugcPost):\d+/.test(u.pathname);
}

/** LinkedIn 'Add license or certification' link, pre-filled. */
export function linkedInAddToProfileUrl(o: { name: string; organizationName: string; issuedAt: string; certUrl: string; certId: string }): string {
  const d = new Date(o.issuedAt);
  const q = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: o.name,
    organizationName: o.organizationName,
    issueYear: String(d.getUTCFullYear()),
    issueMonth: String(d.getUTCMonth() + 1),
    certUrl: o.certUrl,
    certId: o.certId,
  });
  return `https://www.linkedin.com/profile/add?${q.toString()}`;
}
