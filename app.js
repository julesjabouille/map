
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
   - Clic sur un rendez-vous : modale détaillée DSFR
   - Bouton Modifier pour éditer un événement dans Grist
   - Recherche dans les événements
   - Création d’un événement dans Grist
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
        "Élargissement": "#9273DB",
        "Autres pays à forte maturité numérique": "#399B87",
        "Divers": "#E99A55",
        "Francophonie": "#E96B78",
        "Union européenne": "#1A5FB4"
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
        ["Categorie", "Categorie"],
        ["Organisation", "Organisation"],
        ["Sujets", "Sujets"],
        ["Niveau", "Niveau"],
        ["Participants2", "Participants"],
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
    let selectedCountryName = "";
    let countryFeatures = new Map();

    let referenceData = {
        pays: [],
        categories: [],
        sujets: []
    };

    let activeMeetingRecord = null;
    let editingRecordId = null;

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

            #event-search {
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

            #event-search:focus {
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

            #events { margin-top: 12px; }
            .events-list { display: flex; flex-direction: column; gap: 9px; }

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

            /* MODALE DETAIL EVENEMENT — DSFR PASTEL */

            #meeting-modal {
                position: fixed;
                inset: 0;
                z-index: 10000;
                display: none;
                align-items: center;
                justify-content: center;
                padding: 18px;
                background: rgba(88, 98, 140, .28);
                backdrop-filter: blur(2px);
            }

            #meeting-modal.visible {
                display: flex;
            }

            .meeting-modal-content {
                display: flex;
                flex-direction: column;
                width: 100%;
                max-width: 620px;
                max-height: min(88vh, 760px);
                overflow: hidden;
                background:
                    linear-gradient(180deg, #F7F8FF 0%, #FFFFFF 42%, #FBFCFF 100%);
                border: 1px solid #D5DBF2;
                border-radius: 12px;
                box-shadow:
                    0 1px 0 rgba(255, 255, 255, .75) inset,
                    0 18px 48px rgba(70, 84, 150, .16);
                animation: dsfr-popup-in .2s ease-out;
                font-family: Marianne, Arial, sans-serif;
            }

            @keyframes dsfr-popup-in {
                from {
                    opacity: 0;
                    transform: translateY(10px) scale(.985);
                }
                to {
                    opacity: 1;
                    transform: translateY(0) scale(1);
                }
            }

            .meeting-modal-header {
                display: flex;
                align-items: flex-start;
                justify-content: space-between;
                gap: 16px;
                padding: 22px 24px 18px;
                border-bottom: 1px solid #E3E7F7;
                background: linear-gradient(135deg, #EEF1FF 0%, #F8F7FF 55%, #F4FBFF 100%);
                position: sticky;
                top: 0;
                z-index: 2;
            }

            .meeting-modal-kicker {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                color: #5B6BC6;
                font-size: 11px;
                font-weight: 700;
                letter-spacing: .08em;
                text-transform: uppercase;
                margin-bottom: 8px;
            }

            .meeting-modal-header h2 {
                color: #1E1E4F;
                font-size: 21px;
                font-weight: 700;
                line-height: 1.3;
                margin: 0;
            }

            .meeting-modal-meta {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: 8px;
                margin-top: 12px;
            }

            .meeting-modal-date {
                display: inline-flex;
                align-items: center;
                min-height: 28px;
                padding: 0 10px;
                border-radius: 999px;
                background: #FFFFFF;
                border: 1px solid #D9DEF2;
                color: #4A5080;
                font-size: 12px;
                font-weight: 600;
            }

            .meeting-modal-badge {
                display: inline-block;
                padding: 4px 10px;
                border-radius: 999px;
                font-size: 11px;
                font-weight: 700;
                color: #2F3558;
                line-height: 1.4;
                max-width: 100%;
                overflow-wrap: anywhere;
                border: 1px solid rgba(255, 255, 255, .55);
                box-shadow: 0 1px 0 rgba(255, 255, 255, .35) inset;
            }

            .meeting-modal-close {
                width: 40px;
                height: 40px;
                flex-shrink: 0;
                border: 1px solid #D7DCF2;
                border-radius: 10px;
                background: rgba(255, 255, 255, .72);
                color: #4A5080;
                font-size: 22px;
                line-height: 1;
                cursor: pointer;
            }

            .meeting-modal-close:hover {
                background: #FFFFFF;
                border-color: #B8C0EA;
            }

            .meeting-modal-close:focus-visible {
                outline: 2px solid #6A6AF4;
                outline-offset: 2px;
            }

            .meeting-modal-body {
                flex: 1;
                overflow-y: auto;
                padding: 14px 24px 20px;
                background: transparent;
            }

            .meeting-fields-grid {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 12px;
            }

            .meeting-field {
                padding: 12px 14px;
                min-width: 0;
                border: 1px solid #E6EAF8;
                border-radius: 10px;
                background: rgba(255, 255, 255, .78);
            }

            .meeting-field.full {
                grid-column: 1 / -1;
            }

            .meeting-field-label {
                color: #6B73A3;
                font-size: 11px;
                font-weight: 700;
                letter-spacing: .02em;
                margin-bottom: 5px;
            }

            .meeting-field-value {
                color: #242742;
                font-size: 14px;
                line-height: 1.55;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
            }

            .meeting-empty {
                color: #8B91B5;
                font-style: italic;
            }

            .meeting-modal-footer {
                display: flex;
                justify-content: flex-end;
                flex-wrap: wrap;
                gap: 10px;
                padding: 14px 20px 16px;
                border-top: 1px solid #E3E7F7;
                background: linear-gradient(180deg, #F4F6FF 0%, #EEF2FF 100%);
            }

            .meeting-btn {
                min-height: 40px;
                border-radius: 8px;
                padding: 0 14px;
                font: 700 13px Marianne, Arial, sans-serif;
                cursor: pointer;
                transition: background .15s, border-color .15s, color .15s;
            }

            .meeting-btn:focus-visible {
                outline: 2px solid #6A6AF4;
                outline-offset: 2px;
            }

            .meeting-btn-secondary {
                border: 1px solid #C7CEED;
                background: #FFFFFF;
                color: #3F4EA8;
            }

            .meeting-btn-secondary:hover {
                background: #F5F6FF;
                border-color: #A9B3E8;
            }

            .meeting-btn-soft {
                border: 1px solid #B8C4F0;
                background: #E8EEFF;
                color: #000091;
            }

            .meeting-btn-soft:hover {
                background: #DDE6FF;
                border-color: #9AAAE8;
            }

            .meeting-btn-soft.is-copied {
                background: #E8F7EF;
                border-color: #9ED0B4;
                color: #18753C;
            }

            .meeting-btn-primary {
                border: 1px solid #000091;
                background: #000091;
                color: #FFFFFF;
            }

            .meeting-btn-primary:hover {
                background: #1212FF;
                border-color: #1212FF;
            }

            .meeting-btn-primary:disabled,
            .meeting-btn-soft:disabled {
                opacity: .55;
                cursor: not-allowed;
            }

            /* Création d'un événement */

            .events-toolbar {
                display: flex;
                justify-content: flex-end;
                margin: 12px 0 4px;
            }

            .new-event-button {
                display: inline-flex;
                align-items: center;
                gap: 7px;
                border: 0;
                border-radius: 4px;
                background: #000091;
                color: #FFFFFF;
                padding: 9px 13px;
                font: 600 12px Marianne, Arial, sans-serif;
                cursor: pointer;
            }

            .new-event-button:hover { background: #1212FF; }
            .new-event-button:disabled { opacity: .55; cursor: wait; }

            #new-event-modal {
                position: fixed;
                inset: 0;
                z-index: 11000;
                display: none;
                align-items: center;
                justify-content: center;
                padding: 12px;
                background: rgba(0,0,0,.48);
            }

            #new-event-modal.visible { display: flex; }

            .new-event-content {
                width: 100%;
                max-width: 650px;
                max-height: 88vh;
                overflow-y: auto;
                background: #FFFFFF;
                border-radius: 4px;
                box-shadow: 0 8px 32px rgba(0,0,0,.22);
            }

            .new-event-header {
                position: sticky;
                top: 0;
                z-index: 2;
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 15px 20px;
                border-bottom: 1px solid #DDDDDD;
                background: #FFFFFF;
            }

            .new-event-header h2 {
                margin: 0;
                color: #161616;
                font-size: 17px;
            }

            .new-event-form {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 13px 18px;
                padding: 17px 20px;
            }

            .new-event-field { min-width: 0; }
            .new-event-field.full { grid-column: 1 / -1; }
            .new-event-field label {
                display: block;
                margin-bottom: 5px;
                color: #3A3A3A;
                font-size: 11px;
                font-weight: 700;
            }

            .new-event-field input,
            .new-event-field select,
            .new-event-field textarea {
                box-sizing: border-box;
                width: 100%;
                min-height: 38px;
                border: 1px solid #929292;
                border-radius: 4px;
                padding: 8px 10px;
                color: #161616;
                background: #FFFFFF;
                font: 12px Marianne, Arial, sans-serif;
            }

            .new-event-field select[multiple] { min-height: 112px; }
            .new-event-field textarea { min-height: 76px; resize: vertical; }
            .new-event-field input:focus,
            .new-event-field select:focus,
            .new-event-field textarea:focus {
                outline: 2px solid #0A76F6;
                outline-offset: 1px;
            }

            .new-event-help { margin-top: 4px; color: #666; font-size: 10px; }
            .new-event-error { grid-column: 1 / -1; color: #CE0500; font-size: 11px; }
            .new-event-footer {
                position: sticky;
                bottom: 0;
                display: flex;
                justify-content: flex-end;
                gap: 9px;
                padding: 12px 20px;
                border-top: 1px solid #DDDDDD;
                background: #FFFFFF;
            }

            .new-event-cancel,
            .new-event-save {
                border-radius: 4px;
                padding: 9px 14px;
                font-size: 11px;
                font-weight: 700;
                cursor: pointer;
            }
            .new-event-cancel { border: 1px solid #000091; color: #000091; background: white; }
            .new-event-save { border: 1px solid #000091; color: white; background: #000091; }
            .new-event-save:disabled { opacity: .55; cursor: wait; }

            /* Responsive */

            @media (max-width: 550px) {

                .meeting-fields-grid {
                    grid-template-columns: 1fr;
                }

                .meeting-field.full {
                    grid-column: auto;
                }

                .meeting-modal-content {
                    max-height: 94vh;
                }

                .meeting-modal-header,
                .meeting-modal-body,
                .meeting-modal-footer {
                    padding-left: 16px;
                    padding-right: 16px;
                }

                .meeting-modal-header h2 {
                    font-size: 18px;
                }

                .meeting-modal-footer {
                    flex-direction: column-reverse;
                }

                .meeting-btn {
                    width: 100%;
                }

                .new-event-form { grid-template-columns: 1fr; }
                .new-event-field.full { grid-column: auto; }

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
            record["Categorie"] ?? record["Categorie"]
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
        selectedCountryName = name || "Pays";

        const meetings = countryIndex.get(iso) || [];

        $("country-title").textContent = selectedCountryName;
        $("country-meta").textContent = `${meetings.length} rendez-vous enregistré(s)`;
        $("map-hint").textContent = `${selectedCountryName} · ${meetings.length} rendez-vous`;
        $("event-search").value = "";

        renderEvents(meetings);
        refreshMap();
    }

    // ========================================================
    // 9. LISTE DES RENDEZ-VOUS
    // ========================================================

    function renderEvents(countryRecords) {

        const query = $("event-search").value.trim().toLocaleLowerCase("fr");
        const filtered = [...countryRecords]
            .filter(record => {
                const content = FIELDS
                    .map(([, key]) => cellText(record[key]))
                    .join(" ")
                    .toLocaleLowerCase("fr");
                return !query || content.includes(query);
            })
            .sort((a, b) => {
                const da = parseDate(a.Date)?.getTime() ?? -Infinity;
                const db = parseDate(b.Date)?.getTime() ?? -Infinity;
                return db - da;
            });

        const events = $("events");
        events.className = "events";
        events.innerHTML = `
            <div class="events-toolbar">
                <button type="button" class="new-event-button" id="open-new-event">
                    <span aria-hidden="true">＋</span> Nouvel événement
                </button>
            </div>
            <div id="event-cards"></div>
        `;

        $("open-new-event").addEventListener("click", openNewEventModal);

        const cards = $("event-cards");
        if (!filtered.length) {
            cards.className = "events empty";
            cards.innerHTML = `<p>${countryRecords.length
                ? "Aucun rendez-vous ne correspond à la recherche."
                : "Aucun rendez-vous enregistré pour ce pays."
            }</p>`;
            return;
        }

        cards.className = "events-list";
        cards.innerHTML = filtered.map((record, index) => {
            const organisation = cellText(record.Organisation);
            const sujet = cellText(record.Sujets);
            const categoryName = getCategory(record);
            const color = categoryColors.get(categoryName) || DEFAULT_COLOR;
            return `
                <article class="event-card" data-event-index="${index}"
                    tabindex="0" role="button" aria-label="Afficher le détail du rendez-vous">
                    <div class="event-top">
                        <span class="event-date">${escapeHTML(formatDate(record.Date))}</span>
                        <span class="category-pill" style="background:${color}">
                            ${escapeHTML(categoryName || "Sans catégorie")}
                        </span>
                    </div>
                    ${organisation
    ? `<h3 class="event-title">${escapeHTML(organisation)}</h3>`
    : sujet
        ? `<h3 class="event-title">${escapeHTML(sujet)}</h3>`
        : `<h3 class="event-title">Rendez-vous</h3>`
}
${organisation && sujet
    ? `<div class="event-subject">${escapeHTML(sujet)}</div>`
    : ""}
                    <div class="event-action">Consulter le rendez-vous →</div>
                </article>
            `;
        }).join("");

        cards.querySelectorAll(".event-card").forEach(card => {
            const open = () => {
                const record = filtered[Number(card.dataset.eventIndex)];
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
    // 10. CREATION D'UN EVENEMENT DANS GRIST
    // ========================================================

    function normalizeTableRows(data) {
        if (Array.isArray(data)) return data;
        if (!data || typeof data !== "object") return [];
        const keys = Object.keys(data).filter(key => key !== "id");
        const ids = data.id || [];
        const length = Math.max(ids.length, ...keys.map(key => Array.isArray(data[key]) ? data[key].length : 0), 0);
        return Array.from({ length }, (_, i) => {
            const row = { id: ids[i] };
            keys.forEach(key => { row[key] = Array.isArray(data[key]) ? data[key][i] : undefined; });
            return row;
        });
    }

    function gristCell(value) {
        if (Array.isArray(value)) {
            if (value[0] === "R") return value[2];
            if (value[0] === "L") return value.slice(1);
        }
        return value;
    }

    async function loadReferenceTables() {
        if (!window.grist?.docApi?.fetchTable) return;
        const [pays, categories, sujets] = await Promise.all([
            grist.docApi.fetchTable("Pays"),
            grist.docApi.fetchTable("Categories"),
            grist.docApi.fetchTable("Sujets")
        ]);
        referenceData.pays = normalizeTableRows(pays);
        referenceData.categories = normalizeTableRows(categories);
        referenceData.sujets = normalizeTableRows(sujets);
    }

    function fillReferenceSelect(select, rows, selectedIds = []) {
        const selected = new Set((selectedIds || []).map(Number).filter(Number.isInteger));
        select.innerHTML = rows
            .filter(row => row.id != null && cellText(row.nom))
            .sort((a, b) => cellText(a.nom).localeCompare(cellText(b.nom), "fr"))
            .map(row => {
                const id = Number(row.id);
                return `<option value="${id}" ${selected.has(id) ? "selected" : ""}>${escapeHTML(cellText(row.nom))}</option>`;
            })
            .join("");
    }

    function findSelectedCountryRow() {
        const iso = String(selectedIso || "").toUpperCase();
        const name = String(selectedCountryName || "").trim().toLocaleLowerCase("fr");
        return referenceData.pays.find(row => {
            const rowIso = String(
                row.ISO ?? row.Iso ?? row.iso ?? row.ISO3 ?? row.iso3 ??
                row.code_iso ?? row.Code_ISO ?? row.CodeISO ?? ""
            ).toUpperCase();
            return iso && rowIso === iso;
        }) || referenceData.pays.find(row => cellText(row.nom).trim().toLocaleLowerCase("fr") === name);
    }

    function extractRefIds(value) {
        if (value === null || value === undefined || value === "") return [];

        if (typeof value === "number" && Number.isFinite(value) && value > 0) {
            return [Math.trunc(value)];
        }

        if (typeof value === "string") {
            const asNumber = Number(value);
            if (Number.isInteger(asNumber) && asNumber > 0) return [asNumber];
            return [];
        }

        if (Array.isArray(value)) {
            if (value[0] === "L") {
                return value.slice(1).flatMap(extractRefIds);
            }
            if (value[0] === "R") {
                const id = Number(value[2]);
                return Number.isInteger(id) && id > 0 ? [id] : [];
            }
            return value.flatMap(extractRefIds);
        }

        if (typeof value === "object") {
            const id = Number(value.id ?? value.rowId);
            return Number.isInteger(id) && id > 0 ? [id] : [];
        }

        return [];
    }

    function resolveRefIds(value, rows) {
        const ids = extractRefIds(value);
        if (ids.length) return [...new Set(ids)];

        const text = cellText(value);
        if (!text) return [];

        const names = text
            .split(",")
            .map(part => part.trim().toLocaleLowerCase("fr"))
            .filter(Boolean);

        return rows
            .filter(row => names.includes(cellText(row.nom).trim().toLocaleLowerCase("fr")))
            .map(row => Number(row.id))
            .filter(Number.isInteger);
    }

    function dateInputValue(value) {
        const date = parseDate(value);
        if (!date) return "";
        return date.toISOString().slice(0, 10);
    }

    function createNewEventModal() {
        if ($("new-event-modal")) return;
        const modal = document.createElement("div");
        modal.id = "new-event-modal";
        modal.innerHTML = `
            <section class="new-event-content" role="dialog" aria-modal="true" aria-labelledby="new-event-title">
                <header class="new-event-header">
                    <h2 id="new-event-title">Nouvel événement</h2>
                    <button type="button" class="meeting-modal-close" id="new-event-close" aria-label="Fermer">×</button>
                </header>
                <form id="new-event-form" class="new-event-form">
                    <div class="new-event-field">
                        <label for="new-event-date">Date</label>
                        <input id="new-event-date" name="Date" type="date" required>
                    </div>
                    <div class="new-event-field">
                        <label for="new-event-category">Categorie</label>
                        <select id="new-event-category" name="Categorie" required></select>
                    </div>
                    <div class="new-event-field full">
                        <label for="new-event-country">Pays</label>
                        <select id="new-event-country" name="Pays" multiple required></select>
                        <div class="new-event-help">Maintenez Ctrl (ou Cmd sur Mac) pour sélectionner plusieurs pays.</div>
                    </div>
                    <div class="new-event-field full">
                        <label for="new-event-organisation">Organisation</label>
                        <input id="new-event-organisation" name="Organisation" type="text">
                    </div>
                    <div class="new-event-field full">
                        <label for="new-event-subject">Sujets</label>
                        <select id="new-event-subject" name="Sujets"></select>
                    </div>
                    <div class="new-event-field">
                        <label for="new-event-level">Niveau</label>
                        <input id="new-event-level" name="Niveau" type="text">
                    </div>
                    <div class="new-event-field">
                        <label for="new-event-participants">Participants2</label>
                        <textarea id="new-event-participants" name="Participants2"></textarea>
                    </div>
                    <div class="new-event-field">
                        <label for="new-event-contacts">Contacts</label>
                        <textarea id="new-event-contacts" name="Contacts"></textarea>
                    </div>
                    <div class="new-event-field full">
                        <label for="new-event-actions">Actions</label>
                        <textarea id="new-event-actions" name="Actions"></textarea>
                    </div>
                    <div id="new-event-error" class="new-event-error" role="alert"></div>
                </form>
                <footer class="new-event-footer">
                    <button type="button" class="new-event-cancel" id="new-event-cancel">Annuler</button>
                    <button type="submit" form="new-event-form" class="new-event-save" id="new-event-save">Enregistrer</button>
                </footer>
            </section>
        `;
        document.body.appendChild(modal);
        $("new-event-close").addEventListener("click", closeNewEventModal);
        $("new-event-cancel").addEventListener("click", closeNewEventModal);
        modal.addEventListener("click", event => { if (event.target === modal) closeNewEventModal(); });
        $("new-event-form").addEventListener("submit", saveNewEvent);
    }

    function resetEventForm() {
        $("new-event-form")?.reset();
        const error = $("new-event-error");
        if (error) error.textContent = "";
    }

    function setEventFormMode(isEdit) {
        $("new-event-title").textContent = isEdit ? "Modifier l'événement" : "Nouvel événement";
        $("new-event-save").textContent = isEdit ? "Enregistrer les modifications" : "Enregistrer";
    }

    async function ensureReferenceData() {
        if (!referenceData.pays.length || !referenceData.categories.length || !referenceData.sujets.length) {
            await loadReferenceTables();
        }
    }

    async function openNewEventModal() {
        createNewEventModal();
        editingRecordId = null;
        setEventFormMode(false);
        resetEventForm();
        const error = $("new-event-error");
        try {
            await ensureReferenceData();
            fillReferenceSelect($("new-event-country"), referenceData.pays);
            fillReferenceSelect($("new-event-category"), referenceData.categories);
            fillReferenceSelect($("new-event-subject"), referenceData.sujets);

            const country = findSelectedCountryRow();
            if (country) $("new-event-country").value = String(country.id);
            $("new-event-date").value = new Date().toISOString().slice(0, 10);
            $("new-event-modal").classList.add("visible");
        } catch (err) {
            error.textContent = "Impossible de charger les listes de référence : " + err.message;
            $("new-event-modal").classList.add("visible");
        }
    }

    async function openEditEventModal(record) {
        if (!record?.id) {
            $("status").textContent = "Impossible de modifier cet événement : identifiant manquant.";
            return;
        }

        createNewEventModal();
        editingRecordId = Number(record.id);
        setEventFormMode(true);
        resetEventForm();
        closeMeetingPopup();

        const error = $("new-event-error");
        $("new-event-modal").classList.add("visible");

        try {
            await ensureReferenceData();

            const countryIds = resolveRefIds(record.Pays, referenceData.pays);
            const categoryIds = resolveRefIds(
                record.Categorie ?? record["Catégorie"],
                referenceData.categories
            );
            const subjectIds = resolveRefIds(record.Sujets, referenceData.sujets);

            fillReferenceSelect($("new-event-country"), referenceData.pays, countryIds);
            fillReferenceSelect($("new-event-category"), referenceData.categories, categoryIds);
            fillReferenceSelect($("new-event-subject"), referenceData.sujets, subjectIds);

            $("new-event-date").value = dateInputValue(record.Date);
            $("new-event-organisation").value = cellText(record.Organisation);
            $("new-event-level").value = cellText(record.Niveau);
            $("new-event-participants").value = cellText(
                record.Participants ?? record.Participants2
            );
            $("new-event-contacts").value = cellText(record.Contacts);
            $("new-event-actions").value = cellText(record.Actions);
            $("new-event-organisation").focus();
        } catch (err) {
            error.textContent = "Impossible de préparer la modification : " + err.message;
        }
    }

    function closeNewEventModal() {
        editingRecordId = null;
        $("new-event-modal")?.classList.remove("visible");
    }

    async function saveNewEvent(event) {
        event.preventDefault();
        const saveButton = $("new-event-save");
        const error = $("new-event-error");
        error.textContent = "";

        if (!window.grist?.docApi?.applyUserActions) {
            error.textContent = "L'enregistrement est disponible uniquement dans le widget Grist.";
            return;
        }

        const countryIds = [...$("new-event-country").selectedOptions].map(option => Number(option.value)).filter(Number.isInteger);
        const categoryId = Number($("new-event-category").value);
        const subjectValue = $("new-event-subject").value;
        const dateValue = $("new-event-date").value;
        const isEdit = Number.isInteger(editingRecordId) && editingRecordId > 0;

        if (!dateValue || !countryIds.length || !Number.isInteger(categoryId) || categoryId <= 0) {
            error.textContent = "Renseignez au minimum la date, le pays et la catégorie.";
            return;
        }

        // Les dates Grist sont exprimées en secondes Unix.
        const [year, month, day] = dateValue.split("-").map(Number);
        const dateSeconds = Math.floor(Date.UTC(year, month - 1, day) / 1000);
        const countryRows = countryIds.map(id => referenceData.pays.find(row => Number(row.id) === id)).filter(Boolean);
        const isoCodes = countryRows.map(row => String(row.ISO ?? row.Iso ?? row.iso ?? "").toUpperCase()).filter(Boolean);
        const fields = {
            Date: dateSeconds,
            Pays: ["L", ...countryIds],
            "Categorie": categoryId,
            Organisation: $("new-event-organisation").value.trim(),
            Sujets: subjectValue ? Number(subjectValue) : null,
            Niveau: $("new-event-level").value.trim(),
            Participants2: $("new-event-participants").value.trim(),
            Contacts: $("new-event-contacts").value.trim(),
            Actions: $("new-event-actions").value.trim()
        };
        if (isoCodes.length) fields.ISO = isoCodes.join(", ");

        const defaultLabel = isEdit ? "Enregistrer les modifications" : "Enregistrer";
        saveButton.disabled = true;
        saveButton.textContent = "Enregistrement…";
        try {
            const action = isEdit
                ? ["UpdateRecord", "Suivi", editingRecordId, fields]
                : ["AddRecord", "Suivi", null, fields];
            await grist.docApi.applyUserActions([action]);
            closeNewEventModal();
            resetEventForm();
            // La souscription onRecords actualise la liste automatiquement.
            $("status").textContent = isEdit
                ? "Événement mis à jour dans Suivi."
                : "Événement ajouté dans Suivi.";
        } catch (err) {
            error.textContent = "Échec de l'enregistrement : " + (err?.message || String(err));
        } finally {
            saveButton.disabled = false;
            saveButton.textContent = defaultLabel;
        }
    }

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") closeNewEventModal();
    });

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
                            Détail de l'événement
                        </div>

                        <h2 id="meeting-modal-title">
                            Rendez-vous
                        </h2>

                        <div class="meeting-modal-meta">
                            <span class="meeting-modal-date" id="meeting-modal-date"></span>
                            <span class="meeting-modal-badge" id="meeting-modal-badge" hidden></span>
                        </div>
                    </div>

                    <button
                        type="button"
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

                <footer class="meeting-modal-footer">
                    <button type="button"
                            class="meeting-btn meeting-btn-secondary"
                            id="meeting-modal-dismiss">
                        Fermer
                    </button>
                    <button type="button"
                            class="meeting-btn meeting-btn-soft"
                            id="meeting-modal-export">
                        Exporter pour docs
                    </button>
                    <button type="button"
                            class="meeting-btn meeting-btn-primary"
                            id="meeting-modal-edit">
                        Modifier
                    </button>
                </footer>

            </div>
        `;

        document.body.appendChild(modal);

        $("meeting-modal-close").addEventListener("click", closeMeetingPopup);
        $("meeting-modal-dismiss").addEventListener("click", closeMeetingPopup);
        $("meeting-modal-export").addEventListener("click", () => {
            if (activeMeetingRecord) exportMeetingToDocs(activeMeetingRecord);
        });
        $("meeting-modal-edit").addEventListener("click", () => {
            if (activeMeetingRecord) openEditEventModal(activeMeetingRecord);
        });

        modal.addEventListener("click", event => {
            if (event.target === modal) closeMeetingPopup();
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") closeMeetingPopup();
        });
    }

    function buildDocsExportTitle(record) {
        const pays = cellText(record.Pays) || "Pays non renseigné";
        const organisation = cellText(record.Organisation) || "Organisation non renseignée";
        return `RDV - ${pays} - ${organisation}`;
    }

    function markdownField(value, fallback = "Non renseigné") {
        const text = cellText(value).replace(/\s*\n+\s*/g, " · ").trim();
        return text || fallback;
    }

    function buildMeetingMarkdown(record) {
        const title = buildDocsExportTitle(record);
        return [
            `> **${title}**`,
            `>`,
            `> - **Date :** ${markdownField(formatDate(record.Date), "Non renseignée")}`,
            `> - **Pays :** ${markdownField(record.Pays)}`,
            `> - **Catégorie :** ${markdownField(getCategory(record), "Non renseignée")}`,
            `> - **Organisation :** ${markdownField(record.Organisation, "Non renseignée")}`,
            `> - **Sujets :** ${markdownField(record.Sujets, "Non renseignés")}`,
            `> - **Niveau :** ${markdownField(record.Niveau)}`,
            `> - **Participants :** ${markdownField(record.Participants ?? record.Participants2, "Non renseignés")}`,
            `> - **Contacts :** ${markdownField(record.Contacts, "Non renseignés")}`,
            `> - **Actions :** ${markdownField(record.Actions, "Non renseignées")}`,
            ``
        ].join("\n");
    }

    async function copyTextToClipboard(text) {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return;
        }

        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        area.remove();
    }

    function openDocsNewTab(title) {
        const url = new URL("https://docs.numerique.gouv.fr/docs/new/");
        url.searchParams.set("title", title);
        url.searchParams.set("link-reach", "authenticated");
        url.searchParams.set("link-role", "reader");
        window.open(url.toString(), "_blank", "noopener,noreferrer");
    }

    async function exportMeetingToDocs(record) {
        const button = $("meeting-modal-export");
        const markdown = buildMeetingMarkdown(record);
        const title = buildDocsExportTitle(record);
        const previousLabel = button?.textContent || "Exporter pour docs";

        if (button) {
            button.disabled = true;
            button.textContent = "Copie…";
        }

        try {
            await copyTextToClipboard(markdown);
            if (button) {
                button.classList.add("is-copied");
                button.textContent = "Copié !";
            }
            if ($("status")) {
                $("status").textContent = "Encart Markdown copié — ouverture de Docs…";
            }
            openDocsNewTab(title);
        } catch (err) {
            if ($("status")) {
                $("status").textContent =
                    "Impossible de copier l'encart Markdown : " + (err?.message || String(err));
            }
            if (button) button.textContent = previousLabel;
        } finally {
            if (button) {
                window.setTimeout(() => {
                    button.disabled = false;
                    button.classList.remove("is-copied");
                    button.textContent = previousLabel;
                }, 1800);
            }
        }
    }

    // ========================================================
    // 11. OUVERTURE DU POPUP
    // ========================================================

    function openMeetingPopup(record) {

        createMeetingPopup();
        activeMeetingRecord = record;

        const organisation = cellText(record.Organisation);
        const sujet = cellText(record.Sujets);
        const title = organisation || sujet || "Rendez-vous";
        const categoryName = getCategory(record);
        const categoryColor = categoryColors.get(categoryName) || DEFAULT_COLOR;

        $("meeting-modal-title").textContent = title;
        $("meeting-modal-date").textContent = formatDate(record.Date);

        const badge = $("meeting-modal-badge");
        if (categoryName) {
            badge.hidden = false;
            badge.textContent = categoryName;
            badge.style.background = `color-mix(in srgb, ${categoryColor} 28%, white)`;
            badge.style.borderColor = `color-mix(in srgb, ${categoryColor} 35%, #D9DEF2)`;
        } else {
            badge.hidden = true;
            badge.textContent = "";
            badge.style.background = "";
            badge.style.borderColor = "";
        }

        const detailFields = FIELDS.filter(([, key]) => key !== "Date" && key !== "Categorie");

        $("meeting-modal-body").innerHTML =
            detailFields.map(([label, key]) => {

                const display = cellText(record[key]);

                // Les informations longues occupent toute la largeur.
                const fullWidth = [
                    "Sujets",
                    "Participants",
                    "Contacts",
                    "Actions",
                    "Organisation",
                    "Pays"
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

        $("meeting-modal").classList.add("visible");
        $("meeting-modal-close").focus();
    }

    // ========================================================
    // 12. FERMETURE DU POPUP
    // ========================================================

    function closeMeetingPopup() {

        const modal = $("meeting-modal");

        if (modal) {
            modal.classList.remove("visible");
        }

        activeMeetingRecord = null;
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


    // ========================================================
    // 17. REINITIALISATION
    // ========================================================

    $("reset-selection").addEventListener("click", () => {

        selectedIso = null;
        selectedCountryName = "";

        $("country-title").textContent =
            "Sélectionnez un pays";

        $("country-meta").textContent =
            "L'historique des rendez-vous apparaîtra ici.";

        $("map-hint").textContent =
            "Cliquez sur un pays pour consulter son historique.";

        $("event-search").value = "";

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
                requiredAccess: "full"
            });

            grist.onRecords(updateRecords);
            loadReferenceTables().catch(error => {
                console.error("Chargement des référentiels impossible :", error);
            });

        } else {

            $("status").textContent =
                "Mode aperçu : ajoutez le widget dans Grist pour charger les données.";

        }

        loadMap();
    }

    start();

})();
