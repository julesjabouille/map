# Widget Grist – Carte des réunions par pays

Carte choroplèthe interactive hébergée sur GitHub Pages et intégrable comme widget personnalisé dans Grist.

## Fonctionnalités

- Lecture des lignes de la table Grist sélectionnée.
- Pays identifiés par code ISO3 dans la colonne `ISO` (plusieurs codes acceptés dans une même cellule).
- Couleur par `Catégorie` de la réunion la plus récente pour chaque pays.
- Clic sur un pays : historique chronologique des réunions.
- Recherche textuelle et filtre par catégorie.
- Clic sur une réunion : déplacement du curseur Grist vers la ligne correspondante (si Grist fournit l'identifiant de ligne).

## Colonnes attendues

Les noms doivent correspondre exactement à ceux-ci :

`Date`, `Pays`, `ISO`, `Catégorie`, `Organisation`, `Sujets`, `Niveau`, `Participants`, `Contacts`, `Actions`.

La colonne `ISO` doit contenir un ou plusieurs codes ISO alpha-3 (ex. `FRA`, `DEU`, `SEN`). Les codes multiples peuvent être séparés par des virgules, points-virgules, espaces ou retours à la ligne.

## Publication sur GitHub Pages

1. Créez un dépôt GitHub, par exemple `grist-carte-pays`.
2. Déposez à sa racine les fichiers `index.html`, `style.css`, `app.js` et le dossier `data` (le dossier est facultatif, les frontières sont chargées depuis une source GeoJSON publique).
3. Dans **Settings → Pages**, choisissez **Deploy from a branch**, branche `main`, dossier `/ (root)`, puis enregistrez.
4. Attendez la publication. L'adresse sera de la forme `https://VOTRE-UTILISATEUR.github.io/grist-carte-pays/`.

## Intégration dans Grist

1. Dans le document Grist, ajoutez une vue : **Ajouter une vue → Widget personnalisé**.
2. Dans **Données**, sélectionnez la table contenant les réunions.
3. Dans **Personnalisé → URL**, collez l'adresse GitHub Pages.
4. Accordez au widget l'accès **Lecture de la table**.
5. Dans la configuration des colonnes visibles du widget, rendez disponibles les dix colonnes listées ci-dessus (`Date` à `Actions`) : le widget lit les lignes transmises par Grist.
6. Vérifiez que le widget reçoit bien les lignes de la table. Il utilise les noms de colonnes indiqués ci-dessus.

## Règle de couleur

Par défaut, un pays prend la couleur de la `Catégorie` de sa réunion la plus récente (selon `Date`). Cette règle est définie dans `latestEventForCountry()` dans `app.js`.

## Dépendances externes

- Grist Plugin API : `https://docs.getgrist.com/grist-plugin-api.js`
- Leaflet : CDN `unpkg.com`
- Fond cartographique : CARTO
- Frontières : GeoJSON public `datasets/geo-countries`

Le widget ne contient aucune clé API ni aucun identifiant de connexion. Il lit uniquement les données que Grist lui transmet après autorisation.
