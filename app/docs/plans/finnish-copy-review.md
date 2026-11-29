# Finnish copy review — mobile strings since the review was flagged

## Why this list exists

`app/docs/plans/remaining-work-plan.md` (task 11) records that the Finnish strings added in the feedback, analytics and season work were written without a native speaker, and asks for them to be listed, reviewed, and corrected in one PR. This is that list, extended to the strings that have been added since: the daily chart (#96) and the feedback photo row (#97), both now merged, plus the two feedback strings #69 changed.

Every pair below is copied from the two catalogues the app renders — `app/src/services/i18n/locales/en.ts` and `fi.ts` — not retyped by hand. **46 keys: 44 added and 2 changed, each with one English/Finnish pair.** Nine are shared by both analytics cards (five labels and the four daily-chart strings) and listed once below.

The locale diffs break down as: **#69 changed 2; #74 added 20; #75 added or changed 0; #82 added or changed 0; #96 added 4; #97 added 20.** Both catalogues gained the same keys, and no key was removed.

## How to review

- Mark corrections directly in this document, or reply with the key and the new Finnish. Nothing has been changed yet.
- Keep the `{placeholders}` exactly as they are; only their grammar around them may need adjusting.
- Judge grammar, naturalness, and terminology — especially *visits* (käynnit), *pickers* (poimijat), *berries* (marjat), *reports* (raportit), *zones* (alueet) and *median stay* (käynnin mediaani).
- The app addresses the user directly and neutrally (the Finnish catalogue uses the implied *sinä* form, not *te*). Please keep that voice.
- Check the unit style: the catalogue uses `l` for litres and `min`/`h` for time. Finnish typography normally uses a lowercase `l`; English may prefer `L`. Say which the app should use.
- Longer wording is acceptable, but the layout harness measures Finnish at 200 % text: if a correction is much longer than the current line, note it so the screen can be re-measured.

## Shared by both analytics cards

Shown on **/visits** (the picker’s own card) and **/zone-reports** (the zone’s trends card). The daily chart appears on both.

| Key | English | Finnish | Added by |
| --- | --- | --- | --- |
| `discover.analytics.metric.visits` | Visits | Käynnit | #74 |
| `discover.analytics.metric.median` | Median stay | Käynnin mediaani | #74 |
| `discover.analytics.metric.reports` | Reports | Raportit | #74 |
| `discover.analytics.species.one` | {species} · 1 report · {rating} | {species} · 1 raportti · {rating} | #74 |
| `discover.analytics.species.many` | {species} · {count} reports · {rating} | {species} · {count} raporttia · {rating} | #74 |
| `discover.daily.title` | Daily visits | Päivittäiset käynnit | #96 |
| `discover.daily.day.one` | {date}: 1 visit | {date}: 1 käynti | #96 |
| `discover.daily.day.many` | {date}: {count} visits | {date}: {count} käyntiä | #96 |
| `discover.daily.hidden` | {date}: hidden | {date}: piilotettu | #96 |

## /visits — the picker’s analytics card

Screen 11, above the season card.

| Key | English | Finnish | Added by |
| --- | --- | --- | --- |
| `discover.analytics.title` | Last {days} days | Viimeiset {days} päivää | #74 |
| `discover.analytics.metric.stay` | Time in zones | Aika alueilla | #74 |
| `discover.analytics.topZones` | Most visited zones | Käydyimmät alueet | #74 |
| `discover.analytics.zone.one` | {zone} · 1 visit | {zone} · 1 käynti | #74 |
| `discover.analytics.zone.many` | {zone} · {count} visits | {zone} · {count} käyntiä | #74 |
| `discover.analytics.bySpecies` | Your reports by berry | Raporttisi marjoittain | #74 |
| `discover.analytics.empty` | No visits in the last {days} days. | Ei käyntejä viimeisen {days} päivän aikana. | #74 |
| `discover.analytics.loading` | Reading your recent activity… | Luetaan viimeaikaista toimintaasi… | #74 |
| `discover.analytics.failed` | Your recent activity could not be read. | Viimeaikaista toimintaasi ei voitu lukea. | #74 |

## /zone-reports — the zone trends card

Opened from a zone’s “See the zone’s reports” action.

| Key | English | Finnish | Added by |
| --- | --- | --- | --- |
| `discover.zoneTrends.title` | Last {days} days in this zone | Viimeiset {days} päivää tällä alueella | #74 |
| `discover.zoneTrends.metric.visitors` | Pickers | Poimijat | #74 |
| `discover.zoneTrends.metric.rating` | Average rating | Keskiarvosana | #74 |
| `discover.zoneTrends.failed` | This zone’s recent trends could not be read. | Alueen viimeaikaisia tietoja ei voitu lukea. | #74 |
| `discover.zoneTrends.visitsHidden` | Visits are hidden until at least {min} pickers have been here, to keep them anonymous. | Käynnit näytetään vasta, kun täällä on käynyt vähintään {min} poimijaa, jotta he pysyvät nimettöminä. | #74 |
| `discover.zoneTrends.reportsHidden` | Reports are hidden until at least {min} pickers have reported here, to keep them anonymous. | Raportit näytetään vasta, kun vähintään {min} poimijaa on raportoinut täältä, jotta he pysyvät nimettöminä. | #74 |

## /post-visit-feedback — screen 10 and its photo row

The two amount strings were **changed** by #69 when feedback moved to litres; the twenty `report.photo.*` strings are new in #97.

| Key | English | Finnish | Added by |
| --- | --- | --- | --- |
| `report.amount.label` | Harvested amount in litres · optional | Kerätty määrä litroina · valinnainen | #69 (changed) |
| `report.amount.placeholder` | 1.3 l | 1,3 l | #69 (changed) |
| `report.photo.title` | Add a berry photo | Lisää kuva marjoista | #97 |
| `report.photo.hint` | Optional · helps check ripeness | Valinnainen · auttaa kypsyyden arvioinnissa | #97 |
| `report.photo.take` | Take photo | Ota kuva | #97 |
| `report.photo.choose` | Choose photo | Valitse kuva | #97 |
| `report.photo.row` | Photo {number} | Kuva {number} | #97 |
| `report.photo.analyzing` | Checking the photo… | Tarkistetaan kuvaa… | #97 |
| `report.photo.counts.one` | {count} berry detected · a hint only | {count} marja tunnistettu · vain vihje | #97 |
| `report.photo.counts.many` | {count} berries detected · a hint only | {count} marjaa tunnistettu · vain vihje | #97 |
| `report.photo.retry` | Check photo {number} again | Tarkista kuva {number} uudelleen | #97 |
| `report.photo.remove` | Remove photo {number} | Poista kuva {number} | #97 |
| `report.photo.limit` | You can add up to {count} photos. | Voit lisätä enintään {count} kuvaa. | #97 |
| `report.photo.notice.permission` | Picky needs camera access to take a photo. | Picky tarvitsee kameran käyttöoikeuden kuvan ottamiseen. | #97 |
| `report.photo.notice.cameraUnavailable` | The camera is not available on this device. | Kamera ei ole käytettävissä tällä laitteella. | #97 |
| `report.photo.notice.tooLarge` | That photo is too large. Try another one. | Kuva on liian suuri. Kokeile toista kuvaa. | #97 |
| `report.photo.notice.unreadable` | That photo could not be read. Try another one. | Kuvasta ei saatu selvää. Kokeile toista kuvaa. | #97 |
| `report.photo.failure.tooLarge` | That photo is too large. You can still save the report. | Kuva on liian suuri. Voit silti tallentaa raportin. | #97 |
| `report.photo.failure.analysisUnavailable` | Photo analysis is unavailable right now. You can still save the report. | Kuvien analysointi ei ole juuri nyt käytettävissä. Voit silti tallentaa raportin. | #97 |
| `report.photo.failure.offline` | Photo analysis needs a connection. You can still save the report. | Kuvien analysointi vaatii verkkoyhteyden. Voit silti tallentaa raportin. | #97 |
| `report.photo.failure.signedOut` | Sign in again to check the photo. You can still save the report. | Kirjaudu uudelleen sisään tarkistaaksesi kuvan. Voit silti tallentaa raportin. | #97 |
| `report.photo.failure.refused` | The photo could not be checked. You can still save the report. | Kuvaa ei voitu tarkistaa. Voit silti tallentaa raportin. | #97 |

## Not in this list

- **#75 and #82 add no catalogue keys.** Neither PR touches `en.ts` or `fi.ts`: the zone-list empty message reuses an existing translated key, and the season-litre change formats an existing one. There is no new or changed pair to review there.
- **OS permission prompts are not in the catalogue.** `app/app.json` carries the camera and photo-library prompt text in English only, matching the existing location prompt. Localizing those needs iOS `InfoPlist.strings` (and platform work), not this catalogue; it is a known gap if Finnish OS prompts are required.
- **The admin console is English-only** and has no Finnish catalogue, so it is out of scope here.
- **Other catalogue strings** (onboarding, privacy, downloads, errors) predate this review and are not repeated.

## After the review

Corrections go in one PR — `fix/salman/finnish-copy-review` — updating both catalogues and the unit tests that assert Finnish text, then re-running the layout harness because it measures Finnish copy at 100 % and 200 %. All six PRs are now merged, so the corrections apply directly to `main`; both catalogues stood at 582 keys after #97.
