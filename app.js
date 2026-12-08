/* Widget Grist - carte des pays et historique des réunions.
 * Règle d'affichage : la couleur d'un pays correspond à la catégorie
 * de sa réunion la plus récente. Modifiable dans latestEventForCountry().
 */
(() => {
  "use strict";

  const GEOJSON_URL = "https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson";
  const CATEGORY_COLORS = [
    "#1d4ed8", "#0f766e", "#b45309", "#7c3aed", "#be123c",
    "#0369a1", "#4d7c0f", "#a21caf", "#c2410c", "#475569",
    "#0e7490", "#6d28d9"
  ];
  const FALLBACK_COLOR = "#dbe3ec";
  const COUNTRY_ISO_KEYS = ["ISO_A3", "ISO3166-1-Alpha-3", "ADM0_A3", "iso_a3", "ISO3", "SOV_A3"];
  const COUNTRY_NAME_KEYS = ["ADMIN", "name", "NAME", "NAME_EN", "formal_en", "name_long"];

  let records = [];
  let countryIndex = new Map();
  let map;
  let geoLayer;
  let selectedIso = null;
  let categoryColors = new Map();
  let countryFeatures = new Map();

  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[c]);

  function cellText(value) {
    if (value === null || value === undefined) return "";
    if (Array.isArray(value)) {
      // Grist ChoiceList may be represented as ["L", "value1", "value2"].
      if (value[0] === "L") return value.slice(1).map(cellText).filter(Boolean).join(", ");
      return value.map(cellText).filter(Boolean).join(", ");
    }
    if (typeof value === "object") return String(value.value ?? value.name ?? "");
    return String(value).trim();
  }

  function parseIsoCodes(value) {
    const raw = Array.isArray(value) ? value.map(cellText).join(" ") : cellText(value);
    return [...new Set((raw.toUpperCase().match(/\b[A-Z]{3}\b/g) || []))];
  }

  function parseDate(value) {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value === "number") {
      // Grist Date columns are stored as days since 1970-01-01.
      const d = new Date(Date.UTC(1970, 0, 1) + value * 86400000);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function formatDate(value) {
    const d = parseDate(value);
    return d ? new Intl.DateTimeFormat("fr-FR", {day:"2-digit", month:"long", year:"numeric"}).format(d) : "Date non renseignée";
  }

  function getIso(properties) {
    for (const key of COUNTRY_ISO_KEYS) {
      const value = String(properties?.[key] ?? "").toUpperCase();
      if (/^[A-Z]{3}$/.test(value) && value !== "-99") return value;
    }
    return "";
  }

  function getCountryName(properties) {
    for (const key of COUNTRY_NAME_KEYS) {
      if (properties?.[key]) return String(properties[key]);
    }
    return "Pays";
  }

  function categoryOf(record) {
    return cellText(record.Catégorie ?? record.Categorie);
  }

  function latestEventForCountry(countryRecords) {
    // Une réunion sans date est considérée comme plus ancienne qu'une réunion datée.
    return [...countryRecords].sort((a, b) => {
      const da = parseDate(a.Date)?.getTime() ?? -Infinity;
      const db = parseDate(b.Date)?.getTime() ?? -Infinity;
      return db - da;
    })[0];
  }

  function buildCountryIndex() {
    const index = new Map();
    for (const record of records) {
      const codes = parseIsoCodes(record.ISO);
      for (const iso of codes) {
        if (!index.has(iso)) index.set(iso, []);
        index.get(iso).push(record);
      }
    }
    return index;
  }

  function assignCategoryColors() {
    const categories = [...new Set(records.map(categoryOf).filter(Boolean))].sort((a,b) => a.localeCompare(b, "fr"));
    categoryColors = new Map(categories.map((category, i) => [category, CATEGORY_COLORS[i % CATEGORY_COLORS.length]]));
    $("category-filter").innerHTML = '<option value="">Toutes les catégories</option>' +
      categories.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    $("legend").innerHTML = categories.map(c =>
      `<span class="legend-item"><span class="swatch" style="background:${categoryColors.get(c)}"></span>${esc(c)}</span>`
    ).join("") + (categories.length ? "" : '<span class="legend-item">Aucune catégorie renseignée</span>');
  }

  function styleFeature(feature) {
    const iso = getIso(feature.properties);
    const rows = countryIndex.get(iso) || [];
    const latest = rows.length ? latestEventForCountry(rows) : null;
    const category = latest ? categoryOf(latest) : "";
    const isSelected = selectedIso === iso;
    return {
      color: isSelected ? "#0f172a" : "#ffffff",
      weight: isSelected ? 2.4 : 0.8,
      opacity: 1,
      fillColor: categoryColors.get(category) || FALLBACK_COLOR,
      fillOpacity: rows.length ? (isSelected ? 0.95 : 0.78) : 0.38
    };
  }

  function refreshMap() {
    if (geoLayer) geoLayer.setStyle(styleFeature);
    const index = countryIndex;
    $("country-count").textContent = index.size.toLocaleString("fr-FR");
    $("meeting-count").textContent = records.length.toLocaleString("fr-FR");
  }

  function selectCountry(iso, name) {
    selectedIso = iso;
    const index = countryIndex;
    const countryRecords = index.get(iso) || [];
    $("country-title").textContent = name || iso;
    $("country-meta").textContent = `${iso} · ${countryRecords.length} réunion${countryRecords.length > 1 ? "s" : ""} recensée${countryRecords.length > 1 ? "s" : ""}`;
    $("map-hint").textContent = `${name || iso} — ${countryRecords.length} événement(s)`;
    renderEvents(countryRecords);
    refreshMap();
  }

  function renderEvents(countryRecords) {
    const query = $("event-search").value.trim().toLocaleLowerCase("fr");
    const category = $("category-filter").value;
    const filtered = [...countryRecords].filter(r => {
      const haystack = ["Date","Pays","Catégorie","Organisation","Sujets","Niveau","Participants","Contacts","Actions"]
        .map(k => cellText(r[k])).join(" ").toLocaleLowerCase("fr");
      return (!query || haystack.includes(query)) && (!category || categoryOf(r) === category);
    }).sort((a,b) => (parseDate(b.Date)?.getTime() ?? -Infinity) - (parseDate(a.Date)?.getTime() ?? -Infinity));

    if (!filtered.length) {
      $("events").className = "events empty";
      $("events").innerHTML = `<p>${countryRecords.length ? "Aucun événement ne correspond aux filtres." : "Aucune réunion enregistrée pour ce pays."}</p>`;
      return;
    }
    $("events").className = "events";
    $("events").innerHTML = filtered.map(r => {
      const title = cellText(r.Sujets) || cellText(r.Organisation) || "Réunion";
      const categoryText = categoryOf(r) || "Catégorie non renseignée";
      const detail = (label, key) => {
        const value = cellText(r[key]);
        return value ? `<div class="event-detail"><b>${label} :</b> ${esc(value)}</div>` : "";
      };
      return `<article class="event-card" data-row-id="${esc(r.id ?? "")}" tabindex="0" role="button" aria-label="Ouvrir la réunion du ${esc(formatDate(r.Date))}">
        <div class="event-top"><span class="event-date">${esc(formatDate(r.Date))}</span><span class="category-pill" style="background:${categoryColors.get(categoryText) || "#eef2f7"}22">${esc(categoryText)}</span></div>
        <h3 class="event-title">${esc(title)}</h3>
        ${detail("Organisation", "Organisation")}
        ${detail("Niveau", "Niveau")}
        ${detail("Participants", "Participants")}
        ${detail("Contacts", "Contacts")}
        ${detail("Actions", "Actions")}
      </article>`;
    }).join("");

    $("events").querySelectorAll(".event-card").forEach(card => {
      const activate = () => {
        const rowId = Number(card.dataset.rowId);
        if (Number.isInteger(rowId) && rowId > 0 && window.grist?.setCursorPos) {
          window.grist.setCursorPos({rowId});
        }
      };
      card.addEventListener("click", activate);
      card.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activate(); } });
    });
  }

  function initializeMap(geojson) {
    map = L.map("map", {zoomControl:true, worldCopyJump:true, minZoom:1}).setView([22, 8], 2);
    L.tileLayer("https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      subdomains:"abcd", maxZoom:19
    }).addTo(map);

    geoLayer = L.geoJSON(geojson, {
      style: styleFeature,
      onEachFeature: (feature, layer) => {
        const iso = getIso(feature.properties);
        const name = getCountryName(feature.properties);
        if (iso) countryFeatures.set(iso, {layer, name});
        layer.bindTooltip(`${name}${iso ? " (" + iso + ")" : ""}`, {sticky:true});
        layer.on("click", () => { if (iso) selectCountry(iso, name); });
      }
    }).addTo(map);
    refreshMap();
  }

  function showError(message) {
    $("status").textContent = message;
    $("status").classList.add("error");
  }

  async function loadMap() {
    try {
      const response = await fetch(GEOJSON_URL);
      if (!response.ok) throw new Error(`Erreur GeoJSON (${response.status})`);
      initializeMap(await response.json());
    } catch (error) {
      showError("Impossible de charger les frontières des pays. Vérifiez la connexion internet.");
      console.error(error);
    }
  }

  function updateRecords(data) {
    records = Array.isArray(data) ? data : [];
    countryIndex = buildCountryIndex();
    assignCategoryColors();
    refreshMap();
    if (selectedIso) {
      const feature = countryFeatures.get(selectedIso);
      selectCountry(selectedIso, feature?.name || selectedIso);
    } else {
      $("status").textContent = `${records.length} ligne(s) reçue(s) depuis Grist. Cliquez sur un pays pour afficher son historique.`;
    }
  }

  $("event-search").addEventListener("input", () => {
    if (selectedIso) renderEvents(countryIndex.get(selectedIso) || []);
  });
  $("category-filter").addEventListener("change", () => {
    if (selectedIso) renderEvents(countryIndex.get(selectedIso) || []);
  });
  $("reset-selection").addEventListener("click", () => {
    selectedIso = null;
    $("country-title").textContent = "Sélectionnez un pays";
    $("country-meta").textContent = "Les événements associés apparaîtront ici.";
    $("map-hint").textContent = "Cliquez sur un pays pour consulter son historique.";
    $("events").className = "events empty";
    $("events").innerHTML = '<div class="empty-icon">◎</div><p>Choisissez un pays sur la carte pour afficher les réunions correspondantes.</p>';
    refreshMap();
  });

  // Grist transmet les lignes de la table choisie dans le panneau "Données".
  if (window.grist) {
    grist.ready({requiredAccess: "read table"});
    grist.onRecords(updateRecords);
  } else {
    $("status").textContent = "Aperçu hors Grist : ajoutez ce widget dans un document Grist pour charger les réunions.";
  }
  loadMap();
})();
