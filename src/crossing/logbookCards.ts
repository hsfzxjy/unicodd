// A card belongs to a named stop, rather than its ordinal position in a chapter.
// The primary observation lives with the stage and is also shown upon solving.
export type LogbookCard = { chapter: string; plate: [string, string, string]; note: string }

export const logbookCards: Record<string, LogbookCard> = {
  'First light': {
    chapter: 'Lights',
    plate: ['E + ◌́', '→', 'É'],
    note: 'The acute is U+0301. The dotted circle shows where a letter would sit.',
  },
  Crosswind: {
    chapter: 'Lights',
    plate: ['Á  È', 'swap', 'À  É'],
    note: 'The grave accent is U+0300; the acute is U+0301. They are neighbouring code points, not alternate renderings of one mark.',
  },
  Twins: {
    chapter: 'Lights',
    plate: ['É', '⇄', 'E + ◌́'],
    note: 'U+00C9 and the pair U+0045 U+0301 are canonically equivalent.',
  },
  'Rough water': {
    chapter: 'Lights',
    plate: ['A + ◌̂', '→', 'Â'],
    note: 'The circumflex is U+0302; Â is U+00C2 and Ô is U+00D4. In this crossing, A temporarily carries the mark to O.',
  },
  'Low hum': {
    chapter: 'Lights',
    plate: ['A + ◌̂ + ◌̣', 'NFC', 'Ậ'],
    note: 'The dot below has canonical combining class 220; the circumflex has class 230. Canonical ordering puts the dot first.',
  },
  Customs: {
    chapter: 'Lights',
    plate: ['Ậ', 'split / move', 'Ọ  Ê'],
    note: 'U+0323 is the dot below and U+0302 is the circumflex. The marks keep their identities when attached to different letters.',
  },
  'Return passage': {
    chapter: 'Lights',
    plate: ['Ọ', '→', 'Ạ'],
    note: "The dot below is U+0323. Ọ is U+1ECC and Ạ is U+1EA0. The swell's carrier requirement is a puzzle rule, not a Unicode encoding restriction.",
  },
  Undertow: {
    chapter: 'Lights',
    plate: ['Ậ', '→', 'A  ◌̣  ◌̂'],
    note: 'NFD makes a canonical decomposition and orders the combining marks. NFC then composes where possible; not every combination becomes one code point.',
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
    note: '灯 is U+706F and encodes as E7 81 AF in UTF-8. A uses one byte, 41, so together they fill the four-byte gate.',
  },
  'Long wave': {
    chapter: 'Radio',
    plate: ['Å ··', 'UTF-8 / 16', 'Å ·'],
    note: 'Å is U+00C5. Its decomposed spelling A + U+030A uses three UTF-8 bytes instead of two. The fish alone fills a four-byte UTF-8 gate.',
  },
  'Wrong shore': {
    chapter: 'Radio',
    plate: ['灯 ·', 'UTF-32', '🐟 ·'],
    note: 'UTF-8 represents 🐟 with four bytes and 灯 with three. A four-byte gate cannot take both together.',
  },
  'Double image': {
    chapter: 'Radio',
    plate: ['É ·', 'UTF-16', 'E ◌́ ··'],
    note: 'In UTF-8 the two spellings use two and three bytes, respectively. The receiver applies normalization after measuring the incoming packet.',
  },
  'Open channel': {
    chapter: 'Radio',
    plate: ['E + ◌́', '⇄', 'É'],
    note: 'The gate measures the incoming packet first, then normalizes the entire receiving queue. A scalar-based gate can send the decomposed accent separately.',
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
    note: '🇨 and 🇦 are U+1F1E8 and U+1F1E6. Their pair forms one grapheme cluster; not every pair denotes a country.',
  },
  'From the bow': {
    chapter: 'Bunting',
    plate: ['🇨🇦 🇺🇸 🇲', 'cut C', '🇦🇺 🇸🇲'],
    note: 'The deck starts CA, US, M; the bow misses C and sees AU, SM. Both views read the same rope, without deleting any pieces.',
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
    note: 'The angle signs form a bidirectional mirror pair. The source remains U+003C; only its displayed glyph can change.',
  },
  'Seat twelve': {
    chapter: 'Signs',
    plate: ['<דנה12', 'RTL', 'הנד>12'],
    note: 'The Hebrew letters and the angle sign change visual order, but the number remains 12, not 21.',
  },
  'The ticket': {
    chapter: 'Signs',
    plate: ['דנה12', 'RTL', '12הנד'],
    note: 'Bidirectional reordering moves the number as a left-to-right run inside a right-to-left panel. It does not change the stored text.',
  },
  'Two names': {
    chapter: 'Signs',
    plate: ['>לב', 'RTL', 'בל<'],
    note: 'Each marked panel resolves its own base direction from its first strong letter. The stored characters stay in their original order.',
  },
  'Red cup': {
    chapter: 'Signs',
    plate: ['RED ↵ CUP', '→', 'RED⛓CUP'],
    note: 'U+00A0 (NO-BREAK SPACE) replaces the ordinary space U+0020. The chain is a visible marker in the puzzle, not part of the text.',
  },
  'By the rail': {
    chapter: 'Signs',
    plate: ['A ↵ SEAT FOR', 'width', 'A SEAT FOR'],
    note: 'The protected gap between SEAT and FOR keeps them together. The narrow and wide signs can wrap the same string at different ordinary spaces.',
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
    note: 'The ring is a secondary difference in the English collation used here. Swedish treats Å as a separate letter at primary strength.',
  },
  'Dead heat': {
    chapter: 'Fleet',
    plate: ['A = Å = Ä', 'EN / SV', 'A < Å < Ä'],
    note: 'With the base-sensitivity English collator, A, Å and Ä compare equal. The game inserts a newly arriving boat after any existing ties.',
  },
  'West pier': {
    chapter: 'Fleet',
    plate: ['Z < Å < Ä < Ö', 'SV / DE', 'A = Ä'],
    note: 'German base-sensitivity collation also treats O and Ö as equal. In Swedish, Å, Ä and Ö are distinct letters after Z.',
  },
  'Twins on deck': {
    chapter: 'Fleet',
    plate: ['I = ı', 'TR', 'İ = i'],
    note: 'The Turkish alphabet orders the dotless I/ı pair before the dotted İ/i pair. The English pier uses a different collation.',
  },
  'Hull numbers': {
    chapter: 'Fleet',
    plate: ['10 < 2', 'text / numeric', '2 < 10'],
    note: 'A number pier compares each run of decimal digits by value. A leading zero changes the spelling, not the value; arrival order resolves equal keys.',
  },
  'Double booking': {
    chapter: 'Fleet',
    plate: ['Å2 = A02', 'EN numeric', 'A02 < Ä10'],
    note: 'Å, A and Ä compare equal at the English primary strength; digit runs 2 and 02 have equal numeric value, while 2 precedes 10.',
  },
  'A new number': {
    chapter: 'Fleet',
    plate: ['⑩', '→', '10'],
    note: 'U+2469 is a single circled number, not a decimal digit. In numeric collation, 10 and 010 tie.',
  },
  'Home lights': {
    chapter: 'Fleet',
    plate: ['A02 = Å2', 'EN / SV', 'A02 < Å2'],
    note: "The game's Swedish primary collation distinguishes the ring before comparing the numeric suffix. English ignores that difference at primary strength.",
  },
  'Two flags': {
    chapter: 'Narrows',
    plate: ['🇦🇺 🇸', '→', '🇺🇸'],
    note: 'The remaining U and S regional indicators form 🇺🇸, one grapheme cluster. A one-grapheme gate can take both scalar values at once.',
  },
  'Spare hands': {
    chapter: 'Narrows',
    plate: ['👨 ⛓ 🔧', '→', '👨‍🔧'],
    note: 'U+200D belongs to the preceding grapheme. When placed between a person and wrench, it joins those into one grapheme cluster.',
  },
  'The reef bell': {
    chapter: 'Narrows',
    plate: ['E + ◌́', '→', 'É'],
    note: 'E + U+0301 is one grapheme cluster but uses two scalar values and three UTF-8 bytes. É uses one scalar value and two UTF-8 bytes.',
  },
  'Paper launch': {
    chapter: 'Registry',
    plate: ['⑩', '→', '10'],
    note: 'U+2469 becomes U+0031 U+0030 under NFKC. The ordinary text pier and numeric pier place 10 differently.',
  },
  'The little dot': {
    chapter: 'Registry',
    plate: ['I', '→', 'i'],
    note: "English lowercasing of I gives U+0069; Turkish lowercasing of I gives U+0131. The game's Turkish collation places ı before i.",
  },
  'Two ledgers': {
    chapter: 'Registry',
    plate: ['⑩ I', '→', '10 i'],
    note: 'At the number pier, 10 and 010 compare equal, so the one that arrives first stays ahead. The Turkish pier distinguishes dotless ı from dotted i.',
  },
}
