import { describe, expect, it } from 'vitest'
import { clearForeignMetadata, prepareEvent } from '@/hooks/events/prepare'
import { publicLink, websiteOf } from '@/lib/website'

describe('event metadata', () => {
  it('empties metadata of other event types only', () => {
    const music = { musicStyle: null, liveMusic: false }
    expect(clearForeignMetadata('social')).toEqual({ category: null, danceStyles: [], beginner: false })
    expect(clearForeignMetadata('event')).toEqual({ ...music, danceStyles: [], beginner: false })
    expect(clearForeignMetadata('class')).toEqual({ ...music, category: null })
    expect(clearForeignMetadata(undefined)).toEqual({})
  })
})

describe('location prefill', () => {
  const defaults = { name: 'Studio', address: 'Homestr 1, Hamburg', lat: 53.5, lng: 10 }
  const req = { payload: { findByID: async () => ({ defaultLocation: defaults }) } }
  const prepare = (data: object, operation = 'create') =>
    prepareEvent({ data, operation, req } as any) as Promise<any>

  it('uses the default location of a single organizer', async () => {
    const empty = { name: null, address: '', lat: null, lng: null }
    expect((await prepare({ organizers: [8], location: empty })).location).toEqual(defaults)
  })

  it('leaves co-hosted, filled and existing events alone', async () => {
    const own = { name: 'Park' }
    expect((await prepare({ organizers: [8, 9] })).location).toBeUndefined()
    expect((await prepare({ organizers: [8], location: own })).location).toEqual(own)
    expect((await prepare({ organizers: [8] }, 'update')).location).toBeUndefined()
  })
})

describe('organization website', () => {
  it.each([
    [[{ url: 'https://a.example/x' }, { url: 'https://b.example' }], 'https://a.example/x'],
    [[{ url: ' www.a.example ' }], 'https://www.a.example/'],
    [[{ url: 'javascript:alert(1)' }], null],
    [[{ url: 'mailto:a@b.example' }], null],
    [[], null],
    [undefined, null],
  ])('%j -> %s', (links, expected) => expect(websiteOf(links)).toBe(expected))

  it('only accepts web and mail links', () => {
    expect(publicLink('mailto:a@b.example')).toBe('mailto:a@b.example')
    expect(publicLink('www.a.example')).toBe('https://www.a.example/')
    for (const bad of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'data:text/html,x', '', null]) {
      expect(publicLink(bad)).toBeNull()
    }
  })
})
