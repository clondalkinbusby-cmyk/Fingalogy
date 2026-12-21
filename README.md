# Fingalogy websites

One codebase builds three websites:

| Website | Page | Output |
|---|---|---|
| fingalogy.com | `international/` (country choice) | `dist/com` |
| fingalogy.ie | `country/` | `dist/ie` |
| fingalogy.co.uk | `country/` | `dist/uk` |

## Commands

- `npm ci` installs the libraries.
- `npm run preview` builds the sites and serves them on ports 4174 (com), 4175 (ie) and 4176 (uk).
- `npm run dev:ie`, `dev:uk` and `dev:com` start one site with live reload.
- `npm run build` writes the files for the web servers to `dist/`.

## Before launch

- Set `reportEndpoint` in `sites.config.js` so that the form sends reports directly. Until then it opens the visitor's email app.
- Have the privacy notice (`country/privacy.html`) approved, then set `privacyApproved` to `true` in `sites.config.js`.
- Set `live` to `true` in `sites.config.js`. Until then, search engines are told not to list the sites.
- This repository is public. Do not add passwords, keys or company documents.

Sky and surface photos in `country/assets/scene` come from Poly Haven (CC0).

## Still pictures

`country/assets/poster` holds a still of the first 3D frame per site (wide: 1000 px high, tall: for screens up to 800 px wide). Make them again when the van, the road or the first camera position changes, or the picture will jump when the 3D scene starts.

## Test version

`npm run build:test`, then `firebase deploy --only hosting --config firebase.test.json --project <project id>`. It publishes to the `testUrl` addresses in `sites.config.js`, which search engines are told not to list.

## Live version

`npm run build`, then `firebase deploy --only hosting --config firebase.json --project <project id>`. The live and test versions use the same three Firebase sites, so a test deploy replaces the live pages.
