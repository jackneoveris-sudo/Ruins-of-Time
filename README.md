# Ruins of Time Library

A browsable, cross-linked library of the Tellus Arcane setting.

## Layout

- `index.html` — the whole app: styles, routing, search, and rendering
- `library.json` — every topic, category, and cross-link alias
- `i/` — illustrations, referenced by number from `library.json`

It is a static site with no build step. Any static host works, including GitHub Pages
(Settings → Pages → Deploy from branch → `main` / root).

## Running locally

The page loads `library.json` with `fetch`, so it must be served over HTTP rather than
opened as a file:

```
python -m http.server 8000
```

Then open http://localhost:8000.
