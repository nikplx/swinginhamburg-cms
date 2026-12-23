import React from 'react'
import { redirect } from 'next/navigation'
import { DefaultTemplate } from '@payloadcms/next/templates'
import { formatAdminURL } from 'payload/shared'
import {
  danceName,
  fetchDances,
  loadAccessibleOrganizations,
  loadCourseRows,
} from '@/lib/courses/server'
import { CoursesEditor } from './CoursesEditor'

type Props = Record<string, any>

const first = (value: unknown): string =>
  Array.isArray(value) ? String(value[0] ?? '') : value == null ? '' : String(value)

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
  const [dances, { canChooseOrganization, organizations }] = await Promise.all([
    fetchDances(req, currentUser),
    loadAccessibleOrganizations(req, currentUser),
  ])

  const requestedOrganization = first(searchParams?.organization)
  const selectedOrganization =
    organizations.find((organization) => String(organization.id) === requestedOrganization) ??
    organizations[0] ??
    null

  const rows = selectedOrganization
    ? await loadCourseRows(req, currentUser, selectedOrganization)
    : []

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
      <div className="courses-page">
        {selectedOrganization ? (
          <CoursesEditor
            key={String(selectedOrganization.id)}
            organizationId={String(selectedOrganization.id)}
            organizations={organizations.map((organization) => ({
              id: String(organization.id),
              name: organization.name,
            }))}
            showOrganizationSelector={
              canChooseOrganization || organizations.length > 1
            }
            danceOptions={danceOptions}
            defaultLocation={selectedOrganization.defaultLocation}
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
