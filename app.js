const BD_NUMERIC = "050";
const MOBILE_QUERY = "(max-width: 760px)";
// First letter without accents, so "Åland" files under A.
const initial = (name) => name.trim().normalize("NFD").charAt(0).toUpperCase();

const state = {
  curated: [],
  curatedByNumeric: new Map(),
  world: [],
  worldByNumeric: new Map(),
  selectedNumeric: "392",
  regionFilter: "ALL",
  letterFilter: null,
  searchQuery: "",
  chartType: "bar",
  projectStatus: "ALL",
  timelineCategory: "ALL",
  chartInstance: null,
  trade: null,
  tradeView: null
};

async function init() {
  bindControls();

  const curatedRes = await fetch("countries.json");
  state.curated = await curatedRes.json();
  state.curated.forEach((c) => {
    const num = String(c.isoNumeric).padStart(3, "0");
    state.curatedByNumeric.set(num, c);
  });

  await loadWorldDirectory();
  await loadTrade();

  updateKPIs();
  renderMatrix();
  renderAlphaIndex();
  const fromHash = state.world.find((c) => c.id === location.hash.slice(1).toUpperCase());
  if (fromHash) state.selectedNumeric = fromHash.isoNumeric;

  renderSidebar();
  await renderWorldMap();

  selectCountry(state.selectedNumeric);
  loadPopulation();
}

async function loadWorldDirectory() {
  const res = await fetch("world.json");
  const data = await res.json();
  state.world = data.map((c) => ({
    ...c,
    population: null,
    flag: `https://flagcdn.com/${c.iso2}.svg`
  }));
  state.world.forEach((c) => state.worldByNumeric.set(c.isoNumeric, c));
}

// trade.json is produced by scripts/update_trade.py (see .github/workflows).
async function loadTrade() {
  try {
    const res = await fetch("trade.json");
    if (res.ok) state.trade = await res.json();
  } catch (err) {
    console.warn("Trade data unavailable:", err);
  }
}

function formatUSD(v) {
  if (v == null) return "—";
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  return `${sign}$${Math.round(abs / 1e3).toLocaleString("en-US")}K`;
}

function latestTrade(id) {
  const data = state.trade?.partners[id];
  if (!data) return null;
  const x = data.x.at(-1);
  const m = data.m.at(-1);
  if (x == null && m == null) return null;
  return { year: state.trade.years.at(-1), x, m, total: (x || 0) + (m || 0), balance: (x || 0) - (m || 0) };
}

function renderTrade(id) {
  const panel = document.getElementById("trade-panel");
  const sub = document.getElementById("trade-sub");
  const source = document.getElementById("trade-source");
  const data = state.trade?.partners[id];

  if (data) {
    const big = Math.max(...data.x, ...data.m) >= 1e9;
    const scale = (v) => (v == null ? null : +(v / (big ? 1e9 : 1e6)).toFixed(3));
    const now = latestTrade(id);
    state.tradeView = { labels: state.trade.years.map(String), exports: data.x.map(scale), imports: data.m.map(scale), unit: big ? "$B" : "$M" };
    sub.textContent = now
      ? `${now.year}: exports ${formatUSD(now.x)}, imports ${formatUSD(now.m)}, balance ${formatUSD(now.balance)}`
      : "No figures reported for the latest year";
    source.innerHTML = `Source: <a class="text-link" href="https://data.imf.org/en/datasets/IMF.STA:IMTS" target="_blank" rel="noopener noreferrer">IMF International Trade in Goods by partner country</a>, retrieved ${state.trade.retrieved}. Calendar years, goods only; exports FOB, imports CIF. Some values may be IMF estimates.`;
  } else {
    state.tradeView = null;
  }

  panel.hidden = !state.tradeView;
  if (state.tradeView) renderChart();
}

// Population is optional: the page works without it.
async function loadPopulation() {
  try {
    const res = await fetch("https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?format=json&mrnev=1&per_page=400");
    const [, rows] = await res.json();
    const byId = new Map(rows.map((r) => [r.countryiso3code, r]));
    state.world.forEach((c) => {
      const row = byId.get(c.id);
      if (row) { c.population = row.value; c.populationYear = row.date; }
    });
    if (!state.curatedByNumeric.has(state.selectedNumeric)) renderPopulation(state.worldByNumeric.get(state.selectedNumeric));
  } catch (err) {
    console.warn("World Bank population unavailable:", err);
  }
}

function renderPopulation(info) {
  document.getElementById("stat-2-value").textContent = info?.population ? info.population.toLocaleString("en-US") : "—";
  document.getElementById("stat-2-sub").textContent = info?.populationYear ? `World Bank, ${info.populationYear}` : "World Bank";
}

function bindControls() {
  const searchInput = document.getElementById("search-input");
  const clearBtn = document.getElementById("clear-search-btn");

  searchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value.trim().toLowerCase();
    clearBtn.hidden = !e.target.value;
    if (state.searchQuery) state.letterFilter = null;
    renderAlphaIndex();
    renderSidebar();
  });

  clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    state.searchQuery = "";
    clearBtn.hidden = true;
    renderAlphaIndex();
    renderSidebar();
    searchInput.focus();
  });

  document.querySelectorAll("#region-filters .filter-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.regionFilter = btn.dataset.region;
      state.letterFilter = null;
      document.querySelectorAll("#region-filters .filter-pill").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
      renderAlphaIndex();
      renderSidebar();
    });
  });

  document.getElementById("project-filter").addEventListener("change", (e) => {
    state.projectStatus = e.target.value;
    const curated = state.curatedByNumeric.get(state.selectedNumeric);
    if (curated) renderProjects(curated);
  });

  document.getElementById("chart-bar-btn").addEventListener("click", () => {
    state.chartType = "bar";
    syncChartButtons();
    renderChart();
  });

  document.getElementById("chart-line-btn").addEventListener("click", () => {
    state.chartType = "line";
    syncChartButtons();
    renderChart();
  });

  window.onThemeChange = () => {
    if (state.tradeView) renderChart();
  };

  document.getElementById("open-directory").addEventListener("click", () => setDirectoryOpen(true));
  document.getElementById("close-directory").addEventListener("click", () => setDirectoryOpen(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setDirectoryOpen(false); });
  window.matchMedia(MOBILE_QUERY).addEventListener("change", () => { setDirectoryOpen(false); mapView.reset(); });
}

function setDirectoryOpen(open) {
  document.body.classList.toggle("directory-open", open);
}

// Picking a country on a phone should land the reader on its profile.
function pickCountry(num) {
  setDirectoryOpen(false);
  selectCountry(num);
  if (window.matchMedia(MOBILE_QUERY).matches) {
    document.querySelector(".hero-panel").scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function syncChartButtons() {
  document.getElementById("chart-bar-btn").classList.toggle("active", state.chartType === "bar");
  document.getElementById("chart-line-btn").classList.toggle("active", state.chartType === "line");
}

function updateKPIs() {
  const totalProjects = state.curated.reduce((sum, c) => sum + c.projects.length, 0);
  document.getElementById("kpi-total-world").textContent = String(state.world.length);
  document.getElementById("kpi-curated").textContent = String(state.curated.length);
  document.getElementById("kpi-projects").textContent = String(totalProjects);
}

function getBaseRegionWorld() {
  return state.world.filter((c) => {
    const isCurated = state.curatedByNumeric.has(c.isoNumeric);
    if (state.regionFilter === "CURATED" && !isCurated) return false;
    if (state.regionFilter !== "ALL" && state.regionFilter !== "CURATED" && c.region !== state.regionFilter) {
      return false;
    }
    return true;
  });
}

function renderAlphaIndex() {
  const alphaWrap = document.getElementById("alpha-index");
  const available = new Set(
    getBaseRegionWorld().map((c) => initial(c.name))
  );
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  alphaWrap.innerHTML = letters.map((ltr) => {
    const hasItems = available.has(ltr);
    const active = state.letterFilter === ltr;
    return `<button class="alpha-btn ${active ? "active" : ""}" data-letter="${ltr}" type="button" ${hasItems ? "" : "disabled"}>${ltr}</button>`;
  }).join("");

  alphaWrap.querySelectorAll(".alpha-btn:not(:disabled)").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ltr = btn.dataset.letter;
      state.letterFilter = state.letterFilter === ltr ? null : ltr;
      renderAlphaIndex();
      renderSidebar();
      if (state.letterFilter) {
        document.getElementById("country-list").scrollTop = 0;
      }
    });
  });
}

function scoreMatch(c, q) {
  const name = c.name.toLowerCase();
  const code = (c.id || "").toLowerCase();
  const capital = (c.capital || "").toLowerCase();
  const region = (c.region || "").toLowerCase();
  const subregion = (c.subregion || "").toLowerCase();

  if (name === q || code === q) return 0;
  if (name.startsWith(q)) return 1;
  if (name.split(/\s+/).some((word) => word.startsWith(q))) return 2;
  if (capital.startsWith(q) || code.startsWith(q)) return 3;
  if (name.includes(q)) return 4;
  if (capital.includes(q) || region.includes(q) || subregion.includes(q)) return 5;
  return 99;
}

function getFilteredWorld() {
  const q = state.searchQuery;
  const base = getBaseRegionWorld().filter((c) => {
    if (state.letterFilter && initial(c.name) !== state.letterFilter) {
      return false;
    }
    return true;
  });

  if (!q) {
    return base.sort((a, b) => a.name.localeCompare(b.name));
  }

  return base
    .map((c) => ({ c, score: scoreMatch(c, q) }))
    .filter((item) => item.score < 99)
    .sort((a, b) => a.score - b.score || a.c.name.localeCompare(b.c.name))
    .map((item) => item.c);
}

function renderSidebar() {
  const filtered = getFilteredWorld();
  const list = document.getElementById("country-list");
  document.getElementById("partner-count").textContent = String(filtered.length);

  if (!filtered.length) {
    list.innerHTML = `<p class="empty-state">No countries match your filter.</p>`;
    return;
  }

  const useLetterGroups = !state.searchQuery;
  let currentLetter = "";
  const html = [];
  filtered.forEach((c) => {
    if (useLetterGroups) {
      const firstLetter = initial(c.name);
      if (firstLetter !== currentLetter) {
        currentLetter = firstLetter;
        html.push(`<div class="letter-heading">${currentLetter}</div>`);
      }
    }
    const isCurated = state.curatedByNumeric.has(c.isoNumeric);
    html.push(`
      <button class="country-card ${c.isoNumeric === state.selectedNumeric ? "active" : ""}" data-num="${c.isoNumeric}" type="button">
        <div class="country-card-left">
          ${c.flag ? `<img class="mini-flag" src="${c.flag}" alt="" loading="lazy" />` : ""}
          <div style="min-width:0">
            <div class="country-card-name">${c.name}</div>
            <div class="country-card-meta">${c.subregion || c.region}</div>
          </div>
        </div>
        ${isCurated ? `<span class="curated-dot" title="Curated Bangladesh Dossier"></span>` : `<span class="country-card-meta">${c.id}</span>`}
      </button>
    `);
  });

  const scroll = list.scrollTop;
  list.innerHTML = html.join("");
  list.scrollTop = scroll;
  list.querySelectorAll(".country-card").forEach((btn) => {
    btn.addEventListener("click", () => pickCountry(btn.dataset.num));
  });
}

function selectCountry(isoNumeric) {
  const num = String(isoNumeric).padStart(3, "0");
  state.selectedNumeric = num;
  state.timelineCategory = "ALL";

  const worldInfo = state.worldByNumeric.get(num);
  const curated = state.curatedByNumeric.get(num);

  renderSidebar();
  syncMapSelection();
  syncMatrixSelection();
  if (worldInfo?.id) history.replaceState(null, "", `#${worldInfo.id}`);

  const flagEl = document.getElementById("country-flag");
  if (worldInfo?.flag) {
    flagEl.src = worldInfo.flag;
    flagEl.alt = `${worldInfo.name} flag`;
    flagEl.hidden = false;
  } else {
    flagEl.hidden = true;
  }

  const displayName = curated?.name || worldInfo?.name || `Country #${num}`;
  const code = curated?.id || worldInfo?.id || num;
  const regionText = curated?.subregion || worldInfo?.subregion || worldInfo?.region || "Global";

  document.getElementById("country-code").textContent = code;
  document.getElementById("country-region").textContent = regionText;
  document.getElementById("country-name").textContent = displayName;

  const curatedSection = document.getElementById("curated-section");
  const uncuratedSection = document.getElementById("uncurated-section");

  if (curated) {
    document.getElementById("country-since-pill").textContent = `Relations est. ${curated.relationsSince}`;
    document.getElementById("country-status").textContent = curated.status;
    document.getElementById("country-summary").textContent = curated.summary;

    document.getElementById("stat-1-label").textContent = "Bilateral Trade";
    const now = latestTrade(curated.id);
    document.getElementById("stat-1-value").textContent = now ? formatUSD(now.total) : "—";
    document.getElementById("stat-1-sub").textContent = now ? `Balance: ${formatUSD(now.balance)} (${now.year}, IMF)` : "IMF data not loaded";

    document.getElementById("stat-2-label").textContent = "Financing Mechanism";
    document.getElementById("stat-2-value").textContent = curated.odaCommitment;
    document.getElementById("stat-2-sub").textContent = "Development framing";

    document.getElementById("stat-3-label").textContent = "Leading Exports";
    document.getElementById("stat-3-value").textContent = curated.topExport;
    document.getElementById("stat-3-sub").textContent = "From Bangladesh";

    document.getElementById("stat-4-label").textContent = "Leading Imports";
    document.getElementById("stat-4-value").textContent = curated.topImport;
    document.getElementById("stat-4-sub").textContent = "Into Bangladesh";

    document.getElementById("source-tags").innerHTML = (curated.sources || [])
      .map((s) => `<a class="source-tag text-link" href="${s.url}" target="_blank" rel="noopener noreferrer">${s.label}</a>`).join("");

    document.getElementById("data-note").textContent = "Dossier compiled December 2026 and AI-assisted. Not every claim has been checked against its source. Verify before citing.";
    document.getElementById("data-note").hidden = false;
    curatedSection.hidden = false;
    uncuratedSection.hidden = true;

    renderProjects(curated);
    renderTimelineFilters(curated);
    renderTimeline(curated);
  } else {
    document.getElementById("country-since-pill").textContent = worldInfo?.officialName || "";
    document.getElementById("country-status").textContent = num === BD_NUMERIC ? "Anchor State" : "Global Profile";
    document.getElementById("country-summary").textContent =
      num === BD_NUMERIC
        ? "Bangladesh is the anchor hub of Geopolitics BD. Click any other country on the map or in the Global Directory to inspect its profile or curated bilateral dossier."
        : `Global profile overview for ${displayName}. Select one of the highlighted curated desks on the map or under Curated Desks to explore bilateral trade charts, projects, and diplomatic timelines.`;

    document.getElementById("stat-1-label").textContent = "Capital";
    document.getElementById("stat-1-value").textContent = worldInfo?.capital || "—";
    document.getElementById("stat-1-sub").textContent = worldInfo?.region || "—";

    document.getElementById("stat-2-label").textContent = "Population";
    renderPopulation(worldInfo);

    document.getElementById("stat-3-label").textContent = "Currency";
    document.getElementById("stat-3-value").textContent = worldInfo?.currency || "—";
    document.getElementById("stat-3-sub").textContent = "Official legal tender";

    document.getElementById("stat-4-label").textContent = "Languages";
    document.getElementById("stat-4-value").textContent = worldInfo?.languages || "—";
    document.getElementById("stat-4-sub").textContent = worldInfo?.area ? `${worldInfo.area.toLocaleString("en-US")} km²` : "—";

    document.getElementById("source-tags").innerHTML = `<span class="source-tag">mledoze/countries</span><span class="source-tag">World Bank</span><span class="source-tag">world-atlas TopoJSON</span>`;

    document.getElementById("data-note").hidden = true;
    curatedSection.hidden = true;
    uncuratedSection.hidden = num === BD_NUMERIC;
    document.getElementById("relations-link").href = `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(`Bangladesh ${displayName} relations`)}`;
  }
  renderTrade(worldInfo?.id || curated?.id);
}

function renderProjects(country) {
  const list = document.getElementById("project-list");
  const items = country.projects.filter((p) =>
    state.projectStatus === "ALL" ? true : p.status === state.projectStatus
  );
  if (!items.length) {
    list.innerHTML = `<li class="empty-state">No projects in this status filter.</li>`;
    return;
  }
  list.innerHTML = items.map((p) => `
    <li class="project-item">
      <div>
        <div class="project-title">${p.name}</div>
        <div class="project-meta">${p.sector} &mdash; ${p.note}</div>
      </div>
      <span class="status-pill status-${p.status}">${p.status}</span>
    </li>
  `).join("");
}

function renderTimelineFilters(country) {
  const cats = ["ALL", ...new Set(country.timeline.map((t) => t.category))];
  const wrap = document.getElementById("category-filters");
  wrap.innerHTML = cats.map((cat) => `
    <button class="filter-pill ${cat === state.timelineCategory ? "active" : ""}" data-cat="${cat}" type="button">
      ${cat === "ALL" ? "All Events" : cat}
    </button>
  `).join("");
  wrap.querySelectorAll(".filter-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.timelineCategory = btn.dataset.cat;
      renderTimelineFilters(country);
      renderTimeline(country);
    });
  });
}

function renderTimeline(country) {
  const list = document.getElementById("timeline-list");
  const items = country.timeline.filter((t) =>
    state.timelineCategory === "ALL" ? true : t.category === state.timelineCategory
  );
  list.innerHTML = items.map((t) => `
    <div class="timeline-item">
      <div class="timeline-head">
        <span class="timeline-date">${t.date}</span>
        <span class="timeline-cat">${t.category}</span>
      </div>
      <p class="timeline-text">${t.event}${t.url ? ` <a class="text-link" href="${t.url}" target="_blank" rel="noopener noreferrer">Source</a>` : ""}</p>
    </div>
  `).join("");
}

function renderChart() {
  const view = state.tradeView;
  const ctx = document.getElementById("tradeChart").getContext("2d");
  if (state.chartInstance) state.chartInstance.destroy();

  const styles = getComputedStyle(document.documentElement);
  const accent = styles.getPropertyValue("--accent").trim();
  const emerald = styles.getPropertyValue("--emerald").trim();
  const muted = styles.getPropertyValue("--muted").trim();
  const line = styles.getPropertyValue("--line").trim();
  const isLine = state.chartType === "line";

  state.chartInstance = new Chart(ctx, {
    type: state.chartType,
    data: {
      labels: view.labels,
      datasets: [
        {
          label: `Exports from BD (${view.unit})`,
          data: view.exports,
          backgroundColor: emerald,
          borderColor: emerald,
          borderWidth: 2,
          tension: 0.3,
          borderRadius: isLine ? 0 : 6
        },
        {
          label: `Imports to BD (${view.unit})`,
          data: view.imports,
          backgroundColor: accent,
          borderColor: accent,
          borderWidth: 2,
          tension: 0.3,
          borderRadius: isLine ? 0 : 6
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom", labels: { color: muted, usePointStyle: true } } },
      scales: {
        x: { ticks: { color: muted }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { color: muted }, grid: { color: line } }
      }
    }
  });
}

function renderMatrix() {
  const tbody = document.getElementById("matrix-body");
  tbody.innerHTML = state.curated.map((c) => {
    const num = String(c.isoNumeric).padStart(3, "0");
    const now = latestTrade(c.id);
    return `
      <tr data-num="${num}" class="${num === state.selectedNumeric ? "active-row" : ""}">
        <td>${c.name}</td>
        <td data-label="Subregion">${c.subregion || c.region}</td>
        <td data-label="Framework">${c.status}</td>
        <td data-label="Trade (est.)" class="mono">${now ? formatUSD(now.total) : "—"}</td>
        <td data-label="Balance" class="mono">${now ? formatUSD(now.balance) : "—"}</td>
      </tr>
    `;
  }).join("");
  tbody.querySelectorAll("tr").forEach((row) => {
    row.addEventListener("click", () => pickCountry(row.dataset.num));
  });
}

function syncMatrixSelection() {
  document.querySelectorAll("#matrix-body tr").forEach((row) => {
    row.classList.toggle("active-row", row.dataset.num === state.selectedNumeric);
  });
}

async function renderWorldMap() {
  const svg = document.getElementById("world-map");
  const tooltip = document.getElementById("map-tooltip");
  const container = document.getElementById("map-container");

  try {
    const res = await fetch("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json");
    const topo = await res.json();
    const countriesGeo = topojson.feature(topo, topo.objects.countries);

    const project = ([lon, lat]) => [((lon + 180) / 360) * 960, ((90 - lat) / 180) * 460];
    const drawRing = (ring) => ring.map((pt, i) => {
      const [x, y] = project(pt);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ") + " Z";
    // Rings crossing the 180° line are unwrapped and drawn on both edges,
    // otherwise they streak across the whole map (Russia, Fiji).
    const ringToPath = (ring) => {
      let prev = ring[0][0];
      let crosses = false;
      const unwrapped = ring.map(([lon, lat]) => {
        while (lon - prev > 180) { lon -= 360; crosses = true; }
        while (prev - lon > 180) { lon += 360; crosses = true; }
        prev = lon;
        return [lon, lat];
      });
      if (!crosses) return drawRing(ring);
      const shift = unwrapped.some(([lon]) => lon > 180) ? -360 : 360;
      return drawRing(unwrapped) + " " + drawRing(unwrapped.map(([lon, lat]) => [lon + shift, lat]));
    };
    const geomToPath = (geom) => {
      if (!geom) return "";
      if (geom.type === "Polygon") return geom.coordinates.map(ringToPath).join(" ");
      if (geom.type === "MultiPolygon") return geom.coordinates.map((poly) => poly.map(ringToPath).join(" ")).join(" ");
      return "";
    };

    svg.innerHTML = countriesGeo.features.map((f) => {
      const numId = String(f.id || "").padStart(3, "0");
      const isBD = numId === BD_NUMERIC;
      const isCurated = state.curatedByNumeric.has(numId);
      const d = geomToPath(f.geometry);
      if (!d || numId === "010") return "";
      const worldName = state.worldByNumeric.get(numId)?.name || f.properties?.name || `Country ${numId}`;
      const cls = ["country-path", isBD ? "is-bd" : "", isCurated ? "is-curated" : ""].filter(Boolean).join(" ");
      return `<path class="${cls}" data-num="${numId}" data-label="${worldName}${isCurated ? " • Curated Dossier" : ""}" d="${d}"></path>`;
    }).join("");

    svg.querySelectorAll(".country-path").forEach((pathEl) => {
      pathEl.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse") return;
        const rect = container.getBoundingClientRect();
        tooltip.textContent = pathEl.dataset.label;
        tooltip.style.left = `${e.clientX - rect.left}px`;
        tooltip.style.top = `${e.clientY - rect.top}px`;
        tooltip.hidden = false;
      });
      pathEl.addEventListener("mouseleave", () => { tooltip.hidden = true; });
      pathEl.addEventListener("click", () => { if (!mapView.dragged) pickCountry(pathEl.dataset.num); });
    });

    syncMapSelection();
    mapView.init(svg);
  } catch (err) {
    svg.innerHTML = `<text x="480" y="230" text-anchor="middle" fill="#64748b" font-size="14">Offline mode: map borders require internet access. Use the Global Directory on the left.</text>`;
  }
}

function syncMapSelection() {
  document.querySelectorAll("#world-map .country-path").forEach((el) => {
    el.classList.toggle("is-selected", el.dataset.num === state.selectedNumeric);
  });
}

// Zoom and pan by changing the SVG viewBox: buttons, drag and pinch.
const mapView = {
  svg: null,
  box: { x: 0, y: 0, w: 960, h: 390 },
  dragged: false,
  home() {
    // Phones start zoomed on Asia so countries are big enough to tap.
    return window.matchMedia(MOBILE_QUERY).matches
      ? { x: 480, y: 60, w: 420, h: 315 }
      : { x: 0, y: 0, w: 960, h: 390 };
  },
  apply() {
    const full = window.matchMedia(MOBILE_QUERY).matches ? { w: 960, h: 720 } : { w: 960, h: 390 };
    const b = this.box;
    b.w = Math.min(full.w, Math.max(80, b.w));
    b.h = b.w * (full.h / full.w);
    b.x = Math.min(960 - b.w, Math.max(0, b.x));
    b.y = b.h > 390 ? (390 - b.h) / 2 : Math.min(390 - b.h, Math.max(0, b.y));
    this.svg.setAttribute("viewBox", `${b.x} ${b.y} ${b.w} ${b.h}`);
  },
  zoom(factor, fx = 0.5, fy = 0.5) {
    const b = this.box;
    const px = b.x + b.w * fx;
    const py = b.y + b.h * fy;
    const w = Math.min(960, Math.max(80, b.w / factor));
    const h = b.h * (w / b.w);
    this.box = { x: px - w * fx, y: py - h * fy, w, h };
    this.apply();
  },
  reset() {
    if (!this.svg) return;
    this.box = this.home();
    this.apply();
  },
  init(svg) {
    this.svg = svg;
    this.reset();
    document.getElementById("zoom-in").addEventListener("click", () => this.zoom(1.6));
    document.getElementById("zoom-out").addEventListener("click", () => this.zoom(1 / 1.6));
    document.getElementById("zoom-reset").addEventListener("click", () => this.reset());

    const pointers = new Map();
    let travelled = 0;
    svg.addEventListener("pointerdown", (e) => {
      if (!pointers.size) { travelled = 0; this.dragged = false; }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    svg.addEventListener("pointermove", (e) => {
      const last = pointers.get(e.pointerId);
      if (!last) return;
      const rect = svg.getBoundingClientRect();
      const next = { x: e.clientX, y: e.clientY };
      travelled += Math.hypot(next.x - last.x, next.y - last.y);
      if (travelled > 8) this.dragged = true;
      if (pointers.size === 2) {
        const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)[1];
        const before = Math.hypot(last.x - other.x, last.y - other.y);
        const after = Math.hypot(next.x - other.x, next.y - other.y);
        this.dragged = true;
        if (before) this.zoom(after / before, ((next.x + other.x) / 2 - rect.left) / rect.width, ((next.y + other.y) / 2 - rect.top) / rect.height);
      } else if (this.dragged) {
        this.box.x -= (next.x - last.x) * (this.box.w / rect.width);
        this.box.y -= (next.y - last.y) * (this.box.h / rect.height);
        this.apply();
      }
      pointers.set(e.pointerId, next);
    });
    const release = (e) => pointers.delete(e.pointerId);
    ["pointerup", "pointercancel", "pointerleave"].forEach((type) => svg.addEventListener(type, release));
  }
};

init();
