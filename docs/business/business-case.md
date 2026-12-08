# Picky: Business Case, Market and Competitor Analysis

> Markdown copy of [Picky_Business_Case.docx](Picky_Business_Case.docx), so it can be read on GitHub. The Word file is the original.

## 1 Summary

This section describes the business side of Picky, a mobile service that helps people in Finland find wild berries. Wild berries are a large and largely unused resource. About 500 million kg of berries grow in Finland every year, and less than 10% of the crop is harvested (Tampere University, 2022). In 2025, companies bought 16.4 million kg of wild berries and paid pickers €34.7 million in total (Finnish Food Authority [Ruokavirasto], 2026).

Several Finnish services already help pickers. Some show areas where berries can grow, and one forecasts when bilberries ripen. Picky combines a habitat-based score for each map zone with reports from pickers so that the map can reflect conditions during the current season. We see two possible sources of revenue: an optional paid tier for active pickers and a data service for companies that buy berries. Both are proposals that would need to be tested during a real picking season. Before any commercial use, two components of the current prototype would also have to be replaced for licensing reasons.

## 2 Background and problem

Under everyone's right (jokaisenoikeudet), anyone may pick wild berries almost anywhere in Finland. The difficulty for pickers is knowing where good patches are and when the berries are ripe. A trip to a patch that has already been picked or that is not yet ripe costs time and travel.

The commercial market is also unstable. Bilberry purchases by companies were 9.4 million kg in 2022, 1.2 million kg in 2024 and 6.8 million kg in 2025 (Ruokavirasto, 2026). The supply of pickers is one reason. Foreign pickers collected 75% of the berries bought in 2025, compared with 36% in 2024 (Ruokavirasto, 2026).

Since February 2025, wild-berry picking by foreign workers has been covered by the Seasonal Workers Act (Ministry for Foreign Affairs of Finland, 2026). About 2,600 seasonal work visas were granted to wild-berry pickers for summer 2025 (Ministry for Foreign Affairs of Finland, 2025). For 2026, the Ministry received about 2,200 applications and refused the majority of those it had processed by early July (Ministry for Foreign Affairs of Finland, 2026), and only 123 pickers from Thailand were granted visas (Yle, 2026). This may increase the role of domestic pickers, many of whom pick only occasionally and may benefit from guidance on where to go.

## 3 Market

### 3.1 Crop and Utilization

About 500 million kg of wild berries grow naturally in Finland every year and less than 10% of the crop is harvested (Tampere University, 2022). The European Commission (2022) gives a similar estimate for the Nordic countries as a whole where less than 10% of annual wild berry production is harvested from forests. The National Land Survey of Finland (2024) also notes that most of the harvest is not picked and that the best spots are difficult to find. Figure 1 compares the estimated annual crop with the amount bought by companies in 2025.

![Figure 1](figures/figure-1-crop-vs-purchases.png)

*Figure 1. Estimated annual wild berry crop in Finland compared with the amount bought by companies in 2025, million kg. Data from Tampere University (2022) and Ruokavirasto (2026).*

### 3.2 Commercial market

Companies paid pickers on average €2.39/kg for bilberry and €1.90/kg for lingonberry in 2025 and picker income from wild berries totaled €34.7 million, compared with €9.0 million in 2024 (Ruokavirasto, 2026). The purchase data in the 2025 report came from 38 companies (Ruokavirasto, 2026). Figure 2 shows how purchases have varied since 2015, and Table 1 summarises the key figures.

![Figure 2](figures/figure-2-purchases-2015-2025.png)

*Figure 2. Wild bilberry (blue) and lingonberry (grey) bought by companies in Finland, 2015–2025, million kg. Data from Ruokavirasto (2026).*

*Table 1. Key figures on the Finnish wild-berry market.*

| Indicator | Value | Source |
|---|---|---|
| Wild berries growing each year (estimate) | About 500 million kg | Tampere University (2022) |
| Share of the crop harvested | Less than 10% | Tampere University (2022); European Commission (2022) |
| Wild berries bought by companies, 2025 | 16.4 million kg | Ruokavirasto (2026) |
| Paid to pickers, 2025 (2024) | €34.7 million (€9.0 million) | Ruokavirasto (2026) |
| Average price paid, 2025 | Bilberry €2.39/kg; lingonberry €1.90/kg | Ruokavirasto (2026) |
| Share picked by foreign pickers, 2025 (2024) | 75% (36%) | Ruokavirasto (2026) |
| Companies reporting purchases, 2025 | 38 | Ruokavirasto (2026) |

These figures suggest two kinds of potential customers. Private pickers form the largest group of users but most of them pick for their own use and are likely to expect a free service. The companies that buy berries are few, but they make purchasing and staffing decisions that depend on where and when berries are available.

## 4 Customer segments

Table 2 lists the user groups we have identified. The app is designed mainly for pickers, while any significant revenue is more likely to come from organisations.

*Table 2. Customer segments.*

| Segment | Main need | What Picky offers | Likely to pay |
|---|---|---|---|
| Hobby pickers (families, cottage owners, hikers) | Find a good spot nearby at the right time | Free map with zone scores, ripeness and alerts | Mostly no |
| Active domestic pickers who sell part of their harvest | Fewer unproductive trips; wider search area | Optional paid tier with wider alerts, routes and season statistics | Possibly, if the time saved is clear |
| Berry-buying companies | Information on where berries are ripening and how much is being found | Aggregated regional data based on validated reports | Possibly, to be tested in a pilot |
| Researchers and public organisations | Additional observation data on berry yields | Aggregated, anonymous data through an open interface | Case by case |

## 5 Competitor analysis

Table 3 summarises the main Finnish services that help berry pickers, based on the providers' own descriptions.

*Table 3. Existing services for berry pickers in Finland.*

| Service | What it offers | Price | Limitation relevant to Picky |
|---|---|---|---|
| Karttaselain (AccelBit Oy) | Topographic map app with free maps of suitable growing areas for berries and mushrooms, including bilberry, lingonberry and cloudberry (AccelBit, n.d., 2026) | Berry maps free | Shows areas where typical growing conditions are met, not individual berry spots (AccelBit, 2026) |
| Satokausi app (Satokausi Media Oy) | Seasonal calendar and a map of growing places based on open geodata, biological data and forest data (Satokausi Media, n.d.) | Map €19.99 per year | Model-based map; no reports from pickers described |
| Mustikkaan.fi | Daily forecast of bilberry ripening based on weather data from the Finnish Meteorological Institute (Avoindata.fi, n.d.) | Free | Bilberry ripening only; does not locate patches |
| Marjahavainnot.fi (Natural Resources Institute Finland [Luke]) | Citizen-science berry observations since 2017, freely available online (Luke, n.d.-a) | Free | Observation locations are shown only at the level of a 25 km² area (Luke, n.d.-b) |
| Bilberry high-yield maps (National Land Survey of Finland) | Research maps based on laser scanning, geospatial data and smartphone photos; the best category covers 0.7% of berry spots (National Land Survey of Finland, 2024) | Free | Annual differences in yield are not included (National Land Survey of Finland, 2024) |
| FEROX (EU Horizon Europe project) | Research on drones, AI and 3D forest models to support wild-berry pickers, demonstrated in Finland (European Commission, 2022) | Research project, ended August 2025 (European Commission, n.d.) | Not a consumer service |

Based on these descriptions, the existing services focus mainly on where berries can grow or on when they ripen. We did not find a service that combines this with in-season reports from pickers. This comparison relies on public descriptions and may not cover every feature of each service. Karttaselain is the most relevant competitor, as it is free and already offers several berry maps. Luke's citizen-science work is closer to a potential partner than a competitor.

## 6 How Picky differs

The Picky prototype was developed during the course and covers a 60 × 60 km pilot area around Jyväskylä. The figures below are from our own testing and have not yet been validated with real users during a berry season.

- Each map zone shows a score from 0 to 100, a ripeness state and a confidence level for bilberry, lingonberry and cloudberry.
- A visit is recorded when a picker stays in a zone for five minutes. Afterwards the picker can give a rating, the amount picked and a photo.
- A berry detector trained on the WildBe image dataset counts berries in photos. In our tests it reached a mean average precision (mAP50) of 0.80 on images not used for training.
- Reports are weighted by the reporter's trust score and zone reports are shown only after three pickers have reported to reduce the effect of false reports.
- Scores and alerts include the reasons behind them, the map works offline and exact GPS tracks are not shown to other users.

In our tests, a yield model based on weather data and harvest statistics did not perform better than assuming an average year. This supports the idea that reports from pickers are an important source of information during the season. Figure 3 shows how these reports are used.

![Figure 3](figures/figure-3-report-flow.png)

*Figure 3. How reports from pickers update the map in Picky (project design).*

## 7 Business model

We propose that the core map stays free, because reports from pickers are what keep the map up to date. Revenue would come from optional services (Table 4). The prices are initial proposals and would need to be tested.

*Table 4. Proposed offerings.*

| Offering | Target group | Content | Proposed price |
|---|---|---|---|
| Picky Free | All pickers | Map, zone scores, ripeness, reports, local alerts | Free |
| Paid tier | Active pickers | Wider alert area, routes, private shared spots, season statistics | About €12 per season, below the €19.99 annual price of the Satokausi map (Satokausi Media, n.d.) |
| Data service | Berry-buying companies | Aggregated regional data on ripening and reported yields | To be agreed with pilot customers |
| Marketplace (later) | Pickers and buyers | Listings and orders between pickers and buyers | Commission on sales; not part of the current prototype |

Personal data would not be sold. Companies would receive only aggregated information at regional level, never individual tracks or private spots.

## 8 Costs and financial outlook

During the course, the prototype has run on the free tiers of cloud services. Moving to regular use would require paid hosting, app store developer accounts, labelled training images that may be used commercially and either a commercial licence for the object detection library or a replacement library.

We have not prepared a financial forecast. User numbers, willingness to pay and the value of the data to companies can only be estimated reliably after at least one pilot season. The pilot should therefore measure these factors directly.

## 9 Risks

*Table 5. Main risks.*

| Risk | Description | Possible response |
|---|---|---|
| Training data licence | The WildBe dataset is published under the Creative Commons Attribution Non-Commercial 4.0 licence (Fondazione Bruno Kessler, n.d.), so the current detector cannot be used in a paid service | Collect our own labelled images with users' consent, or request permission from the dataset's authors |
| Software licence | Ultralytics YOLO is available under AGPL-3.0; using it without open-sourcing the whole project requires an Enterprise Licence (Ultralytics). | Publish the project as open source, buy a licence, or use a detector with a permissive licence |
| Too few reports | With few reports the map relies on habitat data only, similar to existing free maps | Start in one region and encourage reporting |
| False or careless reports | Unreliable data would reduce trust among pickers and companies | Trust weighting, the three-picker rule and moderation, which are already part of the prototype |
| Privacy concerns | Pickers may not want to share their spots | Private spots by default; only aggregated data shared |
| Changes in the industry | The Finnish Competition and Consumer Authority (2026) has proposed penalty payments of about €9.4 million for a 2013–2023 cartel in the wild berry sector, to be decided by the Market Court; the availability of foreign pickers also varies from year to year (Yle, 2026) | Avoid dependence on a single buyer |

## 10 Next steps

Because the service can only be tested during the picking season, we propose a stepwise plan (Figure 4). The first step is to resolve the licensing issues and publish the app. The 2027 season would then be used for a pilot in the Jyväskylä area, with the aim of collecting real visit data and testing whether reports improve the scores. A paid tier and a data service would be introduced only if the pilot shows clear value.

![Figure 4](figures/figure-4-next-steps.png)

*Figure 4. Proposed next steps, 2027–2029. Blue marks picker-facing steps; the shaded band marks the picking season.*

Possible partners include Luke, whose citizen-science observations (Luke, n.d.-a) could complement reports from pickers, and Arktiset Aromit, the Finnish association for wild berries and mushrooms, which supported the FEROX field tests (European Commission, n.d.).

## 11 Conclusion

Finland's wild berry crop is large, only a small part of it is collected and the commercial market depends on a changing supply of pickers. Existing services show where berries can grow or when they ripen, but we did not find one that uses in-season reports from pickers. Picky's prototype tests this approach. Its business potential is still uncertain and should be assessed through a pilot season before any pricing or financial targets are set.

## References

AccelBit Oy. (n.d.). *Karttaselain – Maastokartta* [Mobile app]. App Store. Retrieved 7 December, 2026, from https://apps.apple.com/app/id366054373

AccelBit Oy. (2026, July 17). *Uusi ilmainen hillakartta auttaa löytämään otolliset hillasuot* [Press release]. STT Info. https://www.sttinfo.fi/tiedote/72196801/uusi-ilmainen-hillakartta-auttaa-loytamaan-otolliset-hillasuot?lang=fi

Avoindata.fi. (n.d.). *Mustikkaan.fi* [Showcase]. Retrieved 7 December, 2026, from https://www.avoindata.fi/data/en/showcase/mustikkaan-fi

European Commission. (n.d.). *FEROX* [Innovation Radar]. Retrieved 7 December, 2026, from https://innovation-radar.ec.europa.eu/innovation/57645

European Commission. (2022). *Fostering and enabling AI, data and robotics technologies for supporting human workers in harvesting wild food (FEROX)* (Project No. 101070440). CORDIS. https://www.cordis.europa.eu/project/id/101070440

Finnish Competition and Consumer Authority. (2026, May 27). *The FCCA proposes approximately EUR 9.4 million in penalty payments for a cartel in the wild berry sector* [Press release]. https://www.kkv.fi/en/current/press-releases/the-fcca-proposes-approximately-eur-9-4-million-in-penalty-payments-for-a-cartel-in-the-wild-berry-sector/

Finnish Food Authority. (2026). *Marsi 2025: Luonnonmarjojen ja -sienten kauppaantulomäärät vuonna 2025* [Wild berries and mushrooms entering trade in 2025]. Kantar Agri Oy. https://www.ruokavirasto.fi/globalassets/tuet/elintarvikkeet/marsi-raportit/marjojen-ja-sienten-kauppaantulomaarat-2025-raportti.pdf

Fondazione Bruno Kessler. (n.d.). *WildBe dataset*. Retrieved 7 December, 2026, from https://tev.fbk.eu/resources/wildbe

Ministry for Foreign Affairs of Finland. (2025, July 2). *2,600 seasonal work visas granted to foreign wild-berry pickers* [Press release]. https://um.fi/current-affairs/-/asset_publisher/gc654PySnjTX/content/luonnonmarjanpoimijoille-myonnetty-noin-2600-kausityoviisumia/35732

Ministry for Foreign Affairs of Finland. (2026, July 7). *Majority of seasonal work visa applications for wild-berry pickers refused* [Press release]. https://um.fi/current-affairs/-/asset_publisher/gc654PySnjTX/content/id/129224633

National Land Survey of Finland. (2024, July 22). *Only a fraction of Finland's berry picking spots grow a significant harvest – fresh study reveals them to all*. https://www.maanmittauslaitos.fi/en/node/18326

Natural Resources Institute Finland. (n.d.-a). *MarjaMasiina* [Project page], 2026, from https://www.luke.fi/en/projects/marjamasiina

Natural Resources Institute Finland. (n.d.-b). *Havaintometsän perustaminen* [Setting up an observation forest], 2026, from https://www.luke.fi/fi/documents/havaintometsan-perustaminenpdf

Satokausi Media Oy. (n.d.). *Satokausi®-sovellus* [Mobile app]. App Store, 2026, from https://apps.apple.com/fi/app/satokausi-sovellus/id6503898873

Tampere University. (2022, December 14). *EU-funded FEROX project will improve the work of wild berry pickers through advanced technologies* [Press release]. https://research.tuni.fi/fast/yleinen/ferox-press-release-01/

Ultralytics. (n.d.). *License YOLO*, from https://www.ultralytics.com/licensing

Yle. (2026, July 23). *Thousands applied, but only 123 berry harvesters from Thailand granted permits this year*. Yle News. https://yle.fi/a/74-20237627
