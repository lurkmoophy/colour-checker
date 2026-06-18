# Colour Checker

Paste colours in any format (`hex`, `rgb`, `hsl`, `hwb`, `lab`/`lch`,
`oklab`/`oklch`, `color()`) and see each one rendered across all 16 web colour
spaces, side by side, with gamut flags and one-click copy.

A single static page: plain HTML, CSS, and ES modules, with no dependencies. The
colour maths runs locally, routed through XYZ D65.

## Colour spaces shown

HEX · `rgb` · `hsl` · `hwb` · `lab` · `lch` · `oklab` · `oklch` · and `color()`
for sRGB, sRGB-linear, Display P3, A98 RGB, ProPhoto, Rec. 2020, XYZ D65 and XYZ D50.

Each card also flags whether the colour fits inside the **sRGB**, **P3** and
**Rec. 2020** gamuts. Wide-gamut colours are painted with a `display-p3`
`color()` value so capable screens show them accurately.

## Run locally

Because it uses ES modules, open it through a server (not `file://`):

```bash
npx serve .
# or
python3 -m http.server
```

Then visit the printed URL.

## Deploy to Netlify

`netlify.toml` publishes the repo root with no build step.

**Drag & drop:** zip the folder (or drag it) onto <https://app.netlify.com/drop>.

**Git:** push to GitHub/GitLab, then in Netlify *Add new site → Import an existing
project*. Leave the build command empty and the publish directory as `.`.

**CLI:**

```bash
npm i -g netlify-cli
netlify deploy --prod
```

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Markup + fonts |
| `styles.css` | Light/dark theme |
| `color.js` | Parsing + conversion engine (XYZ D65 hub) |
| `app.js` | UI: tokenising, rendering, copy, persistence |
| `netlify.toml` | Static publish + cache headers |

---

Built by [lurkmoophy](https://lurkmoophy.com).
