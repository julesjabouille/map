
/* ============================================================
   GRIST - CARTOGRAPHIE DES RELATIONS INTERNATIONALES
   DESIGN INSPIRE DU DSFR
   ============================================================

   Colonnes Grist :
   Date, Pays, ISO, Catégorie, Organisation,
   Sujets, Niveau, Participants, Contacts, Actions

   Fonctionnalités :
   - Carte du monde interactive
   - Coloration par catégorie
   - Clic sur un pays : historique des rendez-vous
   - Clic sur un rendez-vous : popup détaillé compact
   - Recherche et filtres
   - Navigation vers la ligne Grist
   - Actualisation automatique des données

   GeoJSON : ./data/countries.geojson
   Fond : OpenStreetMap
   ============================================================ */

(() => {
    "use strict";

    // ========================================================
    // 1. CONFIGURATION
    // ========================================================

    const GEOJSON_URL = "./data/countries.geojson";

    const CATEGORY_COLORS = {
        "Élargissement": "#F2D477",
        "Autres pays à forte maturité numérique": "#C7D9D5",
        "Divers": "#F3E1D2",
        "Francophonie": "#FECBCC",
        "Union européenne": "#CACAFB"
    };

    const DEFAULT_COLOR = "#E5E7EB";

    const ISO_KEYS = [
        "ISO_A3",
        "ISO3166-1-Alpha-3",
        "ADM0_A3",
        "iso_a3",
        "ISO3",
        "SOV_A3"
    ];

    const NAME_KEYS = [
        "ADMIN",
        "name",
        "NAME",
        "NAME_EN",
        "formal_en",
        "name_long"
    ];

    const FIELDS = [
        ["Date", "Date"],
        ["Pays", "Pays"],
        ["Catégorie", "Catégorie"],
        ["Organisation", "Organisation"],
        ["Sujets", "Sujets"],
        ["Niveau", "Niveau"],
        ["Participants", "Participants"],
        ["Contacts", "Contacts"],
        ["Actions", "Actions"]
    ];

    // ========================================================
    // 2. VARIABLES
    // ========================================================

    let records = [];
    let countryIndex = new Map();
    let categoryColors = new Map();

    let leafletMap = null;
    let geoLayer = null;

    let selectedIso = null;
    let countryFeatures = new Map();

    const $ = id => document.getElementById(id);

    // ========================================================
    // 3. STYLES GRAPHIQUES - INSPIRATION DSFR
    // ========================================================

    function injectStyles() {

        if ($("dsfr-widget-styles")) return;

        const style = document.createElement("style");
        style.id = "dsfr-widget-styles";

        style.textContent = `

            :root {
                --dsfr-blue: #000091;
                --dsfr-blue-hover: #1212FF;
                --dsfr-text: #161616;
                --dsfr-grey: #666666;
                --dsfr-grey-light: #EEEEEE;
                --dsfr-grey-bg: #F6F6F6;
                --dsfr-border: #DDDDDD;
                --dsfr-white: #FFFFFF;
                --dsfr-radius: 4px;
            }

            #map {
                background: #EAF0F3 !important;
                border-radius: 4px;
                overflow: hidden;
                min-height: 390px;
            }

            .leaflet-container {
                font-family: Marianne, Arial, sans-serif;
                background: #EAF0F3;
            }

            .leaflet-control-zoom a {
                color: var(--dsfr-blue) !important;
            }

            .leaflet-control-attribution {
                font-size: 9px !important;
            }

            /* Statistiques */

            .dsfr-stats {
                display: flex;
                gap: 12px;
                flex-wrap: wrap;
                margin: 12px 0;
            }

            .dsfr-stat {
                background: #F6F6F6;
                border-left: 3px solid #000091;
                padding: 9px 14px;
                min-width: 105px;
                flex: 1;
            }

            .dsfr-stat-value {
                font-size: 21px;
                line-height: 1.3;
                font-weight: 700;
                color: #000091;
            }

            .dsfr-stat-label {
                font-size: 11px;
                color: #666;
                margin-top: 2px;
            }

            /* Légende */

            #legend {
                display: flex;
                flex-wrap: wrap;
                gap: 9px 16px;
                padding: 12px 0;
                font-size: 11px;
                color: #3A3A3A;
            }

            .legend-item {
                display: inline-flex;
                align-items: center;
                gap: 6px;
            }

            .swatch {
                display: inline-block;
                width: 13px;
                height: 13px;
                border-radius: 2px;
                border: 1px solid rgba(0,0,0,.10);
                flex-shrink: 0;
            }

            /* Titres et informations */

            #country-title {
                color: #161616;
                font-size: 19px;
                font-weight: 700;
                margin: 0;
                line-height: 1.4;
            }

            #country-meta {
                color: #666;
                font-size: 12px;
                margin-top: 4px;
            }

            #status {
                color: #666;
                font-size: 11px;
                padding: 5px 0;
            }

            #status.error {
                color: #CE0500;
            }

            #map-hint {
                font-size: 11px;
                color: #666;
                margin: 5px 0 10px;
            }

            /* Filtres */

            #event-search,
            #category-filter {
                box-sizing: border-box;
                width: 100%;
                min-height: 38px;
                border: 1px solid #929292;
                border-radius: 4px;
                background: white;
                color: #161616;
                padding: 7px 10px;
                font-size: 12px;
                font-family: inherit;
            }

            #event-search:focus,
            #category-filter:focus {
                outline: 2px solid #0A76F6;
                outline-offset: 2px;
            }

            .dsfr-filter-row {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 9px;
                margin: 12px 0;
            }

            .dsfr-filter-label {
                display: block;
                font-size: 11px;
                font-weight: 700;
                margin-bottom: 5px;
                color: #3A3A3A;
            }

            /* Boutons */

            #reset-selection {
                background: transparent;
                border: 1px solid #000091;
                color: #000091;
                border-radius: 4px;
                padding: 7px 12px;
                font-size: 11px;
                font-weight: 600;
                cursor: pointer;
            }

            #reset-selection:hover {
                background: #EEEEFF;
            }

            /* Historique */

            #events {
                display: flex;
                flex-direction: column;
                gap: 9px;
                margin-top: 12px;
            }

            .event-card {
                background: #FFFFFF;
                border: 1px solid #DDDDDD;
                border-left: 3px solid #000091;
                border-radius: 3px;
                padding: 11px 13px;
                cursor: pointer;
                transition: background .15s, border-color .15s;
            }

            .event-card:hover {
                background: #F6F6FE;
                border-color: #9292FF;
                border-left-color: #000091;
            }

            .event-card:focus-visible {
                outline: 2px solid #0A76F6;
                outline-offset: 2px;
            }

            .event-top {
                display: flex;
                align-items: center;
                justify-content: space-between;
                flex-wrap: wrap;
                gap: 6px;
                margin-bottom: 6px;
            }

            .event-date {
                font-size: 11px;
                color: #666;
                font-weight: 600;
            }

            .category-pill {
                display: inline-block;
                padding: 3px 7px;
                border-radius: 2px;
                font-size: 10px;
                font-weight: 600;
                color: #242424;
                line-height: 1.4;
            }

            .event-title {
                font-size: 13px;
                line-height: 1.45;
                font-weight: 700;
                color: #161616;
                margin: 3px 0 5px;
            }

            .event-detail {
                font-size: 11px;
                color: #666;
                line-height: 1.5;
                margin-top: 3px;
            }

            .event-action {
                color: #000091;
                font-size: 11px;
                font-weight: 600;
                margin-top: 8px;
            }

            .events.empty {
                background: #F6F6F6;
                border: 1px solid #EEEEEE;
                border-radius: 4px;
                padding: 22px 15px;
                text-align: center;
                color: #666;
                font-size: 12px;
            }

            /* POPUP COMPACT */

            #meeting-modal {
                position: fixed;
                inset: 0;
                z-index: 10000;
                display: none;
                align-items: center;
                justify-content: center;
                padding: 12px;
                background: rgba(0, 0, 0, .48);
            }

            #meeting-modal.visible {
                display: flex;
            }

            .meeting-modal-content {
                width: 100%;
                max-width: 540px;
                max-height: 78vh;
                overflow-y: auto;
                background: #FFFFFF;
                border-radius: 4px;
                box-shadow: 0 8px 32px rgba(0,0,0,.22);
                animation: dsfr-popup-in .16s ease-out;
            }

            @keyframes dsfr-popup-in {
                from {
                    opacity: 0;
                    transform: translateY(8px);
                }
                to {
                    opacity: 1;
                    transform: translateY(0);
                }
            }

            .meeting-modal-header {
                display: flex;
                align-items: flex-start;
                justify-content: space-between;
                gap: 12px;
                padding: 14px 18px 12px;
                border-bottom: 1px solid #DDDDDD;
                background: #FFFFFF;
                position: sticky;
                top: 0;
                z-index: 2;
            }

            .meeting-modal-kicker {
                color: #666;
                font-size: 9px;
                font-weight: 700;
                letter-spacing: .06em;
                text-transform: uppercase;
                margin-bottom: 4px;
            }

            .meeting-modal-header h2 {
                color: #161616;
                font-size: 16px;
                font-weight: 700;
                line-height: 1.4;
                margin: 0;
            }

            .meeting-modal-close {
                width: 29px;
                height: 29px;
                flex-shrink: 0;
                border: 0;
                border-radius: 3px;
                background: #EEEEEE;
                color: #161616;
                font-size: 19px;
                line-height: 1;
                cursor: pointer;
            }

            .meeting-modal-close:hover {
                background: #DDDDDD;
            }

            .meeting-modal-body {
                padding: 7px 18px 12px;
            }

            .meeting-fields-grid {
                display: grid;
                grid-template-columns: 1fr 1fr;
                column-gap: 22px;
            }

            .meeting-field {
                padding: 8px 0;
                border-bottom: 1px solid #EEEEEE;
                min-width: 0;
            }

            .meeting-field.full {
                grid-column: 1 / -1;
            }

            .meeting-field-label {
                color: #666666;
                font-size: 9px;
                font-weight: 700;
                text-transform: uppercase;
                letter-spacing: .04em;
                margin-bottom: 3px;
            }

            .meeting-field-value {
                color: #161616;
                font-size: 11px;
                line-height: 1.5;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
            }

            .meeting-empty {
                color: #929292;
                font-style: italic;
            }

            .meeting-modal-footer {
                position: sticky;
                bottom: 0;
                display: flex;
                justify-content: flex-end;
                gap: 8px;
                padding: 10px 18px;
                border-top: 1px solid #DDDDDD;
                background: #FFFFFF;
            }

            .meeting-grist-button {
                border: 0;
                border-radius: 3px;
                background: #000091;
                color: #FFFFFF;
                padding: 8px 12px;
                font-size: 11px;
                font-weight: 600;
                cursor: pointer;
            }

            .meeting-grist-button:hover {
                background: #1212FF;
            }

            /* Responsive */

            @media (max-width: 550px) {

                .meeting-fields-grid {
                    grid-template-columns: 1fr;
                }

                .meeting-field.full {
                    grid-column: auto;
                }

                .meeting-modal-content {
                    max-height: 90vh;
                }

                .dsfr-filter-row {
                    grid-template-columns: 1fr;
                }

            }

        `;

        document.head.appendChild(style);

    }

    // ========================================================
    // 4. OUTILS
    // ========================================================

    function escapeHTML(value) {
        return String(value ?? "").replace(
            /[&<>"']/g,
            char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[char]
        );
    }

    function cellText(value) {

        if (value === null || value === undefined) {
            return "";
        }

        if (Array.isArray(value)) {

            if (value[0] === "L") {
                return value.slice(1)
                    .map(cellText)
                    .filter(Boolean)
                    .join(", ");
            }

            return value.map(cellText)
                .filter(Boolean)
                .join(", ");
        }

        if (typeof value === "object") {
            return String(value.value ?? value.name ?? "");
        }

        return String(value).trim();
    }

    function parseIsoCodes(value) {

        const raw = cellText(value).toUpperCase();

        return [...new Set(
            raw.match(/\b[A-Z]{3}\b/g) || []
        )];
    }

    function parseDate(value) {

        if (value === null || value === undefined || value === "") {
            return null;
        }

        let date;

        if (typeof value === "number") {

            // Grist stocke les dates en secondes Unix.
            const milliseconds = Math.abs(value) > 1e12
                ? value
                : value * 1000;

            date = new Date(milliseconds);

        } else {

            date = new Date(value);

        }

        return Number.isNaN(date.getTime()) ? null : date;
    }

    function formatDate(value) {

        const date = parseDate(value);

        if (!date) return "Date non renseignée";

        return new Intl.DateTimeFormat("fr-FR", {
            day: "2-digit",
            month: "long",
            year: "numeric"
        }).format(date);
    }

    function getCategory(record) {
        return cellText(
            record["Catégorie"] ?? record["Categorie"]
        );
    }

    function getCountryIso(properties) {

        for (const key of ISO_KEYS) {

            const value = String(
                properties?.[key] ?? ""
            ).toUpperCase();

            if (/^[A-Z]{3}$/.test(value) && value !== "-99") {
                return value;
            }
        }

        return "";
    }

    function getCountryName(properties) {

        for (const key of NAME_KEYS) {
            if (properties?.[key]) {
                return String(properties[key]);
            }
        }

        return "Pays";
    }

    // ========================================================
    // 5. INDEXATION DES RENDEZ-VOUS
    // ========================================================

    function buildCountryIndex() {

        const index = new Map();

        records.forEach(record => {

            parseIsoCodes(record.ISO).forEach(iso => {

                if (!index.has(iso)) {
                    index.set(iso, []);
                }

                index.get(iso).push(record);

            });

        });

        return index;
    }

    function getLatestMeeting(countryRecords) {

        return [...countryRecords].sort((a, b) => {

            const da = parseDate(a.Date)?.getTime() ?? -Infinity;
            const db = parseDate(b.Date)?.getTime() ?? -Infinity;

            return db - da;

        })[0];
    }

    // ========================================================
    // 6. COULEURS ET LEGENDE
    // ========================================================

    function assignCategoryColors() {

        const categories = [
            ...new Set(
                records.map(getCategory).filter(Boolean)
            )
        ].sort((a, b) => a.localeCompare(b, "fr"));

        categoryColors = new Map();

        categories.forEach(category => {

            categoryColors.set(
                category,
                CATEGORY_COLORS[category] || DEFAULT_COLOR
            );

        });

        if ($("category-filter")) {

            $("category-filter").innerHTML =
                '<option value="">Toutes les catégories</option>' +
                categories.map(category => `
                    <option value="${escapeHTML(category)}">
                        ${escapeHTML(category)}
                    </option>
                `).join("");

        }

        if ($("legend")) {

            $("legend").innerHTML = categories.map(category => `
                <span class="legend-item">
                    <span class="swatch"
                        style="background:${categoryColors.get(category)}">
                    </span>
                    ${escapeHTML(category)}
                </span>
            `).join("");

        }
    }

    // ========================================================
    // 7. STYLE DES PAYS
    // ========================================================

    function styleFeature(feature) {

        const iso = getCountryIso(feature.properties);
        const meetings = countryIndex.get(iso) || [];

        const latest = meetings.length
            ? getLatestMeeting(meetings)
            : null;

        const category = latest ? getCategory(latest) : "";
        const selected = selectedIso === iso;

        return {
            color: selected ? "#000091" : "#FFFFFF",
            weight: selected ? 2.2 : 0.8,
            opacity: 1,
            fillColor: categoryColors.get(category) || DEFAULT_COLOR,
            fillOpacity: meetings.length
                ? (selected ? 0.95 : 0.83)
                : 0.28
        };
    }

    function refreshMap() {

        if (geoLayer) {
            geoLayer.setStyle(styleFeature);
        }

        if ($("country-count")) {
            $("country-count").textContent =
                countryIndex.size.toLocaleString("fr-FR");
        }

        if ($("meeting-count")) {
            $("meeting-count").textContent =
                records.length.toLocaleString("fr-FR");
        }
    }

    // ========================================================
    // 8. SELECTION D'UN PAYS
    // ========================================================

    function selectCountry(iso, name) {

        selectedIso = iso;

        const meetings = countryIndex.get(iso) || [];

        $("country-title").textContent = name || "Pays";

        // Pas de code ISO3 affiché.
        $("country-meta").textContent =
            `${meetings.length} rendez-vous enregistré(s)`;

        $("map-hint").textContent =
            `${name} · ${meetings.length} rendez-vous`;

        $("event-search").value = "";
        $("category-filter").value = "";

        renderEvents(meetings);
        refreshMap();
    }

    // ========================================================
    // 9. LISTE DES RENDEZ-VOUS
    // ========================================================

    function renderEvents(countryRecords) {

        const query = $("event-search")
            .value.trim().toLocaleLowerCase("fr");

        const category = $("category-filter").value;

        const filtered = [...countryRecords]

            .filter(record => {

                const content = FIELDS
                    .map(([, key]) => cellText(record[key]))
                    .join(" ")
                    .toLocaleLowerCase("fr");

                return (
                    (!query || content.includes(query)) &&
                    (!category || getCategory(record) === category)
                );
            })

            .sort((a, b) => {

                const da = parseDate(a.Date)?.getTime() ?? -Infinity;
                const db = parseDate(b.Date)?.getTime() ?? -Infinity;

                return db - da;
            });

        if (!filtered.length) {

            $("events").className = "events empty";

            $("events").innerHTML = `
                <p>
                    ${countryRecords.length
                        ? "Aucun rendez-vous ne correspond aux filtres."
                        : "Aucun rendez-vous enregistré pour ce pays."
                    }
                </p>
            `;

            return;
        }

        $("events").className = "events";

        $("events").innerHTML = filtered.map((record, index) => {

            const title =
                cellText(record.Sujets) ||
                cellText(record.Organisation) ||
                "Rendez-vous";

            const categoryName = getCategory(record);

            const color =
                categoryColors.get(categoryName) || DEFAULT_COLOR;

            return `
                <article
                    class="event-card"
                    data-event-index="${index}"
                    tabindex="0"
                    role="button"
                    aria-label="Afficher le détail du rendez-vous">

                    <div class="event-top">
                        <span class="event-date">
                            ${escapeHTML(formatDate(record.Date))}
                        </span>

                        <span class="category-pill"
                            style="background:${color}">
                            ${escapeHTML(categoryName || "Sans catégorie")}
                        </span>
                    </div>

                    <h3 class="event-title">
                        ${escapeHTML(title)}
                    </h3>

                    ${cellText(record.Organisation) ? `
                        <div class="event-detail">
                            ${escapeHTML(cellText(record.Organisation))}
                        </div>
                    ` : ""}

                    <div class="event-action">
                        Consulter le rendez-vous →
                    </div>

                </article>
            `;
        }).join("");

        $("events")
            .querySelectorAll(".event-card")
            .forEach(card => {

                const open = () => {

                    const index = Number(card.dataset.eventIndex);
                    const record = filtered[index];

                    if (record) openMeetingPopup(record);
                };

                card.addEventListener("click", open);

                card.addEventListener("keydown", event => {

                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        open();
                    }
                });
            });
    }

    // ========================================================
    // 10. POPUP COMPACT
    // ========================================================

    function createMeetingPopup() {

        if ($("meeting-modal")) return;

        const modal = document.createElement("div");

        modal.id = "meeting-modal";

        modal.innerHTML = `
            <div class="meeting-modal-content"
                 role="dialog"
                 aria-modal="true"
                 aria-labelledby="meeting-modal-title">

                <div class="meeting-modal-header">

                    <div>
                        <div class="meeting-modal-kicker">
                            Détail du rendez-vous
                        </div>

                        <h2 id="meeting-modal-title">
                            Rendez-vous
                        </h2>
                    </div>

                    <button
                        class="meeting-modal-close"
                        id="meeting-modal-close"
                        aria-label="Fermer la fenêtre">
                        ×
                    </button>

                </div>

                <div class="meeting-modal-body">
                    <div class="meeting-fields-grid"
                         id="meeting-modal-body">
                    </div>
                </div>

                <div class="meeting-modal-footer">
                    <button
                        class="meeting-grist-button"
                        id="meeting-grist-button">
                        Retrouver dans Grist ↗
                    </button>
                </div>

            </div>
        `;

        document.body.appendChild(modal);

        $("meeting-modal-close").addEventListener(
            "click",
            closeMeetingPopup
        );

        modal.addEventListener("click", event => {
            if (event.target === modal) closeMeetingPopup();
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") closeMeetingPopup();
        });
    }

    // ========================================================
    // 11. OUVERTURE DU POPUP
    // ========================================================

    function openMeetingPopup(record) {

        createMeetingPopup();

        const title =
            cellText(record.Sujets) ||
            cellText(record.Organisation) ||
            "Rendez-vous";

        $("meeting-modal-title").textContent = title;

        $("meeting-modal-body").innerHTML =
            FIELDS.map(([label, key]) => {

                let value = record[key];

                if (key === "Date") {
                    value = formatDate(value);
                }

                const display = cellText(value);

                // Les informations longues occupent toute la largeur.
                const fullWidth = [
                    "Sujets",
                    "Participants",
                    "Contacts",
                    "Actions"
                ].includes(key);

                return `
                    <div class="meeting-field ${fullWidth ? "full" : ""}">

                        <div class="meeting-field-label">
                            ${escapeHTML(label)}
                        </div>

                        <div class="meeting-field-value">
                            ${display
                                ? escapeHTML(display)
                                : '<span class="meeting-empty">Non renseigné</span>'
                            }
                        </div>

                    </div>
                `;
            }).join("");

        $("meeting-grist-button").onclick = () => {

            const rowId = Number(record.id);

            if (
                Number.isInteger(rowId) &&
                rowId > 0 &&
                window.grist &&
                typeof window.grist.setCursorPos === "function"
            ) {
                window.grist.setCursorPos({ rowId });
            }
        };

        $("meeting-modal").classList.add("visible");
    }

    // ========================================================
    // 12. FERMETURE DU POPUP
    // ========================================================

    function closeMeetingPopup() {

        const modal = $("meeting-modal");

        if (modal) {
            modal.classList.remove("visible");
        }
    }

    // ========================================================
    // 13. INITIALISATION DE LA CARTE
    // ========================================================

    function initializeMap(geojson) {

        if (leafletMap) {
            leafletMap.remove();
            leafletMap = null;
            geoLayer = null;
            countryFeatures.clear();
        }

        const container = $("map");

        if (!container) {
            throw new Error("Conteneur #map introuvable.");
        }

        if (typeof L === "undefined") {
            throw new Error("Leaflet n'est pas chargé dans index.html.");
        }

        leafletMap = L.map(container, {
            zoomControl: true,
            worldCopyJump: true,
            minZoom: 1,
            maxZoom: 8
        });

        leafletMap.setView([22, 8], 2);

        // Fond cartographique

        L.tileLayer(
            "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
            {
                attribution: '&copy; OpenStreetMap contributors',
                maxZoom: 19
            }
        ).addTo(leafletMap);

        // Frontières des pays

        geoLayer = L.geoJSON(geojson, {

            style: styleFeature,

            onEachFeature: (feature, layer) => {

                const iso = getCountryIso(feature.properties);
                const name = getCountryName(feature.properties);

                if (iso) {
                    countryFeatures.set(iso, {
                        layer,
                        name
                    });
                }

                layer.bindTooltip(
                    escapeHTML(name),
                    {
                        sticky: true,
                        direction: "auto"
                    }
                );

                layer.on("mouseover", () => {

                    if (iso !== selectedIso) {
                        layer.setStyle({
                            weight: 1.8,
                            color: "#000091",
                            fillOpacity: 0.95
                        });

                        layer.bringToFront();
                    }
                });

                layer.on("mouseout", () => {
                    if (geoLayer) {
                        geoLayer.resetStyle(layer);
                    }
                });

                layer.on("click", () => {

                    if (iso) {
                        selectCountry(iso, name);
                    }
                });
            }

        }).addTo(leafletMap);

        setTimeout(() => {
            if (leafletMap) {
                leafletMap.invalidateSize();
            }
        }, 200);

        refreshMap();
    }

    // ========================================================
    // 14. CHARGEMENT DU GEOJSON
    // ========================================================

    async function loadMap() {

        try {

            $("status").textContent =
                "Chargement des frontières des pays…";

            const response = await fetch(GEOJSON_URL, {
                cache: "no-cache"
            });

            if (!response.ok) {
                throw new Error(
                    `Erreur HTTP ${response.status} lors du chargement du GeoJSON`
                );
            }

            const geojson = await response.json();

            if (!Array.isArray(geojson.features)) {
                throw new Error("Fichier GeoJSON invalide.");
            }

            initializeMap(geojson);

            $("status").textContent =
                "Carte chargée. Sélectionnez un pays.";

        } catch (error) {

            console.error("Erreur carte :", error);

            $("status").textContent =
                "Impossible de charger les frontières : " + error.message;

            $("status").classList.add("error");
        }
    }

    // ========================================================
    // 15. RECEPTION DES DONNEES GRIST
    // ========================================================

    function updateRecords(data) {

        records = Array.isArray(data) ? data : [];

        countryIndex = buildCountryIndex();

        assignCategoryColors();

        refreshMap();

        if (selectedIso) {

            const country = countryFeatures.get(selectedIso);

            selectCountry(
                selectedIso,
                country?.name || "Pays"
            );
        }

        $("status").textContent =
            `${records.length.toLocaleString("fr-FR")} rendez-vous chargés depuis Grist.`;
    }

    // ========================================================
    // 16. EVENEMENTS DES FILTRES
    // ========================================================

    $("event-search").addEventListener("input", () => {

        if (selectedIso) {
            renderEvents(countryIndex.get(selectedIso) || []);
        }
    });

    $("category-filter").addEventListener("change", () => {

        if (selectedIso) {
            renderEvents(countryIndex.get(selectedIso) || []);
        }
    });

    // ========================================================
    // 17. REINITIALISATION
    // ========================================================

    $("reset-selection").addEventListener("click", () => {

        selectedIso = null;

        $("country-title").textContent =
            "Sélectionnez un pays";

        $("country-meta").textContent =
            "L'historique des rendez-vous apparaîtra ici.";

        $("map-hint").textContent =
            "Cliquez sur un pays pour consulter son historique.";

        $("event-search").value = "";
        $("category-filter").value = "";

        $("events").className = "events empty";

        $("events").innerHTML = `
            <p>
                Choisissez un pays sur la carte pour afficher
                ses rendez-vous.
            </p>
        `;

        refreshMap();
    });

    // ========================================================
    // 18. DEMARRAGE
    // ========================================================

    function start() {

        injectStyles();

        // Connexion à Grist

        if (window.grist) {

            grist.ready({
                requiredAccess: "read table"
            });

            grist.onRecords(updateRecords);

        } else {

            $("status").textContent =
                "Mode aperçu : ajoutez le widget dans Grist pour charger les données.";

        }

        loadMap();
    }

    start();

})();
