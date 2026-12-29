export function unpairedSurrogate(text: string): number | undefined {
  let index = 0
  for (const scalar of text) {
    const unit = scalar.charCodeAt(0)
    if (scalar.length === 1 && unit >= 0xd800 && unit <= 0xdfff) return index
    index += scalar.length
  }
}
