import { createApp, nextTick } from 'vue'
import { toCanvas } from 'html-to-image'
import Coast from './Coast.vue'
import LogbookPlate from './LogbookPlate.vue'

// Mount the actual game artwork at a fixed print viewport. No screenshot of
// user state, network service, or permanent image is required.
export async function printCoast(
  progress: number,
  ending: boolean,
  act: string,
  width: number,
  height: number,
  extras?: { ghost?: boolean; veteran?: boolean },
) {
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  Object.assign(host.style, {
    position: 'fixed',
    left: '-2000px',
    top: '0',
    width: width + 'px',
    height: height + 'px',
    overflow: 'hidden',
    pointerEvents: 'none',
    zIndex: '-1',
  })
  document.body.append(host)
  const app = createApp(Coast, {
    progress,
    ending,
    act,
    intro: false,
    lit: false,
    printing: true,
    ...extras,
  })
  app.mount(host)
  try {
    await nextTick()
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    await nextTick()
    const element = host.querySelector<HTMLElement>('.coast')!
    await Promise.all(Array.from(element.querySelectorAll('img'), (img) => img.decode()))
    // SVG descendants are cloned as a single SVG subtree by the renderer;
    // preserve the authored computed SVG opacity and lettering inline as well.
    for (const node of element.querySelectorAll<SVGElement>('svg *')) {
      const style = getComputedStyle(node)
      if (style.opacity !== '1') node.style.opacity = style.opacity
      if (style.filter !== 'none') node.style.filter = style.filter
      if (node.tagName.toLowerCase() === 'text') {
        node.style.fontFamily = style.fontFamily
        node.style.fontSize = style.fontSize
        node.style.fontWeight = style.fontWeight
        node.style.letterSpacing = style.letterSpacing
      }
    }
    const image = await toCanvas(element, {
      width,
      height,
      pixelRatio: 1,
      skipFonts: true,
      style: {
        position: 'relative',
        inset: 'auto',
        width: width + 'px',
        height: height + 'px',
        zIndex: '0',
      },
    })
    // Safari and some privacy extensions reject foreignObject rasterization.
    // Reject an empty bitmap so the caller can use its vector fallback.
    const pixels = image.getContext('2d')!.getImageData(0, 0, width, height).data
    const colors = new Set<number>()
    for (let y = 10; y < height; y += 20)
      for (let x = 10; x < width; x += 20) {
        const i = (y * width + x) * 4
        if (pixels[i + 3] > 100)
          colors.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2])
      }
    if (colors.size < 30) throw Error('Empty harbour impression')
    return image
  } finally {
    app.unmount()
    host.remove()
  }
}

// Print exactly the same typographic plate used in the Logbook. Let the browser
// shape complete Unicode strings, including combining marks and emoji.
export async function printLogbookPlate(
  plate: [string, string, string],
  port: string,
  index: number,
) {
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  Object.assign(host.style, {
    position: 'fixed',
    left: '-2000px',
    top: '0',
    width: '470px',
    height: '86px',
    pointerEvents: 'none',
    zIndex: '-1',
  })
  document.body.append(host)
  const app = createApp(LogbookPlate, { plate, port, index, printing: true })
  app.mount(host)
  try {
    await nextTick()
    const element = host.querySelector<HTMLElement>('.plate')!
    await Promise.all(
      Array.from(element.querySelectorAll('img'), (img) => img.decode().catch(() => {})),
    )
    const image = await toCanvas(element, {
      width: 470,
      height: 86,
      pixelRatio: 2,
      skipFonts: true,
    })
    const pixels = image.getContext('2d')!.getImageData(0, 0, image.width, image.height).data
    if (!pixels.some((value, index) => index % 4 === 3 && value > 128))
      throw Error('Empty logbook plate')
    return image
  } finally {
    app.unmount()
    host.remove()
  }
}
