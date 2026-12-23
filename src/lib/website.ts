/**
 * An organization's website is the first entry of its `links`. Entries without
 * a scheme ("www.example.org") get https; anything but http(s) is ignored, so
 * the public API never hands out `javascript:` links.
 */
export function websiteOf(links: unknown): null | string {
  const raw = Array.isArray(links) ? links[0]?.url : null
  if (typeof raw !== 'string' || !raw.trim()) return null
  const value = raw.trim()
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}
