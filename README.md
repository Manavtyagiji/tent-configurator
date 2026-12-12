# Product Configurator – Custom Canopy Tent

A React + TypeScript product configurator with a synchronized **2D artwork editor** and **3D preview**, live **API-driven pricing**, a **Shopify** cart integration (embedded theme or headless), a **production PDF**, and **iframe embedding**. The tent is the first product; the core engine knows nothing about tents.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (rules, pricing, Shopify mapping, UV picking)
npm run build      # static build in dist/ – deploy anywhere
```

- `/` – the configurator
- `/embed-demo.html` – a mock store page that embeds the configurator in an iframe and receives its add-to-cart requests

Runs with no configuration (pricing, storage and cart are mocked behind real interfaces). See `.env.example` to connect real services.

---

## What it does

| Requirement | Implementation |
|---|---|
| Customize sections independently | 4 roof panels, 4 valances, up to 3 side walls and 2 half walls – each has its own background, text and image layers |
| Text, images, colours, positioning | Text (7 fonts, weight, colour, outline, letter spacing), PNG/JPG/WebP/SVG uploads, drag / scale / rotate with snapping, layer order, duplicate, undo/redo, keyboard nudging |
| 2D ↔ 3D sync | Both views render from the same configuration object through the same compositor. Selecting a panel in either view selects it in the other (clicking the 3D model resolves the panel by its UV coordinate) and the camera flies to it |
| Structured data | `Configuration` JSON (selections + per-panel layers + assets); export/import, restore with `?config=<id>` |
| Dynamic pricing via API | `PricingService` interface → mock backend with a price book (variants, option add-ons, per-panel customization fees, extra-artwork fees, rush, quantity tiers). The UI never computes prices |
| Shopify | Price lines map to Shopify variants; config id, quote id/signature and PDF URL travel as line item properties. Three adapters: embedded theme (`/cart/add.js` via the host page), Storefront API (`cartCreate`), mock |
| PDF | Multi-page production summary: 3D renders from 5 angles, selections, price, flat artwork per panel with print sizes, fonts, colours and image DPI, prepress warnings, machine-readable JSON |
| Embeddable | `public/shopify/configurator-embed.js` + a Liquid section. postMessage protocol with origin checks, auto height, host → iframe commands |
| Responsive / optimized | Single-column layout under 1024px; models compressed 10 MB → ~0.55 MB each; on-demand rendering; lazy-loaded 3D/editor/PDF code |

---

## Architecture

```
src/
  core/                    product-agnostic engine
    types.ts               ProductDefinition, PanelMapping, Configuration, Layer
    configuration.ts       option rules, normalization, visibility, parsing/migration
    store.ts               zustand store: immutable edits, undo/redo, gesture coalescing
    render/
      compositor.ts        THE renderer: paints a panel design (used by 2D, 3D and PDF)
      atlas.ts             composes panels into the GLB's texture via panel→UV affine; inverse for picking
      imageCache.ts        shared decoded images + font loading notifications
  products/
    tent/definition.ts     options, rules, panels, fonts, models – pure data
    tent/panels.generated.json   produced from the GLBs by scripts/extract-panels.mjs
    tent/TentSceneExtras   generated side-wall meshes (product-specific 3D extension)
    index.ts               product registry
  viewer/                  React Three Fiber viewer, picking, camera rig, snapshot API
  editor/                  Konva 2D editor (handles only – artwork is painted by the compositor)
  ui/                      option controls, panel navigator, layer properties
  features/checkout/       live quote, add-to-cart orchestration, dialog
  services/                everything external, behind interfaces
    pricing/               PricingService (Http + Mock), mock backend + price book
    commerce/              Shopify cart mapping + CartAdapter implementations
    pdf/                   production PDF (jsPDF)
    embed/bridge.ts        iframe postMessage protocol
    persistence.ts         configuration repository, file storage, asset uploader
    index.tsx              composition root – picks implementations from env vars
public/
  models/                  optimized GLBs (meshopt + WebP)
  shopify/                 theme loader script + Liquid section
  embed-demo.html          host-page demo
scripts/extract-panels.mjs offline model analysis
```

### Key technical decisions

**1. One renderer, three outputs (how 2D/3D stay in sync).**
The editor does not draw artwork with Konva shapes. Every panel is painted by `compositor.paintPanel()` in its own upright "panel space" (unit square). The 2D editor shows that bitmap and puts invisible Konva hit boxes and a Transformer on top. The 3D atlas blits the same panel bitmaps into the model's texture, and the PDF uses it at print resolution. A second rendering path that drifts from the first can't exist, so 2D and 3D always match.

**2. Panel geometry is extracted from the models, not hand-tuned.**
`scripts/extract-panels.mjs` reads each GLB, finds the UV islands of the printable material, works out which side each one faces (front/right/back/left) and whether it is roof or valance, and least-squares fits an affine transform from upright panel space to UV space. It also outputs the outline (triangle/rectangle) and the texture-space aspect ratio, so artwork is never stretched. The atlas uses that transform. Picking uses its inverse: a ray hit gives a UV, which maps back to a panel and a position on it. For a new model, re-run `npm run extract-panels`.

**3. Positions are resolution- and size-independent.**
Layers store normalized coordinates (centre `x,y` in 0..1, font size as a fraction of panel height, image width as a fraction of panel width). Switching tent sizes swaps the model and its panel mappings while the design carries over. Print sizes in inches come from the product definition, which is how the PDF reports physical text height and image DPI.

**4. Immutable store → cheap updates.**
Each edit produces a new `Configuration`; untouched panels keep their object identity. The atlas re-paints only panels whose design object changed and redraws at most once per animation frame, outside React rendering. The R3F canvas uses `frameloop="demand"`. Drag gestures are transient (one undo step per gesture), and rapid slider/typing edits coalesce.

**5. The client sends *what*, the server decides *how much*.**
`useQuote` sends `{productId, selections, customization summary, quantity}`. Layer positions don't affect the price, so dragging doesn't trigger requests. Requests are debounced, and stale ones are aborted. The mock backend (`services/pricing/mock`) re-validates selections against the product rules, as a real server must, and returns priced lines. Each line carries the Shopify variant it maps to, plus a quote id, a signature and an expiry. Swapping in a real API means setting `VITE_PRICING_API_URL` to an endpoint with the same contract.

**6. Shopify integration.**
Shopify variants are limited (3 options / 100 variants by default), and customization costs are dynamic, so one variant per combination doesn't scale. The mapping (`services/commerce/shopifyCart.ts`) is:
- the base line (size × package) maps to a product variant
- each add-on/fee line maps to an add-on product variant with `quantity = units × product quantity`, so Shopify's cart total equals the quoted total
- `_configuration_id`, `_configuration_url`, `_production_pdf`, `_quote_id` and `_quote_signature` go in as line item properties (hidden from customers, visible on the order). The production team gets the PDF and the editable design from the order
- On Shopify Plus, a **Cart Transform function** can collapse the bundle into one line, priced from the signed quote. The signature is already in the payload for this
- Quantity tiers map to a Shopify automatic discount

Adapters: `EmbeddedThemeCartAdapter` (inside a theme iframe, the host page calls `/cart/add.js` with the shopper's session), `StorefrontCartAdapter` (headless `cartCreate` → redirect to `checkoutUrl`), and `MockCartAdapter` (shows the exact payload).

**7. Embedding.**
`configurator-embed.js` mounts the iframe, passes `parentOrigin`, and handles `ready / resize / change / add-to-cart / pdf-ready`. It can send `set-options` and `load-configuration`. Both sides check message origins (`VITE_EMBED_ALLOWED_ORIGINS`), and responses are matched to requests by id with a timeout. `vercel.json`/`netlify.toml` set `frame-ancestors`; add your custom store domain there.

**8. Reusability.**
A new configurator is a new `ProductDefinition`: option groups (cards/swatches/select), declarative rules (`when → disable`), panels with visibility conditions and camera angles, and models with panel mappings. Optionally add a scene extension for generated geometry, plus a price book entry on the backend. The viewer, editor, store, compositor, pricing, cart and PDF code don't change.

**9. Performance.**
GLBs were optimized with `gltf-transform` (meshopt geometry, 1024px WebP textures): 10–11 MB down to about 0.55 MB each. The atlas is 2048² (1024² on small screens). Uploads are capped at 3000px on the long edge, and SVGs are rasterized. Self-hosted fonts mean no third-party requests and identical glyphs in canvas. three.js, Konva and jsPDF are split into separate chunks and lazy-loaded (jsPDF only loads when a PDF is made).

---

## Moving from demo to production

| Mocked here | Production |
|---|---|
| `MockPricingService` | `HttpPricingService` → pricing/CRM API (`POST /pricing/quote`), same request/response types |
| `LocalConfigurationRepository` (localStorage) | API + database; `?config=<id>` loads it |
| `ObjectUrlFileStorage` for the PDF | Upload to S3/R2/Shopify Files (pre-signed URL); store the URL on the order. Could move server-side (headless Chrome) for guaranteed fidelity |
| Uploaded images as data URLs | Upload to object storage at add time; the `Asset.src` becomes a CDN URL (the schema already supports it) |
| Mock variant ids | Real variant GIDs in the price book (or synced from Shopify) |
| Quote signature | HMAC with a server secret, verified by a Cart Transform / order webhook |

## Possible next steps
Curved-text and shape layers, artwork templates, a fabric safe-area/bleed overlay, an AR view (`<model-viewer>` with the generated texture), server-side PDF and print-ready artwork export (per-panel PDFs at 150 DPI), and e2e tests with Playwright.
