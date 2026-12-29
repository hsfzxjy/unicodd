# Development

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

Unicode normalization, folding and skeleton transforms use the pinned Rust/WASM engine. See [Unicode data](../crates/unicodd-core/data/README.md), [Unicode license](../public/UNICODE-LICENSE.txt), [Lucide license](../public/LUCIDE-LICENSE.txt), and [flag-icons license](../public/FLAG-ICONS-LICENSE.txt), and [QR encoder notices](../public/QRCODE-LICENSE.txt), and [html-to-image license](../public/HTML-TO-IMAGE-LICENSE.txt).

## GitHub Pages

The **Build and deploy Pages** workflow runs the locked Rust/WASM and TypeScript builds, native and JavaScript tests, and a browser smoke test of the compiled site under a Pages-style subpath. Pushes to `master` publish only `dist/`; pull requests build and test without publishing. Choose **Settings → Pages → Build and deployment → Source → GitHub Actions** in the repository before the first deployment. The same relative-asset build also works at a custom domain or the root of a static web server.

Locally, run `npm run build:wasm && npm run build && npm run test:pages` after installing Chromium.
