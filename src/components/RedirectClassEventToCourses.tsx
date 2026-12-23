import { redirect } from 'next/navigation'
import { formatAdminURL } from 'payload/shared'

type Props = {
  id?: number | string
  payload?: any
  req?: any
  user?: any
}

/**
 * Course events are hidden from the Events collection and edited through the
 * weekly Courses view instead. If someone opens a class event by URL, send
 * them to the Courses view.
 */
export default async function RedirectClassEventToCourses({ id, payload, req, user }: Props) {
  if (!id || !payload) return null

  let event: { type?: string } | null = null
  try {
    event = await payload.findByID({
      collection: 'events',
      id,
      depth: 0,
      draft: true,
      overrideAccess: false,
      req,
      user,
    })
  } catch {
    return null
  }

  if (event?.type !== 'class') return null

  const adminRoute = payload.config?.routes?.admin ?? '/admin'
  redirect(formatAdminURL({ adminRoute, path: '/courses' }))
}
