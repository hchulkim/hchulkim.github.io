// travelmap: draws an interactive map of places from a CSV, one dot per city.
// Loaded by the {{< travelmap >}} shortcode; options arrive in data-options.
// CSV columns: date, city, country, lat, lon, type, note, link (only lat/lon
// and city are required). See README.md.
(() => {
  const CDN = "https://cdn.jsdelivr.net/npm/";

  // name -> [center lon, center lat, [west, south, east, north]]; null = whole world
  const REGIONS = {
    "World": null,
    "North America": [-98, 40, [-128, 22, -65, 52]],
    "South America": [-60, -20, [-82, -56, -34, 13]],
    "Europe": [10, 50, [-11, 35, 30, 62]],
    "Africa": [20, 2, [-18, -35, 52, 37]],
    "Middle East": [45, 28, [30, 12, 60, 42]],
    "East Asia": [125, 33, [100, 18, 145, 46]],
    "Southeast Asia": [110, 8, [92, -10, 128, 24]],
    "Oceania": [145, -30, [112, -47, 179, -10]],
    "Korea": [127.8, 36.4, [124.5, 33, 131, 38.7]]
  };
  const DEFAULT_COLORS = ["#4e79a7", "#f28e2b", "#e15759", "#76b7b2", "#59a14f",
    "#edc948", "#b07aa1", "#ff9da7", "#9c755f", "#bab0ac"];

  // "a:b, c:d" -> [["a","b"], ["c","d"]]
  const pairs = (s, sep) => (s || "").split(",").map(x => x.trim()).filter(Boolean)
    .map(x => { const i = x.indexOf(sep); return [x.slice(0, i).trim(), x.slice(i + 1).trim()]; });
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c =>
    ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"})[c]);

  let libs;
  const loadLibs = () => libs ??= Promise.all([
    import(CDN + "d3@7/+esm"),
    import(CDN + "@observablehq/plot@0.6/+esm"),
    import(CDN + "topojson-client@3/+esm"),
    fetch(CDN + "world-atlas@2/countries-110m.json").then(r => r.json())
  ]).then(([d3, Plot, topojson, world]) => ({
    d3, Plot,
    land: topojson.feature(world, world.objects.land),
    borders: topojson.mesh(world, world.objects.countries, (a, b) => a !== b)
  }));

  async function render(el) {
    const opt = JSON.parse(el.dataset.options);
    const {d3, Plot, land, borders} = await loadLibs();
    const unit = opt.unit || "visit";
    const plural = n => `${n} ${unit}${n === 1 ? "" : "s"}`;

    // ---- data ---------------------------------------------------------
    const aliases = new Map(pairs(opt.aliases, "=").map(([k, v]) => [k.toLowerCase(), v]));
    const fixedColors = new Map(pairs(opt.colors, ":"));
    const text = await fetch(opt.data).then(r => {
      if (!r.ok) throw new Error(`could not load ${opt.data} (${r.status})`);
      return r.text();
    });
    const all = d3.csvParse(text).map(d => {
      const raw = (d.type ?? "").trim();
      return {
        ...d,
        lat: d.lat === "" ? NaN : +d.lat,
        lon: d.lon === "" ? NaN : +d.lon,
        year: +String(d.date ?? "").slice(0, 4) || null,
        type: aliases.get(raw.toLowerCase()) ?? (raw || "Other")
      };
    });
    const rows = all.filter(d => Number.isFinite(d.lat) && Number.isFinite(d.lon));
    const unmapped = all.length - rows.length;

    // Types in the order given by `colors`, then alphabetically
    const order = [...fixedColors.keys()];
    const rank = t => (order.indexOf(t) + 1 || 999);
    const types = [...new Set(rows.map(d => d.type))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    const spare = DEFAULT_COLORS.filter(c => ![...fixedColors.values()].includes(c));
    const color = new Map(types.map(t => [t, fixedColors.get(t)]));
    types.filter(t => !color.get(t)).forEach((t, i) => color.set(t, spare[i % spare.length]));

    const years = d3.extent(rows, d => d.year).filter(Boolean);
    const regionNames = (opt.regions || "World,North America,Europe,East Asia")
      .split(",").map(s => s.trim()).filter(r => r in REGIONS);
    const showControls = opt.filters !== "false";

    // ---- controls -----------------------------------------------------
    const state = {region: regionNames[0], from: years[0], to: years[1], types: new Set(types)};
    const yearOptions = years.length ? d3.range(years[0], years[1] + 1) : [];
    const yearSelect = (name, value) => `<select data-k="${name}">` +
      yearOptions.map(y => `<option ${y === value ? "selected" : ""}>${y}</option>`).join("") + "</select>";
    el.innerHTML = `
      <div class="travelmap-controls" ${showControls ? "" : "hidden"}>
        ${regionNames.length > 1 ? `<span>View</span><span>${regionNames.map((r, i) =>
          `<label><input type="radio" name="${el.id}-region" value="${esc(r)}" ${i ? "" : "checked"}> ${esc(r)}</label>`).join("")}</span>` : ""}
        ${yearOptions.length > 1 ? `<span>Years</span><span>${yearSelect("from", years[0])} to ${yearSelect("to", years[1])}</span>` : ""}
        <span>Type</span><span>${types.map(t =>
          `<label><input type="checkbox" value="${esc(t)}" checked><span class="travelmap-swatch" style="background:${color.get(t)}"></span>${esc(t)}</label>`).join("")}</span>
      </div>
      <div class="travelmap-stats"></div>
      <div class="travelmap-plot"></div>
      <p class="travelmap-hint"></p>
      ${opt.table === "false" ? "" : `<details><summary>List of ${unit}s</summary><div class="travelmap-table"></div></details>`}`;

    el.querySelectorAll("input[type=radio]").forEach(i => i.onchange = () => { state.region = i.value; draw(); });
    el.querySelectorAll("input[type=checkbox]").forEach(i => i.onchange = () => {
      i.checked ? state.types.add(i.value) : state.types.delete(i.value); draw();
    });
    el.querySelectorAll("select").forEach(s => s.onchange = () => { state[s.dataset.k] = +s.value; draw(); });

    // ---- drawing ------------------------------------------------------
    function draw() {
      const lo = Math.min(state.from, state.to), hi = Math.max(state.from, state.to);
      const shown = rows.filter(d => state.types.has(d.type) && (!d.year || (d.year >= lo && d.year <= hi)));

      // One dot per city; colour = most frequent type there
      const cities = d3.flatRollup(shown, v => {
        const byType = d3.rollups(v, w => w.length, d => d.type).sort((a, b) => b[1] - a[1]);
        const links = v.map(d => d.link).filter(Boolean);
        return {
          city: v[0].city, country: v[0].country, lat: v[0].lat, lon: v[0].lon,
          count: v.length, type: byType[0][0], link: links[links.length - 1] || null,
          byType: byType.map(([t, n]) => `${t} ${n}`).join(", "),
          dates: v.map(d => d.date).filter(Boolean).sort().join(", ") || null,
          notes: [...new Set(v.map(d => d.note).filter(Boolean))].join("; ") || null
        };
      }, d => `${d.city}|${d.country}`).map(d => d[1]).sort((a, b) => b.count - a.count);

      const nCountries = new Set(cities.map(d => d.country)).size;
      el.querySelector(".travelmap-stats").innerHTML =
        `<strong>${plural(shown.length)}</strong> · <strong>${cities.length}</strong> ${cities.length === 1 ? "city" : "cities"} · ` +
        `<strong>${nCountries}</strong> ${nCountries === 1 ? "country" : "countries"}`;

      const r = REGIONS[state.region];
      const projection = !r ? {type: "equal-earth", domain: land} : {
        type: "azimuthal-equal-area", rotate: [-r[0], -r[1]],
        domain: {type: "MultiPoint", coordinates: [[r[2][0], r[2][1]], [r[2][2], r[2][1]], [r[2][2], r[2][3]], [r[2][0], r[2][3]]]}
      };
      const width = el.clientWidth || 800;
      const labelled = r ? cities : cities.slice(0, +(opt.labels ?? 15));
      const hasLinks = cities.some(d => d.link);

      const svg = Plot.plot({
        width, height: Math.round(width * (r ? 0.6 : 0.52)), projection,
        r: {type: "sqrt", range: [0, 22], domain: [0, Math.max(20, d3.max(cities, d => d.count) ?? 0)]},
        color: {domain: types, range: types.map(t => color.get(t))},
        marks: [
          Plot.geo(land, {fill: "currentColor", fillOpacity: 0.09, clip: "frame"}),
          Plot.geo(borders, {stroke: "currentColor", strokeOpacity: 0.25, strokeWidth: 0.5, clip: "frame"}),
          Plot.dot(cities, {
            x: "lon", y: "lat", r: "count", fill: "type", fillOpacity: 0.85,
            stroke: "white", strokeWidth: 1, clip: "frame",
            channels: {City: "city", Country: "country", [unit[0].toUpperCase() + unit.slice(1) + "s"]: "count",
              Types: "byType", Dates: "dates", Notes: "notes"},
            tip: {format: {x: false, y: false, r: false, fill: false}}
          }),
          Plot.text(labelled, {
            x: "lon", y: "lat", text: d => `${d.city} ${d.count}`, dx: 8, textAnchor: "start",
            fontSize: 11, fill: "currentColor", clip: "frame", className: "travelmap-label"
          })
        ]
      });
      if (hasLinks) {
        svg.dataset.hasLinks = "";
        svg.addEventListener("click", () => {
          const d = svg.value;
          if (d && d.link) window.location.href = new URL(d.link, document.baseURI).href;
        });
      }
      el.querySelector(".travelmap-plot").replaceChildren(svg);

      el.querySelector(".travelmap-hint").textContent = [
        hasLinks ? "Click a dot to see photos or details." : "",
        unmapped ? `${plural(unmapped)} not shown on the map (no location yet).` : ""
      ].filter(Boolean).join(" ");

      const table = el.querySelector(".travelmap-table");
      if (table) {
        const list = shown.slice().sort((a, b) => d3.descending(a.date, b.date));
        table.innerHTML = `<table><thead><tr><th>Date</th><th>City</th><th>Country</th><th>Type</th><th>Note</th></tr></thead><tbody>` +
          list.map(d => `<tr><td>${esc(d.date)}</td><td>${d.link ? `<a href="${esc(d.link)}">${esc(d.city)}</a>` : esc(d.city)}</td>` +
            `<td>${esc(d.country)}</td><td>${esc(d.type)}</td><td>${esc(d.note)}</td></tr>`).join("") + "</tbody></table>";
      }
    }

    draw();
    let lastWidth = el.clientWidth;
    new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - lastWidth) > 30) { lastWidth = el.clientWidth; draw(); }
    }).observe(el);
  }

  document.querySelectorAll(".travelmap").forEach((el, i) => {
    el.id ||= `travelmap-${i + 1}`;
    render(el).catch(err => {
      el.innerHTML = `<div class="travelmap-error">Map could not load: ${esc(err.message)}</div>`;
      console.error(err);
    });
  });
})();
