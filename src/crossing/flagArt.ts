export function regionalCode(text: string) {
  return [...text].map((s) => String.fromCharCode(s.codePointAt(0)! - 0x1f1e6 + 65)).join('')
}
// Use complete local flag artwork: Windows may render regional indicators as letters.
const flagImages = import.meta.glob<string>('/node_modules/flag-icons/flags/4x3/??.svg', {
  eager: true,
  query: '?url',
  import: 'default',
})
export function flagImage(text: string) {
  const country = regionalCode(text).toLowerCase()
  if (country.length !== 2 || country === 'xx') return undefined
  return flagImages['/node_modules/flag-icons/flags/4x3/' + country + '.svg']
}
export function isFlag(text: string) {
  return /^\p{Regional_Indicator}{1,2}$/u.test(text)
}
