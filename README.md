# Geopolitics BD

Tracking Bangladesh’s foreign policy, trade flows, and regional clout—minus the wall-of-text vibes. Just clean visuals and straight data for fun.

**Geopolitics BD** is a minimalist, responsive web observatory that lets you explore global country profiles alongside curated bilateral dossiers covering Bangladesh's international relations, trade trajectories, strategic projects, and diplomatic milestones.

---

## Features

- **Interactive World Map**: Click any country on a **TopoJSON World Atlas** map to inspect its profile, with curated Bangladesh bilateral desks visually highlighted.
- **Global Directory (A–Z)**: Search by country, capital, or code, filter by region or curated status, and jump quickly via an alphabetical index.
- **Curated Bilateral Dossiers**: Deep-dive views for key partners featuring:
  - **5-Year Trade Trajectory**: Toggleable bar and line charts (exports vs. imports in USD Billions) powered by **Chart.js**.
  - **Strategic Projects**: Filterable by status (`Operational`, `Ongoing`, `Paused`).
  - **Diplomatic & Policy Timeline**: Chronological milestones, agreements, and events with category filtering.
  - **Comparison Matrix**: Quick side-by-side table to jump between curated partners.
- **Dark / Light Mode**: Synchronized theme toggle across pages via `theme.js`.
- **Minimalist Design**: Responsive sticky-footer layout, custom single-icon globe logo linking back to the homepage, and a clean **About** page.

---

## Tech Stack

- **HTML5 & CSS3** — Custom properties for theming, CSS Grid/Flexbox, responsive design
- **Vanilla JavaScript** — Dynamic filtering, DOM rendering, theme persistence
- **Chart.js** — Interactive bilateral trade visualizations
- **TopoJSON Client** — World map rendering
- **mledoze/countries** (ODbL), bundled as `world.json` — Global country metadata
- **World Bank API** — Population
- **IMF IMTS** — Bilateral goods trade, saved to `trade.json` by a monthly GitHub Action

---

## Project Structure

```text
geopolitics-bd/
├── index.html       # Main monitor, map, directory, and bilateral dossiers
├── about.html       # Minimal About page & contact links
├── style.css        # Shared design system, dark/light themes, and layout
├── app.js           # Map, directory, charts, timelines, and data loading
├── theme.js         # Synchronized dark/light theme switcher
├── countries.json   # Curated Bangladesh bilateral dossiers
├── world.json       # Bundled country metadata
├── logo.svg         # Custom minimalist globe logo
└── profile.jpg      # Avatar for the About page
```

---

## Getting Started

1. **Clone the repository**
   ```bash
   git clone https://github.com/sra1st/bd-geopolitics-tracker.git
   cd bd-geopolitics-tracker
   ```

2. **Run locally**
   Because the app fetches `countries.json`, serve it over a local HTTP server instead of opening `index.html` directly:
   ```bash
   # Using Python 3
   python3 -m http.server 8000
   ```
   Then open `http://localhost:8000` in your browser.

---

## Data Sources & Disclaimer

- Global country profiles are powered by **mledoze/countries**, the **World Bank** and **world-atlas TopoJSON**.
- Trade figures come from the **IMF**. Curated dossiers are AI-assisted summaries; check the linked sources before citing.

---

## Author

**Adi**

---

## License

This project is open source and available under the [MIT License](LICENSE). The country data in `world.json` comes from [mledoze/countries](https://github.com/mledoze/countries) and remains under the ODbL.
