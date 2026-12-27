# Bangladesh Bilateral Monitor

An interactive geopolitical and trade tracker built for International Relations research and portfolio presentation.

## Files Included
- `index.html` — Editorial masthead, KPI strip, interactive map container, dossier panels, and comparison matrix
- `style.css` — Light/dark theme tokens, responsive grid layout, and typography (`Newsreader`, `Inter`, `JetBrains Mono`)
- `app.js` — Client-side state, Chart.js bar/line toggle, TopoJSON world map selection, search, filters, and JSON export
- `countries.json` — Structured bilateral dossiers for Japan, India, China, United States, and Myanmar

## Run Locally
Because `fetch("countries.json")` requires HTTP rather than `file://`:
```bash
python -m http.server 8000
```
Then open `http://localhost:8000`.
