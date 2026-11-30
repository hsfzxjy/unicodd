import { commandDefinition, composerArguments, type CommandName } from '../lib/commands'
import type { OperationBinding } from '../lib/scenario'

const collationLocales = ['en-US', 'sv-SE']
const collationStrengths = ['primary', 'secondary', 'tertiary']
const casingProfiles = ['und', 'tr', 'az', 'lt', 'fold']
const hostProfiles = ['transitional', 'nontransitional']
const unicodeVersions = ['15.1', '18.0']
const extractionTargets = ['posix-cs', 'apfs-ci', 'win32-compat']
const comparisonProfiles = ['exact', 'nfc', 'nfd', 'visual']
const desks = ['east', 'west']

// These are closed evaluator options. Values with their own syntax, such as cursors,
// search profiles and explicit mappings, keep their text editors.
const choicesByCommand: Partial<Record<CommandName, Record<string, readonly string[]>>> = {
  collate: { locale: collationLocales, strength: collationStrengths },
  replay: {
    locale: collationLocales,
    strength: collationStrengths,
    'cursor-strategy': ['title', 'composite', 'inclusive'],
  },
  casing: { profile: casingProfiles },
  'route-trial': { branch: ['header', 'envelope'] },
  lookup: { shard: ['intake', 'desk'] },
  prepare: {
    'identity-key': ['registration', 'skeleton', 'name', 'fold'],
    originals: ['preserve', 'nfc'],
  },
  preview: {
    isolation: ['all', 'rtl', 'none'],
    notation: ['uplus', 'braced', 'raw'],
  },
  resolve: { profile: hostProfiles },
  dispatch: { profile: hostProfiles },
  identifier: { version: unicodeVersions },
  'index-view': { reader: ['legacy', 'modern'] },
  'test-name': { profile: comparisonProfiles, witness: ['A', 'B', 'C', 'all'] },
  'file-scope': { profile: comparisonProfiles },
  'trace-ref': { desk: desks, entry: ['fresh', 'saved'] },
  'move-claim': { desk: desks, location: ['shared', 'scoped'] },
  'refresh-link': { desk: desks },
  search: { scope: ['approved', 'title', 'body', 'all'] },
  mirror: {
    'label-storage': ['opaque', 'nfc', 'ascii', 'identifier', 'authorization'],
    'search-version': unicodeVersions,
  },
  source: { view: ['body', 'json', 'sample'] },
  'map-span': { 'offset-space': ['utf16', 'json', 'bytes'] },
  redact: {
    replacement: ['omit', 'marker'],
    exports: [
      'fresh',
      'preview',
      'cache',
      'source-json',
      'source-name',
      'source-digest',
      'source-log',
      'double-encode',
    ],
  },
  surfaces: { surface: ['body', 'json', 'index', 'metadata', 'names', 'manifest', 'log'] },
  'probe-path': {
    target: extractionTargets,
    transform: ['raw', 'nfc', 'lower', 'nfkc', 'ascii'],
  },
  extract: { target: ['all', ...extractionTargets] },
}

export function composerFields(name: CommandName, operations: readonly OperationBinding[]) {
  const choices = choicesByCommand[name]
  const argumentsInOrder = commandDefinition(name)!.arguments
  return composerArguments(name, operations).map((field, index) => ({
    ...field,
    choices: choices?.[argumentsInOrder[index].name],
  }))
}
