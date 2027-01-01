# Vorld

Vorld is a typing-first geography atlas. Practice 195 countries in 10-question rounds or connect a pair of countries across land borders.

- Five typed quizzes: flag → country, flag → capital, country → capital, map → country, map → capital.
- Adaptive rounds: a round is mostly the countries you almost know, plus a couple you have not tried, two you usually get right, and now and then one you usually get wrong.
- Two border modes: type countries or their capitals, in any order. The silhouette map shows every recognized guess and can optionally show the surrounding borders. A disconnected guess can join the route later. A longer connected path also wins.
- Per-country accuracy by quiz mode, with attempts shown. Route wins are counted separately. Play without signing in, or open Stats to connect a Vorld profile with a name and passphrase. Progress then syncs between devices. A new profile starts with this browser’s guest stats; an existing profile loads its cloud stats and leaves guest stats separate. Language, filters, and rounds in progress are not synced. Vorld and Valentyping use separate profiles.
- Optional quiz regions. Border mode supports Europe, Asia, Africa, the Americas, and worldwide routes. There is no Oceania-only route mode because this dataset has no playable chain there.

## Run or deploy

The game runs in the browser. Optional sync uses a separate Cloudflare Worker and D1 database. Serve the repository root over HTTP, for example `python3 -m http.server 8000`, then open `http://localhost:8000/`. For GitHub Pages, use **Deploy from a branch → main → / (root)**. No build or API keys are required for the frontend. For sync, deploy `sync-worker.js` as a Cloudflare Worker, create a D1 database with `sync-schema.sql`, and bind it as `DB`. Set `ALLOWED_ORIGIN` for a different site origin, and update `ROOT` in `sync.js` if the Worker URL differs.

Run `node engine.test.mjs` to verify the data, grading, stats calculations, and route generation. The quiz set uses the [193 UN member states](https://www.un.org/en/about-us/member-states) and the [two non-member observer states](https://www.un.org/en/about-us/non-member-states). This is a study convention, not a position on borders or recognition. Routes are a teaching graph, not trip planning. They use selected land borders only; dependencies are not separate playable nodes. France–Brazil and France–Suriname are included via French Guiana. Some boundary cases are simplified or omitted.

## Data and credits

- Route gameplay is inspired by [Travle](https://travle.earth/); Vorld's code, data preparation, quizzes, and design are separate.
- `countries.json` adapts [mledoze/countries](https://github.com/mledoze/countries) at `b308798e6a52c231b192eec2fcefeb886a7e16bc`, under [ODbL 1.0](DATA-LICENSE.md). It includes the filtered and adapted names, capitals and land-border graph, with spelling aliases and map anchors. Guiana context: [European Commission, French Guiana](https://ec.europa.eu/regional_policy/sources/policy/themes/outermost-regions/rup_2018/rup_partner_french_guiana_en.pdf). Capital context includes [Equatorial Guinea's January 2026 decree](https://www.guineaecuatorialpress.com/index.php/noticias/decreto_ley_por_el_que_se_declara_la_ciudad_de_la_paz_djibloho_capital_de_la_republica_de_guinea_ecuatorial) and [South Africa's government](https://www.gov.za/about-sa/south-africa-glance).
- `world.json` contains simplified SVG path data from Natural Earth's 1:10m Admin 0 countries at `ca96624a56bd078437bca8184e78163e5039ad19` ([public domain](https://www.naturalearthdata.com/about/terms-of-use/)). Shapes use the source's depiction of boundaries and are intended for an unlabeled quiz map.
- `flags.json` bundles 4:3 SVGs from [flag-icons](https://github.com/lipis/flag-icons) at `0b7f5e045459dcbe10dcfa81cd8d4a03d47f3499`, under the [MIT license](FLAG-LICENSE.txt).

To regenerate the data, install `shapely` and run `python3 generate-data.py <countries.json upstream> <ne_10m_admin_0_countries.geojson> <flag-icons checkout> .` using the pinned sources above.
