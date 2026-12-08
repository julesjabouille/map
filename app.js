
/* ============================================================
   WIDGET GRIST - CARTOGRAPHIE DES RELATIONS INTERNATIONALES
   ============================================================

   Colonnes Grist attendues :
   Date, Pays, ISO, Catégorie, Organisation,
   Sujets, Niveau, Participants, Contacts, Actions

   Règle de coloration :
   Catégorie de la réunion la plus récente pour chaque pays.

   Frontières :
   ./data/countries.geojson

   Fond cartographique :
   OpenStreetMap - sans clé API
   ============================================================ */

(() => {
    "use strict";

    // --------------------------------------------------------
    // 1. CONFIGURATION
    // --------------------------------------------------------

    const GEOJSON_URL = "./data/countries.geojson";

    const CATEGORY_COLORS = [
        "#1d4ed8",
        "#0f766e",
        "#b45309",
        "#7c3aed",
        "#be123c",
        "#0369a1",
        "#4d7c0f",
        "#a21caf",
        "#c2410c",
        "#475569",
        "#0e7490",
        "#6d28d9"
    ];

    const DEFAULT_COLOR = "#dbe3ec";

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

    // --------------------------------------------------------
    // 2. VARIABLES
    // --------------------------------------------------------

    let records = [];
    let countryIndex = new Map();
    let categoryColors = new Map();

    let leafletMap = null;
    let geoLayer = null;

    let selectedIso = null;
    let countryFeatures = new Map();

    const $ = id => document.getElementById(id);

    // --------------------------------------------------------
    // 3. UTILITAIRES
    // --------------------------------------------------------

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

            return value
                .map(cellText)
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

        return [
            ...new Set(
                raw.match(/\b[A-Z]{3}\b/g) || []
            )
        ];
    }

    function parseDate(value) {

        if (value === null || value === undefined || value === "") {
            return null;
        }

        let date;

        // Grist stocke les dates sous forme de jours
        // écoulés depuis le 1er janvier 1970.

        if (typeof value === "number") {

            date = new Date(
                Date.UTC(1970, 0, 1) +
                value * 86400000
            );

        } else {

            date = new Date(value);

        }

        return Number.isNaN(date.getTime())
            ? null
            : date;
    }

    function formatDate(value) {

        const date = parseDate(value);

        if (!date) {
            return "Date non renseignée";
        }

        return new Intl.DateTimeFormat("fr-FR", {
            day: "2-digit",
            month: "long",
            year: "numeric"
        }).format(date);
    }

    function getCategory(record) {

        return cellText(
            record["Catégorie"] ??
            record["Categorie"]
        );
    }

    function getCountryIso(properties) {

        for (const key of ISO_KEYS) {

            const value = String(
                properties?.[key] ?? ""
            ).toUpperCase();

            if (
                /^[A-Z]{3}$/.test(value) &&
                value !== "-99"
            ) {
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

    // --------------------------------------------------------
    // 4. INDEXATION DES REUNIONS PAR PAYS
    // --------------------------------------------------------

    function buildCountryIndex() {

        const index = new Map();

        records.forEach(record => {

            const codes = parseIsoCodes(record.ISO);

            codes.forEach(iso => {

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

            const dateA =
                parseDate(a.Date)?.getTime() ?? -Infinity;

            const dateB =
                parseDate(b.Date)?.getTime() ?? -Infinity;

            return dateB - dateA;

        })[0];
    }

    // --------------------------------------------------------
    // 5. COULEURS DES CATEGORIES
    // --------------------------------------------------------

    function assignCategoryColors() {

        const categories = [
            ...new Set(
                records
                    .map(getCategory)
                    .filter(Boolean)
            )
        ].sort((a, b) => a.localeCompare(b, "fr"));

        categoryColors = new Map();

        categories.forEach((category, index) => {

            categoryColors.set(
                category,
                CATEGORY_COLORS[
                    index % CATEGORY_COLORS.length
                ]
            );

        });

        $("category-filter").innerHTML =
            '<option value="">Toutes les catégories</option>' +

            categories.map(category => `
                <option value="${escapeHTML(category)}">
                    ${escapeHTML(category)}
                </option>
            `).join("");

        $("legend").innerHTML = categories.map(category => `

            <span class="legend-item">

                <span
                    class="swatch"
                    style="background:${categoryColors.get(category)}">
                </span>

                ${escapeHTML(category)}

            </span>

        `).join("");

        if (!categories.length) {
            $("legend").textContent =
                "Aucune catégorie renseignée.";
        }
    }

    // --------------------------------------------------------
    // 6. STYLE DE LA CARTE
    // --------------------------------------------------------

    function styleFeature(feature) {

        const iso = getCountryIso(feature.properties);

        const meetings = countryIndex.get(iso) || [];

        const latest = meetings.length
            ? getLatestMeeting(meetings)
            : null;

        const category = latest
            ? getCategory(latest)
            : "";

        const selected = selectedIso === iso;

        return {

            color: selected ? "#0f172a" : "#ffffff",

            weight: selected ? 2.5 : 0.8,

            opacity: 1,

            fillColor:
                categoryColors.get(category) ||
                DEFAULT_COLOR,

            fillOpacity: meetings.length
                ? (selected ? 0.95 : 0.78)
                : 0.38

        };
    }

    function refreshMap() {

        if (geoLayer) {
            geoLayer.setStyle(styleFeature);
        }

        $("country-count").textContent =
            countryIndex.size.toLocaleString("fr-FR");

        $("meeting-count").textContent =
            records.length.toLocaleString("fr-FR");
    }

    // --------------------------------------------------------
    // 7. SELECTION D'UN PAYS
    // --------------------------------------------------------

    function selectCountry(iso, name) {

        selectedIso = iso;

        const meetings = countryIndex.get(iso) || [];

        $("country-title").textContent = name || iso;

        $("country-meta").textContent =
            `${iso} · ${meetings.length} réunion(s) recensée(s)`;

        $("map-hint").textContent =
            `${name} — ${meetings.length} événement(s)`;

        renderEvents(meetings);

        refreshMap();
    }

    // --------------------------------------------------------
    // 8. HISTORIQUE DES EVENEMENTS
    // --------------------------------------------------------

    function renderEvents(countryRecords) {

        const query = $("event-search")
            .value
            .trim()
            .toLocaleLowerCase("fr");

        const category = $("category-filter").value;

        const filtered = [...countryRecords]

            .filter(record => {

                const searchableFields = [
                    "Date",
                    "Pays",
                    "ISO",
                    "Catégorie",
                    "Organisation",
                    "Sujets",
                    "Niveau",
                    "Participants",
                    "Contacts",
                    "Actions"
                ];

                const content = searchableFields
                    .map(key => cellText(record[key]))
                    .join(" ")
                    .toLocaleLowerCase("fr");

                return (
                    (!query || content.includes(query)) &&
                    (!category || getCategory(record) === category)
                );

            })

            .sort((a, b) => {

                const dateA =
                    parseDate(a.Date)?.getTime() ?? -Infinity;

                const dateB =
                    parseDate(b.Date)?.getTime() ?? -Infinity;

                return dateB - dateA;

            });

        // Aucun résultat

        if (!filtered.length) {

            $("events").className = "events empty";

            $("events").innerHTML = `

                <p>
                    ${
                        countryRecords.length
                            ? "Aucun événement ne correspond aux filtres."
                            : "Aucune réunion enregistrée pour ce pays."
                    }
                </p>

            `;

            return;
        }

        $("events").className = "events";

        $("events").innerHTML = filtered.map(record => {

            const title =
                cellText(record.Sujets) ||
                cellText(record.Organisation) ||
                "Réunion";

            const categoryText =
                getCategory(record) ||
                "Catégorie non renseignée";

            function detail(label, key) {

                const value = cellText(record[key]);

                if (!value) {
                    return "";
                }

                return `

                    <div class="event-detail">

                        <b>${label} :</b>
                        ${escapeHTML(value)}

                    </div>

                `;
            }

            return `

                <article
                    class="event-card"
                    data-row-id="${escapeHTML(record.id ?? "")}"
                    tabindex="0"
                    role="button">

                    <div class="event-top">

                        <span class="event-date">
                            ${escapeHTML(formatDate(record.Date))}
                        </span>

                        <span class="category-pill">
                            ${escapeHTML(categoryText)}
                        </span>

                    </div>

                    <h3 class="event-title">
                        ${escapeHTML(title)}
                    </h3>

                    ${detail("Organisation", "Organisation")}

                    ${detail("Sujets", "Sujets")}

                    ${detail("Niveau", "Niveau")}

                    ${detail("Participants", "Participants")}

                    ${detail("Contacts", "Contacts")}

                    ${detail("Actions", "Actions")}

                </article>

            `;

        }).join("");

        // Clic sur une réunion : retrouver la ligne Grist

        $("events")
            .querySelectorAll(".event-card")
            .forEach(card => {

                function activate() {

                    const rowId = Number(card.dataset.rowId);

                    if (
                        Number.isInteger(rowId) &&
                        rowId > 0 &&
                        window.grist &&
                        typeof window.grist.setCursorPos === "function"
                    ) {

                        window.grist.setCursorPos({
                            rowId: rowId
                        });

                    }

                }

                card.addEventListener("click", activate);

                card.addEventListener("keydown", event => {

                    if (
                        event.key === "Enter" ||
                        event.key === " "
                    ) {

                        event.preventDefault();

                        activate();

                    }

                });

            });

    }

    // --------------------------------------------------------
    // 9. INITIALISATION DE LA CARTE
    // --------------------------------------------------------

    function initializeMap(geojson) {

        // Protection contre une double initialisation

        if (leafletMap) {

            leafletMap.remove();

            leafletMap = null;

            geoLayer = null;

        }

        const container = $("map");

        if (!container) {
            throw new Error("Conteneur #map introuvable.");
        }

        // Initialisation Leaflet explicite

        leafletMap = L.map(container, {
            zoomControl: true,
            worldCopyJump: true,
            minZoom: 1
        });

        leafletMap.setView([22, 8], 2);

        // Fond OpenStreetMap

        L.tileLayer(
            "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
            {
                attribution:
                    '&copy; OpenStreetMap contributors',
                maxZoom: 19
            }
        ).addTo(leafletMap);

        // Couche des pays

        geoLayer = L.geoJSON(geojson, {

            style: styleFeature,

            onEachFeature: (feature, layer) => {

                const iso =
                    getCountryIso(feature.properties);

                const name =
                    getCountryName(feature.properties);

                if (iso) {

                    countryFeatures.set(iso, {
                        layer: layer,
                        name: name
                    });

                }

                layer.bindTooltip(
                    `${name}${iso ? " (" + iso + ")" : ""}`,
                    { sticky: true }
                );

                layer.on("click", () => {

                    if (iso) {
                        selectCountry(iso, name);
                    }

                });

            }

        }).addTo(leafletMap);

        // Force le recalcul des dimensions

        setTimeout(() => {

            if (leafletMap) {
                leafletMap.invalidateSize();
            }

        }, 150);

        refreshMap();

    }

    // --------------------------------------------------------
    // 10. CHARGEMENT DU GEOJSON
    // --------------------------------------------------------

    async function loadMap() {

        try {

            $("status").textContent =
                "Chargement des frontières des pays…";

            const response = await fetch(GEOJSON_URL, {
                cache: "no-cache"
            });

            if (!response.ok) {

                throw new Error(
                    `Erreur HTTP ${response.status} : ${GEOJSON_URL}`
                );

            }

            const geojson = await response.json();

            if (
                !geojson ||
                !Array.isArray(geojson.features)
            ) {

                throw new Error(
                    "Le fichier GeoJSON ne contient pas de propriétés features valides."
                );

            }

            initializeMap(geojson);

            $("status").textContent =
                "Carte chargée. Cliquez sur un pays pour consulter son historique.";

        } catch (error) {

            console.error(
                "Erreur de chargement de la carte :",
                error
            );

            $("status").textContent =
                "Impossible de charger les frontières : " +
                error.message;

            $("status").classList.add("error");

        }

    }

    // --------------------------------------------------------
    // 11. RECEPTION DES DONNEES GRIST
    // --------------------------------------------------------

    function updateRecords(data) {

        records = Array.isArray(data) ? data : [];

        // Indexation des données

        countryIndex = buildCountryIndex();

        // Attribution des couleurs

        assignCategoryColors();

        // Actualisation de la carte

        refreshMap();

        // Actualisation de l'historique si un pays est sélectionné

        if (selectedIso) {

            const country = countryFeatures.get(selectedIso);

            selectCountry(
                selectedIso,
                country?.name || selectedIso
            );

        }

        $("status").textContent =
            `${records.length} réunion(s) chargée(s) depuis Grist.`;

    }

    // --------------------------------------------------------
    // 12. FILTRES
    // --------------------------------------------------------

    $("event-search").addEventListener("input", () => {

        if (selectedIso) {

            renderEvents(
                countryIndex.get(selectedIso) || []
            );

        }

    });

    $("category-filter").addEventListener("change", () => {

        if (selectedIso) {

            renderEvents(
                countryIndex.get(selectedIso) || []
            );

        }

    });

    // --------------------------------------------------------
    // 13. REINITIALISATION
    // --------------------------------------------------------

    $("reset-selection").addEventListener("click", () => {

        selectedIso = null;

        $("country-title").textContent =
            "Sélectionnez un pays";

        $("country-meta").textContent =
            "Les événements associés apparaîtront ici.";

        $("map-hint").textContent =
            "Cliquez sur un pays pour consulter son historique.";

        $("events").className = "events empty";

        $("events").innerHTML = `

            <div class="empty-icon">◎</div>

            <p>
                Choisissez un pays sur la carte pour afficher
                son historique.
            </p>

        `;

        refreshMap();

    });

    // --------------------------------------------------------
    // 14. CONNEXION A GRIST
    // --------------------------------------------------------

    if (window.grist) {

        grist.ready({
            requiredAccess: "read table"
        });

        grist.onRecords(updateRecords);

    } else {

        $("status").textContent =
            "Mode aperçu : ajoutez ce widget dans Grist pour charger les réunions.";

    }

    // --------------------------------------------------------
    // 15. DEMARRAGE
    // --------------------------------------------------------

    loadMap();

})();
