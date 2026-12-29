<script setup lang="ts">
import { computed } from 'vue'
import { ArrowRight, Check, Flag, Lock, X } from '@lucide/vue'
import { packet, clusters } from './cable'
import { panels, wrap } from './mirror'
import { dieNames, stamp } from './print'
import { fleetStamps } from './fleet'
import { flagImage, isFlag, regionalCode } from './flagArt'
import { boardKind, type Stage } from './rules'

const props = defineProps<{ stage: Stage }>()
type Piece = string | { text: string; kind: 'selected' | 'gold' | 'empty' | 'locked' | 'ghost' }
type Row = {
  title: string
  before: Piece[]
  after: Piece[]
  note?: string
  action?: string
  blocked?: boolean
  stacked?: boolean
}
const selected = (text: string): Piece => ({ text, kind: 'selected' })
const gold = (text: string): Piece => ({ text, kind: 'gold' })
const empty = (): Piece => ({ text: '', kind: 'empty' })
const locked = (text: string): Piece => ({ text, kind: 'locked' })
const ghost = (text: string): Piece => ({ text, kind: 'ghost' })
const textOf = (piece: Piece) => (typeof piece === 'string' ? piece : piece.text)
const kindOf = (piece: Piece) => (typeof piece === 'string' ? '' : piece.kind)
const kind = computed(() => boardKind(props.stage))
const rows = computed<Row[]>(() => {
  const stage = props.stage
  if (stage.cable) {
    const gate = stage.cable.lines[0]
    const { tiles, prefix, rest } = packet('AéBCD', gate)
    const groups = (text: string) => (gate.encoding === 'Grapheme' ? clusters(text) : [...text])
    const used = tiles.filter((tile) => tile.fits).reduce((n, tile) => n + tile.units, 0)
    const unitBytes = gate.encoding === 'UTF-16' ? 2 : gate.encoding === 'UTF-32' ? 4 : 1
    const unit = gate.encoding === 'Grapheme' ? 'group' : 'B'
    const joined = 'X' + prefix
    const received = gate.form ? joined.normalize(gate.form) : joined
    return [
      {
        title: 'Send from the front',
        before: [selected('A'), 'B', 'C'],
        after: ['B', 'C'],
        note: 'Select a queue, then a different receiver.',
      },
      {
        title: 'Only whole pieces fit',
        before: tiles.map((tile) => (tile.fits ? selected(tile.glyph) : tile.glyph)),
        after: groups(rest).length ? groups(rest) : [empty()],
        action: gate.encoding + ' ' + used * unitBytes + '/' + gate.width * unitBytes + ' ' + unit,
        note: 'The receiver takes as many whole pieces as fit.',
      },
      {
        title: 'Join at the back',
        before: ['X', ...groups(prefix).map(ghost)],
        after: groups(received),
        note: 'Dashed tiles show the receiver after the send (max 6 pieces).',
      },
      ...(stage.cable.lines.some((g) => g.form)
        ? [
            {
              title: 'Press / Split at arrival',
              before: ['E', '◌́'],
              after: ['É'],
              action: 'Press',
              note: 'Split is the reverse: separate the letter and mark.',
            },
          ]
        : []),
      { title: 'Match every gold queue', before: ['A', 'B'], after: [gold('A'), gold('B')] },
    ]
  }
  if (stage.bunting) {
    const spec = stage.bunting
    const sampleFlags = spec.flagsOnly ? ['🇺🇸', '🇨🇦', '🇩🇪'] : ['👩', '🔧', '🍳']
    const result: Row[] = [
      {
        title: spec.flagsOnly ? 'Move a whole flag into a gap' : 'Lift a flag or a loose piece',
        before: [selected(sampleFlags[0]), sampleFlags[1], sampleFlags[2]],
        after: [sampleFlags[1], sampleFlags[2], sampleFlags[0]],
        note: 'Reordering changes the groups on the rope.',
      },
    ]
    if (spec.flagsOnly)
      result.push({
        title: 'Flags pair up from the left',
        before: ['🇺', '🇸', '🇨', '🇦'],
        after: ['🇺🇸', '🇨🇦'],
      })
    else
      result.push({
        title: 'A joiner links pictures',
        before: ['👩', 'ZWJ', '🔧'],
        after: ['👩‍🔧'],
      })
    if (spec.views.some((view) => view.cut && !view.unit))
      result.push({
        title: 'Deck and Bow share one rope',
        before: ['🇺🇸', '🇨🇦'],
        after: ['🇸🇨', '🇦'],
        action: 'Bow: skip 1',
        note: 'Moving a flag on either line changes both views.',
      })
    if (spec.views.some((view) => view.unit === 'utf16'))
      result.push({
        title: 'Camera counts stitches',
        before: ['A ▪', '👩 ▪▪'],
        after: ['👩'],
        action: 'Skip 1',
        note: 'A double stitch takes two units. Never cut between its stitches.',
      })
    if (spec.fixed?.length)
      result.push({
        title: 'Tied pieces stay put',
        before: ['A', locked('B'), 'C'],
        after: ['C', locked('B'), 'A'],
        blocked: true,
        note: 'Do not move a piece across a knot.',
      })
    result.push({
      title: 'Match every gold flag and count',
      before: sampleFlags.slice(0, 2),
      after: [
        gold(sampleFlags[0]),
        gold(spec.views.some((view) => view.flags.includes(null)) ? 'Any' : sampleFlags[1]),
      ],
      note: spec.views.some((view) => view.flags.includes(null))
        ? 'Any stands for exactly one flag.'
        : undefined,
    })
    return result
  }
  if (stage.mirror?.kind === 'direction') {
    const source = 'A<אב'
    const visual = (dividers: string[]) =>
      panels(source, dividers).flatMap((panel) =>
        panel.glyphs.map((item) =>
          item.index === panel.first ? selected(item.glyph) : item.glyph,
        ),
      )
    return [
      {
        title: 'Tap a hinge to split or join',
        before: visual([]),
        after: visual(['1']),
        note: 'The letters stay on the rail.',
        action: 'Hinge',
      },
      {
        title: 'First strong letter sets the direction',
        before: [selected('A'), 'B'],
        after: ['ב', selected('א')],
        action: 'LTR / RTL',
        note: 'Latin →, Hebrew ←. No strong letter: →.',
      },
      {
        title: 'Digits stay together; angles can mirror',
        before: ['1', '2', '<'],
        after: ['1', '2', '>'],
        action: 'RTL run',
      },
      {
        title: 'Match the gold sign',
        before: visual(['1']),
        after: visual(['1']).map((p) => gold(textOf(p))),
      },
    ]
  }
  if (stage.mirror?.kind === 'wrap') {
    return [
      {
        title: 'Tap a gap to join words',
        before: ['RED', 'CUP'],
        after: [selected('RED CUP')],
        note: 'Tap the join again to release it.',
      },
      {
        title: 'Fill each line until the next group is too wide',
        before: wrap('ONE RED CUP', 7),
        after: wrap('ONE RED CUP', 7),
        action: 'Join',
        stacked: true,
        note: 'Joined words wrap together.',
      },
      {
        title: 'Match both gold signs',
        before: ['ONE', 'RED CUP'],
        after: [gold('ONE'), gold('RED CUP')],
        stacked: true,
      },
    ]
  }
  if (stage.print) {
    const dies = stage.print.dies
    const example = {
      press: 'Ａ',
      upper: 'a',
      lower: 'A',
      turkish: 'I',
      skeleton: 'а',
      caseFold: 'ß',
    }
    const die = dies[0].kind
    const sample = example[die]
    return [
      {
        title: 'Select one to three tiles',
        before: ['A', 'B', 'C', 'D'],
        after: [selected('A'), selected('B'), selected('C'), 'D'],
        note: 'Tap a tile or both ends of the span.',
      },
      {
        title: 'Preview, then tap a stamp',
        before: [selected(sample)],
        after: [...stamp(die, sample)],
        action: dieNames[die],
      },
      { title: 'Each brass stud is one use', before: ['● ●'], after: ['● ○'], action: 'Stamp' },
      {
        title: 'Match the gold ticket',
        before: ['A', 'B'],
        after: [gold('A'), gold('B')],
        note: 'Spare uses are fine.',
      },
    ]
  }
  if (stage.fleet) {
    const result: Row[] = [
      {
        title: 'Only the leftmost boat can leave',
        before: [selected('B'), 'C'],
        after: ['C'],
        note: 'Choose another pier with room.',
      },
      {
        title: 'Arrivals take their sorted place',
        before: ['A', 'C', ghost('B')],
        after: ['A', 'B', 'C'],
        note: 'Equal names join behind ties.',
      },
      {
        title: 'Overflow keeps arrival order',
        before: ['C', 'A', ghost('B')],
        after: ['C', 'A', 'B'],
      },
    ]
    if (stage.fleet.piers.some((p) => p.numeric))
      result.push({
        title: 'Number piers compare digit runs as numbers',
        before: ['10', '2'],
        after: ['2', '10'],
      })
    if (fleetStamps(stage.fleet).length) {
      const die = fleetStamps(stage.fleet)[0]
      const sample = {
        press: 'Ａ',
        upper: 'a',
        lower: 'A',
        turkish: 'I',
        skeleton: 'а',
        caseFold: 'ß',
      }[die]
      result.push({
        title: 'Tap the stamp to preview, then tap Apply',
        before: [selected(sample)],
        after: [stamp(die, sample)],
        action: dieNames[die],
      })
    }
    result.push({
      title: 'Match gold flags in order',
      before: ['A', 'B'],
      after: [gold('A'), gold('B')],
      note: 'A dash means an empty pier.',
    })
    return result
  }
  const result: Row[] = [
    {
      title: 'Move along a connected route',
      before: [selected('A'), empty()],
      after: [empty(), 'A'],
      note: 'Drag, or tap the source then destination.',
    },
    {
      title: 'Only the last piece lifts.',
      before: ['Á', 'E'],
      after: ['A', 'É'],
      note: 'A mark can sit on a letter or in an empty dock.',
    },
    {
      title: 'A new letter needs an empty dock',
      before: [selected('A'), 'E'],
      after: ['A', 'E'],
      blocked: true,
    },
  ]
  if (stage.docks.length > 2)
    result.push({
      title: 'An occupied accent slot blocks another mark',
      before: ['Á', selected('◌̀')],
      after: ['Á', '◌̀'],
      blocked: true,
    })
  if (stage.docks.some((dock) => dock.kind === 'press'))
    result.push({
      title: 'Press joins the pieces',
      before: ['E', '◌́'],
      after: ['É'],
      action: 'Press',
    })
  if (stage.docks.some((dock) => dock.kind === 'split'))
    result.push({
      title: 'Split separates the pieces',
      before: ['É'],
      after: ['E', '◌́'],
      action: 'Split',
    })
  if (stage.routes.some((route) => route[2] === 'swell'))
    result.push({
      title: 'Loose marks cannot cross waves',
      before: [selected('◌́'), empty()],
      after: ['◌́', empty()],
      action: '≋',
      blocked: true,
    })
  if (stage.routes.some((route) => route[2] === 'oneway'))
    result.push({ title: 'Follow the arrow', before: ['A', empty()], after: [empty(), 'A'] })
  if (
    stage.docks.some(
      (dock) => (dock.start ?? '').includes('̣') || (dock.goal ?? '').normalize('NFD').includes('̣'),
    )
  )
    result.push({ title: 'One mark per top or bottom slot', before: ['Á', '◌̣'], after: ['Ạ́'] })
  result.push({
    title: 'Match gold flags; leave other docks empty',
    before: [empty(), 'É'],
    after: [empty(), gold('É')],
  })
  return result
})
</script>

<template>
  <div class="rule-guide" :class="kind">
    <section v-for="row in rows" :key="row.title" class="rule-sample">
      <h3>{{ row.title }}</h3>
      <div class="rule-example">
        <span class="rule-pieces" :class="{ stacked: row.stacked }">
          <span
            v-for="(piece, index) in row.before"
            :key="index"
            class="rule-piece"
            :class="kindOf(piece)"
          >
            <Lock v-if="kindOf(piece) === 'locked'" :size="11" aria-label="Tied" />
            <img
              v-if="isFlag(textOf(piece)) && flagImage(textOf(piece))"
              :src="flagImage(textOf(piece))"
              :alt="regionalCode(textOf(piece))"
            />
            <bdi v-else>{{
              isFlag(textOf(piece)) ? regionalCode(textOf(piece)) : textOf(piece) || '·'
            }}</bdi>
          </span>
        </span>
        <span class="rule-arrow" :class="{ blocked: row.blocked }">
          <small v-if="row.action">{{ row.action }}</small>
          <X v-if="row.blocked" :size="20" aria-label="Not allowed" />
          <ArrowRight v-else :size="20" aria-label="Becomes" />
        </span>
        <span class="rule-pieces" :class="{ stacked: row.stacked }">
          <span
            v-for="(piece, index) in row.after"
            :key="index"
            class="rule-piece"
            :class="kindOf(piece)"
          >
            <Flag v-if="kindOf(piece) === 'gold'" :size="11" aria-label="Goal" />
            <Lock v-if="kindOf(piece) === 'locked'" :size="11" aria-label="Tied" />
            <img
              v-if="isFlag(textOf(piece)) && flagImage(textOf(piece))"
              :src="flagImage(textOf(piece))"
              :alt="regionalCode(textOf(piece))"
            />
            <bdi v-else>{{
              isFlag(textOf(piece)) ? regionalCode(textOf(piece)) : textOf(piece) || '·'
            }}</bdi>
          </span>
          <Check
            v-if="row.after.some((piece) => kindOf(piece) === 'gold')"
            :size="16"
            class="rule-check"
            aria-label="Matched"
          />
        </span>
      </div>
      <p v-if="row.note">{{ row.note }}</p>
    </section>
  </div>
</template>

<style scoped>
.rule-guide {
  display: grid;
  gap: 0;
}
.rule-sample {
  border-top: 1px solid #355764;
  padding: 10px 0;
}
.rule-sample:first-child {
  border: 0;
}
.rule-sample:last-child {
  padding-bottom: 1px;
}
.rule-sample h3 {
  color: #ffdb9f;
  margin: 0 0 7px;
  font-size: 14px;
  line-height: 1.35;
  font-weight: 650;
}
.rule-sample p {
  margin: 7px 0 0;
  font-size: 12px;
  line-height: 1.35;
  color: #c2dadb;
}
.rule-example {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  min-width: 0;
}
.rule-pieces {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  flex-wrap: wrap;
  min-width: 0;
  text-align: center;
}
.rule-pieces.stacked {
  flex-direction: column;
  align-items: stretch;
}
.rule-piece {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 25px;
  min-height: 29px;
  padding: 3px 5px;
  border: 1px solid #6da9a7;
  border-radius: 5px;
  background: #d3ebe3;
  color: #143541;
  font:
    bold 16px/1.1 Georgia,
    serif;
}
.rule-piece img {
  width: 25px;
  height: auto;
}
.lights .rule-piece {
  border-radius: 50%;
  background: #ffedd0;
  border-color: #d5a467;
  min-width: 32px;
  min-height: 32px;
}
.bunting .rule-piece {
  border-radius: 2px 2px 8px 8px;
}
.fleet .rule-piece {
  border-bottom: 4px solid #a34a34;
  border-radius: 2px 8px 10px 7px;
}
.rule-piece.selected {
  outline: 2px solid #78e3cd;
  outline-offset: 1px;
}
.rule-piece.empty {
  border: 1px dashed #6a9aab;
  background: #123342;
  color: #88a9b8;
}
.rule-piece.ghost {
  border: 1px dashed #83dacc;
  background: transparent;
  color: #83dacc;
}
.rule-piece.gold {
  border-color: #dfa768;
  color: #17333c;
  background: #ffda92;
  border-radius: 4px;
}
.rule-arrow {
  color: #a6d2d4;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  gap: 2px;
}
.rule-arrow small {
  font: 600 10px/1.1 system-ui;
  max-width: 65px;
  text-align: center;
  color: #a6d2d4;
}
.rule-arrow.blocked {
  color: #f0aa8d;
}
.rule-check {
  color: #9ae7c7;
  flex: none;
}
@media (max-width: 400px) {
  .rule-example {
    gap: 6px;
  }
  .rule-piece {
    font-size: 14px;
    padding-inline: 4px;
    min-width: 22px;
    min-height: 27px;
  }
  .rule-piece img {
    width: 23px;
  }
}
</style>
