# Changelog

Notable changes to the Picky mobile app (`app/`). The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); the app's version in `package.json`
follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Decisions behind each change are
recorded in [docs/adr/](docs/adr/).

## [Unreleased]

## [0.5.8] - 2026-12-02

### Fixed

- Saving a zone now says it worked. Tapping the bookmark on a zone's screen shows "Zone saved.
  Find it in Saved spots." (or "Zone removed from Saved spots.") right beside it, which screen
  readers announce. Before, the bookmark's fill was the only sign, and testers could not tell
  whether the save had worked.
- A zone's screen no longer jumps while it loads. The bookmark and Navigate now sit in a bar
  fixed at the foot of the screen; the berry row is drawn complete from the lists the map has
  already read, instead of growing when the zone service answers; and the zone service's block
  comes last, so its answer only lengthens the page. Before, the page moved about 200 px as the
  answer arrived, and a tap meant for Navigate could land on something else.

## [0.5.7] - 2026-12-02

### Fixed

- Turning on "Visit tracking while the app is open" in Profile now starts tracking straight away.
  The tracker in the app shell read the consent once when the app opened and never heard about the
  switch, so a picker who turned tracking on stood in a zone for as long as they liked and no visit
  ever started until the app was restarted. Every part of the app that reads the consent is now
  told when it changes.

## [0.5.6] - 2026-12-02

### Fixed

- When "Your recent activity could not be read." shows on the Visits screen, it now has a "Try again"
  action. A single failed read (a slow phone, a cold server) used to leave the message on screen
  until the picker left and came back. A new account's empty activity is read fine by the server
  and was not the cause.

## [0.5.5] - 2026-12-01

### Fixed

- A request that never gets an answer no longer leaves its screen on "Loading…" for good. After 30
  seconds it counts as a network failure, so Alerts shows its error line with "Try again" instead.
- Start walking is no longer offered when visit tracking is off. A walk can only be timed by visit
  tracking, so the route screen now says so and offers "Open Privacy settings" in its place, instead
  of opening a screen with no visit on it.

## [0.5.4] - 2026-12-01

### Fixed

- Start walking no longer ends on a bare "No visit is running" when visit tracking is off on the
  phone. The screen now says visit tracking is off, so visits cannot start on their own, and offers
  an "Open Privacy settings" button.
- On the location screen, "Continue to the map" says why it is dimmed: agree to visit tracking
  above, or choose "Not now" to browse the map without tracking.
- When creating an account fails, for example because the email is taken, the screen scrolls the
  failure line into view instead of leaving it below the fold.

## [0.5.3] - 2026-12-01

### Added

- An **offline map** on screen 13 (feature 6.9, ADR-075). It downloads the pilot area's map file,
  about 18 MB, along with its sprite and fonts into the app's documents folder. Once the map is
  kept, screen 06 draws from the phone, labels included, with no connection. The card shows the
  download's progress, the kept map's size and date, and a delete action, and says when a download
  failed. The storage card counts the kept map.
- Post-visit feedback can carry up to five berry photos (feature 6.4): each one is prepared on the
  phone, checked by the media service, and shown with its berry count as a hint only, and a photo
  the service cannot check never stops the report from being saved. A photo taken without a
  connection is kept on the phone and checked when the connection returns.
- The picker's recent activity is on the Visits screen (feature 6.8): the last 30 days' visits,
  time in zones, median stay and reports, the most visited zones, the reports by berry, and a
  day-by-day bar chart. A day the API withholds for privacy is drawn as a masked column named
  hidden rather than a day with no picking, and a zone's own report list adds that zone's 30-day
  trends.
- A visit that ends while the picker is on another screen no longer ends without a word: the shell
  asks “How was <zone>?” with “Add a report” and “Not now”, so the amount and rating are not lost
  (feature 6.3).
- The app reads the deployment's public app config at launch and, when this build is below its
  minimum supported version, covers the app with an upgrade screen for the store page it names. An
  offline launch, an unreadable answer, an unknown build version or a release that names no update
  page all leave the app usable. A store page that will not open offers “Try again” and “Continue
  without updating”, and the failure is announced as a live region inside a dialog named from its
  title.

### Changed

- Screen 06's basemap is the team's pilot map (Protomaps, published as a GitHub release) in place
  of OpenFreeMap (ADR-075).
- The season's harvest is litres: the feedback form asks for litres, the season totals read the
  API's litres and fall back to kilograms when it has none, and each report keeps the unit it was
  recorded in.
- The marketplace says it is not available right now while the API serves no `/market/*`
  endpoints, instead of opening screens that cannot load a listing.
- Once the phone knows its zones, Alerts leaves out alerts for zones it cannot open, so every
  listed alert opens a zone the app can show instead of one that reads as unknown.
- Discover's berry chips are quieter when lit and carry a check, and the yield-score scale runs
  from yellow to green.
- The map's wording is plainer: “Expected harvest” for the score, “Jyväskylä area” for the pilot
  area, a legend line that says a faded score is less certain, and alert preferences that say
  phone alerts are not sent yet (English; the Finnish already read plainly).
- What the phone saved offline is now sent as soon as the connection comes back, not only on the
  next launch: one sync pass sends the waiting visits, then photos, then reports, when the app shell
  opens, when the device reports the connection returning after a loss, and when the app returns to
  the foreground. One pass runs at a time, and a queue whose storage fails no longer stops the
  others (feature 6.9, `src/services/sync/`).
- Screen 13's sync centre shows the visits and photos waiting beside the reports, sends all of them
  with “Send now” (visits were left out before), says when everything was last sent or last tried,
  says when a pass could not read a queue, and measures the room the offline data takes on the
  phone.

### Fixed

- Reports saved offline on a phone are read back again: since the SQLite outbox, Android and iOS
  wrote reports to the database but read only AsyncStorage, so screen 13 listed none and the sync
  never sent them. The queue now reads both stores — so reports an older build left in AsyncStorage
  still go — and removes and clears in both.
- A failed alerts read offers “Try again” instead of leaving the tab on its error, which the
  reasoning service's cold start made common.
- Alerts opens with the preferences above the list, not buried under up to twenty cards, and the
  list no longer shifts them while the picker reaches for a control.
- The zone card that greets the picker shows the best-scoring zone in view, not the first one the
  service lists, which could be an empty zone with 0 yield and low confidence.
- Zone details prints one figure, not a range of two identical numbers, when the score did not
  move over the window.
- The sign-out confirmation is scrolled into view: it opens at the foot of the screen, past the
  edge.
- Account & security no longer says the name cannot be changed; the value this app cannot change
  is the email address, and it now says so.
- A visit synced from the API without a length no longer reads as a visit that lasted no time.
- A report carries when it was recorded, not when it was sent, so a report saved offline keeps its
  own time.
- Feedback for a visit the server rejects as ineligible is sent once as zone feedback for the same
  zone, so a too-short visit's rating is not lost.
- Zone details reads each species' report count from the field the API serves.
- The empty zone list names the place it searched, as the map already did.
- Discover keeps the street basemap, hides the score legend and says what to try next when no zone
  is scored, and its zone annotations are 12 pt rather than 10.
- On small screens the welcome photograph is capped at 30 % of the window so “Get started” stays
  above the fold, the map legend steps aside below 700 dp while a zone card is open, and on Android
  a focused field is no longer hidden by the keyboard.
- Onboarding counts the screens the picker actually sees: 01, 02, 03 of 03, not 01, 03, 05 of 05.
- Controls meet a 48 dp touch target, up from 44, including back buttons, text links,
  show-password, the map buttons and the toggle.
- The dimmed “Create account” action now says what the form still needs — name, email, valid
  password, agreement — and the line goes away when the form is complete.
- Both analytics cards and the season figures keep each number on one line at 200 % text and wrap
  the row instead of breaking a figure apart.
- A photo upload that meets an expired session refreshes it once and retries the same upload with
  the same idempotency key, instead of failing as signed out.

## [0.5.2] - 2026-11-25

### Added

- Reopening the app keeps a signed-in picker signed in: the root route reads the device's secure
  store and sends a held session to Discover instead of onboarding, painting a themed empty frame
  while the store is being read rather than flashing the welcome screen.

### Changed

- Discover's frosted glass is now one surface per control — the search field, the back and
  map/download buttons, the status line, the legend and each berry chip — instead of a panel across
  the top, so the map stays visible between them.
- The berry chips are one multi-select filter: all four start on, pressing one narrows the map, and
  a zone is drawn once with its best selected score and that berry's name. The last lit chip cannot
  be turned off, because an empty selection has no score layer to draw.

### Fixed

- A refresh that cannot reach the server no longer signs the picker out. Offline is not a sign-out:
  the device keeps the session it already holds, and only a refresh the server refuses ends it.

## [0.5.1] - 2026-11-25

### Added

- Appearance (light/dark/system) toggle in profile settings, persisted on this device.

### Changed

- Discover map overlays (search, berry layers, status, legend) now use frosted glass panels with a
  translucent fallback for older WebViews.

### Fixed

- Theme toggle is now a three-option chip group (System/Light/Dark) instead of a cycle button,
  with an accessible selected state.

## [0.5.0] - 2026-11-23

### Added

- The Discover map can show the picker's consented foreground position and follow it after the
  picker presses the location control. Map and visit tracking share one native watch; no raw fix is
  stored, sent or logged.

### Changed

- Discover is now an edge-to-edge MapLibre screen with floating search, berry layers, map controls,
  score legend and selected-zone card. Tapping a zone highlights it and updates the card, while
  native pan, pinch and eased camera movement keep the map responsive.

## [0.4.0] - 2026-11-22

### Added

- Ripe-berry alerts arrive as notifications (feature 6.7). The app reads the reasoning backend's
  `GET /api/v1/alerts` on start, on returning to the foreground and hourly while open, and shows
  the rule's own sentence as the text, e.g. "Ripe bilberry in zone Ukonvuori 4 — yield score 82,
  medium confidence." At most two a day, only scores of 70 or more that are not low confidence, and
  the same zone and berry at most once in three days. Nothing shows until alerts are allowed.
- Tapping an alert notification opens that zone's details for its berry, also when the tap starts
  the app. A backend FCM push carries the same data and opens the zone the same way.
- `EXPO_PUBLIC_REASONING_API_BASE_URL` points the app at another reasoning backend; unset, it
  reads `https://picky-backend-cd0u.onrender.com`.

### Changed

- The Alerts tab reads the reasoning backend instead of the team API's `/alerts`, which no deploy
  served. It lists the 20 best alerts with each one's sentence. Cards no longer show a time, a
  distance or the latest report, which the backend does not send, and the list is not yet filtered
  to the picker's berries or radius.

## [0.3.0] - 2026-11-22

### Added

- Every picker screen reads the team API instead of the design's samples. Visit reports get an id,
  are kept on the phone and sent to `POST /reports` after saving and whenever the app opens; the
  sync centre's "Send now" sends them for real.
- Visits shows the season from `GET /me/season` (harvest, kg/hour, zones, stay time, median stay,
  harvest by report) and the history from `GET /me/reports` plus the reports still queued; the
  period chips filter to this month.
- Zone details offers "See all reports" (`GET /zones/:id/reports`, anonymous, with a trust label)
  and "Navigate" for any served zone. Route to zone measures straight-line distance, heading and
  walking time from the phone and opens the maps app for walking directions.
- Alerts reads `GET /alerts`, filtered to the picker's position, radius and species; each alert
  opens its zone.
- The berry marketplace works end to end on `/market/*`: browse and search listings, a seller chat
  that sends messages, and an order form that reserves stock. A "Berry marketplace" row on the
  profile opens it.

### Changed

- In development, a `localhost` API address is reached from a phone or emulator through the Metro
  host (or `10.0.2.2` on the Android emulator), and plain http to a LAN address is accepted.

### Fixed

- The map loads in Expo Go: without MapLibre's native view the zones are drawn as an SVG, with a
  note that the street basemap needs a development build.

### Removed

- The first-launch demo seed, the design's sample zones, route, alert, season, downloads and
  marketplace data, and the community-map prototype. The bundled test zones remain only behind
  `EXPO_PUBLIC_ZONE_SOURCE=stub` for the layout harness, labelled as test data.

## [0.2.0] - 2026-11-21

### Added

- A release pipeline (`.github/workflows/release.yml`): a `vX.Y.Z` tag on `main` runs the mobile
  gate, builds the Android AAB, a sideload APK (new `release-apk` profile) and, once enabled, iOS
  with EAS, and publishes a GitHub Release "Picky vX.Y.Z" with this file's section as its notes.
  Submission to Google Play (internal) and TestFlight is behind a switch.
  `npm run release:prepare -- X.Y.Z` sets the version and cuts this file (ADR-069,
  [docs/releasing.md](../docs/releasing.md)).
- Frame 12's alert-preferences card reads and saves the account's search radius and species
  (`PATCH /me`), through a new app-drawn Alert preferences screen. Quiet hours reads "Not offered
  yet", because the API has no field for it (ADR-067).
- Push alerts: the card's switch asks for the notification permission and registers this phone's
  native token with `POST /me/devices`; the shell re-registers on each start. Turning alerts off
  opens the phone's settings. Adds `expo-notifications` and its config plugin. Real tokens need
  the Firebase and APNs configuration in the build.
- Frame 14's "Default spot visibility" chips save `privacy_level` (`PATCH /me/privacy`).
- A Language screen behind frame 14's Language row saves the account's language, and the app
  speaks it while that account is signed in (amends ADR-017).
- The account's name can be edited on Account & security.
- Password reset asks the team API (`POST /auth/password-reset`) and says the request was
  accepted, without claiming an email was sent (ADR-065, amended).

### Changed

- Production EAS builds auto-increment the build number EAS keeps (`autoIncrement`), and a tag no
  longer starts a build from `build.yml`, which is now for on-demand builds only.

### Fixed

- The alerts switch no longer throws on Android when the platform will not create the notification
  channel, and Expo Go (which has no remote push since SDK 53) reads as unable to receive alerts.
- Builds made with EAS (`development`, `preview`, `production`) now carry the API address
  (`EXPO_PUBLIC_API_BASE_URL`). Without it every request failed before leaving the phone, so
  account creation always failed.
- The create-account screen now says why it failed: an address that may already have an account,
  or an account service it could not reach. Before, every failure read "Your account wasn't
  created. Try again."
- Creating an account no longer always fails with "Your account wasn't created". The API requires
  terms and privacy-policy versions (`422 CONSENT_REQUIRED`), and the app sent none. It now sends
  the version of the device notice the consent row opens (ADR-068).
- A reset request the service accepted (`202` with no body) no longer reads as failed: the
  transport skips the body for requests that declare `expectsBody: false`.
- A rate-limited, missing or failing `/auth/refresh` no longer signs the picker out: only the server
  refusing the refresh token ends the session. The transport now answers one verdict per failure
  (`failureVerdict`: retry, refused or unavailable), and the session, reset, account-delete and
  visits adapters read it instead of their own status rules.
- A throttled account delete no longer says the password didn't match, and a throttled sign-in or
  reset request reads as unavailable rather than refused.
- A finished visit stays in the outbox when the deploy has no `/visits` route (404), instead of
  being dropped as refused.
- `TESTING.md` no longer claims Playwright is pinned to an exact 1.63.0: it is a caret range, and
  `package.json` is where the version is read.

### Removed

- The Firebase password-reset adapter and `EXPO_PUBLIC_FIREBASE_API_KEY`. The app carries no
  third-party key.
- The reset screen's "Test build" note, which only described the stand-in.

## 2026-11-21 — Team API integration (#23)

### Added

- One transport to the team API (`src/services/api/`): bearer tokens, a single refresh on 401, and
  every response validated (ADR-065).
- Accounts and sessions against the API, with tokens in `expo-secure-store` (ADR-006).
- Zones, zone details (reasons, reports, history), the offline snapshot, visits and the account's
  profile, export and deletion, all from the API.
- The visit tracker, mounted in the app shell under consent and foreground permission, with a
  durable outbox for finished visits (ADR-066).

### Changed

- Password rules follow the API: 10-128 characters, a name of at most 30.
- Expo packages aligned with the SDK 58 patch releases.

### Removed

- The stand-in session port (ADR-054 decision 8).
