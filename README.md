# Ruins of Time

A browsable, cross-linked library of the Tellus Arcane setting, plus a campaign portal
where GMs run games for players on a shared hex map. Live at <https://ruinsoftime.org>.

## Layout

- `index.html`, `css/site.css`, `js/app.js` — the library: landing page, routing, search, rendering
- `library.json` — every topic, category, and cross-link alias
- `i/` — illustrations, referenced by number from `library.json`
- `play/` — the campaign portal: sign-in, campaigns, the 50 × 50 hex board, and chat
  - `js/hexmap.js` — the board (drawing, pan/zoom, dragging, measuring)
  - `js/api.js` — data access: Supabase for real games, in-browser for the demo
  - `js/config.js` — the Supabase project URL and public key
- `ruins-of-time-archive.md` — the whole setting as one file for AI assistants, built from `library.json` by `python tools/build_archive.py` (rerun it after editing the library)
- `supabase/schema.sql` — database tables, security rules, and image storage for the portal
- `supabase/SETUP.md` — how to create and connect the Supabase project

It is a static site with no build step, served by GitHub Pages from `main`.

## Running locally

Pages load files with `fetch` and JavaScript modules, so serve the folder over HTTP rather
than opening the files directly:

```
python -m http.server 8000
```

Then open http://localhost:8000. The portal is at http://localhost:8000/play/. It shows the
demo board until `play/js/config.js` has Supabase keys.
