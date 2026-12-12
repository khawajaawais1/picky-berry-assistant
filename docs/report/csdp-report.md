@ACKNOWLEDGEMENTS

We thank our supervisor, Olena Kaikova, Ph.D., for her guidance and feedback during the course. Her comments on our homework reports and presentations helped us to make the service design clearer at each step.

We also thank Vagan Terziyan for the course lectures and for the ideas behind cognitive services. The course requirements on semantic technologies, reasoning and proactive services shaped many of our design decisions.

AI tools were used in this project for help with code debugging, for help with the presentations and for a check of the report structure. The team reviewed all suggestions from these tools, and the content and the decisions in this report are our own.

@TOC

# 1. Introduction

Finland has large wild berry resources, and under everyone's right anyone may pick berries in almost all forests. About 500 million kg of wild berries grow in Finland every year, but less than 10% of this crop is harvested [1]. One reason is that pickers do not know where good patches are or when the berries are ripe. A trip to an area where the berries are not ripe yet or are already picked costs time and travel.

Our team built Picky: Berry Picker Assistant to help with this problem. Picky is a mobile app with a live map of berry zones. Each zone has a yield score from 0 to 100, a confidence level and a ripeness state for 4 species: bilberry, lingonberry, cloudberry and crowberry. The first score comes from national forest maps and the ripening season of each species. Then the score changes when pickers visit a zone, rate the harvest and send photos.

The pilot area is a 60 × 60 km square around Jyväskylä. The app works in English and Finnish, and one codebase builds the app for Android and iOS. Behind the app there is an Application Programming Interface (API), a database, a machine learning (ML) service, a reasoning service for explained alerts and a web console for operators. Figure 1 shows the map screen of the app.

FIG: fig/a01-map.png | Figure 1: The map screen of Picky with berry zones around Jyväskylä (iOS Simulator, version 0.5.8). | 6

The project ran from September to December 2026 in the course TIES4570 Cognitive Service Development Project at the University of Jyväskylä. First, we did research and service design in the homework reports. Then the team wrote the first code on 22 October 2026 and built the service in 3 sprints. We showed the final service in the demo and final defence on 3 December 2026. This report describes the service as it was in version 0.5.8, the final version of 3 December 2026.

The report has the following structure. Sections 2 to 7 describe the business idea, the social impact, the possible profit, the competition, the ownership and our future plans. Sections 8 to 13 describe the technology, the service design, the inputs and outputs of the main services, the functions of the app, the core algorithms and the reasons for our technical choices. Sections 14 to 17 describe the roles and the work of the team, including a personal note from each member. Section 18 gives the conclusion, Section 19 lists the references, and the appendix has a user guide, a programmer's guide and a table of the course topics with the sections that cover them.

# 2. Business Idea: Domain, Users and Benefits

## 2.1 Domain

The domain of Picky is wild berry picking in Finland. Everyone's right (jokaisenoikeudet) allows anyone to pick wild berries in almost any forest, including privately owned land. Many families, cottage owners and hikers pick berries for their own use. Also, some people pick berries to sell them to berry-buying companies.

The commercial market is large, but it varies strongly from year to year. In 2025, companies bought 16.4 million kg of wild berries and paid €34.7 million to pickers [2]. In 2024, the same companies paid €9.0 million [2]. Bilberry purchases were 9.4 million kg in 2022, 1.2 million kg in 2024 and 6.8 million kg in 2025 [2]. One reason for these changes is the supply of pickers. Foreign pickers collected 75% of the berries bought in 2025, compared with 36% in 2024 [2]. The structure of the industry may also change. The Finnish Competition and Consumer Authority has proposed penalty payments of about €9.4 million for a cartel in the wild berry sector between 2013 and 2023, to be decided by the Market Court [19].

## 2.2 Users

We designed Picky for 3 user roles. The first role is the picker, who uses the map, visits zones and sends reports. The second role is the buyer, who would buy berries from pickers in a marketplace. The third role is the administrator, who checks reports, accounts and the health of the service in the web console.

The picker role is the centre of the service. The buyer role exists in the app, but the marketplace is paused, as recorded in our decision record `docs/decisions/0010-marketplace-paused.md`. In the business case we also identified 4 customer segments: hobby pickers, active domestic pickers who sell part of their harvest, berry-buying companies, and researchers and public organisations. Hobby pickers form the largest group, but most of them will expect a free service. Companies are few, but they make purchasing and staffing decisions that depend on where and when berries are available.

## 2.3 Benefits

For pickers, the main benefit is less time spent on unproductive trips. The map shows where a species can grow and whether it is ripe on a given date. The score also includes recent reports from other pickers, so the map can reflect the current season. Each score and alert comes with its reasons in plain language, for example "in ripe window" or "good site".

Picky also protects the picker. Exact GPS tracks are not shown to other users, and the reports of a zone stay hidden until 3 pickers have reported there. This rule is in the code as the setting `MIN_REPORTERS_FOR_AVERAGE` with the default value 3 (`picky-server/src/config/environment.ts:39`). Reports are weighted by the trust of the reporter, which reduces the effect of false reports. The map and the zones can be downloaded for offline use in the forest.

For companies, Picky could give aggregated regional data on ripening and reported yields. This is a proposal and is not part of the current prototype. We describe it in Section 4.

# 3. Social Impact

Picky can make wild berries easier to use for people who pick only now and then. Many domestic pickers do not know good spots, and guidance on where to go can make a trip shorter and more successful. This matters more now, because the supply of foreign pickers has become uncertain. About 2,600 seasonal work visas were granted to wild berry pickers for summer 2025 [3]. For 2026, the Ministry for Foreign Affairs refused the majority of the applications it had processed by early July [4], and only 123 pickers from Thailand were granted visas [5].

The service also supports outdoor activity and a better use of a natural resource that is largely not harvested. Reports from pickers create new observation data on berry yields. In the future, this data could support research, for example together with the citizen-science work of the Natural Resources Institute Finland (Luke) [6].

Privacy is part of the social side of the service. Location data is personal data under the General Data Protection Regulation (GDPR), so we designed the app to share zones and durations, not GPS tracks. Pickers can export or delete their data, and personal data is purged after 12 months. Safety features, such as a route back and an SOS button, are planned only and are not built.

# 4. Potential Profit

## 4.1 Market figures

The market figures show both the size of the resource and the uncertainty of the commercial market. Table 1 summarises the figures from our business case. Figure 2 compares the estimated crop with the amount bought by companies in 2025, and Figure 3 shows how purchases changed between 2015 and 2025.

TABLE: Table 1: Market figures for Finnish wild berries.
| Indicator | Value | Source |
|---|---|---|
| Wild berries growing each year (estimate) | About 500 million kg | [1] |
| Share of the crop harvested | Less than 10% | [1], [7] |
| Wild berries bought by companies, 2025 | 16.4 million kg | [2] |
| Paid to pickers, 2025 (2024) | €34.7 million (€9.0 million) | [2] |
| Average price paid, 2025 | Bilberry €2.39/kg, lingonberry €1.90/kg | [2] |
| Share picked by foreign pickers, 2025 (2024) | 75% (36%) | [2] |
| Companies reporting purchases, 2025 | 38 | [2] |

FIG: ../business/figures/figure-1-crop-vs-purchases.png | Figure 2: Estimated annual wild berry crop in Finland compared with the amount bought by companies in 2025, million kg. Data from [1] and [2]. | 13

FIG: ../business/figures/figure-2-purchases-2015-2025.png | Figure 3: Wild bilberry and lingonberry bought by companies in Finland, 2015 to 2025, million kg. Data from [2]. | 13

## 4.2 Revenue model

We propose that the core map stays free, because the reports from pickers keep the map up to date. A paid map would reduce the number of users and so the number of reports. Revenue would come from optional services. Table 2 lists the offerings we propose. The prices are first proposals and need to be tested with real users.

TABLE: Table 2: Proposed offerings.
| Offering | Target group | Content | Proposed price |
|---|---|---|---|
| Picky Free | All pickers | Map, zone scores, ripeness, reports, local alerts | Free |
| Paid tier | Active pickers | Wider alert area, routes, private shared spots, season statistics | About €12 per season, below the €19.99 annual price of the Satokausi map [8] |
| Data service (Picky Insight) | Berry-buying companies | Aggregated regional data on ripening and reported yields | To be agreed with pilot customers |
| Marketplace (later) | Pickers and buyers | Listings and orders between pickers and buyers | Commission on sales, not part of the current prototype |

Personal data would not be sold. Companies would receive aggregated information at regional level, and not individual tracks or private spots.

## 4.3 Outlook for the 2027 season

During the course, all parts of the service ran on the free tiers of cloud services. Regular use would need paid hosting, app store developer accounts, labelled training images that may be used commercially, and a commercial licence for the object detection library or a different library. We did not prepare a full financial forecast, because user numbers, willingness to pay and the value of the data to companies can be estimated reliably only after at least one picking season. Table 3 gives a rough estimate for the 2027 pilot in 3 scenarios, to show the scale of the costs and the revenue. All numbers in the table are our own estimates and not measured values.

TABLE: Table 3: Rough estimate for the 2027 pilot season in 3 scenarios. All values are estimates.
| Item | Low | Middle | High |
|---|---|---|---|
| Active users in the pilot area | 500 | 2,000 | 5,000 |
| Share of users who buy the paid tier | 2% | 5% | 8% |
| Paying users | 10 | 100 | 400 |
| Revenue at €12 per season | €120 | €1,200 | €4,800 |
| Revenue after the 15% store fee | €102 | €1,020 | €4,080 |
| Hosting and store accounts for 1 year | About €800 | About €800 | About €800 |
| Result for the season | Loss of about €700 | Profit of about €200 | Profit of about €3,300 |

The cost line uses list prices in US dollars: the database on Supabase Pro at USD 25 a month [21], the 2 Python services on Render Starter at USD 7 a month each [22], the API and the admin console on Vercel Pro at USD 20 a month [23], the Apple Developer Program at USD 99 a year [24] and the Google Play registration at USD 25 once [25]. Together this is about USD 830 for the first year, which we round up to about €800 to leave room for exchange rates and extra usage. Apple keeps 15% of the price for developers with small sales [26], and we assume the same fee on Google Play. The table leaves out the work of the team, the labelling of new training images and the licence for the detector. Ultralytics does not publish the price of its Enterprise Licence [18], so the estimate assumes a switch to a detector with a permissive licence, which costs work but no fee. The high scenario shows a small profit, but the table leaves out these costs, so the pilot is a test of value and not a source of profit.

For this reason our forecast for the next season is a pilot plan. First, we would solve the licence issues and publish the app. Second, we would run a pilot in the Jyväskylä area in the 2027 picking season. The pilot would measure the number of active users, their willingness to pay for the paid tier and the interest of berry-buying companies in regional data. A paid tier and a data service would start only if the pilot shows clear value. Section 7 shows this plan as a timeline.

# 5. Competition in the Market

## 5.1 Existing services

Several Finnish services already help berry pickers. Table 4 summarises the services we found, based on the descriptions of their providers. Some services show areas where berries can grow, and one service forecasts when bilberries ripen.

TABLE: Table 4: Existing services for berry pickers in Finland.
| Service | What it offers | Price | Limitation relevant to Picky |
|---|---|---|---|
| Karttaselain (AccelBit Oy) | Topographic map app with free maps of suitable growing areas for berries and mushrooms [9], [10] | Berry maps free | Shows areas where growing conditions are met, not individual berry spots [10] |
| Satokausi app (Satokausi Media Oy) | Seasonal calendar and a map of growing places based on open geodata, biological data and forest data [8] | Map €19.99 per year | Model-based map, no reports from pickers described |
| Mustikkaan.fi | Daily forecast of bilberry ripening based on weather data of the Finnish Meteorological Institute [11] | Free | Bilberry ripening only, does not locate patches |
| Marjahavainnot.fi (Luke) | Citizen-science berry observations since 2017 [6] | Free | Observation locations shown at the level of a 25 km² area [12] |
| Bilberry high-yield maps (National Land Survey of Finland) | Research maps based on laser scanning, geospatial data and smartphone photos [13] | Free | Differences between years are not included [13] |
| FEROX (EU Horizon Europe project) | Research on drones, AI and 3D forest models to support wild berry pickers [7] | Research project, ended August 2025 [14] | Not a consumer service |

## 5.2 Comparison

The existing services focus on where berries can grow or on when they ripen. We did not find a service that combines this with in-season reports from pickers. Karttaselain is the closest competitor, because it is free and already offers several berry maps. Luke's citizen-science work is closer to a possible partner than to a competitor.

This comparison has limits. It relies on public descriptions and may not cover every function of each service. We did not test the competing apps in a picking season.

## 5.3 How Picky differs

Picky combines a habitat-based score with reports from pickers during the season. Figure 4 shows how a report from a picker changes the map. A visit is recorded when a picker stays in a zone for 5 minutes. After the visit, the picker can give a rating, the amount picked and a photo. A berry detector counts the berries in the photo, and the report is weighted by the trust of the picker before it changes the score.

FIG: ../business/figures/figure-3-report-flow.png | Figure 4: How reports from pickers update the map in Picky. | 15

The second difference is that scores and alerts carry their reasons. An alert says, for example, which zone is ripe, the score and the confidence. In our tests, a yield model based on weather data and harvest statistics did not perform better than the assumption of an average year (Section 12.6). This result supports our idea that reports from pickers are an important source of information during the season.

# 6. Ownership

Mohammad Sayeem Sadat Hossain is the owner and leader of Picky. The other 6 team members, Rakibul Hasan Remon, Md Salman Hossan Prottoy, Hassan Haider Syed, Syed Sabih Ahmed Zaidi, Awais Amir and Syed Ali Asmer, are business partners. The source code is kept in one GitHub repository of the team [15].

Two parts of the current prototype limit commercial use. The berry detector was trained on the WildBe dataset, which is published under the Creative Commons Attribution Non-Commercial 4.0 licence [16], [17]. The detector also uses Ultralytics YOLO, which is available under the AGPL-3.0 licence, and use without publishing the whole project as open source needs an Enterprise Licence [18]. Before a paid launch, the owners would need to collect their own labelled images, or ask the dataset authors for permission, and either buy a licence or use a detector with a permissive licence.

# 7. Future Plans

Our future plans have two parts: next steps that continue the current prototype, and extra functions from the original design. The next steps were listed in the final demo. First, the app can be published on iOS when the team joins the Apple Developer Program, which costs 99 USD per year. Second, the Android app can be published on Google Play, because the Android App Bundle and the internal test track are already set up.

The most important step is a real picking season in 2027. In this season, real reports from pickers would test whether reports improve the scores. Then the weather data of the Finnish Meteorological Institute (FMI) and the satellite vegetation index (NDVI) could be added to the score, because the pipelines for both are built and tested. Also, the lingonberry detection needs more labelled photos, the production secrets for backups and background jobs need to be set, and visit detection in the background needs a privacy review first. Figure 5 shows the proposed timeline from 2027 to 2029.

FIG: ../business/figures/figure-4-next-steps.png | Figure 5: Proposed next steps, 2027 to 2029. Blue marks the steps for pickers, and the shaded band marks the picking season. The figure comes from the business case and places the paid tier in 2027, but as Section 4.3 explains, a paid tier would start only if the 2027 pilot shows clear value. | 15

The original design also has 5 extra functions and 6 future developments, as listed in the feature catalogue `docs/features/README.md` [15]. The extras are a marketplace with escrow, video analysis and fraud checks, rewards and badges, a safety route back with SOS, and admin and verification tools. The admin tools are built, and the marketplace has screens with a test-mode order but is paused. The future developments are a large language model assistant in Finnish and English, a planner with several agents, Linked Data, drone and wild bee data, a cognitive zone judgement and growth beyond Finland. For each of them the design leaves a technical hook, for example the JSON-LD context for Linked Data, which is already served by the API.

# 8. Technology

We applied 9 AI competences in the research and development of Picky. Table 5 lists them, how the service uses each one and the sections that describe it. Other areas, such as large language models, Linked Data and systems with several agents, are left for future development (Section 7).

TABLE: Table 5: AI competences applied in the research and development of Picky.
| AI competence | How it is applied in Picky | Sections |
|---|---|---|
| Ontologies | A berry ontology in OWL describes zones, species and ripeness stages | 9.4 |
| Knowledge graphs | The reasoning service builds a graph of zones and scores every morning | 8.2 and 12.7 |
| Semantic Web | RDF facts, SPARQL queries and a JSON-LD context for the API | 9.4 and 10.5 |
| Reasoning | 2 SPARQL rules create alerts, and each alert gives its reason | 10.5 and 12.7 |
| Machine learning | 2 learned models were compared with 2 simple methods for season quality, and a simple baseline was shipped because it had the lowest error | 12.6 |
| Deep learning | A YOLO11n neural network detects and counts 4 berry species in photos | 10.1 and 12.5 |
| Intelligent agents | A daily job scores the zones and decides by rules which pickers to alert, without a request from the user | 10.5 |
| Human-agent collaboration | Pickers rate zones and send photos, and these reports correct the scores | 10.3 and 12.3 |
| Collective hybrid intelligence | Reports from many pickers are weighted by trust and combined with the map score | 10.4, 12.3 and 12.4 |

## 8.1 Overview

Picky is built from 6 running parts and a set of data pipelines, which live in one GitHub repository [15]. The mobile app is written in TypeScript with React Native and Expo, so one codebase builds the app for Android and iOS. The app talks to one API, called picky-server, which is built with NestJS and hosted on Vercel. The API stores its data in PostgreSQL with the PostGIS and h3 extensions on Supabase.

Two Python services run on Render. The ML service runs the berry detector, the zone scores and the rules for reports and trust. The reasoning service loads the berry ontology, runs the alert rules every morning and sends push alerts through Firebase Cloud Messaging (FCM). The sixth part is a web console for administrators, built with React and Vite and hosted on Vercel. Table 6 lists the main technologies and their versions in version 0.5.8.

TABLE: Table 6: Technologies and versions in version 0.5.8, taken from the package files of each part.
| Part | Main technologies and versions | Package file | Hosting |
|---|---|---|---|
| Mobile app | Expo ~58.1.1, React Native 0.88.1, React 19.3.0, TypeScript ~6.0.3, MapLibre React Native ^11.5.1, TanStack Query 5, Zustand 5, Zod 4, NativeWind 4, expo-sqlite with Drizzle | `app/package.json` | Android and iOS devices |
| API (picky-server) | NestJS 11.0.1, TypeScript 5.7.3, Kysely 0.27.6, node-pg-migrate 7.9.1, argon2, helmet | `picky-server/package.json` | Vercel |
| Admin console | React 19, Vite 6, React Router 7, Leaflet 1.9.4 | `admin/package.json` | Vercel |
| ML service | FastAPI 0.165.0, onnxruntime 1.29.0, numpy 2.4.6, pandas 3.0.5 | `ml/requirements*.txt` | Render |
| Reasoning and push | rdflib 7.6.0, APScheduler, firebase-admin, FastAPI | `backend/pyproject.toml` | Render |
| Data pipelines | geopandas, h3, rasterio, sentinelhub | `data/` | Scripts and CI |
| Database | PostgreSQL 17, PostGIS, h3 | 17 migration files in `picky-server/migrations/` | Supabase |

The team used GitHub Actions for continuous integration (CI). The repository has 18 workflow files in `.github/workflows/`. They check each pull request, build the Android app with Expo Application Services (EAS) and publish releases with the Android package on GitHub Releases. Three workflows (backup, job drain and ML keep-warm) are merged but fail on the main branch, because the secrets they need are not set yet.

## 8.2 System Architecture

Figure 6 shows how the parts of Picky work together. The app is the only part that pickers use. All other parts serve the app or the operators.

FIG: fig/architecture.png | Figure 6: System architecture of Picky in version 0.5.8. | 16

### Client side

The mobile app has a map, zone details, visits, reports, alerts, privacy settings and offline downloads. The map uses MapLibre with a vector basemap from OpenStreetMap. The app keeps a local SQLite database with an outbox. When there is no network, visits, reports and photos wait in the outbox and are sent when the connection returns. TanStack Query handles data from the server and its cache, and Zustand keeps the state of the user interface.

The admin console is a second client. It is a web application for users with the admin role. It reads the state of the service from the API and lets an administrator hide or restore reports, check accounts and follow the job queue.

### Backend services

The API, picky-server, is split into modules for admin, analytics, app configuration, audit, auth, health, jobs, media, ml, operations, reports, species, visits and zones. It handles sign-up and sign-in with argon2 password hashes and JSON Web Tokens (JWT). It stores visits and reports with their zones, and it keeps a job queue in PostgreSQL. The API is documented with OpenAPI, and the documentation is served at `/docs`.

The database is PostgreSQL 17 on Supabase. PostGIS handles geometry, and the h3 extension gives each zone a stable hexagon identifier. The schema is created by 17 migration files.

### AI services

The ML service is a FastAPI application. It runs a YOLO11n berry detector exported to the Open Neural Network Exchange (ONNX) format, so it needs only onnxruntime and no training library. It also computes zone scores from a forest grid and applies the rules for reports and trust. The API calls the ML service with an API key header.

The reasoning service is a second FastAPI application. Every morning at 06:00 Helsinki time it scores the zones, builds a knowledge graph with rdflib, runs 2 SPARQL rules and writes alerts with their reasons. Then it filters the alerts and sends push notifications through FCM to Android phones. On iOS, the alerts appear in the inbox of the app.

# 9. Service Design

## 9.1 Design principles

We followed a small set of design principles from our architecture document. These principles came from the course rule to keep the service simple and cheap, from the small team of 7 students and from the fact that there was no berry season during the course.

- Modular monolith: the API is one deployable application, split into modules with clear interfaces. A module can be moved out later without a rewrite.
- PostgreSQL does most of the work: spatial queries, the job queue and analytics live in one database.
- Offline first: the app works in the forest without a network and syncs later. Each write carries an identifier created on the phone, so a retry does not create a duplicate.
- Explainable by design: each score and alert stores its inputs and the rule that produced it, so the app can show the reason.
- Contract first: the API is described with OpenAPI before the screens use it.
- Free tiers: each part runs on a free plan of a cloud service.

## 9.2 Data sources

The service uses open data and data from its own users. The forest grid comes from the Multi-Source National Forest Inventory (MS-NFI) 2023 of Luke [20]. The basemap comes from OpenStreetMap through Protomaps. The berry detector was trained on the WildBe dataset with 3,516 images and 18,468 labelled berries [17].

Two more data pipelines are built in the `data/` folder: daily weather from the FMI open data service and the vegetation index from Sentinel-2 satellite images. These pipelines have 28 tests, but their data is not yet part of the live score. The reason is that the season-quality model did not improve with weather data (Section 12.6), and a real season of reports is needed to test them.

## 9.3 From a visit to the map

The service is built around one flow: a picker visits a zone, reports the harvest and the map changes. This flow has 7 steps.

1. Arrive: the app notices that the picker has been in a zone for 5 minutes and starts a visit.
2. Save offline: the visit is kept on the phone in the SQLite outbox.
3. Report: after picking, the picker gives a rating from 1 to 5, the amount in litres and an optional photo.
4. Store: the API saves the visit and the report with the zone.
5. Count: the ML service counts the berries in the photo for each species.
6. Weigh: the report rule weights the report by the trust of the picker, the age of the report and whether a real visit backs it.
7. Share: the new score appears on the maps of other pickers, and the reasoning service creates alerts the next morning.

A worked example from the code shows the effect of one report (`ml/berry_ml/reports.py`). A bilberry zone has a map score of 55. A fully trusted picker sends a fresh report from a real visit with a photo of 32 bilberries. The photo gives an evidence score of 100, and the new zone score is 78.

## 9.4 Knowledge layer

The knowledge layer is a small ontology in the Web Ontology Language (OWL), written in Turtle files. The file `ontology/bpa.ttl` has 9 classes, 4 object properties and 15 data properties. The file `ontology/species.ttl` describes the 4 pilot species and 24 habitat suitability values, 1 for each species in each of 6 habitat classes. Figure 7 shows the classes and how they link.

FIG: fig/ontology.png | Figure 7: Classes and properties of the berry ontology in `ontology/bpa.ttl`. | 15

A zone has one species assessment for each berry. The assessment holds the yield score, the confidence and the suitability of the zone for that species. It links to a species and to a ripeness stage: unripe, ripening, ripe or past. The alert rules are SPARQL queries in `ontology/rules/ripe_nearby.rq` and `ontology/rules/ripe_soon.rq`. The API also serves a JSON-LD context at `/api/v1/context.jsonld`, which maps the API fields to the terms of the ontology.

## 9.5 Data and privacy

Zones are h3 hexagons, as decided in `docs/decisions/0003-h3-zones.md`. The server stores which zone a visit was in and how long it lasted, and not the GPS track. Exact tracks stay on the phone of the picker.

The app has screens for privacy settings and for the personal data of the user. A user can export the data or delete the account through the API. A job in the API purges personal data after 12 months, which is the value `PERSONAL_DATA_RETENTION_MONTHS` tested in `picky-server/src/jobs/privacy-jobs.service.spec.ts`. Zone reports are shown only when at least 3 pickers have reported in the zone.

## 9.6 Testing and quality

We tested the service with automated tests and by hand. On 2 December 2026, we ran all automated test suites on the main branch at commit `99795fa`. In total 2,271 tests passed and 0 failed, and 1 ML test was skipped because it needs the training library. Table 7 shows the results by part. This commit is version 0.5.7. Version 0.5.8 added 8 more pull requests, among them editable quiet hours, photos from the live camera only and an end-to-end test suite with Playwright, and we did not run the full count again at version 0.5.8.

TABLE: Table 7: Automated test results on 2 December 2026 at commit `99795fa`.
| Part | Tests passed | Test tool |
|---|---|---|
| Mobile app | 1,857 (204 suites) | Jest and Testing Library |
| API (picky-server) | 169 (38 suites) | Jest |
| Admin console | 96 | Vitest |
| Reasoning and ontology | 78 | pytest |
| Machine learning | 43 (1 skipped) | pytest |
| Data pipelines | 28 | pytest |
| Total | 2,271 | |

We also tested the final app by hand on Android and iOS against the live backend. On Android, we used the release package of version 0.5.6 in the BlueStacks emulator on 1 and 2 December. On iOS, we used the Xcode iOS Simulator on 2 December. Versions 0.5.7 and 0.5.8 followed on 2 and 3 December and added the rule that report photos come from the live camera, editable quiet hours, the map on the web build and more tests. The screenshots in Section 20.1 come from version 0.5.8. Table 8 shows the results, and its feature numbers are the 9 core features in Table 9.

TABLE: Table 8: Hands-on tests of the app on Android and iOS, 1 and 2 December 2026.
| Test case | Feature no. | Android (BlueStacks) | iOS (Simulator) |
|---|---|---|---|
| Create account and sign in | 1 | Pass | Pass |
| Map loads the pilot zones, species filters | 2 | Pass | Pass |
| Zone score, confidence and reasons | 6 | Pass | Pass |
| Zone reports, anonymous until 3 pickers | 5 | Pass | Pass |
| Alerts inbox and alert preferences | 7 | Pass | Pass |
| Walking route to a zone | 2 | Pass | Pass |
| Visit detected after 5 minutes in a zone | 3 | Emulator limit | Pass |
| Report with rating, litres and photo, saved offline | 4, 9 | Needs a visit | Pass |
| Season analytics on the Visits tab | 8 | Needs a visit | Pass |
| Offline map (18.5 MB) and zones downloaded | 9 | Pass | Not run |
| Private spots, GPS trails not public | 9 | Pass | Not run |
| Finnish language and dark theme | Interface | Not run | Pass |

The gap on Android is visit detection. A visit needs a stream of changing GPS positions, but BlueStacks sets one fixed location. For this reason we tested visits on iOS with a simulated route.

# 10. Inputs and Outputs

This section describes the 5 main services of Picky with their inputs and outputs. For each service we give the reason we chose it, its design, its input, its output and its specification. The specifications come from the ML API document `ml/API.md` and from the code of the reasoning service.

## 10.1 Berry detection

Service selection: pickers can add a photo to a report, and the service needs evidence from the photo that does not depend on the word of the picker. A berry detector gives this evidence as a count of berries for each species.

Design: the detector is a YOLO11n model trained on WildBe and exported to ONNX. It runs on the central processing unit (CPU) of the ML service with onnxruntime. The photo is not stored, and only the counts come back.

Input: a photo as a multipart file field in `POST /api/v1/ml/detections`. The app sends a resized JPEG with the EXIF data removed. PNG and WebP also work.

Output: the counts for bilberry, cloudberry, crowberry and lingonberry, the total, the image size, the model version and, as an option, the box and confidence of each detection. Figure 8 shows the detector output on a test photo that was not used in training.

FIG: fig/detector-test.jpg | Figure 8: Detector output on an unseen WildBe test photo with 2 cloudberries found. | 11

Specification: the photo can be at most 15 MB and 12,000 pixels on a side. The detection threshold is 0.25 by default and can be set between 0.05 and 0.95. On 312 unseen test photos the detector reached a mean average precision (mAP50) of 0.80 (Section 12.5).

## 10.2 Zone scores

Service selection: the map needs a score for every zone and species, even before any picker has reported. The forest grid and the ripening windows give this first score.

Design: the ML service keeps a grid of 54,756 cells of 256 × 256 m around Jyväskylä. For each zone centroid it averages the cells within 400 m and scores the 4 species for the given date. The API calls this service in a nightly job and stores the results.

Input: `POST /api/v1/ml/zone-scores` with a date and a list of 1 to 5,000 points. Each point has the zone identifier, the h3 index, the latitude and the longitude.

Output: for each point, the coverage, the number of cells used, the forest share and, for each species, a score from 0 to 100, a confidence, a ripeness state and an explanation. The explanation lists reasons such as `in_ripe_window`, `good_site` and `no_reports_baseline`.

Specification: in a test with 3,500 points, one call took 4.2 seconds and used 144 MB of peak Python memory. A point outside the grid returns the coverage value `none` and no scores, not a score of 0.

## 10.3 Report score update

Service selection: reports from pickers are the main way to bring the current season into the score. The service needs a clear rule that turns reports into a new score.

Design: for one zone and one species, the API sends the map score and all reports from the last 28 days. The ML service applies the report rule v2 (Section 12.3) and returns the new score.

Input: `POST /api/v1/ml/score-updates` with the map score, its confidence and explanation, and a list of reports. Each report has its time, rating, photo count for the species, the trust of the reporter and whether a visit backs it.

Output: the new score, its confidence, the map score, the feedback score, the evidence weight, the number of reports used and an updated explanation. In the worked example, the response is a score of 78 with a map score of 55, a feedback score of 100 and an evidence weight of 1.0.

Specification: a rating must be between 1 and 5, and an unknown field returns the HTTP error 422. The confidence becomes high when the evidence weight is at least 2 and the newest report is at most 7 days old.

## 10.4 Reporter trust

Service selection: some reports can be careless or false. A trust value for each picker reduces the weight of pickers whose reports often disagree with others.

Design: the trust value starts at 0.5 for a new user and changes after each report. The rule compares the rating with the mean rating of other users in the same zone in the last 7 days and checks the photo count.

Input: `POST /api/v1/ml/trust-updates` with the current trust, the rating, the photo count, the species and the zone consensus. The zone consensus is empty when no other user has reported in the zone in the last 7 days.

Output: the new trust value between 0.05 and 1.0 and the version of the rules. For example, a report that agrees with the consensus moves the trust from 0.50 to 0.55.

Specification: an unknown species or a rating outside 1 to 5 returns the HTTP error 422. A photo can raise trust but does not lower it, because lingonberry detection is weaker than detection of the other species.

## 10.5 Explained alerts

Service selection: the course asks for a proactive service. Pickers should learn about ripe zones without opening the app each day.

Design: the reasoning service runs a daily job at 06:00 Helsinki time with APScheduler. It scores the zones, turns the scores into RDF facts, runs the SPARQL rules and writes each alert with its reason to the database. Then a filter removes alerts that break the limits, and firebase-admin sends the rest to Android phones.

Input: the zones from the database and the alert preferences of each picker, such as species, radius and language. The service scores the zones itself with the zone grid from the ML package.

Output: an alert with a sentence that explains it, for example "Ripe bilberry in zone Kulonpalonmäki 1, yield score 68, medium confidence." The alert appears as a push notification on Android and in the inbox of the app on both platforms. Each alert is stored in the database together with a log of the rule that produced it.

Specification: a picker receives at most 2 alerts per day, the same zone is not repeated within 3 days, and no alerts are sent in the quiet hours from 21:00 to 07:00. These limits are the constants in `backend/app/modules/push/throttle.py`, lines 19 to 22.

# 11. Application Functionality

## 11.1 Picker side

The picker side of Picky is the mobile app. A new user creates an account with a name, email and password and accepts the terms and the privacy policy. Then the app asks for permission to use the location while the app is in use. After that, the user sees the map. The app has the following main screens in version 0.5.8, each a route under `app/src/app/`:

- Sign in, create account and password reset.
- Discover: the map with zones coloured by the expected harvest, a species filter for 4 species and a search.
- Zone details: the score, the confidence, the ripeness and the reasons behind the score.
- Zone reports: recent reports of the zone, hidden until 3 pickers have reported.
- Route to zone: a walking route from the position of the user to the zone.
- Active visit: a timer that starts when a visit is detected.
- Post-visit feedback: a rating from 1 to 5, the amount in litres and an optional berry photo, taken with the live camera.
- Alerts and alert preferences: ripe-now alerts with their reasons, and settings for species, radius and quiet hours.
- Visits: the visit history and season analytics, such as the number of visits, the time in zones and the median stay.
- Privacy settings and your data: private spots, data export and account deletion.
- Downloads: the offline map area and the zones for use without a network.
- Language: English or Finnish.

Visit detection works while the app is open. The visit policy in `app/src/features/visits/domain/visit-policy.ts` sets the dwell time to 5 minutes. Visit detection in the background is out of scope for this version, as recorded in the app decision record `app/docs/adr/ADR-056-background-capture-is-out-of-scope.md`.

## 11.2 Operator side

The operator side is the admin console, a separate React and Vite web application. It has 10 pages: Overview, Operations, Analytics, Map, Zones, Queue, Moderation, Accounts, Feature lab and Audit log, and a detail view for each zone and each account. Only users with the admin role can open it, and each privileged change is written to the audit log with its reason and the state before and after the change. Figure 9 shows the Overview page with the live state of the service.

FIG: fig/admin-overview.png | Figure 9: The Overview page of the admin console with zone coverage, accounts, reports and the job queue (live data, 2 December 2026). | 15

On the Overview page, an administrator sees how many zones have a current score, the number of accounts, the reports of the last 7 days and the state of the job queue. On the Moderation page, an administrator can hide or restore a report. The Analytics page shows reports, visits and accounts per day for windows of 7, 30 or 90 days. The Feature lab sends test requests to the API from the browser. On the page of an account, an administrator can set the trust of a user with a written reason, and on the Moderation page an administrator can confirm or reject a report, which raises or lowers the trust of the reporter (ADR 0012). A change on the production service needs the word production to be typed as a confirmation. The header of the console compares the build and the newest migration of the deployed API with the ones that the console expects, and it shows an API skew warning when the API is behind, as in Figure 9. The queued, failed and overdue jobs and the old scores in Figure 9 come from the scheduled job drain, which waits for its repository secrets, as Section 8.1 explains.

## 11.3 Status of the core features

The design has 9 core features. All 9 were built and shown in the final demo on 3 December 2026. The team also records a stricter status for each layer in the feature catalogue `docs/features/README.md`, where a feature counts as done only when its acceptance criteria pass on the staging environment. Table 9 shows the demo status and the checks that are still open in version 0.5.8.

TABLE: Table 9: Status of the 9 core features in version 0.5.8. ✅ delivered and shown in the final demo on 3 December 2026.
| No. | Feature | Works in the app (demo, 3 Dec) | Staging sign-off and open checks |
|---|---|---|---|
| 1 | Accounts and roles | ✅ Delivered | App screens and secure session built, not all checked on staging. API done for auth, roles and consent. Reset mail built but off until the mail service is set. |
| 2 | Live site map with yield score and confidence | ✅ Delivered | App and API done. Data pipelines in progress. |
| 3 | GPS visit detection | ✅ Delivered | App tracker (foreground, outbox) and API done. |
| 4 | Feedback (rating, amount, photo) | ✅ Delivered | App feedback and photo analysis built. Offline photo queue not yet run on a device. API done. |
| 5 | Validation and trust weighting | ✅ Delivered | API done for trust updates, fraud flags and consensus. Admin trust editor built, not yet run on staging. |
| 6 | Yield prediction | ✅ Delivered | API score pipeline and nightly job done. Validation on staging not started. |
| 7 | Reasoning and explainable push alerts | ✅ Delivered | Reasoning service deployed. Push on Android. iOS push skipped (ADR 0009). |
| 8 | Analytics | ✅ Delivered | App cards and API done. Not yet run on staging. |
| 9 | Offline mode and privacy | ✅ Delivered | App outbox, privacy screens and offline map download built. API export, delete and 12-month purge done. Backup workflow merged, not yet run. |

In the final demo, we showed all 9 features in the app with an API behind each of them, so Table 9 marks all 9 as delivered. The catalogue is stricter than the demo, because it also counts the checks on staging and the parts that wait for secrets or a device test. These open checks are listed in the last column of the table. Three parts are narrower than the design: photos replace video, iOS uses an inbox instead of push, and visits are detected only while the app is open.

# 12. Core Algorithms and Calculation Methods

## 12.1 Zone score

The first score of a zone comes from the forest and the season. The ML service uses a grid of 256 × 256 m cells built from the MS-NFI 2023 maps of Luke [20]. The current grid, `zone-grid-jkl60-v2`, covers 60 × 60 km around Jyväskylä with 54,756 cells. Each cell holds the share of each forest type. The score of a zone for one species on one date is computed in `ml/berry_ml/zones.py` as:

EQ: score = 100 × site potential × ripeness × (year quality / 2) × 1.6

The site potential, from 0 to 1, is the forest mix of the zone multiplied by the typical yield in kg/ha of each forest type and divided by the yield of the best forest type. The ripeness is 1 inside the ripening window of the species, 0.5 within 10 days of the window and 0 at other times. The year quality comes from the season-quality model, and in version 0.5.8 it is 1.0, a normal year. A perfect forest with ripe berries in a normal year gives 80 points. The code keeps the year quality as a separate factor and limits it to at most 2.0, and the score itself is limited to 100. The last 20 points are left for better years and for reports from pickers. Figure 10 shows the site potential of 3 species on the grid.

FIG: fig/zone-preview.png | Figure 10: Site potential of bilberry, lingonberry and cloudberry on the forest grid around Jyväskylä, built from Luke MS-NFI 2023. The star marks Jyväskylä. | 15

## 12.2 Ripening windows

Each species has a ripening window, given as days of the year at latitude 62° N. The windows are constants in `ml/berry_ml/zones.py`, lines 51 and 52. For each degree of latitude further north, the window starts about 2 days later.

- Bilberry: day 190 to day 240.
- Lingonberry: day 225 to day 280.
- Cloudberry: day 185 to day 215.
- Crowberry: day 200 to day 260.

The ripeness state shown in the app follows from these windows. A zone is in the ripe window, in the ripening window, before the window, past the window or off season. Up to 60 days before the window the state is "before window", and earlier dates are "off season". For this reason, every zone showed "Outside the picking season" in December, which is the expected behaviour in winter.

## 12.3 Report weighting and score update

Reports change the score with the report rule v2 in `ml/berry_ml/reports.py`. First, each report gives an evidence score from 0 to 100 for one species. A rating gives (rating − 1) × 25, so a rating of 1 gives 0 and a rating of 5 gives 100. A photo gives the smaller of 100 and 100 × count / 30. When a report has both, the higher value is used, so a photo can raise a report but cannot lower it.

Second, each report gets a weight. The weight is the product of 3 factors:

EQ: weight = trust × recency × visit

The trust is the trust value of the reporter from 0 to 1. The recency is 0.5 to the power of the age in days divided by 7, so a report has half weight after 7 days, and the weight is 0 after 28 days. The visit factor is 1.0 when a detected visit backs the report and 0.5 when it does not.

Third, the new score blends the map score with the weighted mean evidence. The formula is:

EQ: score = (1.0 × S_model + W × S_feedback) / (1.0 + W)

Here S_model is the map score, S_feedback is the weighted mean evidence and W is the sum of the weights. In the worked example, W is 1.0, so the new score is 0.5 × 55 + 0.5 × 100 = 77.5, which rounds to 78. The confidence becomes high when W is at least 2 and the newest report is at most 7 days old, and at least medium when W is at least 0.5.

## 12.4 Trust

Each picker has a trust value that starts at 0.5 and stays between 0.05 and 1.0. A report agrees when its rating is within 1 star of the zone consensus, which is the mean rating of other users in the same zone and species in the last 7 days. A report also agrees when the detector finds the reported species in its photo. An agreeing report adds 0.05 to the trust.

A report disagrees when its rating is more than 1 star from the consensus and the photo does not confirm the species. A disagreeing report subtracts 0.10 from the trust. Other reports leave the trust unchanged. The penalty is larger than the reward, so a picker needs 2 agreeing reports to recover from 1 disagreeing report.

## 12.5 Berry detector training

The berry detector is a YOLO11n model, the smallest model of the YOLO11 family. The ML team trained it on the WildBe dataset [17] with 3,516 images and 18,468 labelled berries of 4 classes. The data was split 90/10 by source image, so that crops of the same image do not appear in both the training and the test data (`ml/README.md`). The training ran on a Kaggle T4 graphics processing unit (GPU) with an image size of 640 and a batch size of 32, and it stopped after 89 epochs. Figure 11 shows the training curves.

FIG: fig/train-results.png | Figure 11: Training and validation curves of the YOLO11n berry detector. | 16

Table 10 shows the accuracy on 312 test photos that were not used in training, taken from `handoff/metrics.json` of the ML handoff. The mean average precision at an overlap of 50% (mAP50) is 0.798 for all classes. Lingonberry is the weakest class with 0.551, because the berries are small, red and often hidden under leaves. This is also the reason why a photo does not lower the trust of a picker (Section 12.4).

TABLE: Table 10: Accuracy of the berry detector on 312 unseen test photos.
| Class and metric | Value |
|---|---|
| Bilberry, mAP50 | 0.943 |
| Cloudberry, mAP50 | 0.911 |
| Crowberry, mAP50 | 0.786 |
| Lingonberry, mAP50 | 0.551 |
| All classes, mAP50 | 0.798 |
| All classes, mAP50-95 | 0.559 |
| Precision (all classes) | 0.816 |
| Recall (all classes) | 0.754 |

## 12.6 Season-quality model

We also tried to predict whether a season would be better or worse than normal. The model predicts a year index for a region and a species from weather data and harvest statistics. We compared 4 methods with leave-one-year-out validation, where each year in turn is hidden from training and predicted. Table 11 shows the mean absolute error (MAE) of each method, from `yield_handoff/metrics.json` of the ML handoff.

TABLE: Table 11: Mean absolute error of the season-quality methods in leave-one-year-out validation. Lower is better.
| Species | Rows | Normal-year baseline | Frost rule | Ridge regression | Gradient boosting |
|---|---|---|---|---|---|
| Bilberry | 44 | 0.777 | 0.792 | 0.889 | 1.358 |
| Lingonberry | 43 | 0.854 | 0.895 | 0.982 | 1.246 |

The normal-year baseline had the lowest error for both species. Gradient boosting had the highest error, with 1.358 for bilberry against 0.777 for the baseline. With 44 rows or fewer, the data was too small for a complex model. For this reason we shipped the baseline, and the year quality in the zone score is 1.0.

## 12.7 Reasoning rule

The alerts come from SPARQL rules that run on an rdflib graph. Each morning, the reasoning service turns the latest scores into facts: a zone, its assessment for a species, the score, the confidence, the suitability and the ripeness stage. The rule `ripe_nearby.rq` selects assessments at the stage Ripe whose zone suitability is at least the minimum suitability of the species, ordered by the score.

Each result fills a sentence template with the zone, the species, the score and the confidence. The rule `ripe_soon.rq` works in the same way for the stage Ripening. Then the filter applies the limits from Section 10.5 before any alert is sent.

## 12.8 Visit detection

The app detects a visit on the phone. When the position of the user stays inside a zone for 5 minutes, the visit starts and a timer runs. When the user leaves the zone and comes back within 30 minutes, the same visit continues, so a short step outside does not split it. The default values were agreed in the team on 8 October 2026 and are set in `app/src/features/visits/domain/visit-policy.ts`.

The visit is saved in the outbox and sent to the API with the zone, the start and the end, but without the GPS track. The thresholds belong to a visit policy that the server owns, so they can be tuned after field tests without a new app build. In version 0.5.8, the tracker works in the foreground only.

# 13. Justification of Technical Choices

## 13.1 Frontend

We chose React Native with Expo for the mobile app. Our first plan was Flutter, but on 20 October 2026, before the first sprint, we changed the plan, as recorded in `docs/decisions/0002-react-native-expo.md`. The team member who built the app already worked with React Native. With React Native the app, the API and the admin console all use TypeScript, so team members can read and review code in all of them. Expo Application Services build the app in the cloud, so the team did not need a Mac to build for iOS.

MapLibre was chosen for the map, because it is free, needs no API key with billing and supports offline vector maps. SQLite with Drizzle gives a local database for the outbox and the cached zones. TanStack Query handles caching and retries of server data, and Zustand keeps the state of the user interface with little code.

## 13.2 Backend and API

Our architecture document planned one FastAPI application with a database on one virtual machine. During the project we changed this plan, and Table 12 lists the main changes with their reasons. The API became a NestJS application on Vercel with the database on Supabase. These free managed services meant that the team did not need to run and patch its own server.

TABLE: Table 12: Main changes from the original plan and their reasons.
| Planned | Built instead | Reason |
|---|---|---|
| Flutter app | React Native with Expo | One TypeScript codebase for Android and iOS, EAS builds (ADR 0002) |
| One FastAPI image on one virtual machine | NestJS on Vercel, Python on Render, Supabase | Free managed tiers and no server to run |
| Gradient boosting yield model | Normal-year baseline with forest maps and rules | Boosting error 1.36 against baseline 0.78 on hidden years |
| Video analysis of berries | Photo analysis with YOLO11n | Photos are smaller and faster, and enough for counting |
| Push on iOS and Android | Push on Android, inbox on iOS | iOS push needs the paid Apple account (ADR 0009) |
| Marketplace in the first version | Screens and a test-mode order, paused | Core features first, escrow needs payments (ADR 0010) |
| Background GPS tracking | Foreground tracking | Battery use and privacy (app ADR-056) |

The API is still a modular monolith (`docs/decisions/0001-modular-monolith.md`). Its modules have clear borders, and one module can be moved to its own service later. PostgreSQL with PostGIS handles spatial queries, and the job queue is a table in the same database, so the service needs no separate queue server. The h3 hexagons give each zone a stable identifier and make it easy to find neighbouring zones.

## 13.3 AI and ML

For berry detection we chose YOLO11n, the smallest model of its family. It is fast enough to run on a CPU, so the ML service needs no GPU. The model was exported to ONNX, so the service runs it with onnxruntime and does not need the training library. The final model file is 10.7 MB.

For the season quality we compared 4 methods and shipped the simplest one, because the complex methods did not beat it (Section 12.6). The rules for reports and trust are written as clear formulas and not as a trained model. There was no berry season during the course, so there were no real labels to train such a model, and clear rules are easy to explain to pickers and to test.

For the knowledge layer we chose rdflib with OWL and SPARQL files in the repository. The reasoning service builds a small graph for each daily run, so it needs no triple store server. This choice also keeps the rules readable for the team and lets the alerts carry the reason from the rule that produced them.

# 14. Roles Distribution

The team had 7 members, and each member had one role title in the final demo. Each member also took on tasks outside the role, so that the work on the business idea, the technology and the documentation was shared. In Homework 4, Salman, Awais, Sabih and Hassan wrote the feature specifications, and Sayeem, Remon and Asmer prepared the architecture and the presentation. The paragraphs below give each role and its tasks in the same order.

Mohammad Sayeem Sadat Hossain: PM, QA, ML and Speaker. Sayeem was responsible for the repository rules, the continuous integration, the test plan and the homework reports. Sayeem also set up and ran the Asana board for the team tasks. In the technical work, Sayeem ran the ML pipeline on Kaggle, built the zone grid and packaged the first ML models into the repository as the berry_ml package with its API guide. In the business work, Sayeem proposed the original service idea, wrote the business concept in Homeworks 1 to 3 and reviewed the business case.

Rakibul Hasan Remon: ML Engineer, Reports, QA and Planning Coordination. Remon was responsible for work on the berry detector within the ML team. Remon also recorded the iOS Simulator walkthrough and ran the hands-on tests on iOS. In the quality work, Remon wrote the staging verification of 30 November 2026. In addition, Remon prepared the business case, the market analysis and this report.

Md Salman Hossan Prottoy: Frontend, Admin Console and Archivarius. Salman was responsible for the React Native app, from the first screens to the releases. Salman also built the admin console, its API routes and its audit log. In the documentation work, Salman kept the 75 decision records of the app in `app/docs/adr/`. In addition, Salman prepared the app screens for the user guide.

Hassan Haider Syed: Backend. Hassan was responsible for the NestJS API, picky-server, with its modules, migrations and job queue. Hassan also reviewed the integration of the ML service into the API. In the database work, Hassan set up the PostgreSQL database with PostGIS on Supabase. In addition, Hassan wrote the API documentation with the OpenAPI contracts and Swagger.

Syed Sabih Ahmed Zaidi: Frontend, Cloud and UI/UX. Sabih was responsible for the Figma designs of the app screens. Sabih also worked on Docker and the hosting of the services. In the cloud work, Sabih wrote the deploy scripts in the repository. In addition, Sabih described the user segments and the benefits of the service for the business idea.

Awais Amir: Data Engineer. Awais was responsible for the data pipelines for zones, weather, satellite data and the basemap, with 28 tests. Awais also set up the monorepository in October 2026 and owns it on GitHub. In the cloud work, Awais hosted the ML service on Render and kept it awake. In addition, Awais coordinated the app releases on GitHub Releases.

Syed Ali Asmer: ML and Domain Research. Asmer was responsible for the berry ontology and the SPARQL rules. Asmer also built the reasoning module that creates the daily alerts with their reasons. In the research work, Asmer studied the berry species, their habitats and their ripening. In addition, Asmer researched the competing services in Finland for the business idea.

# 15. Team Performance

The team worked in one GitHub monorepository with feature branches and pull requests into the main branch. Each pull request ran automatic checks before it was merged. Between the first commit on 22 October and the end of 2 December 2026, the team merged 155 pull requests into the main branch. The tasks were planned on an Asana board, and the team met once a week. Blockers were posted in the team chat on WhatsApp on the same day.

The project had 3 sprints. Sprint 1 from 21 October to 3 November built the foundations: the repository, the CI and the app shell. Sprint 2 from 4 to 17 November built the core features. Sprint 3 from 18 November to 1 December brought the ML services and the alerts online, and the alerts went live on 22 November. On 1 and 2 December, the team shipped 5 app releases while testing.

The team also faced several problems. The backend started later than the app, so the app was first built against stored test data. Harvest statistics count berries sold and not berries grown, so the season-quality model had little data. Kaggle could not reach the server of the forest maps, so the zone grid was built locally. Also, 7 students had 7 different timetables, which made meetings hard to plan. We solved these problems with clear module borders, written decision records and short updates in the chat.

The demo and final defence took place on 3 December 2026 in room Ag C132.1. The team showed the app on Android and iOS, the admin console and a recorded test run of all 9 core features.

# 16. Individual Performance

In this section, each member describes their own work in the project in the first person. The notes are personal, so the headings and the length differ between members. The facts in the notes match Sections 14 and 15.

## 16.1 Mohammad Sayeem Sadat Hossain

### Motivation

I joined the project with an interest in how machine learning behaves outside a clean benchmark. Berry picking offered that setting: the data is sparse, the labels are few and the season did not overlap with the course. My role combined project management, quality assurance, ML work and speaking for the team, and I wanted to see whether a plan written in October could hold until the defence on 3 December 2026.

### Delegation

I set up the Asana board and the repository rules early, as 7 people with 7 timetables need a shared place for tasks. Each workstream had a named owner, and I tried to assign tasks by owner rather than by availability in a given week. In the ML work, I ran the pipeline on Kaggle. When Kaggle could not reach the server of the forest maps, I built the zone grid locally instead. Before the final demo, I also ran a live check of the ML service to confirm that it answered as expected.

### Communication

I wrote the homework reports and the test plan, so a large part of my communication was written. Weekly meetings and short updates in the chat kept the plan visible. In my experience, a written decision was easier to follow than an agreement made in a meeting that some members had missed.

### Lessons Learned

The project taught me that the plan matters less than how quickly the team notices that the plan has changed. The season-quality model had little data, and the simplest method was the one we shipped. This result was less exciting than a trained model, but it was honest, and it was easier to test and to explain.

## 16.2 Rakibul Hasan Remon

### Motivation

I joined Picky as I wanted to work on a real service with machine learning, and not just on a notebook. In the team, I worked in the ML team on the berry detector. Later I also took the reports, quality assurance on iOS and planning coordination. I also compiled this report.

### Communication

At the start, I worked mostly on the detector research. Then the project moved fast and the work became more about checking that the parts work together. After that, I recorded the iOS Simulator walkthrough and ran the hands-on tests on iOS. I wrote the staging verification of 30 November 2026, where I listed what works and what does not work yet. I tried to write these notes short and clear, as other members had to act on them.

### Ability to Listen

In the business case, I had to listen to the whole team. The market analysis used numbers from public sources, but the user segments and the benefits came from other members. I asked questions until I understood each part, and then I wrote it in the same words for the whole document.

### Lessons Learned

The biggest lesson for me is that testing takes more time than I planned. A feature that works in a test can still fail on a real phone. I also learned that honest status is better than a nice status. When a feature was not ready, we wrote that it was not ready.

## 16.3 Md Salman Hossan Prottoy

### Motivation

My interest in Picky came from building both sides of a field service: a mobile client that a picker reads in the forest, on a small screen and often without a signal, and a separate operator console that keeps the service transparent and safe to run. I was responsible for the React Native app from the first screens to the release of version 0.5.8, and for the React and Vite admin console with its admin API routes, its audit log and its deployment checks.

### Willingness to Compromise

The team first planned the app in Flutter. In the second half of October, we moved to React Native with Expo, and the decision was recorded on 20 October 2026, as I already worked in React Native and the app, the admin console and the API could share one language, TypeScript. The change matched my background, so my compromises came later, in the scope of the features: I limited visit tracking to the time when the app is open, for battery and privacy, I paused the marketplace payments after the demo screens were built, and I kept the drawing of zone shapes and the review of media out of the first version of the admin console. Each of these choices gave the team a smaller core that could be tested before the demo.

### Delegation and Documentation

As the archivarius of the team, I kept the decision records of the app. By version 0.5.8 there were 75 of them in `app/docs/adr/`. Each record states the context, the decision and its consequences, so that a later reader can see why a screen or a rule looks as it does, and not just what it does. The records also made it easier to hand a task to another member, as the reasons were already written down. For the operator side, I documented the console, its contract check and its verification steps in `admin/README.md` and `docs/features/E5-admin-tools.md`.

### Lessons Learned

The backend started later than the app, so the first screens were built against stored test data, and the admin console later had to run against API builds that were deployed separately. This order worked because the data shapes were agreed in writing first: the OpenAPI contracts, the `openapi:check` step in the continuous integration and the API skew warning in the console header. The lesson I take from the project is that a written contract between client and server is worth more than an early integration that nobody has defined. Browser tests with Playwright also found real problems before the final demo, such as the map on the web build and the update of quiet hours.

## 16.4 Hassan Haider Syed

### Motivation

Building the backend has been a journey from understanding the architecture to making each part work together, from accounts and visits to mapping, scoring, feedback and analytics. In the team, I was responsible for the NestJS API, picky-server, with its modules, migrations and job queue.

### Challenges

One of my biggest challenges was getting comfortable with concepts like PostGIS and H3, and understanding how background jobs, ML scores and picker reports affect the final zone score. I also had to adapt as the backend direction changed to NestJS, while keeping the documentation, the migrations, privacy and the tests in sync. I set up the PostgreSQL database with PostGIS on Supabase and reviewed the integration of the ML service into the API.

### Ability to Listen

It took a lot of questions and checking the code step by step. I asked other members how their parts used the API, and I wrote the API documentation with the OpenAPI contracts and Swagger so that they could check the answers themselves.

### Lessons Learned

I now have a much clearer picture of how the pieces fit together. The next time, I would ask my questions earlier and write the contract before the code. That would save time for me and for the members who depend on the API.

## 16.5 Syed Sabih Ahmed Zaidi

### Motivation

Before my master's studies in Artificial Intelligence, I worked as a software engineer in industry. That experience motivated me to take on the parts of Picky that sit between design and running software. I was responsible for the Figma designs of the app screens, and I also worked on Docker, the hosting of the services and the deploy scripts in the repository.

### Communication

A design in Figma is a form of communication. It shows the developers what a screen should do before anyone writes code. I tried to keep the designs close to what the app could really build in the course, so that the team did not spend time on screens that would not ship. For the business idea, I described the user segments and the benefits of the service, which connected the screens to the people who would use them.

### Willingness to Compromise

Some designs changed when they met the real data. For example, a screen that looked clear with sample values needed different labels when the scores came with a confidence level and a ripeness state. I accepted these changes, as the goal was a screen that pickers understand and not a screen that matches the first design.

### Lessons Learned

From industry, I knew that deployment is often left to the end. In this project, I saw again that it should start early. The deploy scripts and the hosting were easier to fix in November than they would have been on the day of the defence.

## 16.6 Awais Amir

### Motivation

My interest in the project was the data. A zone score depends on the data behind it, and Picky combines forest inventory maps, weather, satellite vegetation data and a basemap. I was responsible for the data pipelines for these sources, with 28 tests. I also set up the monorepository in October 2026, and I own it on GitHub.

### Delegation

The pipelines and the hosting were separate pieces of work, and I tried to keep them separate. In the cloud work, I hosted the ML service on Render and kept it awake, because a sleeping free-tier service made the first request slow. I also coordinated the app releases on GitHub Releases, so that testers had one place to find a build.

### Communication

What the pipelines showed is more concrete than what we first expected. The weather and satellite pipelines are built and tested, but they are not part of the live score, because there was no berry season during the course to test whether they improve it. I wrote this limit into the documentation instead of presenting the pipelines as part of the score.

### Lessons Learned

Building a pipeline is one task, and showing that its output improves a result is another. The second task needs data that the course period could not provide. The lesson for me is to state what a component has been tested for and what it has not been tested for.

## 16.7 Syed Ali Asmer

### Motivation

In research, the term reasoning often has a technical meaning, where a computer follows formal rules to reach a conclusion. My motivation in Picky was to use this kind of reasoning in a service that ordinary pickers use. I was responsible for the berry ontology and the SPARQL rules, and I built the reasoning module that creates the daily alerts with their reasons.

### Research and Ability to Listen

In order to write the rules, I first had to understand the berries themselves. I studied the berry species, their habitats and their ripening, and I researched the competing services in Finland for the business idea. However, the research alone was not enough. The rules had to fit the scores that the ML team produced and the data that the API stored, so I listened to the other members before I fixed the classes and properties of the ontology.

### Willingness to Compromise

A rule can say that a zone is in its ripe window and has a good site, and that a picker should therefore receive an alert. Such a rule contains no exact numbers, but it gives a clear reason. In some cases I would have preferred richer rules, but the team chose a small set that could be tested and explained. I accepted this choice, as an alert that a picker understands is more useful than a complex rule that nobody can check.

### Lessons Learned

The project showed me that qualitative logic can be useful in a real service when the data is uncertain. It also showed me that the value of a rule depends on whether other people can read it and trust its reason.


# 17. Individual Contribution

The work of the project is divided into 4 categories: Organisational, Business Idea, Technology and Documentation. In each category, 70 points are shared among the 7 members. The shares are different in each category, and the totals differ between members, from 37 to 47 points, as the members took on different amounts of work in the 4 categories. Table 13 shows the points, and Figures 12 to 15 show the shares of each category as percentages.

TABLE: Table 13: Contribution points of each member. Each category has 70 points.
| Member | Organisational | Business Idea | Technology | Documentation | Total |
|---|---|---|---|---|---|
| Mohammad Sayeem Sadat Hossain | 12 (17.1%) | 18 (25.7%) | 5 (7.1%) | 12 (17.1%) | 47 |
| Rakibul Hasan Remon | 12 (17.1%) | 10 (14.3%) | 4 (5.7%) | 16 (22.9%) | 42 |
| Md Salman Hossan Prottoy | 8 (11.4%) | 8 (11.4%) | 15 (21.4%) | 8 (11.4%) | 39 |
| Hassan Haider Syed | 8 (11.4%) | 8 (11.4%) | 14 (20.0%) | 9 (12.9%) | 39 |
| Syed Sabih Ahmed Zaidi | 9 (12.9%) | 9 (12.9%) | 12 (17.1%) | 8 (11.4%) | 38 |
| Awais Amir | 12 (17.1%) | 8 (11.4%) | 10 (14.3%) | 8 (11.4%) | 38 |
| Syed Ali Asmer | 9 (12.9%) | 9 (12.9%) | 10 (14.3%) | 9 (12.9%) | 37 |
| Total | 70 | 70 | 70 | 70 | 280 |

FIG: fig/pie-organizational.png | Figure 12: Contribution to the Organisational category. | 12

FIG: fig/pie-business.png | Figure 13: Contribution to the Business Idea category. | 12

FIG: fig/pie-technology.png | Figure 14: Contribution to the Technology category. | 12

FIG: fig/pie-documentation.png | Figure 15: Contribution to the Documentation category. | 12

# 18. Conclusion

We built Picky, a mobile service that helps berry pickers in Finland find ripe berries. The service gives each zone in a 60 × 60 km area around Jyväskylä a score, a confidence and a ripeness state for 4 species. The score starts from national forest maps and the ripening season, and it changes with reports and photos from pickers. A berry detector counts berries in photos with a mAP50 of 0.80, and a daily reasoning job sends alerts that explain their reasons. The app runs on Android and iOS from one codebase, and a separate admin console lets operators moderate reports, set trust with an audit record and watch the job queue. In the last full run on 2 December 2026, 2,271 automated tests passed.

The service also has clear limits. Weather data and satellite data are not yet part of the live score, because there was no berry season during the course to test them. Push alerts work on Android, while iOS users see the alerts in the inbox of the app. Visits are detected only while the app is open, and several features still need a check on the staging environment, as Table 9 shows. Also, the licences of the WildBe dataset and of Ultralytics YOLO do not allow a paid launch in the current form.

The project taught the team to work as one group on a service with many parts. We learned to make decisions in writing, to change the plan when the data showed a better way, and to keep the status of each feature honest. The comparison of the season-quality methods showed us that a simple baseline can be the right choice when the data is small.

The next step is a pilot in the 2027 picking season in the Jyväskylä area. The pilot would show whether reports from pickers improve the scores and whether pickers and companies would pay for the service. Then the team could decide on the paid tier, the data service and the publication of the app on Google Play and the App Store.

# 19. References

[1] Tampere University. (2022, December 14). EU-funded FEROX project will improve the work of wild berry pickers through advanced technologies [Press release]. Retrieved from https://research.tuni.fi/fast/yleinen/ferox-press-release-01/

[2] Finnish Food Authority. (2026). Marsi 2025: Luonnonmarjojen ja -sienten kauppaantulomäärät vuonna 2025 [Wild berries and mushrooms entering trade in 2025]. Kantar Agri Oy. Retrieved from https://www.ruokavirasto.fi/globalassets/tuet/elintarvikkeet/marsi-raportit/marjojen-ja-sienten-kauppaantulomaarat-2025-raportti.pdf

[3] Ministry for Foreign Affairs of Finland. (2025, July 2). 2,600 seasonal work visas granted to foreign wild-berry pickers [Press release]. Retrieved from https://um.fi/current-affairs/-/asset_publisher/gc654PySnjTX/content/luonnonmarjanpoimijoille-myonnetty-noin-2600-kausityoviisumia/35732

[4] Ministry for Foreign Affairs of Finland. (2026, July 7). Majority of seasonal work visa applications for wild-berry pickers refused [Press release]. Retrieved from https://um.fi/current-affairs/-/asset_publisher/gc654PySnjTX/content/id/129224633

[5] Yle. (2026, July 23). Thousands applied, but only 123 berry harvesters from Thailand granted permits this year. Yle News. Retrieved from https://yle.fi/a/74-20237627

[6] Natural Resources Institute Finland. (n.d.-a). MarjaMasiina [Project page]. Retrieved from https://www.luke.fi/en/projects/marjamasiina

[7] European Commission. (2022). Fostering and enabling AI, data and robotics technologies for supporting human workers in harvesting wild food (FEROX) (Project No. 101070440). CORDIS. Retrieved from https://www.cordis.europa.eu/project/id/101070440

[8] Satokausi Media Oy. (n.d.). Satokausi-sovellus [Mobile app]. App Store. Retrieved from https://apps.apple.com/fi/app/satokausi-sovellus/id6503898873

[9] AccelBit Oy. (n.d.). Karttaselain: Maastokartta [Mobile app]. App Store. Retrieved from https://apps.apple.com/app/id366054373

[10] AccelBit Oy. (2026, July 17). Uusi ilmainen hillakartta auttaa löytämään otolliset hillasuot [Press release]. STT Info. Retrieved from https://www.sttinfo.fi/tiedote/72196801/uusi-ilmainen-hillakartta-auttaa-loytamaan-otolliset-hillasuot?lang=fi

[11] Avoindata.fi. (n.d.). Mustikkaan.fi [Showcase]. Retrieved from https://www.avoindata.fi/data/en/showcase/mustikkaan-fi

[12] Natural Resources Institute Finland. (n.d.-b). Havaintometsän perustaminen [Setting up an observation forest]. Retrieved from https://www.luke.fi/fi/documents/havaintometsan-perustaminenpdf

[13] National Land Survey of Finland. (2024, July 22). Only a fraction of Finland's berry picking spots grow a significant harvest: fresh study reveals them to all. Retrieved from https://www.maanmittauslaitos.fi/en/node/18326

[14] European Commission. (n.d.). FEROX [Innovation Radar]. Retrieved from https://innovation-radar.ec.europa.eu/innovation/57645

[15] Team Picky. (2026). picky-berry-assistant, version 0.5.8 [Source code]. GitHub. Retrieved from https://github.com/khawajaawais1/picky-berry-assistant

[16] Fondazione Bruno Kessler. (n.d.). WildBe dataset. Retrieved from https://tev.fbk.eu/resources/wildbe

[17] Riz, L., et al. (2025). Wild Berry Image Dataset Collected in Finnish Forests and Peatlands Using Drones. In ECCV 2024 Workshops.

[18] Ultralytics. (n.d.). License YOLO. Retrieved from https://www.ultralytics.com/licensing

[19] Finnish Competition and Consumer Authority. (2026, May 27). The FCCA proposes approximately EUR 9.4 million in penalty payments for a cartel in the wild berry sector [Press release]. Retrieved from https://www.kkv.fi/en/current/press-releases/the-fcca-proposes-approximately-eur-9-4-million-in-penalty-payments-for-a-cartel-in-the-wild-berry-sector/

[20] Natural Resources Institute Finland. (2023). Multi-Source National Forest Inventory (MS-NFI) 2023 [Open data]. Retrieved from https://kartta.luke.fi/opendata/valinta.html

[21] Supabase. (n.d.). Pricing. Retrieved 9 December 2026, from https://supabase.com/pricing

[22] Render. (n.d.). Pricing. Retrieved 9 December 2026, from https://render.com/pricing

[23] Vercel. (n.d.). Pro plan. Retrieved 9 December 2026, from https://vercel.com/docs/plans/pro-plan

[24] Apple. (n.d.). Membership details. Apple Developer. Retrieved 9 December 2026, from https://developer.apple.com/programs/whats-included/

[25] Google. (n.d.). Get started with Play Console. Play Console Help. Retrieved 9 December 2026, from https://support.google.com/googleplay/android-developer/answer/6112435

[26] Apple. (n.d.). App Store Small Business Program. Apple Developer. Retrieved 9 December 2026, from https://developer.apple.com/app-store/small-business-program/

# 20. Appendix

## 20.1 User Guide

This guide shows a picker how to use the Picky mobile app. All screenshots come from version 0.5.8 in the iOS Simulator with the demo picker account. They were taken on 9 December 2026 and show the scores stored on the deployed service, last updated on 30 November 2026, so some zones appear as ripe. These stored scores differ from the December state described in Section 12.2, and the screenshots show how the app presents a zone in season. The app has 4 tabs at the bottom of the screen: Discover, Visits, Alerts and Profile.

### 20.1.1 Find a zone on the map

The Discover tab opens the map of the pilot area around Jyväskylä (Figure 1). Each hexagon is one zone, and its colour shows the expected harvest from 0 to 100. Faded zones have a less certain score. The chips at the top filter the map by species: lingonberry, bilberry, cloudberry and crowberry. The search field finds a place or a zone by name, and the list button shows the zones as a list. The card at the bottom shows the selected zone with its yield score, confidence and ripeness.

### 20.1.2 Read the zone details

A tap on the zone card opens the zone details (Figure 16). The screen shows the yield score out of 100, the confidence level and the ripeness state, for example "Ripe now". The species chips switch the score between the 4 berries. The app states that the score is a forecast of conditions and not a guaranteed harvest.

FIG: fig/a02-zone.png | Figure 16: Zone details with the yield score, confidence and ripeness of bilberry. The score is a stored test score from 30 November 2026, as the start of Section 20.1 explains. | 5.5

Further down, the section "Why this score" lists the reasons from the zone service (Figure 17). In this example, the forest type of the zone suits bilberry well. The link "See all reports" opens the reports of other pickers.

FIG: fig/a03-why.png | Figure 17: Reasons for the zone score and the link to the zone reports. | 5.5

### 20.1.3 See the reports of other pickers

The reports screen shows how many reports the zone received in the last 7 days (Figure 18). To protect privacy, the app hides visits and reports until at least 3 pickers have been in the zone. The zone in the example has no reports yet.

FIG: fig/a04-reports.png | Figure 18: Zone reports with the privacy threshold of 3 pickers. | 5.5

### 20.1.4 Walk to a zone

The route button at the bottom of the zone details opens the walking route screen (Figure 19). The map shows the outline of the zone. When the picker allows location, the screen shows the distance to the zone. The button "Directions in Maps" opens a walking route in the phone's map app. Visit tracking must be on in the Profile tab, or the app cannot detect a visit to the zone.

FIG: fig/a05-route.png | Figure 19: Walking route screen for a zone. | 5.5

### 20.1.5 Visits and harvest

When visit tracking is on, the app records a visit after the picker stays in a zone for 5 minutes. After the visit, the picker can report the harvest, the ripeness and a photo. The Visits tab shows the season so far (Figure 20). It lists the total harvest, the number of zones visited, the total stay time, the median stay and the visit history. Each visit shows whether it is already synced to the server.

FIG: fig/a06-visits.png | Figure 20: The Visits tab with season totals and the visit history. | 5.5

### 20.1.6 Alerts

The Alerts tab holds the alert preferences and the list of alerts (Figure 21). The picker turns ripe-berry alerts on or off and chooses the search radius and the species. Each alert shows the zone, its yield score, its confidence and its ripeness. In version 0.5.8, the preferences are saved to the account. Push alerts reach Android phones, while on iOS the alerts are shown only in this tab (ADR 0009), as the screen in Figure 21 says.

FIG: fig/a07-alerts.png | Figure 21: Alert preferences and alerts for ripe bilberry. Quiet hours show “Not offered yet” because the deployed API did not yet return quiet hours when the screenshot was taken. | 5.5

### 20.1.7 Profile and privacy

The Profile tab shows the account and the personal settings (Figure 22). The picker can use Picky as a picker or as a buyer with the same account. Saved spots are private by default. The app does not show GPS trails to other users.

FIG: fig/a08-profile.png | Figure 22: Profile with the role choice and the spot visibility. | 5.5

The lower part of the Profile tab holds the other settings (Figure 23). Here the picker turns visit tracking on or off and opens the offline maps, the account and security settings, the language and the terms and privacy page. The appearance can follow the device or stay light or dark. The button "Sign out" ends the session.

FIG: fig/a09-settings.png | Figure 23: Settings for visit tracking, offline use, language and appearance. | 5.5

### 20.1.8 Use the app offline

Many forests have a weak mobile signal. The sync centre shows the reports that wait to be sent and the time of the last sync (Figure 24). The picker can download the map of the pilot area and the zone scores of all 4 berries before the trip. The app then opens the map without a connection and sends the saved reports when the signal returns.

FIG: fig/a10-offline.png | Figure 24: The sync centre with the offline map and the zone download. | 5.5

## 20.2 Programmer's Guide

This guide is for developers who continue the work on Picky. It describes the repository, the setup, how to run and test each part, and how to release the app. The commands come from the README files of each folder in version 0.5.8 [15]. New developers should read `CONTEXT.md` first and then `CONTRIBUTING.md`.

### 20.2.1 Repository layout

The repository is one monorepository with a folder for each part. The table below lists the folders and their content.

TABLE: Table 14: Folders of the repository.
| Folder | Content |
|---|---|
| `app/` | React Native (Expo) mobile app |
| `admin/` | React admin console for operators |
| `picky-server/` | NestJS API with migrations and OpenAPI contracts in `docs/openapi/` |
| `backend/` | Python reasoning and push service |
| `ml/` | Berry detector, zone scores, report and trust rules, and the ML API |
| `ontology/` | Berry ontology in Turtle, SPARQL rules and the JSON-LD context |
| `data/` | Data pipelines for zones, weather, NDVI and the basemap |
| `docker/`, `deploy/` | Database image, deploy, backup and keep-warm scripts |
| `docs/` | Feature catalogue, architecture, decision records, sprints, privacy and licences |
| `.github/` | 18 CI workflows, templates and code owners |

### 20.2.2 Setup

A developer needs Git, Docker Desktop, Node LTS, Python 3.12, an Android emulator or the Xcode iOS Simulator, and an Expo account. First, clone the repository and copy the example environment file. Then start the local database with PostGIS and h3:

CODE: git clone https://github.com/khawajaawais1/picky-berry-assistant
CODE: cd picky-berry-assistant
CODE: cp .env.example .env
CODE: docker compose -f docker-compose.dev.yml up -d --build

The `.env` files are not committed. The app reads only public values that start with `EXPO_PUBLIC_`, so no secret belongs in the app configuration.

### 20.2.3 Running each part

The API runs from the `picky-server` folder. The commands install the packages, run the migrations, load the seed data and start the server in development mode:

CODE: cd picky-server && npm install
CODE: npm run db:migrate
CODE: npm run seed:zones
CODE: npm run seed:scores
CODE: npm run seed:users
CODE: npm run start:dev

The mobile app runs from the `app` folder with `npm ci` and `npm start`. The admin console runs from the `admin` folder with `npm ci` and `npm run dev` on port 5173. An admin account is created in the API folder with `npm run make-admin -- <email>`.

The ML service runs from the `ml` folder with `uvicorn service.app:app --reload --port 8100`, and its documentation is at `/docs` on that port. The reasoning service runs from the `backend` folder with `uvicorn app.main:app --reload --port 8001` after the ML package is installed with `pip install -e "../ml"`.

### 20.2.4 Tests

Each part has its own tests, and the same tests run in CI on each pull request. The app and the API use Jest, the admin console uses Vitest, and the Python parts use pytest.

TABLE: Table 15: Test commands of each part.
| Part | Command |
|---|---|
| Mobile app | `cd app && npm test` |
| API | `cd picky-server && npm test` |
| Admin console | `cd admin && npm test` |
| ML | `cd ml && pytest -q` |
| Reasoning and push | `cd backend && pytest` |
| Data pipelines | `cd data && pytest` |

### 20.2.5 Build and release

A tag releases the app, as described in `docs/releasing.md`. First, the developer prepares the version on a branch with `npm run release:prepare` and the new version number. This command sets the version in `app.json` and `package.json` and moves the unreleased notes in `app/CHANGELOG.md` to the new version. Then the pull request is merged, and the developer tags the merged main branch:

CODE: git tag -a v1.2.3 -m "Picky v1.2.3"
CODE: git push origin v1.2.3

The release workflow builds the Android package with EAS and publishes it on GitHub Releases. Only tags of the form `vMAJOR.MINOR.PATCH` start a release.

### 20.2.6 API documentation

The API of picky-server is described with OpenAPI. The live documentation is served at `/docs` on the API host, and the contracts are kept in `picky-server/docs/openapi/`. The ML API is documented in `ml/API.md`, with the input and output of each endpoint and the error codes.

When a developer changes an endpoint, the contract must change in the same pull request. The admin console has a check, `npm run openapi:check`, that compares its client with the contract. The decision records in `docs/decisions/` and `app/docs/adr/` explain why the main choices were made, and new decisions should be recorded in the same way.

## 20.3 Course topics in this report

Table 16 lists the main topics of the course and the sections of this report that cover them. Other sections may also touch a topic, but the table names the sections where it is described in full.

TABLE: Table 16: Course topics and the sections that cover them.
| Course topic | Sections |
|---|---|
| Business idea, users and benefits | 2 |
| Social impact | 3 |
| Potential profit | 4 |
| Competition in the market | 5 |
| Ownership | 6 |
| Future plans | 7 |
| Technology and system architecture | 8 and 13 |
| Ontology | 9.4 and 12.7 |
| Reasoning | 10.5 and 12.7 |
| Machine learning | 10.1, 12.5 and 12.6 |
| Proactive service | 10.5 and 20.1.6 |
| Semantic web and JSON-LD | 9.4 |
| Inputs and outputs of each service | 10 |
| Core algorithms | 12 |
| Roles, team work and individual work | 14 to 17 |
| User guide and programmer's guide | 20.1 and 20.2 |
