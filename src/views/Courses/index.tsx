import React from 'react'
import { redirect } from 'next/navigation'
import { DefaultTemplate } from '@payloadcms/next/templates'
import { SetStepNav } from '@payloadcms/ui'
import { formatAdminURL } from 'payload/shared'
import {
  danceName,
  fetchDances,
  loadCourseRows,
  loadEditableOrganizations,
} from '@/lib/courses/server'
import { CoursesEditor } from './CoursesEditor'

type Props = Record<string, any>

export default async function CoursesView(props: Props) {
  const { i18n, initPageResult, locale, params, searchParams, viewActions } = props

  // Custom admin views rendered by Payload receive `req`/`payload` inside
  // `initPageResult` rather than as top-level props.
  const req = props.req ?? initPageResult?.req
  const payload = props.payload ?? req?.payload
  const currentUser = props.user ?? initPageResult?.user ?? req?.user
  if (!currentUser || !req) {
    const adminRoute = payload?.config?.routes?.admin ?? '/admin'
    redirect(
      formatAdminURL({
        adminRoute,
        path: '/login',
        serverURL: payload?.config?.serverURL,
      }),
    )
  }

  const adminLanguage = i18n?.language === 'en' ? 'en' : 'de'
  const [dances, organizations] = await Promise.all([
    fetchDances(req, currentUser),
    loadEditableOrganizations(req, currentUser),
  ])
  const requested = [searchParams?.organization].flat()[0]
  const organization =
    organizations.find(({ id }) => String(id) === String(requested)) ?? organizations[0] ?? null
  const rows = organization ? await loadCourseRows(req, currentUser, organization) : []

  const danceOptions = dances.map((dance) => ({
    label: danceName(dance, adminLanguage),
    value: String(dance.id),
  }))
  const visibleEntities = initPageResult?.visibleEntities ?? props.visibleEntities ?? {
    collections: [],
    globals: [],
  }

  return (
    <DefaultTemplate
      i18n={i18n}
      locale={locale}
      params={params}
      payload={payload}
      permissions={props.permissions ?? initPageResult?.permissions}
      req={req}
      searchParams={searchParams}
      user={currentUser}
      viewActions={viewActions}
      visibleEntities={visibleEntities}
    >
      {/* Without this the header breadcrumb keeps showing the previous page. */}
      <SetStepNav nav={[{ label: { de: 'Kurse', en: 'Courses' } }]} />
      <div className="courses-page">
        {organization ? (
          <CoursesEditor
            key={String(organization.id)}
            organizationId={String(organization.id)}
            organizations={organizations.map(({ id, name }) => ({ id: String(id), name }))}
            danceOptions={danceOptions}
            defaultLocation={organization.defaultLocation}
            initialRows={rows}
          />
        ) : (
          <div className="courses-page__empty">
            <h1>{adminLanguage === 'en' ? 'Courses' : 'Kurse'}</h1>
            <p>
              {adminLanguage === 'en'
                ? 'Your user account is not linked to an organization yet. Please contact an administrator.'
                : 'Dein Benutzerkonto ist noch keiner Organisation zugeordnet. Bitte wende dich an die Redaktion.'}
            </p>
          </div>
        )}
      </div>
    </DefaultTemplate>
  )
}
