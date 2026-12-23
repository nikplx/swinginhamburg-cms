const LINK_PROTOCOLS = ['https:', 'http:', 'mailto:']

/**
 * A link as it may be published, or null. Entries without a scheme
 * ("www.example.org") get https. Everything but web and mail links is refused:
 * the public site uses these as `href`, where `javascript:` would run.
 */
export function publicLink(value: unknown): null | string {
  if (typeof value !== 'string' || !value.trim()) return null
  const raw = value.trim()
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`)
    return LINK_PROTOCOLS.includes(url.protocol) ? url.href : null
  } catch {
    return null
  }
}

/** An organization's website is the first entry of its `links`, if that is a web link. */
export function websiteOf(links: unknown): null | string {
  const url = publicLink(Array.isArray(links) ? links[0]?.url : null)
  return url?.startsWith('http') ? url : null
}
