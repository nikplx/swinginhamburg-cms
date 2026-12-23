import { describe, expect, it } from 'vitest'
import { planCourseSave, rowsFromEvents } from '@/lib/courses/plan'

const TODAY = '2026-12-23'
const HOME = { street: 'Homestr', houseNumber: '1', city: 'Hamburg', address: 'Homestr 1, Hamburg', lat: 53.5, lng: 10 }
const danceNames = new Map([['1', 'Lindy Hop'], ['2', 'Balboa']])

const weekly = (weekdays: string[], extra = {}) => ({
  blockType: 'recurring', frequency: 'weekly', interval: 1, weekdays,
  startDate: '2026-12-01T00:00:00.000Z', endMode: 'never', ...extra,
})
const event = (id: number, schedule: object, extra = {}) => ({
  id, title: 'Lindy Hop', danceStyles: [1], description: { de: 'Deutsch', en: 'English' },
  location: { ...HOME }, schedule: [schedule], lastDate: null, ...extra,
})
const load = (events: any[]) => rowsFromEvents(events, HOME, TODAY)
const plan = (events: any[], incomingRows: unknown) =>
  planCourseSave({ danceNames, defaultLocation: HOME, events, incomingRows, organization: { id: 8, name: 'School' }, today: TODAY })
const row = (events: any[], weekday: string, changes = {}) => ({
  ...load(events).find((entry) => entry.weekday === weekday)!, ...changes,
})

describe('courses table', () => {
  it('writes nothing when nothing was edited', () => {
    const events = [
      event(1, weekly(['MO'], { startTime: '19:00' })),
      event(2, weekly(['MO'], { startTime: '20:30' })),
      event(3, weekly(['TU', 'TH'])),
      event(4, { blockType: 'course', weekday: 'WE', sessions: 6 }, { lastDate: '2027-02-01T00:00:00.000Z' }),
    ]
    expect(plan(events, load(events))).toEqual([])
  })

  it('does not touch weekdays that were not submitted', () => {
    expect(plan([event(1, weekly(['MO']))], [])).toEqual([])
  })

  it('updates only the edited field, keeping schedule and translations', () => {
    const events = [event(1, weekly(['MO'], { startTime: '19:00' }))]
    expect(plan(events, [row(events, 'MO', { danceStyleIds: ['2'] })])).toEqual([
      { kind: 'update', id: 1, data: { _status: 'published', danceStyles: [2], title: 'Balboa' } },
    ])
  })

  it('keeps a custom title when the dance styles change', () => {
    const events = [event(1, weekly(['MO']), { title: 'Beginners' })]
    const [operation] = plan(events, [row(events, 'MO', { danceStyleIds: ['2'] })]) as any[]
    expect(operation.data).not.toHaveProperty('title')
  })

  it('clears venue name and directions of the previous location', () => {
    const events = [event(1, weekly(['MO']), { location: { ...HOME, name: 'Old', directionsNote: 'Yard' } })]
    const location = { street: 'New', houseNumber: '2', city: 'Hamburg', lat: 53.6, lng: 10.1 }
    const [operation] = plan(events, [row(events, 'MO', { location })]) as any[]
    expect(operation.data.location).toMatchObject({ name: null, directionsNote: null, address: 'New 2, Hamburg' })
  })

  it.each([
    ['several classes on a day', [event(1, weekly(['MO'])), event(2, weekly(['MO']))]],
    ['a class on several weekdays', [event(1, weekly(['MO', 'TH']))]],
    ['a monthly class', [event(1, { blockType: 'recurring', frequency: 'monthly', monthlyMode: 'nthWeekday', weekday: 'MO' })]],
  ])('locks %s and refuses edits', (_, events) => {
    expect(row(events, 'MO').lockedClasses).toHaveLength(events.length)
    expect(() => plan(events, [row(events, 'MO', { danceStyleIds: ['2'] })])).toThrow(/several or special/i)
  })

  it('leaves finished classes alone and frees their weekday', () => {
    const events = [event(1, { blockType: 'course', weekday: 'WE', sessions: 6 }, { lastDate: '2026-02-11T00:00:00.000Z' })]
    expect(row(events, 'WE').danceStyleIds).toEqual([])
    expect(plan(events, [row(events, 'WE', { danceStyleIds: ['1'] })])).toMatchObject([
      { kind: 'create', data: { type: 'class', organizers: [8], schedule: [{ weekdays: ['WE'] }] } },
    ])
  })

  it('deletes a class only when its row was emptied', () => {
    const events = [event(1, weekly(['MO'])), event(2, weekly(['TU']))]
    const empty = { danceStyleIds: [], location: null, note: '' }
    expect(plan(events, [row(events, 'MO', empty)])).toEqual([{ kind: 'delete', id: 1 }])
  })

  it('stores the beginner tick on its own and ignores it when a row is emptied', () => {
    const events = [event(1, weekly(['MO']), { beginner: true })]
    expect(row(events, 'MO').beginner).toBe(true)
    expect(plan(events, [row(events, 'MO', { beginner: false })])).toEqual([
      { kind: 'update', id: 1, data: { _status: 'published', beginner: false } },
    ])
    expect(plan(events, [row(events, 'MO', { danceStyleIds: [], note: '' })])).toEqual([
      { kind: 'delete', id: 1 },
    ])
    expect(() => plan([], [row([], 'MO', { beginner: true })])).toThrow(/dance style/)
  })

  it('rejects an edited row without a dance style', () => {
    expect(() => plan([], [row([], 'MO', { note: 'Hi' })])).toThrow(/dance style/)
  })
})
