import type { DocumentTabCondition, Plugin } from 'payload'

const condition: DocumentTabCondition = ({ req }) =>
  (req.user as { role?: string } | null)?.role === 'admin'

/** Shows the "API" tab of every document and global to admins only. */
export const adminOnlyApiTab: Plugin = (config) => {
  const withCondition = <T extends { admin?: any }>(entity: T): T => {
    const components = entity.admin?.components
    const edit = components?.views?.edit
    return {
      ...entity,
      admin: {
        ...entity.admin,
        components: {
          ...components,
          views: {
            ...components?.views,
            edit: { ...edit, api: { ...edit?.api, tab: { ...edit?.api?.tab, condition } } },
          },
        },
      },
    }
  }

  return {
    ...config,
    collections: config.collections?.map(withCondition),
    globals: config.globals?.map(withCondition),
  }
}
