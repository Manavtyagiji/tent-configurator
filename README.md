# Canopy Tent Configurator

React + TypeScript + three.js (react-three-fiber) configurator for a custom printed canopy tent.

```
npm install
npm run dev
npm test
npm run build
```

`/embed-demo.html` shows the configurator embedded in an iframe on a fake store page.

## Overview

You pick a size/frame/walls, then design each panel (4 roof panels, 4 valances, walls) with a background colour, text and logos. The 2D editor and the 3D model update together, and clicking a panel on the model opens it in the editor. Price comes from a (mocked) pricing API. "Add to cart" builds a production PDF and sends the cart lines to Shopify.

## Structure

- `src/core` - generic stuff: types, store (zustand, with undo/redo), option rules, rendering
- `src/products/tent` - the tent definition (options, panels, fonts) and the side wall meshes
- `src/viewer` - 3D view
- `src/editor` - 2D editor (Konva)
- `src/services` - pricing, Shopify cart, PDF, iframe messaging, storage
- `scripts/extract-panels.mjs` - reads the GLBs and generates the panel/UV data

## Notes on the main decisions

**2D/3D sync.** There is only one function that draws a panel (`core/render/compositor.ts`). The 2D editor shows its output with Konva handles on top for drag/resize/rotate. The 3D texture is built from the same output, and so is the PDF. This keeps all three identical.

**Mapping artwork onto the model.** The fabric UVs have one island per panel. `extract-panels.mjs` finds each island, works out which side of the tent it's on, and fits a transform from "panel coordinates" to UV coordinates. The atlas uses this transform to place artwork. Clicking the model uses the inverse to find which panel was hit. If the models change, run `npm run extract-panels`.

**Data.** The configuration is plain JSON: selections, plus a list of layers per panel. Positions and sizes are stored as fractions of the panel, so designs survive a size change. Designs can be exported/imported, or reopened with `?config=<id>`.

**Pricing.** The UI sends what was selected, and the API returns the priced lines. Base price depends on size and package. Walls, frame colour, rush and valance printing are added on, extra uploaded images cost extra, and there are quantity discounts. Moving a layer doesn't change the price, so dragging doesn't send requests. The mock runs in the browser (`services/pricing/mock`). Set `VITE_PRICING_API_URL` to use a real endpoint with the same request/response shape.

**Shopify.** Too many combinations for one variant each, so:
- size + package = a product variant
- every add-on or fee = an add-on product variant, so the cart total matches the quote
- config id, quote id/signature and the PDF link go in as line item properties (hidden `_` keys)

On Shopify Plus this could be one line priced by a Cart Transform function using the quote signature.

There are three cart modes:
- embedded in a theme: the iframe asks the page, and `public/shopify/configurator-embed.js` calls `/cart/add.js`
- headless: Storefront API `cartCreate`
- demo mode: shows the payload

**PDF.** 3D renders, selections, price, each panel's artwork with sizes/fonts/colours, a DPI warning for low-res images, and the config JSON at the end. Generated with jsPDF in the browser.

**Embedding.** Add `configurator-embed.js` and the Liquid section in `public/shopify/`. Messages are checked by origin (`VITE_EMBED_ALLOWED_ORIGINS`).

**Adding another product.** Write a new product definition (options, rules, panels, models) and a price book entry. The rest of the code doesn't change.

**Performance.** The models are compressed with gltf-transform (about 10 MB down to about 0.55 MB each), the 3D view only renders on change, and three.js, Konva and jsPDF are split into separate chunks.

## Mocked / still to do

- pricing API, config storage (localStorage), PDF upload (blob URL), Shopify variant ids
- uploaded images are stored as data URLs; they should be uploaded to storage
- curved text, templates, server-side print files
