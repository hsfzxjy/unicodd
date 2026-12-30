import { describe, expect, it, vi } from 'vitest'
import { stages, chapters } from '../src/crossing/stages'
import {
  collectCard,
  minimums,
  loadPostcards,
  postcardOptimal,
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
        moves: minimums['The Bottleneck'],
        date: '2026-12-30',
      }),
    ).toBe(true)
    expect(cards).toEqual([
      {
        kind: 'challenge',
        id: 'The Bottleneck',
        moves: minimums['The Bottleneck'],
        optimal: minimums['The Bottleneck'],
        date: '2026-12-30',
      },
    ])
  })
  it('keeps a previously awarded challenge postcard with its historical optimum', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => JSON.stringify([{ kind: 'challenge', id: 'Double Lock', moves: 21 }]),
    })
    try {
      const cards = loadPostcards()
      expect(cards).toHaveLength(1)
      expect(postcardOptimal(cards[0])).toBe(21)
      expect(collectCard(cards, { kind: 'challenge', id: 'Double Lock', moves: 21 })).toBe(false)
      expect(
        collectCard(cards, {
          kind: 'challenge',
          id: 'Double Lock',
          moves: minimums['Double Lock'],
        }),
      ).toBe(true)
      expect(postcardOptimal(cards[0])).toBe(minimums['Double Lock'])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('retains all historical Lights Expert card scores after the topology redesign', () => {
    vi.stubGlobal('localStorage', {
      getItem: () =>
        JSON.stringify([
          { kind: 'challenge', id: 'Borrowed Lamp', moves: 12 },
          { kind: 'challenge', id: 'Narrow Passage', moves: 13 },
          { kind: 'challenge', id: 'Double Lock', moves: 28, optimal: 28 },
        ]),
    })
    try {
      const cards = loadPostcards()
      expect(cards.map(postcardOptimal)).toEqual([12, 13, 28])
      expect(collectCard(cards, { kind: 'challenge', id: 'Double Lock', moves: 28 })).toBe(false)
      expect(
        collectCard(cards, {
          kind: 'challenge',
          id: 'Double Lock',
          moves: minimums['Double Lock'],
        }),
      ).toBe(true)
      expect(postcardOptimal(cards[2])).toBe(minimums['Double Lock'])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('retains old Radio Expert cards, but replaces them when the new board is solved', () => {
    const old = [
      ['Measured Echo', 11],
      ['Thin Channel', 12],
      ['Choked Signal', 14],
    ] as const
    vi.stubGlobal('localStorage', {
      getItem: () => JSON.stringify(old.map(([id, moves]) => ({ kind: 'challenge', id, moves }))),
    })
    try {
      const cards = loadPostcards()
      expect(cards.map(postcardOptimal)).toEqual([11, 12, 14])
      for (const [i, [id]] of old.entries()) {
        expect(
          collectCard(cards, { kind: 'challenge', id, moves: minimums[id], unread: true }),
        ).toBe(true)
        expect(postcardOptimal(cards[i])).toBe(minimums[id])
        expect(cards[i].unread).toBe(true)
      }
    } finally {
      vi.unstubAllGlobals()
    }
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
