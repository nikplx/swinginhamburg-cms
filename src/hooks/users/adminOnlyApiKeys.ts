import { APIError, type CollectionBeforeChangeHook } from 'payload'

/** Only admins may have an API key. Users who lose the role lose their key. */
export const adminOnlyApiKeys: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  if ((data.role ?? originalDoc?.role) === 'admin') return data
  if (data.apiKey) {
    throw new APIError(
      'API-Schlüssel sind nur für Administrator:innen möglich. / Only admins can have an API key.',
      400,
      undefined,
      true,
    )
  }
  return { ...data, enableAPIKey: false, apiKey: null, apiKeyIndex: null }
}
