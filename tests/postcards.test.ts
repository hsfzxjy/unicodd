import { describe, expect, it } from 'vitest'
import { stages, chapters } from '../src/crossing/stages'
import {
  collectCard,
  minimums,
  specialCards,
  shareURL,
  sharedDestination,
  slug,
  type Postcard,
} from '../src/crossing/postcards'
import { hasLogbookCard } from '../src/crossing/logbookCards'

describe('postcards', () => {
  it('keeps a single best challenge score and rejects impossible counts', () => {
    const cards: Postcard[] = []
    expect(
      collectCard(cards, {
        kind: 'challenge',
        id: 'The Bottleneck',
        moves: 15,
        date: '2026-12-29',
      }),
    ).toBe(true)
    expect(collectCard(cards, { kind: 'challenge', id: 'The Bottleneck', moves: 20 })).toBe(false)
    expect(collectCard(cards, { kind: 'challenge', id: 'The Bottleneck', moves: 9 })).toBe(false)
    expect(
      collectCard(cards, {
        kind: 'challenge',
        id: 'The Bottleneck',
        moves: 10,
        date: '2026-12-30',
      }),
    ).toBe(true)
    expect(cards).toEqual([
      { kind: 'challenge', id: 'The Bottleneck', moves: 10, date: '2026-12-30' },
    ])
  })
  it('collects each rare postcard once; links never unlock a discovery', () => {
    const cards: Postcard[] = []
    expect(specialCards).toHaveLength(4)
    for (const { id } of specialCards) {
      const card = { kind: 'special' as const, id, unread: true as const }
      expect(collectCard(cards, card)).toBe(true)
      expect(collectCard(cards, card)).toBe(false)
      expect(sharedDestination(new URL(shareURL(card, 'https://game.example/')).hash)).toEqual({
        kind: 'collection',
      })
    }
    expect(cards).toHaveLength(4)
    expect(collectCard(cards, { kind: 'special', id: 'missing' })).toBe(false)
  })
  it('uses current host and path, never stale query, arbitrary routes or local file URLs', () => {
    const bases = [
      'https://one.example/game/',
      'https://two.example:8443/crossing.html?token=old#voyage',
    ]
    expect(new Set(stages.map((s) => slug(s.name))).size).toBe(stages.length)
    for (const base of bases) {
      for (const [index, s] of stages.entries()) {
        const destination = new URL(
          shareURL({ kind: 'challenge', id: s.name, moves: minimums[s.name] }, base),
        )
        expect(destination.host).toBe(new URL(base).host)
        expect(destination.pathname).toBe(new URL(base).pathname)
        expect(destination.search).toBe('')
        expect(sharedDestination(destination.hash)).toEqual({ kind: 'challenge', index })
        if (hasLogbookCard(s.name))
          expect(
            sharedDestination(new URL(shareURL({ kind: 'knowledge', id: s.name }, base)).hash),
          ).toEqual({ kind: 'knowledge', index })
      }
      for (const chapter of chapters) {
        const destination = new URL(shareURL({ kind: 'voyage', id: chapter.name }, base))
        expect(sharedDestination(destination.hash)).toEqual({
          kind: 'challenge',
          index: stages.indexOf(chapter.stops[0]),
        })
      }
    }
    expect(sharedDestination('#challenge=missing')).toBeUndefined()
    expect(sharedDestination('#card=the-bottleneck')).toBeUndefined()
    expect(shareURL({ kind: 'voyage', id: 'crossing' }, 'file:///local/game.html')).toBe('')
  })
})
