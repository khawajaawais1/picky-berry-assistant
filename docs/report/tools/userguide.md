
# 19. Appendix

## 19.1 User Guide

This guide shows a picker how to use the Picky mobile app. All screenshots come from version 0.5.8 in the iOS Simulator with the demo picker account. The app has 4 tabs at the bottom of the screen: Discover, Visits, Alerts and Profile.

### 19.1.1 Find a zone on the map

The Discover tab opens the map of the pilot area around Jyväskylä (Figure 1). Each hexagon is one zone, and its colour shows the expected harvest from 0 to 100. Faded zones have a less certain score. The chips at the top filter the map by species: lingonberry, bilberry, cloudberry and crowberry. The search field finds a place or a zone by name, and the list button shows the zones as a list. The card at the bottom shows the selected zone with its yield score, confidence and ripeness.

### 19.1.2 Read the zone details

A tap on the zone card opens the zone details (Figure 16). The screen shows the yield score out of 100, the confidence level and the ripeness state, for example "Ripe now". The species chips switch the score between the 4 berries. The app states that the score is a forecast of conditions and not a guaranteed harvest.

FIG: fig/a02-zone.png | Figure 16: Zone details with the yield score, confidence and ripeness of bilberry. | 5.5

Further down, the section "Why this score" lists the reasons from the zone service (Figure 17). In this example, the forest type of the zone suits bilberry well. The link "See all reports" opens the reports of other pickers.

FIG: fig/a03-why.png | Figure 17: Reasons for the zone score and the link to the zone reports. | 5.5

### 19.1.3 See the reports of other pickers

The reports screen shows how many reports the zone received in the last 7 days (Figure 18). To protect privacy, the app hides visits and reports until at least 3 pickers have been in the zone. The zone in the example has no reports yet.

FIG: fig/a04-reports.png | Figure 18: Zone reports with the privacy threshold of 3 pickers. | 5.5

### 19.1.4 Walk to a zone

The Navigate button opens the walking route screen (Figure 19). The map shows the outline of the zone. When the picker allows location, the screen shows the distance to the zone. The button "Directions in Maps" opens a walking route in the phone's map app. To time a walk, the picker first turns on visit tracking in the Profile tab.

FIG: fig/a05-route.png | Figure 19: Walking route screen for a zone. | 5.5

### 19.1.5 Visits and harvest

When visit tracking is on, the app records a visit after the picker stays in a zone for 5 minutes. After the visit, the picker can report the harvest, the ripeness and a photo. The Visits tab shows the season so far (Figure 20). It lists the total harvest, the number of zones visited, the total stay time, the median stay and the visit history. Each visit shows whether it is already synced to the server.

FIG: fig/a06-visits.png | Figure 20: The Visits tab with season totals and the visit history. | 5.5

### 19.1.6 Alerts

The Alerts tab holds the alert preferences and the list of alerts (Figure 21). The picker turns ripe-berry alerts on or off and chooses the search radius and the species. Each alert shows the zone, its yield score, its confidence and its ripeness. In version 0.5.8, the preferences are saved to the account, but phone push alerts are not sent yet.

FIG: fig/a07-alerts.png | Figure 21: Alert preferences and alerts for ripe bilberry. | 5.5

### 19.1.7 Profile and privacy

The Profile tab shows the account and the personal settings (Figure 22). The picker can use Picky as a picker or as a buyer with the same account. Saved spots are private by default. The app never shows GPS trails to other users.

FIG: fig/a08-profile.png | Figure 22: Profile with the role choice and the spot visibility. | 5.5

The lower part of the Profile tab holds the other settings (Figure 23). Here the picker turns visit tracking on or off and opens the offline maps, the account and security settings, the language and the terms and privacy page. The appearance can follow the device or stay light or dark. The button "Sign out" ends the session.

FIG: fig/a09-settings.png | Figure 23: Settings for visit tracking, offline use, language and appearance. | 5.5

### 19.1.8 Use the app offline

Many forests have a weak mobile signal. The sync centre shows the reports that wait to be sent and the time of the last sync (Figure 24). The picker can download the map of the pilot area and the zone scores of all 4 berries before the trip. The app then opens the map without a connection and sends the saved reports when the signal returns.

FIG: fig/a10-offline.png | Figure 24: The sync centre with the offline map and the zone download. | 5.5

