
/* ============================================================
   WIDGET GRIST - SUIVI DES RELATIONS INTERNATIONALES
   ============================================================

   TABLE GRIST :
   Date, Pays, ISO, Catégorie, Organisation,
   Sujets, Niveau, Participants, Contacts, Actions

   FONCTIONNALITES :
   - Carte mondiale interactive
   - Identification des pays par ISO3
   - Plusieurs pays par réunion
   - Couleurs fixes par catégorie
   - Clic sur un pays : liste des rendez-vous
   - Clic sur un rendez-vous : popup détaillé
   - Recherche dans les rendez-vous
   - Filtrage par catégorie
   - Accès à la ligne correspondante dans Grist

   GEOJSON :
   ./data/countries.geojson

   FOND CARTOGRAPHIQUE :
   OpenStreetMap
   ============================================================ */

(() => {

    "use strict";

    // ========================================================
    // 1. CONFIGURATION
    // ========================================================

    const GEOJSON_URL = "./data/countries.geojson";

    // Couleurs fixes des catégories

    const CATEGORY_COLORS = {
        "Élargissement": "#F2D477",
        "Autres pays à forte maturité numérique": "#C7D9D5",
        "Divers": "#F3E1D2",
        "Francophonie": "#FECBCC",
        "Union européenne": "#CACAFB"
    };

    const DEFAULT_COLOR = "#E5E7EB";

    // Propriétés ISO possibles dans le GeoJSON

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

    // Colonnes affichées dans la fenêtre détaillée

    const MEETING_FIELDS = [
        ["Date", "Date"],
        ["Pays", "Pays"],
        ["Code ISO3", "ISO"],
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

    let selectedMeeting = null;

    const $ = id => document.getElementById(id);


    // ========================================================
    // 3. OUTILS GENERAUX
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

        if (
            value === null ||
            value === undefined
        ) {
            return "";
        }

        if (Array.isArray(value)) {

            if (value[0] === "L") {

                return value
                    .slice(1)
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

            return String(
                value.value ??
                value.name ??
                ""
            );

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

        if (
            value === null ||
            value === undefined ||
            value === ""
        ) {
            return null;
        }

        let date;

        // Dates Grist : nombre de jours depuis 1970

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


    // ========================================================
    // 4. INDEXATION DES REUNIONS PAR PAYS
    // ========================================================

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


    // ========================================================
    // 5. REUNION LA PLUS RECENTE
    // ========================================================

    function getLatestMeeting(countryRecords) {

        return [...countryRecords].sort((a, b) => {

            const dateA =
                parseDate(a.Date)?.getTime() ?? -Infinity;

            const dateB =
                parseDate(b.Date)?.getTime() ?? -Infinity;

            return dateB - dateA;

        })[0];

    }


    // ========================================================
    // 6. COULEURS DES CATEGORIES
    // ========================================================

    function assignCategoryColors() {

        const categories = [
            ...new Set(
                records
                    .map(getCategory)
                    .filter(Boolean)
            )
        ].sort((a, b) =>
            a.localeCompare(b, "fr")
        );

        categoryColors = new Map();

        categories.forEach(category => {

            categoryColors.set(
                category,
                CATEGORY_COLORS[category] || DEFAULT_COLOR
            );

        });

        // Liste des filtres

        $("category-filter").innerHTML = `

            <option value="">
                Toutes les catégories
            </option>

            ${categories.map(category => `

                <option value="${escapeHTML(category)}">
                    ${escapeHTML(category)}
                </option>

            `).join("")}

        `;

        // Légende de la carte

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


    // ========================================================
    // 7. STYLE DES PAYS SUR LA CARTE
    // ========================================================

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

            color: selected
                ? "#172B4D"
                : "#FFFFFF",

            weight: selected
                ? 2.5
                : 0.8,

            opacity: 1,

            fillColor:
                categoryColors.get(category) ||
                DEFAULT_COLOR,

            fillOpacity: meetings.length
                ? (selected ? 0.95 : 0.82)
                : 0.35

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


    // ========================================================
    // 8. SELECTION D'UN PAYS
    // ========================================================

    function selectCountry(iso, name) {

        selectedIso = iso;

        const meetings = countryIndex.get(iso) || [];

        $("country-title").textContent =
            name || iso;

        $("country-meta").textContent =
            `${iso} · ${meetings.length} rendez-vous`;

        $("map-hint").textContent =
            `${name} — ${meetings.length} rendez-vous`;

        // Réinitialisation des filtres

        $("event-search").value = "";

        $("category-filter").value = "";

        // Affichage de l'historique

        renderEvents(meetings);

        // Mise en évidence du pays

        refreshMap();

    }


    // ========================================================
    // 9. LISTE DES RENDEZ-VOUS
    // ========================================================

    function renderEvents(countryRecords) {

        const query = $("event-search")
            .value
            .trim()
            .toLocaleLowerCase("fr");

        const category = $("category-filter").value;

        const filtered = [...countryRecords]

            .filter(record => {

                const fields = [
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

                const content = fields
                    .map(key => cellText(record[key]))
                    .join(" ")
                    .toLocaleLowerCase("fr");

                return (

                    (!query || content.includes(query)) &&

                    (
                        !category ||
                        getCategory(record) === category
                    )

                );

            })

            .sort((a, b) => {

                const dateA =
                    parseDate(a.Date)?.getTime() ?? -Infinity;

                const dateB =
                    parseDate(b.Date)?.getTime() ?? -Infinity;

                return dateB - dateA;

            });


        // Aucun rendez-vous

        if (!filtered.length) {

            $("events").className = "events empty";

            $("events").innerHTML = `

                <div class="empty-icon">◎</div>

                <p>

                    ${
                        countryRecords.length
                            ? "Aucun rendez-vous ne correspond aux filtres."
                            : "Aucun rendez-vous enregistré pour ce pays."
                    }

                </p>

            `;

            return;

        }


        // Affichage des rendez-vous

        $("events").className = "events";

        $("events").innerHTML = filtered.map((record, index) => {

            const title =
                cellText(record.Sujets) ||
                cellText(record.Organisation) ||
                "Rendez-vous";

            const categoryName = getCategory(record);

            const color =
                categoryColors.get(categoryName) ||
                DEFAULT_COLOR;

            return `

                <article
                    class="event-card"
                    data-event-index="${index}"
                    tabindex="0"
                    role="button"
                    aria-label="Consulter le rendez-vous">

                    <div class="event-top">

                        <span class="event-date">
                            ${escapeHTML(formatDate(record.Date))}
                        </span>

                        <span
                            class="category-pill"
                            style="background:${color}">
                            ${escapeHTML(
                                categoryName || "Sans catégorie"
                            )}
                        </span>

                    </div>

                    <h3 class="event-title">
                        ${escapeHTML(title)}
                    </h3>

                    ${
                        cellText(record.Organisation)
                        ? `
                            <div class="event-detail">

                                <b>Organisation :</b>

                                ${escapeHTML(
                                    cellText(record.Organisation)
                                )}

                            </div>
                        `
                        : ""
                    }

                    <div class="event-detail"
                        style="color:#2457A7;margin-top:10px">

                        Voir le rendez-vous →

                    </div>

                </article>

            `;

        }).join("");


        // Clic sur un rendez-vous

        $("events")
            .querySelectorAll(".event-card")
            .forEach(card => {

                const open = () => {

                    const index = Number(
                        card.dataset.eventIndex
                    );

                    const record = filtered[index];

                    if (record) {
                        openMeetingPopup(record);
                    }

                };

                card.addEventListener("click", open);

                card.addEventListener("keydown", event => {

                    if (
                        event.key === "Enter" ||
                        event.key === " "
                    ) {

                        event.preventDefault();

                        open();

                    }

                });

            });

    }


    // ========================================================
    // 10. CREATION DE LA FENETRE POPUP
    // ========================================================

    function createMeetingPopup() {

        if ($("meeting-modal")) {
            return;
        }

        const style = document.createElement("style");

        style.textContent = `

            #meeting-modal {

                position: fixed;
                inset: 0;
                z-index: 10000;

                display: none;

                align-items: center;
                justify-content: center;

                padding: 20px;

                background: rgba(15, 23, 42, .60);

                backdrop-filter: blur(3px);

            }

            #meeting-modal.visible {
                display: flex;
            }

            .meeting-modal-content {

                width: 100%;
                max-width: 680px;

                max-height: 85vh;

                overflow-y: auto;

                background: #FFFFFF;

                border-radius: 15px;

                box-shadow:
                    0 20px 60px rgba(0,0,0,.20);

            }

            .meeting-modal-header {

                padding: 22px 25px;

                border-bottom: 1px solid #E2E8F0;

                display: flex;

                justify-content: space-between;
                align-items: flex-start;

                gap: 15px;

                position: sticky;
                top: 0;

                background: #FFFFFF;

                z-index: 2;

            }

            .meeting-modal-header h2 {

                font-size: 19px;

                margin: 6px 0 0;

                color: #172B4D;

                line-height: 1.4;

            }

            .meeting-modal-close {

                border: none;

                background: #F1F5F9;

                border-radius: 8px;

                width: 35px;
                height: 35px;

                font-size: 21px;

                cursor: pointer;

                color: #475569;

                flex-shrink: 0;

            }

            .meeting-modal-close:hover {
                background: #E2E8F0;
            }

            .meeting-modal-body {
                padding: 18px 25px;
            }

            .meeting-field {

                padding: 13px 0;

                border-bottom: 1px solid #F1F5F9;

            }

            .meeting-field:last-child {
                border-bottom: none;
            }

            .meeting-field-label {

                color: #64748B;

                font-size: 10px;

                font-weight: 800;

                text-transform: uppercase;

                letter-spacing: .08em;

                margin-bottom: 6px;

            }

            .meeting-field-value {

                color: #172B4D;

                font-size: 13px;

                line-height: 1.65;

                white-space: pre-wrap;

                overflow-wrap: anywhere;

            }

            .meeting-modal-footer {

                padding: 15px 25px;

                border-top: 1px solid #E2E8F0;

                display: flex;

                justify-content: flex-end;

                position: sticky;
                bottom: 0;

                background: #FFFFFF;

            }

            .meeting-grist-button {

                border: none;

                border-radius: 8px;

                padding: 11px 16px;

                background: #2457A7;

                color: white;

                font-size: 12px;

                font-weight: 600;

                cursor: pointer;

            }

            .meeting-grist-button:hover {
                background: #173F80;
            }

            @media(max-width:600px) {

                #meeting-modal {
                    padding: 8px;
                }

                .meeting-modal-content {
                    max-height: 94vh;
                }

                .meeting-modal-body {
                    padding: 15px 18px;
                }

                .meeting-modal-header {
                    padding: 17px 18px;
                }

            }

        `;

        document.head.appendChild(style);


        const modal = document.createElement("div");

        modal.id = "meeting-modal";

        modal.innerHTML = `

            <div class="meeting-modal-content">

                <div class="meeting-modal-header">

                    <div>

                        <div class="eyebrow">
                            DÉTAIL DU RENDEZ-VOUS
                        </div>

                        <h2 id="meeting-modal-title">
                            Rendez-vous
                        </h2>

                    </div>

                    <button
                        class="meeting-modal-close"
                        id="meeting-modal-close"
                        aria-label="Fermer">

                        ×

                    </button>

                </div>

                <div
                    class="meeting-modal-body"
                    id="meeting-modal-body">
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


        // Bouton fermer

        $("meeting-modal-close").addEventListener(
            "click",
            closeMeetingPopup
        );


        // Clic en dehors de la fenêtre

        modal.addEventListener("click", event => {

            if (event.target === modal) {
                closeMeetingPopup();
            }

        });


        // Touche Echap

        document.addEventListener("keydown", event => {

            if (event.key === "Escape") {
                closeMeetingPopup();
            }

        });

    }


    // ========================================================
    // 11. OUVERTURE DU POPUP
    // ========================================================

    function openMeetingPopup(record) {

        createMeetingPopup();

        selectedMeeting = record;

        const title =
            cellText(record.Sujets) ||
            cellText(record.Organisation) ||
            "Rendez-vous";


        $("meeting-modal-title").textContent = title;


        // Toutes les informations de la ligne

        $("meeting-modal-body").innerHTML =

            MEETING_FIELDS.map(([label, key]) => {

                let value = record[key];

                if (key === "Date") {
                    value = formatDate(value);
                }

                const displayValue = cellText(value);

                return `

                    <div class="meeting-field">

                        <div class="meeting-field-label">

                            ${escapeHTML(label)}

                        </div>

                        <div class="meeting-field-value">

                            ${
                                displayValue
                                    ? escapeHTML(displayValue)
                                    : '<span style="color:#94A3B8">Non renseigné</span>'
                            }

                        </div>

                    </div>

                `;

            }).join("");


        // Bouton de retour à la ligne Grist

        $("meeting-grist-button").onclick = () => {

            const rowId = Number(record.id);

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

        selectedMeeting = null;

    }


    // ========================================================
    // 13. INITIALISATION DE LA CARTE LEAFLET
    // ========================================================

    function initializeMap(geojson) {

        // Protection contre les doubles initialisations

        if (leafletMap) {

            leafletMap.remove();

            leafletMap = null;

            geoLayer = null;

            countryFeatures.clear();

        }


        // Vérification du conteneur

        const container = $("map");

        if (!container) {

            throw new Error(
                "Le conteneur cartographique #map est introuvable."
            );

        }


        // Création de la carte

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


        // Couche GeoJSON des pays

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


                // Infobulle au survol

                layer.bindTooltip(

                    `${name}${iso ? " (" + iso + ")" : ""}`,

                    {
                        sticky: true
                    }

                );


                // Clic sur un pays

                layer.on("click", () => {

                    if (iso) {

                        selectCountry(iso, name);

                    }

                });

            }

        }).addTo(leafletMap);


        // Mise à jour des dimensions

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


            const response = await fetch(

                GEOJSON_URL,

                {
                    cache: "no-cache"
                }

            );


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
                "Carte chargée. Sélectionnez un pays pour consulter ses rendez-vous.";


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


    // ========================================================
    // 15. RECEPTION DES DONNEES GRIST
    // ========================================================

    function updateRecords(data) {

        records = Array.isArray(data)
            ? data
            : [];


        // Reconstruction de l'index pays

        countryIndex = buildCountryIndex();


        // Attribution des couleurs

        assignCategoryColors();


        // Actualisation de la carte

        refreshMap();


        // Actualisation de l'historique du pays sélectionné

        if (selectedIso) {

            const country =
                countryFeatures.get(selectedIso);

            selectCountry(

                selectedIso,

                country?.name || selectedIso

            );

        }


        $("status").textContent =

            `${records.length.toLocaleString("fr-FR")} rendez-vous chargés depuis Grist.`;

    }


    // ========================================================
    // 16. RECHERCHE
    // ========================================================

    $("event-search").addEventListener("input", () => {

        if (selectedIso) {

            renderEvents(
                countryIndex.get(selectedIso) || []
            );

        }

    });


    // ========================================================
    // 17. FILTRE PAR CATEGORIE
    // ========================================================

    $("category-filter").addEventListener("change", () => {

        if (selectedIso) {

            renderEvents(
                countryIndex.get(selectedIso) || []
            );

        }

    });


    // ========================================================
    // 18. REINITIALISATION DE LA SELECTION
    // ========================================================

    $("reset-selection").addEventListener("click", () => {

        selectedIso = null;

        $("country-title").textContent =
            "Sélectionnez un pays";

        $("country-meta").textContent =
            "Les événements associés apparaîtront ici.";

        $("map-hint").textContent =
            "Cliquez sur un pays pour consulter son historique.";

        $("event-search").value = "";

        $("category-filter").value = "";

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


    // ========================================================
    // 19. CONNEXION A GRIST
    // ========================================================

    if (window.grist) {

        grist.ready({

            requiredAccess: "read table"

        });


        grist.onRecords(updateRecords);

    } else {

        $("status").textContent =

            "Mode aperçu : ajoutez ce widget dans Grist pour charger les rendez-vous.";

    }


    // ========================================================
    // 20. DEMARRAGE
    // ========================================================

    loadMap();

})();
