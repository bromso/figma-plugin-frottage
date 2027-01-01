# An icon drawn by a CSS mask is captured as a vector

## Why

On ui.nuxt.com every Nuxt UI icon came in as a solid square in the text colour (35 of 40 on the home page). The page draws each icon as an empty `<span>` with a solid `background-color` seen through `mask-image: url("data:image/svg+xml,…")`. The walker did not read masks, so it captured only the background. Iconify's CSS icons, the Tailwind and UnoCSS icon presets included, all work this way, on any framework.

Two report faults followed from it: every glyph "looked different" from the one Icon component, and the only trace of a Button's icon was its name in a prop.

Measured in Chromium on ui.nuxt.com (1280 px): 71 masked elements on the home page, each with no content, one mask layer, `mask-size: 100% 100%`, `mask-repeat: no-repeat`, no padding or border, and a computed `mask-image` that is the whole data URL.

## Approaches

1. **Capture the mask's own SVG as a vector, in the walker (chosen by the owner).** One place, and the mapper's icon handling applies unchanged.
2. Treat Nuxt UI's `Icon` by name in the plugin. It would not fix the squares and would not help other Iconify sites.

## Design

In the walker (`packages/capture-dom/src/walk.ts`, `maskedIcon`), an element becomes an `svg` node when all of these hold:

- its computed `mask-image` is one `url("data:image/svg+xml…")` and its `mask-size` is `100% 100%`;
- it has no content: no child element, no text, no shadow root, no `::before` or `::after`;
- it paints a solid background colour and nothing else: no background image, border, shadow or padding.

The markup is built by `maskIconSvg` (`packages/capture-dom/src/svg.ts`):

- The data URL is decoded (percent-encoded or base64) and parsed as SVG.
- The result is built fresh from `svg`, `g` and the basic shapes, with drawing attributes only, as `serialiseSvg` does. A glyph with anything else (a `<style>`, a `style` attribute, a reference, a gradient, a partly see-through paint) leaves the element as it was.
- A mask image shows the colour wherever the image is opaque, so every paint becomes the background colour, and a shape with no paint of its own takes it as its fill. The background's alpha becomes the root's opacity.
- The root takes the element's size; the node's `overflow` is `hidden`, since a mask never paints outside the box.

Any other mask (a gradient, an image file, several layers, another size) is captured as before.

## Result

ui.nuxt.com, captured again at 1280 px:

| | Before | After |
|---|---|---|
| Masked icons captured as vectors, home | 0 of 71 | 71 of 71 |
| Same, Badge page | 0 of 90 | 84 of 90 |
| "icons look different from their Icon component", Badge page | 55 | line gone |
| Same, home | 32 | 1 |

Each glyph is now its own icon component, as an inline SVG icon is.

## Known limits

- Button and Avatar still get a variant per icon name (`icon`, `trailingIcon` props): 15 and 22 Button variants on the two pages, as before. That is a mapper step of its own.
- On the Badge page, "link bases look different" went from 6 to 11: links that held identical squares now hold different glyphs.
- The 6 masked elements not captured on the Badge page were not traced.
