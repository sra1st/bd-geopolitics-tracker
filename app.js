const BD_NUMERIC = "050";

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
  chartInstance: null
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

  updateKPIs();
  renderMatrix();
  renderAlphaIndex();
  renderSidebar();
  await renderWorldMap();

  selectCountry(state.selectedNumeric);
}

async function loadWorldDirectory() {
  try {
    const res = await fetch(
      "https://restcountries.com/v3.1/all?fields=name,cca3,ccn3,region,subregion,capital,population,flags,currencies,languages"
    );
    if (!res.ok) throw new Error(`REST Countries HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data) || !data.length) throw new Error("Empty payload");

    state.world = data
      .filter((c) => c.ccn3 && c.name?.common)
      .map((c) => ({
        isoNumeric: String(c.ccn3).padStart(3, "0"),
        id: c.cca3 || "",
        name: c.name.common,
        officialName: c.name.official || c.name.common,
        region: c.region || "Other",
        subregion: c.subregion || c.region || "Global",
        capital: (c.capital && c.capital[0]) || "—",
        population: typeof c.population === "number" ? c.population : null,
        area: null,
        flag: c.flags?.svg || c.flags?.png || "",
        currency: c.currencies ? Object.values(c.currencies).map((cur) => `${cur.name} (${cur.symbol || ""})`.trim()).slice(0, 2).join(", ") : "—",
        languages: c.languages ? Object.values(c.languages).slice(0, 3).join(", ") : "—"
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    console.warn("REST Countries unavailable, loading from world-atlas:", err);
    try {
      const topoRes = await fetch("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json");
      const topo = await topoRes.json();
      const features = topojson.feature(topo, topo.objects.countries).features;
      state.world = features
        .filter((f) => f.id && f.properties?.name)
        .map((f) => {
          const num = String(f.id).padStart(3, "0");
          const cur = state.curatedByNumeric.get(num);
          return {
            isoNumeric: num,
            id: cur?.id || num,
            name: cur?.name || f.properties.name,
            officialName: f.properties.name,
            region: cur?.region || "Global",
            subregion: cur?.subregion || "World Atlas",
            capital: "—",
            population: null,
            area: null,
            flag: "",
            currency: "—",
            languages: "—"
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
    } catch (e2) {
      state.world = state.curated
        .map((c) => ({
          isoNumeric: String(c.isoNumeric).padStart(3, "0"),
          id: c.id,
          name: c.name,
          officialName: c.name,
          region: c.region || "Asia",
          subregion: c.subregion || c.region || "",
          capital: "—",
          population: null,
          area: null,
          flag: "",
          currency: "—",
          languages: "—"
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
    }
  }

  state.world.forEach((c) => state.worldByNumeric.set(c.isoNumeric, c));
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
    const curated = state.curatedByNumeric.get(state.selectedNumeric);
    if (curated) renderChart(curated);
  });

  document.getElementById("chart-line-btn").addEventListener("click", () => {
    state.chartType = "line";
    syncChartButtons();
    const curated = state.curatedByNumeric.get(state.selectedNumeric);
    if (curated) renderChart(curated);
  });

  document.getElementById("theme-toggle").addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const toggleBtn = document.getElementById("theme-toggle");
    if (isDark) {
      document.documentElement.setAttribute("data-theme", "light");
      toggleBtn.setAttribute("aria-label", "Switch to dark mode");
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
      toggleBtn.setAttribute("aria-label", "Switch to light mode");
    }
    const curated = state.curatedByNumeric.get(state.selectedNumeric);
    if (curated) renderChart(curated);
  });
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
    getBaseRegionWorld().map((c) => c.name.trim().charAt(0).toUpperCase())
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
    if (state.letterFilter && c.name.trim().charAt(0).toUpperCase() !== state.letterFilter) {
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
      const firstLetter = c.name.trim().charAt(0).toUpperCase();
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

  list.innerHTML = html.join("");
  list.querySelectorAll(".country-card").forEach((btn) => {
    btn.addEventListener("click", () => selectCountry(btn.dataset.num));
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
    document.getElementById("stat-1-value").textContent = curated.tradeVolume;
    document.getElementById("stat-1-sub").textContent = `Balance: ${curated.tradeBalance}`;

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
      .map((s) => `<span class="source-tag">${s}</span>`).join("");

    curatedSection.hidden = false;
    uncuratedSection.hidden = true;

    renderProjects(curated);
    renderTimelineFilters(curated);
    renderTimeline(curated);
    renderChart(curated);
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
    document.getElementById("stat-2-value").textContent = worldInfo?.population ? worldInfo.population.toLocaleString() : "—";
    document.getElementById("stat-2-sub").textContent = "REST Countries baseline";

    document.getElementById("stat-3-label").textContent = "Currency";
    document.getElementById("stat-3-value").textContent = worldInfo?.currency || "—";
    document.getElementById("stat-3-sub").textContent = "Official legal tender";

    document.getElementById("stat-4-label").textContent = "Languages";
    document.getElementById("stat-4-value").textContent = worldInfo?.languages || "—";
    document.getElementById("stat-4-sub").textContent = worldInfo?.area ? `${worldInfo.area.toLocaleString()} km²` : "—";

    document.getElementById("source-tags").innerHTML = `<span class="source-tag">REST Countries API</span><span class="source-tag">world-atlas TopoJSON</span>`;

    curatedSection.hidden = true;
    uncuratedSection.hidden = num === BD_NUMERIC;
  }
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
      <p class="timeline-text">${t.event}</p>
    </div>
  `).join("");
}

function renderChart(country) {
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
      labels: country.tradeTrend.labels,
      datasets: [
        {
          label: "Exports from BD ($B)",
          data: country.tradeTrend.exports,
          backgroundColor: emerald,
          borderColor: emerald,
          borderWidth: 2,
          tension: 0.3,
          borderRadius: isLine ? 0 : 6
        },
        {
          label: "Imports to BD ($B)",
          data: country.tradeTrend.imports,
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
    return `
      <tr data-num="${num}" class="${num === state.selectedNumeric ? "active-row" : ""}">
        <td>${c.name}</td>
        <td>${c.subregion || c.region}</td>
        <td>${c.status}</td>
        <td class="mono">${c.tradeVolume}</td>
        <td class="mono">${c.tradeBalance}</td>
      </tr>
    `;
  }).join("");
  tbody.querySelectorAll("tr").forEach((row) => {
    row.addEventListener("click", () => selectCountry(row.dataset.num));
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
    const ringToPath = (ring) => ring.map((pt, i) => {
      const [x, y] = project(pt);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ") + " Z";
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
      if (!d) return "";
      const worldName = state.worldByNumeric.get(numId)?.name || f.properties?.name || `Country ${numId}`;
      const cls = ["country-path", isBD ? "is-bd" : "", isCurated ? "is-curated" : ""].filter(Boolean).join(" ");
      return `<path class="${cls}" data-num="${numId}" data-label="${worldName}${isCurated ? " • Curated Dossier" : ""}" d="${d}"></path>`;
    }).join("");

    svg.querySelectorAll(".country-path").forEach((pathEl) => {
      pathEl.addEventListener("mousemove", (e) => {
        const rect = container.getBoundingClientRect();
        tooltip.textContent = pathEl.dataset.label;
        tooltip.style.left = `${e.clientX - rect.left}px`;
        tooltip.style.top = `${e.clientY - rect.top}px`;
        tooltip.hidden = false;
      });
      pathEl.addEventListener("mouseleave", () => { tooltip.hidden = true; });
      pathEl.addEventListener("click", () => selectCountry(pathEl.dataset.num));
    });

    syncMapSelection();
  } catch (err) {
    svg.innerHTML = `<text x="480" y="230" text-anchor="middle" fill="#64748b" font-size="14">Offline mode: map borders require internet access. Use the Global Directory on the left.</text>`;
  }
}

function syncMapSelection() {
  document.querySelectorAll("#world-map .country-path").forEach((el) => {
    el.classList.toggle("is-selected", el.dataset.num === state.selectedNumeric);
  });
}

init();
