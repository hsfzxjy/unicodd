// Cards are awarded only at stops introducing a distinct concept. A stop without a card
// still has a normal proof and unlocks its successor.
// The primary observation lives with the stage and is also shown upon solving.
export type LogbookCard = { chapter: string; plate: [string, string, string]; note: string }

export const logbookCards: Record<string, LogbookCard> = {
  'First light': {
    chapter: 'Lights',
    plate: ['E + ◌́', '→', 'É'],
    note: 'Acute U+0301, grave U+0300 and circumflex U+0302 are distinct combining marks. The dotted circle shows where a base letter would sit.',
  },
  Twins: {
    chapter: 'Lights',
    plate: ['É', '⇄', 'E + ◌́'],
    note: 'U+00C9 and U+0045 U+0301 are canonically equivalent. NFD decomposes; NFC recomposes where a precomposed character exists. Not every combination has one.',
  },
  'Low hum': {
    chapter: 'Lights',
    plate: ['A + ◌̂ + ◌̣', 'NFC', 'Ậ'],
    note: 'Dot below (U+0323, class 220) sorts before circumflex (U+0302, class 230) in canonical order. NFD separates and orders the marks; NFC can compose the result.',
  },
  'Broken bearing': {
    chapter: 'Radio',
    plate: ['🐟 · ·', 'UTF-16', 'A ·'],
    note: '🐟 is U+1F41F. UTF-16 represents it with the surrogate pair D83D DC1F, while A is U+0041.',
  },
  'Cross talk': {
    chapter: 'Radio',
    plate: ['⚓ ·', 'UTF-32', '🐟 ·'],
    note: 'Each UTF-32 code unit is four bytes. In UTF-16, ⚓ (U+2693) takes one unit, but 🐟 takes two.',
  },
  'Weather report': {
    chapter: 'Radio',
    plate: ['灯 ···', 'UTF-8', 'A ·'],
    note: 'UTF-8 uses one to four bytes per scalar: A = 41, Å = C3 85, 灯 = E7 81 AF, 🐟 = F0 9F 90 9F. The gate counts bytes, never partial scalars.',
  },
  'Double image': {
    chapter: 'Radio',
    plate: ['É ·', 'UTF-16', 'E ◌́ ··'],
    note: 'É uses two UTF-8 bytes or one UTF-16 unit; E + acute uses three bytes or two units. The receiver measures the packet first, then applies NFC/NFD to the entire receiving queue.',
  },
  'One stitch': {
    chapter: 'Bunting',
    plate: ['🧑 ⛓ 🔧', '→', '🧑‍🔧'],
    note: 'The chain stands for U+200D (ZWJ). 🧑‍🔧 comprises three code points but is one extended grapheme cluster.',
  },
  'Galley duty': {
    chapter: 'Bunting',
    plate: ['👩🏽 ⛓ 🍳', '→', '👩🏽‍🍳'],
    note: 'U+1F3FD modifies the woman before the U+200D joiner and cooking emoji. 👩🏽‍🍳 is four code points grouped as one.',
  },
  'Loose ends': {
    chapter: 'Bunting',
    plate: ['🇨 + 🇦', '→', '🇨🇦'],
    note: 'Regional indicators 🇨 and 🇦 form 🇨🇦. Pairs group from the start of each contiguous run; starting one indicator later changes the following pairs. Not every pair denotes a country.',
  },
  'Invisible knot': {
    chapter: 'Bunting',
    plate: ['👩‍🍳', 'ZWSP', '👨‍🔧'],
    note: 'The space between the cook and mechanic is U+200B (ZWSP). Within each emoji, U+200D (ZWJ) joins the components.',
  },
  'Dress ship': {
    chapter: 'Bunting',
    plate: ['🧑 ·· ⛓ ·', 'cut 3', '🔧'],
    note: 'The person uses two UTF-16 units and the joiner one. Moving them to the start lets the camera begin at the wrench; the same rope is still visible from the deck.',
  },
  'The other way': {
    chapter: 'Signs',
    plate: ['<', 'RTL', '>'],
    note: 'The source U+003C may display as > in a right-to-left run. Each panel resolves its own direction from its first strong letter; without one it defaults to left-to-right. Stored text is unchanged.',
  },
  'Seat twelve': {
    chapter: 'Signs',
    plate: ['<דנה12', 'RTL', 'הנד>12'],
    note: 'Digits form a left-to-right run inside a right-to-left panel. The whole run may move, but the number stays 12, not 21; stored text is unchanged.',
  },
  'Red cup': {
    chapter: 'Signs',
    plate: ['RED ↵ CUP', '→', 'RED⛓CUP'],
    note: 'U+00A0 (NO-BREAK SPACE) replaces U+0020 and keeps adjacent words on the same line. The same string can wrap differently at different widths; the chain is only a puzzle marker.',
  },
  'Old brass': {
    chapter: 'Print',
    plate: ['NºⅣ', 'NFKC', 'NoIV'],
    note: 'º is U+00BA and Ⅳ is U+2163. Their compatibility mappings are o and IV; NFC alone does not make these changes.',
  },
  'Two for one': {
    chapter: 'Print',
    plate: ['ß', '→', 'SS'],
    note: 'U+00DF maps to two U+0053 in default uppercase. The gold ticket needs sS rather than the original ß.',
  },
  'End of a word': {
    chapter: 'Print',
    plate: ['ΟΣ', '→', 'ος'],
    note: 'Σ is U+03A3. After a cased letter and without a following cased letter, lowercasing can produce final ς (U+03C2); otherwise it produces σ (U+03C3). The selected span determines the context.',
  },
  'Dotted glass': {
    chapter: 'Print',
    plate: ['I  İ', 'TR', 'ı  i'],
    note: 'Default English lowercase of İ produces i followed by U+0307. Turkish lowercase gives plain i instead; I becomes dotless ı (U+0131).',
  },
  Lookalikes: {
    chapter: 'Print',
    plate: ['КА m', 'skeleton', 'KA rn'],
    note: "The game's Unicode security skeleton also removes U+200B as a default-ignorable character. A matching skeleton is not the same as canonical equivalence.",
  },
  'Three tickets': {
    chapter: 'Print',
    plate: ['ς', 'case fold', 'σ'],
    note: 'Case folding makes case-insensitive comparison possible; it is not the same operation as lowercasing. Here the final ς must change to σ.',
  },
  'Last in line': {
    chapter: 'Fleet',
    plate: ['A = Å', 'EN / SV', 'Z < Å'],
    note: 'At base sensitivity, English and German treat A, Å and Ä as tied. Swedish sorts Å, Ä and Ö after Z. Collation equality is not string equality; this game keeps ties in arrival order.',
  },
  'Twins on deck': {
    chapter: 'Fleet',
    plate: ['I = ı', 'TR', 'İ = i'],
    note: 'The Turkish alphabet orders the dotless I/ı pair before the dotted İ/i pair. The English pier uses a different collation.',
  },
  'Hull numbers': {
    chapter: 'Fleet',
    plate: ['10 < 2', 'text / numeric', '2 < 10'],
    note: 'Numeric collation compares digit runs by value: 2 < 10 and 02 ties with 2. If letters tie too, Å2 and A02 compare equal in this English pier; Swedish distinguishes A from Å.',
  },
  'A new number': {
    chapter: 'Fleet',
    plate: ['⑩', '→', '10'],
    note: 'U+2469 is a single circled number, not a decimal digit. NFKC changes it to the digits 1 and 0, making it comparable as a number; 10 and 010 tie.',
  },
  'Two flags': {
    chapter: 'Narrows',
    plate: ['🇦🇺 🇸', '→', '🇺🇸'],
    note: 'A grapheme gate sends one complete cluster while a scalar gate can split it. Thus 🇺🇸 travels together through a grapheme gate, but regional indicators can separate and regroup. E + acute is also one cluster despite two scalars.',
  },
  'The little dot': {
    chapter: 'Registry',
    plate: ['I', '→', 'i'],
    note: 'English lowercase maps I to i; Turkish maps I to ı. Turkish collation orders ı before i. Case mapping and collation are different operations; changing a name may change its sorted position.',
  },
}

export function hasLogbookCard(name: string) {
  return Object.hasOwn(logbookCards, name)
}
