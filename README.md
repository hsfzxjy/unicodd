# unicodd

**UNICODD: The Night Crossing** is a browser-based Unicode puzzle game. Take the lighthouse watch for your sister's last trip aboard the ferry UNICODD. Repair lights, relay signals, rig flags, hang signs, print tickets and guide the fleet into harbour as you discover how text behaves through hands-on puzzles, without having to write code.

Open **Voyage** to visit any of six ports. New routes to **Narrows** and **Registry** appear as you work across ports. The 47 voyage puzzles reveal 27 illustrated discoveries in your **Logbook**. For a harder challenge, use **Expert** in the voyage map: completing a chapter opens its three optional expert puzzles (24 in total). Play with touch, mouse or keyboard.

Collect voyage postcards, expert challenge records and illustrated knowledge cards in **Postcards**. Export a high-resolution PNG or share a direct link. Each card prints a QR code for the site you are playing on; shared challenges are separate from your saved voyage.

Open the site in a modern browser with `Intl.Segmenter` and international collation support. Progress is saved locally. Music starts on interaction; music and sound effects have separate controls.

## Development

Install Node.js, npm and Rust through rustup. Install the matching WASM toolchain once:

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.130 --locked
npm ci
npm run build:wasm
npm run dev
```

Open the root URL or `/crossing.html`. Run `npm run build:wasm` after modifying the Rust core and `npm run build` to build the static site in `dist/`.

```sh
cargo test --locked
npm test
npm run typecheck
npx playwright install chromium
npm run test:browser
```

Unicode normalization, folding and skeleton transforms use the pinned Rust/WASM engine. See [Unicode data](crates/unicodd-core/data/README.md), [Unicode license](public/UNICODE-LICENSE.txt), [Lucide license](public/LUCIDE-LICENSE.txt), and [flag-icons license](public/FLAG-ICONS-LICENSE.txt), and [QR encoder notices](public/QRCODE-LICENSE.txt), and [html-to-image license](public/HTML-TO-IMAGE-LICENSE.txt).

## GitHub Pages

The **Build and deploy Pages** workflow runs the locked Rust/WASM and TypeScript builds, native and JavaScript tests, and a browser smoke test of the compiled site under a Pages-style subpath. Pushes to `master` publish only `dist/`; pull requests build and test without publishing. Choose **Settings → Pages → Build and deployment → Source → GitHub Actions** in the repository before the first deployment. The same relative-asset build also works at a custom domain or the root of a static web server.

Locally, run `npm run build:wasm && npm run build && npm run test:pages` after installing Chromium.
