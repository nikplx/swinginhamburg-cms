import type { Endpoint, PayloadRequest } from 'payload'
import { saveCourseRows } from '@/lib/courses/server'

export const coursesEndpoint: Endpoint = {
  path: '/courses',
  method: 'post',
  handler: async (req: PayloadRequest) => {
    try {
      if (!req.user) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 })
      }

      const body = (await req.json?.()) as
        | {
            organizationId?: number | string
            rows?: unknown
          }
        | undefined

      if (!body?.organizationId) {
        return Response.json({ error: 'Missing organizationId' }, { status: 400 })
      }

      const rows = await saveCourseRows(
        req,
        req.user,
        body.organizationId,
        body.rows,
      )

      return Response.json({
        organizationId: String(body.organizationId),
        rows,
      })
    } catch (error: any) {
      const status = typeof error?.status === 'number' ? error.status : 400
      return Response.json(
        {
          error: error?.message || 'Could not save courses',
          errors: error?.data?.errors,
        },
        { status },
      )
    }
  },
}
