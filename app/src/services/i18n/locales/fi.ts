import type { TranslationKey } from './en';

/**
 * Finnish. The design file contains no Finnish copy, so these strings are written
 * here rather than extracted from Figma and they need a native review before release
 * (PROJECT.md, open questions).
 *
 * Typed against the English catalogue on purpose: adding a key to the source language
 * breaks the typecheck here until it is translated.
 */
export const fi: Record<TranslationKey, string> = {
  'common.back': 'Takaisin',
  'common.readFailed': 'Tallennettuja käyntejä ei voitu lukea.',
  'common.loading': 'Ladataan…',
  'error.eyebrow': 'PICKY · JOTAIN MENI PIELEEN',
  'error.title': 'Tämä näkymä kohtasi ongelman',
  'error.body':
    'Mitään ei hävinnyt: tallennetut paikat ja raportit ovat yhä tällä puhelimella. Yritä uudelleen tai palaa takaisin.',
  'error.retry': 'Yritä uudelleen',
  'error.home': 'Palaa takaisin',
  'common.hidePassword': 'Piilota salasana',
  'common.showPassword': 'Näytä salasana',

  'appUpdate.eyebrow': 'PICKY · PÄIVITYS VAADITAAN',
  'appUpdate.title': 'Päivitä Picky jatkaaksesi poimintaa',
  'appUpdate.body':
    'Tämä versio ei enää tavoita vyöhykepalvelua. Tallennetut paikkasi ja raporttisi pysyvät tällä puhelimella.',
  'appUpdate.action': 'Päivitä Picky',
  'appUpdate.manual': 'Avaa sovelluskauppa ja päivitä Picky jatkaaksesi.',
  'appUpdate.openFailed':
    'Päivityssivua ei voitu avata. Yritä uudelleen tai jatka tällä versiolla.',
  'appUpdate.retry': 'Yritä uudelleen',
  'appUpdate.continue': 'Jatka päivittämättä',

  // The core navigation's four destinations. “Löydä” is the word screen 06's title already uses
  // (“Löydä lähialueet”), “Käynnit” is what the visit history calls a visit, and “Hälytykset” is
  // the word screen 12's own question uses (“Miksi tämä hälytys?”).
  'navigation.label': 'Päävalikko',
  'navigation.discover': 'Löydä',
  'navigation.visits': 'Käynnit',
  'navigation.alerts': 'Hälytykset',
  'navigation.profile': 'Profiili',

  'app.notFound.action': 'Siirry etusivulle',
  'app.notFound.subtitle': 'Tätä reittiä ei ole olemassa.',
  'app.notFound.title': 'Näkymää ei löytynyt',

  'onboarding.welcome.action': 'Aloita',
  'onboarding.welcome.eyebrow': 'KÄYTTÖÖNOTTO · 01 / 03',
  'onboarding.welcome.footer': 'Tehty Suomen marjakautta varten · EN / FI',
  'onboarding.welcome.headline': 'Löydä. Kerää. Jaa. Säilytä.',
  'onboarding.welcome.signIn': 'Onko sinulla jo tili? Kirjaudu sisään',
  'onboarding.welcome.supporting':
    'Löydä lupaavat marjapaikat Suomessa, seuraa sesonkia ja auta pitämään metsäkartta ajan tasalla.',
  'onboarding.welcome.tag.freshInsights': 'Tuoreet tiedot',
  'onboarding.welcome.tag.offlineReady': 'Toimii offline',
  // “Private by default”, which is what the app actually claims on screen 03 (“Tallennetut
  // paikat ovat oletuksena yksityisiä”). “Yksityinen luonnostaan” is closer to “by
  // nature” but 22 characters, and the design sets these three tags in single-line
  // thirds of the content column.
  'onboarding.welcome.tag.privateByNature': 'Yksityinen oletus',
  'onboarding.welcome.title': 'Tervetuloa luontoon',

  // Kirjautumisnäkymä, jota suunnittelutiedostossa ei ole (ADR-034). Tilillä on nyt oma
  // tunnusparinsa — sähköposti ja salasana (ADR-054, ADR-059) — joten painike kertoo, mitä
  // painallus tekee, ja virherivi kertoo, mitä hylkäys tarkoittaa.
  'onboarding.signIn.action': 'Kirjaudu sisään',
  'onboarding.signIn.createAccount': 'Minulla ei ole vielä tiliä',
  'onboarding.signIn.email': 'Sähköpostiosoite',
  'onboarding.signIn.eyebrow': 'KÄYTTÖÖNOTTO · KIRJAUDU SISÄÄN',
  'onboarding.signIn.failed': 'Sähköposti ja salasana eivät täsmänneet. Yritä uudelleen.',
  'onboarding.signIn.forgotPassword': 'Unohditko salasanan?',
  'onboarding.signIn.heading': 'Tervetuloa takaisin.',
  'onboarding.signIn.password': 'Salasana',
  'onboarding.signIn.supporting': 'Syötä sähköposti ja salasana, joilla loit tilin.',
  'onboarding.signIn.title': 'Kirjaudu sisään',

  // The password-reset journey (ADR-062, ADR-065): the API sends the link, and no string claims
  // that an email was sent while its mail is console-only.
  'onboarding.forgotPassword.action': 'Pyydä palautuslinkki',
  'onboarding.forgotPassword.eyebrow': 'KÄYTTÖÖNOTTO · SALASANAN PALAUTUS',
  'onboarding.forgotPassword.failed': 'Palautuslinkkiä ei voitu pyytää. Yritä uudelleen.',
  'onboarding.forgotPassword.heading': 'Unohditko salasanasi?',
  'onboarding.forgotPassword.requested.another': 'Käytä toista osoitetta',
  'onboarding.forgotPassword.requested.body':
    'Jos osoitteella {email} on tili, sen palautuslinkki avaa sivun, jolla voit valita uuden salasanan.',
  'onboarding.forgotPassword.requested.heading': 'Palautuspyyntö vastaanotettu.',
  'onboarding.forgotPassword.requested.live.body':
    'Jos osoitteella {email} on tili, sen palautuslinkki on matkalla. Avaa se valitaksesi uuden salasanan.',
  'onboarding.forgotPassword.requested.live.heading': 'Tarkista sähköpostisi.',
  'onboarding.forgotPassword.supporting':
    'Syötä tilisi sähköpostiosoite. Palautuslinkki avaa sivun, jolla valitset uuden salasanan; sovellus ei koskaan tallenna salasanaasi.',
  'onboarding.forgotPassword.title': 'Palauta salasana',

  // The page an emailed link opens (ADR-065). The link works once, and the new password is never
  // stored by the app.
  'onboarding.resetPassword.action': 'Tallenna uusi salasana',
  'onboarding.resetPassword.confirmPassword': 'Vahvista uusi salasana',
  'onboarding.resetPassword.eyebrow': 'KÄYTTÖÖNOTTO · UUSI SALASANA',
  'onboarding.resetPassword.heading': 'Valitse uusi salasana.',
  'onboarding.resetPassword.invalid.action': 'Pyydä uusi linkki',
  'onboarding.resetPassword.invalid.body':
    'Se on voinut vanhentua tai sitä on jo käytetty. Pyydä uusi linkki valitaksesi salasanan.',
  'onboarding.resetPassword.invalid.heading': 'Tätä palautuslinkkiä ei voi käyttää.',
  'onboarding.resetPassword.mismatch': 'Salasanat eivät täsmää.',
  'onboarding.resetPassword.newPassword': 'Uusi salasana',
  'onboarding.resetPassword.success.body': 'Kirjaudu sisään uudella salasanallasi.',
  'onboarding.resetPassword.success.heading': 'Salasana päivitetty.',
  'onboarding.resetPassword.supporting':
    'Käytä vähintään 10 merkkiä ja sisällytä numero. Tätä linkkiä voi käyttää kerran.',
  'onboarding.resetPassword.title': 'Palauta salasana',
  'onboarding.resetPassword.unavailable':
    'Picky ei tavoittanut tilipalvelua. Tarkista yhteys ja yritä uudelleen.',

  'onboarding.createAccount.action': 'Luo tili',
  'onboarding.createAccount.consent':
    'Hyväksyn käyttöehdot ja vahvistan tutustuneeni tietosuojailmoitukseen.',
  'onboarding.createAccount.eyebrow': 'KÄYTTÖÖNOTTO · 02 / 03',
  'onboarding.createAccount.field.email': 'Sähköpostiosoite',
  'onboarding.createAccount.field.name': 'Nimesi',
  'onboarding.createAccount.field.password': 'Salasana',
  'onboarding.createAccount.missing': 'Vielä puuttuu: {items}',
  'onboarding.createAccount.missing.name': 'nimesi',
  'onboarding.createAccount.missing.email': 'sähköpostisi',
  'onboarding.createAccount.missing.password': 'kelvollinen salasana',
  'onboarding.createAccount.missing.consent': 'suostumuksesi',
  'onboarding.createAccount.failed': 'Tilin luonti ei onnistunut. Yritä uudelleen.',
  'onboarding.createAccount.refused':
    'Tällä sähköpostilla ei voi luoda uutta tiliä. Jos sillä on jo tili, kirjaudu sisään.',
  'onboarding.createAccount.unavailable':
    'Picky ei tavoittanut tilipalvelua. Tarkista yhteys ja yritä uudelleen.',
  'onboarding.createAccount.heading': 'Pieni esittely.',
  'onboarding.createAccount.passwordHint': 'Vähintään 10 merkkiä, sisältää numeron.',
  'onboarding.createAccount.privacy.body':
    'Tallennetut paikat ovat oletuksena yksityisiä. GPS-reittejäsi ei koskaan julkaista.',
  'onboarding.createAccount.privacy.title': 'Tietosi pysyvät sinun',
  'onboarding.createAccount.readTerms': 'Lue käyttöehdot ja tietosuoja',
  'onboarding.createAccount.signIn': 'Oletko jo rekisteröitynyt? Kirjaudu sisään',
  'onboarding.createAccount.supporting':
    'Tallenna paikkasi ja pidä keruuhistoriasi yhdessä paikassa.',
  'onboarding.createAccount.title': 'Luo tilisi',

  // Same as the English: the frame names a settings step the app never takes, so the action names
  // where the press leads (ADR-050). Shorter than the frame's own line, which is what the harness
  // measures the action against.
  'onboarding.location.action': 'Jatka kartalle',
  'onboarding.location.benefit.nearby.body': 'Tarkka sijainti Pickyn käytön aikana.',
  'onboarding.location.benefit.nearby.title': 'Lähellä olevat paikat ja reitit',
  // The frame's line promises timing with the screen locked; the app reads a position in the
  // foreground only, and says so (ADR-045, ADR-047).
  'onboarding.location.benefit.timing.body':
    'Suostumuksellasi käynnin ajoitus toimii vain sovelluksen ollessa auki.',
  'onboarding.location.benefit.timing.title': 'Automaattinen käynnin ajoitus',
  // Kept short so the frame's two lines hold in Finnish beside the 22 px glyph (see the layout
  // harness, which fails when a translation runs to a third line). “Käytön aikana” is the app's own
  // limit — the frame's “taustaseuranta” is withdrawn from the copy and put to the owner as a
  // decision (ADR-047) — and it is the same idiom the first benefit row already uses for the
  // foreground (“Tarkka sijainti Pickyn käytön aikana.”), measured at the two lines the frame draws.
  'onboarding.location.consent':
    'Suostun käyntien seurantaan käytön aikana. Voit poistaa sen tietosuoja-asetuksissa.',
  'onboarding.location.eyebrow': 'KÄYTTÖÖNOTTO · 03 / 03',
  'onboarding.location.heading': 'Anna metsän löytää sinut.',
  'onboarding.location.reassurance': 'Tarkkoja GPS-reittejäsi ei koskaan näytetä muille.',
  'onboarding.location.reason':
    'Hyväksy yllä jatkaaksesi tai valitse ”Ei nyt” selataksesi karttaa ilman seurantaa.',
  'onboarding.location.skip': 'Ei nyt · selaa ilman seurantaa',
  'onboarding.location.supporting':
    'Sijainti auttaa näyttämään lähellä olevat alueet ja tunnistamaan saapumisesi ja lähtösi.',
  'onboarding.location.title': 'Löydä suuntasi',

  // Screen 06. “Season demo” is the frame's own disclosure that its map is not this user's
  // data; the place and lake names are Finnish already, because the frame's map is set in
  // Jyväskylä.
  'discover.eyebrow': 'POIMINTA · KAUSIDEMO / 28.8.',
  'discover.eyebrow.live': 'POIMINTA',
  'discover.title': 'Löydä lähialueet',
  'discover.map.label': 'Kartta lähellä olevista marja-alueista',
  'discover.map.place': 'Laajavuori',
  'discover.map.count': '{count} aluetta · testiaineisto',
  'discover.map.countOne': '{count} alue · testiaineisto',
  'discover.map.place.live': 'Jyväskylä',
  'discover.map.count.live': '{count} aluetta',
  'discover.map.countOne.live': '{count} alue',
  'discover.map.recentre': 'Keskitä kartta alueisiin',
  'discover.map.myLocation': 'Keskitä kartta sijaintiini',
  'discover.map.locationSettings': 'Tarkista sijainnin tietosuoja',
  'discover.map.fixLocationAccess': 'Korjaa sijainnin käyttöoikeus',
  'discover.map.attribution': '© OpenStreetMapin tekijät',
  'discover.map.updated': 'Päivitetty {date}',
  'discover.map.loading': 'Ladataan alueita…',
  'discover.map.unavailable': 'Alueita ei voitu lukea',
  'discover.map.empty': 'Ei vielä pisteytettyjä alueita: {place}',
  'discover.map.emptyHint': 'Katso myöhemmin uudelleen tai kokeile toista marjaa.',
  'discover.map.retry': 'Yritä uudelleen',
  // Expo Go does not contain MapLibre's native binary, so the map explains the build it needs
  // rather than taking the app down at import time.
  'discover.map.requiresDevelopmentBuild':
    'Katukartta vaatii kehitysversion; alueet piirretään ilman sitä.',
  'discover.score.label': 'Sadon pisteet',
  'discover.score.lowConfidence': 'Vaaleat alueet ovat epävarmoja',
  'discover.legend.unpicked': 'Poimimaton',
  'discover.legend.recentlyPicked': 'Äskettäin poimittu',
  'discover.legend.ripening': 'Kypsymässä',
  'discover.card.zoneTitle': '{zone} · {species}',
  'discover.card.source': 'Koealue · testiaineisto',
  'discover.card.source.live': 'Koealue',
  'discover.ripeness.unripe': 'Ei vielä kypsä',
  'discover.ripeness.ripening': 'Kypsymässä nyt',
  'discover.ripeness.ripe': 'Kypsä nyt',
  'discover.ripeness.past': 'Kausi ohi',
  'discover.ripeness.offSeason': 'Poimintakauden ulkopuolella',
  'discover.card.open': 'Avaa alueen {zone} tiedot',

  // Frame 06's two controls above the map. “Alueluettelo” is the map/list row's own word for
  // the list view, and the species chips read the berries the report chips already name.
  'discover.search.placeholder': 'Hae paikkaa tai aluetta',
  'discover.species.filter': 'Suodata lajin mukaan',
  'discover.view.mapStatus': 'Kartta valittuna',
  'discover.view.listStatus': 'Alueluettelo',
  'discover.view.showList': 'Näytä alueluettelo',
  'discover.view.showMap': 'Näytä kartta',
  'discover.downloads': 'Offline-kartat ja lataukset',
  'discover.list.label': 'Lähellä olevat alueet',
  'discover.list.yield': 'Sato {score} / {max}',
  // Mitä suodatus jätti jäljelle. Suomen kielessä yksikkö ja monikko ovat samassa muodossa
  // (”1 aluetta vastaa” luetaan silti väärin), joten myös yksikölle on oma avain.
  'discover.filter.matchOne': '1 alue vastaa hakua',
  'discover.filter.matches': '{count} aluetta vastaa hakua',
  'discover.filter.none': 'Mikään alue ei vastaa hakua',

  // Screen 07. “High confidence” is the same phrase the zone card already uses
  // (“Varma tieto”), so the zone reads the same way on both screens. The eyebrow repeats the
  // demo disclosure frame 06's map carries (“KAUSIDEMO”): a source zone's own figures come from
  // the zone port, the blocks below them are the design's sample, and the whole screen is the
  // sample when no zone id is given.
  'discover.details.eyebrow': 'POIMINTA · ALUEEN TIEDOT · TESTIAINEISTO',
  'discover.details.eyebrow.live': 'POIMINTA · ALUEEN TIEDOT',
  // The title before a zone is known: loading, a failed read, or an id the source does not know.
  'discover.details.pendingTitle': 'Alueen tiedot',
  'discover.details.unknown':
    'Tämä alue ei ole niissä pilottialueissa, jotka tämä puhelin voi lukea.',
  'discover.details.hero': 'Valokuva marjakaudesta',
  'discover.details.scoreLabel': '/ {max} sadon pisteet',
  'discover.details.confidence.high': 'Varma tieto',
  'discover.details.confidence.medium': 'Kohtalainen varmuus',
  'discover.details.confidence.low': 'Vähäinen varmuus',
  'discover.details.reportsThisWeek': '{count} havaintoa tällä viikolla',
  // Vuodenajan sanat ovat kartan viisi (`discover.ripeness.*`), samat kuin kortilla ja riveillä.
  'discover.details.forecastDisclaimer': 'Ennuste olosuhteista, ei taattu sato.',
  // Sanotaan ennen niitä osioita, joille ei ole lähdettä: lähdealueen oikean pisteen alla
  // lukija tietää, mihin sovelluksen oma tieto päättyy.
  // What the zone service says about one zone and berry (ADR-065, the API plan's phase 3).
  'discover.details.insight.title': 'Vyöhykepalvelusta',
  'discover.details.insight.why': 'Miksi tämä pistemäärä',
  'discover.details.insight.reports': '{count} raporttia tällä viikolla · arvosana {rating} / 5',
  'discover.details.insight.reportsOne': '{count} raportti tällä viikolla · arvosana {rating} / 5',
  'discover.details.insight.reportsCount': '{count} raporttia tällä viikolla',
  'discover.details.insight.reportsCountOne': '{count} raportti tällä viikolla',
  'discover.details.insight.history': 'Viimeiset {days} päivää: {low}–{high}',
  'discover.details.insight.historyFlat': 'Viimeiset {days} päivää: {value}',
  'discover.details.insight.loading': 'Kysytään vyöhykepalvelulta…',
  'discover.details.insight.unavailable': 'Vyöhykepalvelu ei vastannut.',
  'discover.details.sample':
    'Nämä alueet ovat sovelluksen mukana tulevaa testiaineistoa, eivät vyöhykepalvelun vastaus.',
  // The wind is its own translated phrase rather than a noun the sentence appends, so
  // Finnish can say “Heikko tuuli” where English says “Light wind”.
  'discover.details.reports.seeAll': 'Kaikki raportit · {count} tällä viikolla',
  // Havaittavissa oleva teksti on kehyksen oma; saavutettava nimi kertoo, mihin painallus vie.
  // Kept to one line: the frame gives this note a single line (342x17), and the first wording
  // (”…lähihavaintojen yhtäpitävyys.”) ran to two — the layout harness caught it.
  'discover.details.reports.trust.trusted': 'Luotettu',
  'discover.details.reports.trust.unverified': 'Vahvistamaton',
  // Frame 07's bookmark: the control is a glyph, so the label names the control and what its
  // next press does; the saved state is a shape too, never a colour alone.
  'discover.details.save': 'Tallenna alue',
  'discover.details.save.saved': 'Poista alue tallennetuista',
  'discover.details.saveFailed': 'Aluetta ei voitu tallentaa tai poistaa tässä puhelimessa.',
  'discover.details.saved': 'Alue tallennettu. Löydät sen kohdasta Tallennetut paikat.',
  'discover.details.removed': 'Alue poistettu tallennetuista paikoista.',
  'discover.details.navigate': 'Reitille · {distance}',

  // Kehyksen 07 “Näytä kaikki 11” -linkin avaama lista — **sovelluksen oma**, koska suunnittelma ei
  // piirtänyt listaa, jonka sen oma linkki nimeää (ADR-044). Kehyksen yksitoista ovat sen
  // malliviikko; alla oleva luku on se, mitä tämä puhelin pitää.
  'discover.zoneReports.eyebrow': 'POIMINTA · ALUEEN RAPORTIT',
  'discover.zoneReports.title': '{zone} · raportit',
  'discover.zoneReports.row.meta': '{date} · Arvio {yield} / {max} · {amount}',
  'discover.zoneReports.row.metaNoAmount': '{date} · Arvio {yield} / {max}',
  'discover.zoneReports.empty': 'Kukaan ei ole vielä raportoinut tätä aluetta.',

  // Screen 08. Finnish turns take an allative ending (“oikealle”), so the direction is a word
  // of its own in each language and the sentence around it belongs to the language as well;
  // the place stays a label, because a Finnish case ending cannot be appended to a name the
  // catalogue only knows as data — which is why the note below names the place before a colon
  // rather than in a case the app cannot form.
  //
  // The frame promises a downloaded tile cache and the app downloads nothing, so the note says
  // what it can be true about (the boundaries are drawn from data on the device) and names the
  // cache as the thing still missing.
  'discover.route.eyebrow': 'POIMINTA · KÄVELYREITTI',
  'discover.route.title': 'Kohteeseen {zone}',
  'discover.route.distance': 'Linnuntie',
  'discover.route.duration': '{minutes} min',
  'discover.route.arrival': 'Perillä noin {time}, {pace} km/h',
  'discover.route.guidance.title': 'Kulje kohti aluetta',
  // Kept to the frame's single line (264x18): the first wording carried the word “määränpää”
  // (destination) as well and ran to two, which the layout harness caught.
  'discover.route.guidance.detail': '{direction}, linnuntietä {distance}',
  'discover.route.supporting':
    'Metsäpolut ovat suoraa viivaa pidempiä. Katso kävelyreitti Reittiohjeista.',
  'discover.route.cancel': 'Peruuta reitti',
  'discover.route.start': 'Aloita kävely',
  'discover.route.trackingOff':
    'Käyntien seuranta on pois päältä, joten kävelyä ei voi ajastaa. Ota se käyttöön tietosuoja-asetuksissa aloittaaksesi kävelyn.',

  // Screen 09. “Käynti” is the domain's visit in the design's user-facing voice. The screen reads
  // the app's tracker, so no string carries the design's demo disclosure any more.
  'discover.visit.empty.eyebrow': 'POIMINTA · AKTIIVINEN KÄYNTI',
  'discover.visit.empty.title': 'Käyntiä ei ole käynnissä',
  'discover.visit.empty.callout': 'Käynnin seuranta',
  'discover.visit.empty.body': 'Käynti alkaa, kun viivyt marja-alueella sovelluksen ollessa auki.',
  'discover.visit.empty.off':
    'Käyntien seuranta on pois päältä tässä puhelimessa, joten käynnit eivät voi alkaa itsestään.',
  'discover.visit.empty.openPrivacy': 'Avaa tietosuoja-asetukset',
  'discover.visit.empty.hint': 'Avaa kartta löytääksesi alueen.',
  'discover.visit.eyebrow': 'POIMINTA · KÄYNTI KÄYNNISSÄ',
  'discover.visit.title': 'Poiminta alueella {zone}',
  'discover.visit.candidate.eyebrow': 'POIMINTA · SAAPUMASSA',
  'discover.visit.candidate.title': 'Saapumassa alueelle {zone}',
  'discover.visit.candidate.arrived.title': 'Saapuminen havaittu',
  'discover.visit.candidate.arrived.body':
    'Saavuit alueelle klo {time}. Käynti alkaa, kun olet viipynyt siellä hetken pidempään.',
  'discover.visit.candidate.status': 'SAAPUMASSA · KÄYNTI EI OLE ALKANUT',
  'discover.visit.candidate.timerHint': 'Aika alueella · ei tarvitse verkkoa',
  'discover.visit.candidate.supporting':
    'Käynnistä tulee aktiivinen, kun seuranta on nähnyt sinun viipyvän alueella.',
  'discover.visit.arrived.title': 'Saapuminen havaittu',
  'discover.visit.arrived.body':
    'Saavuit alueelle klo {time}. Ajanotto toimii sovelluksen ollessa auki.',
  'discover.visit.status': 'AKTIIVINEN KÄYNTI',
  'discover.visit.timerHint': 'Aika alueella · ei tarvitse verkkoa',
  'discover.visit.privacy':
    'Vain sinä näet reittisi. Muut näkevät alueen tilan, eivät tarkkaa GPS-jälkeäsi.',
  'discover.visit.end': 'Lopeta',
  'discover.visit.supporting':
    'Seuranta huomaa poistumisen ja päättää käynnin lyhyen armonajan jälkeen.',

  // Screen 10. The five rating words are the frame's answers to one question, so each is a word
  // of its own rather than a phrase a sentence builds. The visit is the one the tracker just
  // finalized, so the eyebrow carries no demo disclosure.
  'report.empty.eyebrow': 'POIMINTA · PIKARAPORTTI',
  'report.empty.title': 'Miten poiminta sujui?',
  'report.empty.callout': 'Ei raportoitavaa käyntiä',
  'report.empty.body': 'Raportti alkaa, kun seurattu käynti päättyy.',
  'report.empty.hint': 'Avaa kartta löytääksesi alueen.',
  'report.eyebrow': 'POIMINTA · PIKARAPORTTI',
  'report.title': 'Miten poiminta sujui?',
  'report.exit.title': 'Käynti päättyi',
  'report.exit.body': 'Alue {zone} · {arrival}–{departure} · {minutes} min',
  'report.heading': 'Pieni raportti. Tuoreempi kartta.',
  'report.supporting': 'Arvioi löytämäsi marjat, älä vain kotiin tuotua määrää.',
  'report.species.label': 'Raportin laji',
  'report.species.lingonberry': 'Puolukka',
  'report.species.bilberry': 'Mustikka',
  // Lakka on frame 06's third chip; frame 10's third chip reveals it (ks. kaksi seuraavaa
  // avainta).
  'report.species.cloudberry': 'Lakka',
  // Pilotin neljäs laji (CONTEXT.md §7 repositorion juuressa). Kehys ei piirrä sille omaa
  // siruaan, joten se seuraa suunnittelun kolmea sekä suodattimessa että ruudun 10 “Lisää”-
  // valinnan takana.
  'report.species.crowberry': 'Variksenmarja',
  // Frame 10's third chip: the visible word is the frame's own, the accessible name says what
  // the press does.
  'report.species.more': 'Lisää',
  'report.species.more.a11y': 'Näytä kaikki lajit',
  'report.species.fewer': 'Vähemmän',
  'report.species.fewer.a11y': 'Näytä vähemmän lajeja',
  'report.plentiful': 'Kuinka runsaasti marjoja oli?',
  'report.rating.none': 'Ei yhtään',
  'report.rating.few': 'Vähän',
  'report.rating.fair': 'Kohtalaisesti',
  'report.rating.good': 'Hyvin',
  'report.rating.lots': 'Paljon',
  'report.amount.label': 'Kerätty määrä litroina · valinnainen',
  'report.amount.placeholder': '1,3 l',
  // Kuvanäyttö ruudulla 10 (ominaisuus 6.4). Tunnistimen luvut ovat vain vihje, eikä kuvan
  // tarkistus estä raportin tallentamista.
  'report.photo.title': 'Lisää kuva marjoista',
  'report.photo.hint': 'Valinnainen · auttaa kypsyyden arvioinnissa',
  'report.photo.take': 'Ota kuva',
  'report.photo.row': 'Kuva {number}',
  'report.photo.analyzing': 'Tarkistetaan kuvaa…',
  'report.photo.counts.one': '{count} marja tunnistettu · vain vihje',
  'report.photo.counts.many': '{count} marjaa tunnistettu · vain vihje',
  'report.photo.retry': 'Tarkista kuva {number} uudelleen',
  'report.photo.remove': 'Poista kuva {number}',
  'report.photo.limit': 'Voit lisätä enintään {count} kuvaa.',
  'report.photo.notice.permission': 'Picky tarvitsee kameran käyttöoikeuden kuvan ottamiseen.',
  'report.photo.notice.cameraUnavailable': 'Kamera ei ole käytettävissä tällä laitteella.',
  'report.photo.notice.tooLarge': 'Kuva on liian suuri. Kokeile toista kuvaa.',
  'report.photo.notice.unreadable': 'Kuvasta ei saatu selvää. Kokeile toista kuvaa.',
  'report.photo.failure.tooLarge': 'Kuva on liian suuri. Voit silti tallentaa raportin.',
  'report.photo.failure.analysisUnavailable':
    'Kuvien analysointi ei ole juuri nyt käytettävissä. Voit silti tallentaa raportin.',
  'report.photo.failure.offline':
    'Kuvien analysointi vaatii verkkoyhteyden. Voit silti tallentaa raportin.',
  'report.photo.failure.signedOut':
    'Kirjaudu uudelleen sisään tarkistaaksesi kuvan. Voit silti tallentaa raportin.',
  'report.photo.queued': 'Tallennettu puhelimeen. Kuva tarkistetaan, kun olet taas verkossa.',
  'report.photo.failure.refused': 'Kuvaa ei voitu tarkistaa. Voit silti tallentaa raportin.',
  'report.offline.title': 'Offline-tila · valmis jonoon',
  'report.offline.body':
    'Käyntisi ja raporttisi pysyvät tällä puhelimella ja siirtyvät, kun olet verkossa.',
  'report.save': 'Tallenna raportti offline-tilaan',
  'report.saveFailed': 'Raporttiasi ei voitu tallentaa.',
  'report.skip': 'Ohita raportti nyt',

  // Screen 12. The alert is the design's sample, so the eyebrow names the demo and the closing
  // note says the alert is one. The headline's direction lives in the sentence — Finnish says it
  // with an allative ending (“pohjoiseen”) rather than as a word the app appends to a distance.
  'discover.alert.eyebrow': 'POIMINTA · ENNUSTEEN PERUSTELUT',
  'discover.alert.title': 'Hälytykset metsästä',
  'discover.alert.score': '{score} / {max} sato',
  // Kept to the frame's single line (306x18): “Tuorein havainto” (latest report) beside the zone
  // and the place ran to two, which the layout harness caught — the card's own heading already
  // says what the figure is about, so the Finnish line states the reading alone.
  // The frame's note claims a forecast assembled from weather, season and trust-weighted
  // reports, and none of the three has a source. The line says what is true instead and keeps
  // the design's own promise that a harvest is never guaranteed.
  'discover.alert.note':
    'Hälytykset yhdistävät satomallin, kypsyyden ja luotettavuuspainotetut raportit. Ennuste, ei taattu sato.',
  // The frame's alert-preferences card, drawn as the design's sample: the three values are
  // formatted from `domain/alert.ts` and the last line says so, so none of the figures reads as
  // this phone's own settings. “Push-hälytys” is what a Finnish phone calls one.
  'discover.alert.preferences.title': 'Hälytysasetuksesi',
  'discover.alert.preferences.push': 'Push-hälytykset kypsistä marjoista',
  'discover.alert.preferences.radius': 'Hakusäde',
  'discover.alert.preferences.quiet': 'Hiljaiset tunnit',
  'discover.alert.preferences.species': 'Lajit',
  'discover.alert.preferences.speciesValue': '{species} + {count}',
  'discover.alert.preferences.quietUnset': 'Ei vielä tarjolla',
  'discover.alert.preferences.quietOff': 'Ei käytössä',
  'discover.alert.preferences.speciesNone': 'Ei valittu',
  'discover.alert.preferences.live': 'Tallentuu tiliisi. Palvelu ei vielä lähetä ilmoituksia.',
  'discover.alert.preferences.readFailed': 'Ilmoitusasetuksiasi ei voitu lukea.',
  'discover.alert.push.denied': 'Pickyn ilmoitukset ovat pois päältä puhelimen asetuksissa.',
  'discover.alert.push.openSettings': 'Avaa puhelimen asetukset',
  'discover.alert.push.offHint': 'Avaa puhelimen asetukset, joissa ilmoitukset kytketään pois.',
  'discover.alert.push.unsupported': 'Tämä puhelin ei vielä voi vastaanottaa Pickyn ilmoituksia.',
  'discover.alert.push.registerFailed':
    'Ilmoitukset on sallittu, mutta puhelinta ei vielä voitu rekisteröidä. Se yrittää uudelleen seuraavalla käynnistyksellä.',
  'discover.alertPreferences.eyebrow': 'POIMINTA · ILMOITUSASETUKSET',
  'discover.alertPreferences.title': 'Ilmoitusasetukset',
  'discover.alertPreferences.intro':
    'Kuinka kaukana ja mistä marjoista ilmoitus kertoo. Tallentuu tiliisi.',
  'discover.alertPreferences.saveFailed': 'Muutosta ei voitu tallentaa. Yritä uudelleen.',
  'discover.alertPreferences.signedOut': 'Kirjaudu sisään valitaksesi, mistä ilmoitukset kertovat.',

  // Screen 13. The sync centre's own heading counts the reports this phone is holding. “Raportti”
  // is the word screens 10 and 11 already use for one, and the singular and plural are separate
  // entries because the sentence is the language's.
  // The zone service's offline snapshot (ADR-065, the API plan's phase 6).
  'offline.snapshot.title': 'Pilottialue, kaikki marjat',
  'offline.snapshot.body':
    'Lataa pilottialueen vyöhykkeet kaikkien neljän marjan pisteineen, jotta kartta aukeaa ilman yhteyttä.',
  'offline.snapshot.action': 'Lataa offline-käyttöön',
  'offline.snapshot.done': '{count} vyöhykettä tallennettu offline-käyttöön.',
  'offline.snapshot.doneOne': '{count} vyöhyke tallennettu offline-käyttöön.',
  'offline.snapshot.updated': 'Päivitetty: {count} vyöhykettä muuttui.',
  'offline.snapshot.updatedOne': 'Päivitetty: {count} vyöhyke muuttui.',
  'offline.snapshot.failed': 'Vyöhykepalvelu ei vastannut. Mitään uutta ei tallennettu.',
  'offline.eyebrow': 'TILI / OFFLINE · SYNKRONOINTI',
  'offline.title': 'Valmiina ilman verkkoa',
  'offline.retry': 'Lähetä nyt',
  // The frame's own status message, drawn only when the device really reports no connection.
  'offline.status.title': 'Ei verkkoyhteyttä',
  'offline.status.body': 'Jatka poimintaa. Käynnit ja raportit tallennetaan puhelimeesi.',
  'offline.waiting.one': 'Odottaa synkronointia · {count} raportti',
  'offline.waiting.many': 'Odottaa synkronointia · {count} raporttia',
  'offline.row.title': '{zone} · {species}',
  'offline.row.meta': '{date} · {minutes} min · Arvosana {yield} / {max} · {amount}',
  'offline.row.metaNoAmount': '{date} · {minutes} min · Arvosana {yield} / {max}',
  'offline.row.chip': 'Jonossa · raportti',
  'offline.note': 'Tallennettu puhelimeen. Ne lähetetään vyöhykepalveluun heti, kun olet verkossa.',
  'offline.empty': 'Mitään ei odota synkronointia.',
  'offline.waiting.visitsOne': '{count} käynti odottaa',
  'offline.waiting.visitsMany': '{count} käyntiä odottaa',
  'offline.waiting.photosOne': '{count} kuva odottaa analyysia',
  'offline.waiting.photosMany': '{count} kuvaa odottaa analyysia',
  'offline.sync.allSent': 'Kaikki lähetetty · Viimeisin synkronointi {time}',
  'offline.sync.lastTried': 'Viimeksi yritetty {time}',
  'offline.sync.notAllSent':
    'Kaikkea ei voitu vielä lähettää. Tiedot pysyvät puhelimessa ja lähetetään, kun olet verkossa.',
  'offline.sync.storageFailed':
    'Joitakin tallennettuja tietoja ei voitu lukea puhelimesta. Yritä uudelleen.',
  'offline.storage.title': 'Tallennustila puhelimessa',
  'offline.storage.photos': 'Odottavat kuvat · {size}',
  'offline.storage.zones': 'Vyöhykepisteet offline-käyttöön · {size}',
  'offline.storage.failed': 'Käytettyä tallennustilaa ei voitu mitata.',
  'offline.map.title': 'Offline-kartta',
  'offline.map.body':
    'Tallenna pilottialueen kartta puhelimeen, niin se näkyy metsässä ilman verkkoyhteyttä.',
  'offline.map.download': 'Lataa offline-kartta',
  'offline.map.downloading': 'Ladataan… {percent} %',
  'offline.map.saved': 'Tallennettu puhelimeen · {size} · {date}',
  'offline.map.delete': 'Poista offline-kartta',
  'offline.map.failed': 'Karttaa ei voitu ladata. Tarkista verkkoyhteys ja yritä uudelleen.',
  'offline.map.retry': 'Yritä uudelleen',
  'offline.storage.map': 'Offline-kartta · {size}',

  // Screen 11. The eyebrow keeps the frame's own words and adds “KAUSIDEMO”, the same disclosure
  // frame 06's eyebrow carries about its map: the month's figures are the design's sample, not
  // the picker's own data. “Käynti” is the visit the other core-picker screens already call it.
  'discover.season.eyebrow': 'POIMINTA · HENKILÖKOHTAISET TIEDOT',
  'discover.season.title': 'Kautesi tähän mennessä',
  'discover.season.period.month': 'Tämä kuukausi',
  'discover.season.period.all': 'Kaikki käynnit',
  // The two chips are one real choice, so the group carries its own name, and the lines under
  // “Käyntihistoria” state what it shows: the period and its count, and — under the month chip
  // only — how many visits it leaves out.
  'discover.season.period.label': 'Käyntien aikajakso',
  'discover.season.history.shown.one': '{period} · 1 käynti',
  'discover.season.history.shown.many': '{period} · {count} käyntiä',
  'discover.season.history.outside.one': '1 käynti tämän jakson ulkopuolella',
  'discover.season.history.outside.many': '{count} käyntiä tämän jakson ulkopuolella',
  'discover.season.summary': 'Kautesi {year}',
  'discover.season.metric.harvested': 'Sato yhteensä',
  'discover.season.metric.rate': 'kg / tunti',
  'discover.season.metric.zones': 'Alueita käyty',
  'discover.season.metric.stay': 'Aikaa alueilla',
  'discover.season.metric.median': 'Mediaanikesto',
  'discover.season.chart.title': 'Sato käynneittäin',
  'discover.season.chart.unit': 'kg',
  'discover.season.history.title': 'Käyntihistoria',
  'discover.season.row.title': '{zone} · {species}',
  'discover.season.row.queued': 'Jonossa',
  'discover.season.row.synced': 'Synkronoitu',
  // The visits the team API recorded for this account (ADR-065, the API plan's phase 4).
  'discover.season.recorded.title': 'Vyöhykepalvelun tallentamat',
  'discover.season.recorded.row': '{zone} · {date} · {minutes} min',
  'discover.season.recorded.rowShort': '{zone} · {date} · alle 1 min',
  'discover.season.recorded.unknownZone': 'Vyöhyke, jota ei enää ole listattu',
  'discover.season.recorded.empty': 'Palvelu ei ole vielä tallentanut käyntejä.',
  'discover.season.recorded.loading': 'Kysytään vyöhykepalvelulta…',
  'discover.season.recorded.failed': 'Vyöhykepalvelu ei vastannut.',
  'discover.analytics.title': 'Viimeiset {days} päivää',
  'discover.analytics.metric.visits': 'Käynnit',
  'discover.analytics.metric.stay': 'Aika alueilla',
  'discover.analytics.metric.median': 'Käynnin mediaani',
  'discover.analytics.metric.reports': 'Raportit',
  'discover.analytics.topZones': 'Käydyimmät alueet',
  'discover.analytics.zone.one': '{zone} · 1 käynti',
  'discover.analytics.zone.many': '{zone} · {count} käyntiä',
  'discover.analytics.bySpecies': 'Raporttisi marjoittain',
  'discover.analytics.species.one': '{species} · 1 raportti · {rating}',
  'discover.analytics.species.many': '{species} · {count} raporttia · {rating}',
  'discover.analytics.empty': 'Ei käyntejä viimeisen {days} päivän aikana.',
  'discover.daily.title': 'Päivittäiset käynnit',
  'discover.daily.day.one': '{date}: 1 käynti',
  'discover.daily.day.many': '{date}: {count} käyntiä',
  'discover.daily.hidden': '{date}: piilotettu',
  'discover.analytics.loading': 'Luetaan viimeaikaista toimintaasi…',
  'discover.analytics.failed': 'Viimeaikaista toimintaasi ei voitu lukea.',
  'discover.zoneTrends.title': 'Viimeiset {days} päivää tällä alueella',
  'discover.zoneTrends.metric.visitors': 'Poimijat',
  'discover.zoneTrends.metric.rating': 'Keskiarvosana',
  'discover.zoneTrends.failed': 'Alueen viimeaikaisia tietoja ei voitu lukea.',
  'discover.zoneTrends.visitsHidden':
    'Käynnit näytetään vasta, kun täällä on käynyt vähintään {min} poimijaa, jotta he pysyvät nimettöminä.',
  'discover.zoneTrends.reportsHidden':
    'Raportit näytetään vasta, kun vähintään {min} poimijaa on raportoinut täältä, jotta he pysyvät nimettöminä.',
  'discover.season.note':
    'Jonossa olevat raportit lähetetään, kun olet verkossa. Satotahti lasketaan vain punnituista raporteista.',

  // The frame labels this row “Käyntien taustaseuranta”; the switch withdraws the consent screen
  // 05 collects, which is tracking while the app is open (ADR-047). Measured: the row's own 244 px
  // label column holds one line in Finnish only as far as this, so the limit is “käytön aikana”
  // rather than the longer phrase the consent row once carried.
  'privacy.visitTracking': 'Käyntien seuranta käytön aikana',
  'privacy.sync.title': 'Offline-kartat ja synkronointi',
  'privacy.sync.value': '{count} jonossa',
  'privacy.eyebrow': 'TILI / OFFLINE · ASETUKSESI',
  'privacy.saveFailed': 'Valintaasi ei voitu tallentaa.',
  // The profile whose settings this screen holds; the frame's own heading is “Private by nature”
  // (see the English catalogue's note and docs/design-source.md).
  'privacy.title': 'Profiili',
  'privacy.trailsNote.body':
    'Näkyvyys koskee paikkoja, ei reittiäsi. Tarkkoja reittejä ei näytetä muille.',
  'privacy.trailsNote.title': 'GPS-reitit eivät ole koskaan julkisia',
  // Frame 14's account row (see the English catalogue). “Sähköposti” and “Puhelin” are the words
  // screen 03's own fields use, so the line names the same thing the form asked for.
  'privacy.account.line': '{identifier} · {verified}',
  'privacy.account.readFailed': 'Tiliäsi ei voitu lukea.',
  'privacy.account.verifiedEmail': 'Sähköposti vahvistettu',
  'privacy.account.unverifiedEmail': 'Sähköpostia ei ole vielä vahvistettu',
  'privacy.account.verifiedPhone': 'Puhelin vahvistettu',
  // “Käytä Pickyä” is the frame's “Use Picky as”; the chips are its answer in the essive, the case
  // a Finnish reader expects under a heading that asks what the app is used as.
  'privacy.useAs.title': 'Käytä Pickyä',
  'privacy.useAs.picker': 'Poimijana',
  'privacy.useAs.buyer': 'Ostajana',
  // The frame's own note. “Suunniteltu lisäosa” is the phrase the marketplace's disclosure chip
  // already uses, so one claim does not become two.
  'privacy.useAs.note': 'Sama tili. Ostaminen on suunniteltu markkinapaikan lisäosa.',
  // Frame 14's “Saved spots”, which screen 03's privacy line already calls “Tallennetut paikat”.
  // The eyebrow no longer repeats the demo disclosure frame 06's map carries (“KAUSIDEMO”): since
  // ADR-060 the rows are source zones, and an id the source cannot describe is printed alone.
  'privacy.savedSpots.eyebrow': 'TILI / OFFLINE · TALLENNETUT PAIKAT',
  'privacy.savedSpots.title': 'Tallennetut paikat',
  // The frame's own subtitle under the row's label (“4 spots · private by default”). The clause is
  // the one screen 03's privacy promise already makes (“… ovat oletuksena yksityisiä”), in the
  // case the count before it asks for — a numeral one takes the singular.
  'privacy.savedSpots.subtitle.one': '{count} paikka · oletuksena yksityinen',
  'privacy.savedSpots.subtitle.many': '{count} paikkaa · oletuksena yksityisiä',
  'privacy.savedSpots.empty': 'Ei vielä tallennettuja paikkoja.',
  'privacy.savedSpots.empty.body':
    'Tallenna alue sen tietonäkymästä, niin se odottaa täällä – oletuksena yksityisenä.',
  'privacy.savedSpots.browse': 'Selaa alueita',
  'privacy.savedSpots.readFailed': 'Tallennettuja paikkoja ei voitu lukea.',
  // The row names the language the app is in, so this catalogue says its own name.
  'privacy.language.title': 'Kieli',
  'privacy.language.value': 'Suomi',
  'privacy.theme.title': 'Ulkoasu',
  'privacy.theme.description': 'Vaalea, tumma tai laitteen mukaan.',
  'privacy.theme.system': 'Järjestelmä',
  'privacy.theme.light': 'Vaalea',
  'privacy.theme.dark': 'Tumma',
  'privacy.languageScreen.eyebrow': 'TILI / OFFLINE · KIELI',
  'privacy.languageScreen.intro':
    'Kieli, jota Picky puhuu. Se tallentuu tiliisi, joten seuraavakin puhelin, jolla kirjaudut, puhuu sitä.',
  'privacy.languageScreen.choices': 'Sovelluksen kieli',
  'privacy.languageScreen.english': 'English',
  'privacy.languageScreen.finnish': 'Suomi',
  'privacy.languageScreen.signedOut':
    'Kirjaudu sisään valitaksesi kielen. Siihen asti Picky seuraa puhelimen kieltä.',
  'privacy.languageScreen.saveFailed': 'Kieltä ei voitu tallentaa. Yritä uudelleen.',
  'privacy.languageScreen.readFailed': 'Tiliäsi ei voitu lukea, joten kieltä ei voi nyt vaihtaa.',
  'privacy.visibility.title': 'Paikkojen oletusnäkyvyys',
  'privacy.visibility.private': 'Yksityinen',
  'privacy.visibility.shared': 'Jaettu',
  'privacy.visibility.public': 'Julkinen',
  'privacy.visibility.note':
    'Tallentuu tiliisi jakamista varten. Mitään tietojasi ei vielä näytetä kenellekään.',
  'privacy.visibility.saveFailed': 'Näkyvyyttä ei voitu tallentaa. Yritä uudelleen.',
  'privacy.nickname.label': 'Nimi',
  'privacy.nickname.save': 'Tallenna nimi',
  'privacy.nickname.saved': 'Nimi tallennettu.',
  'privacy.nickname.invalid': 'Nimessä on 1–30 merkkiä.',
  'privacy.nickname.saveFailed': 'Nimeä ei voitu tallentaa. Yritä uudelleen.',
  'visits.reportPrompt.title': 'Miten meni: {zone}?',
  'visits.reportPrompt.body':
    'Käyntisi on päättynyt. Lyhyt raportti auttaa vyöhykkeiden pisteytyksessä.',
  'visits.reportPrompt.open': 'Lisää raportti',
  'visits.reportPrompt.dismiss': 'Ei nyt',
  'privacy.signOut': 'Kirjaudu ulos',
  // Poisto ei ole täällä peruutettavissa, joten se nimetään ennen kuin se tapahtuu.
  'privacy.signOut.confirm.title': 'Kirjaudu ulos tältä laitteelta?',
  'privacy.signOut.confirm.body':
    'Uloskirjautuminen poistaa tältä laitteelta tallennetut paikat, synkronointia odottavat käyntiraportit ja suostumustietosi. Niitä ei voi palauttaa täältä.',
  'privacy.signOut.confirm.action': 'Kirjaudu ulos ja poista tiedot',
  'privacy.signOut.confirm.cancel': 'Jatka kirjautuneena',
  'privacy.signOut.failed':
    'Uloskirjautuminen ei valmistunut. Osa tiedoista voi olla yhä täällä; yritä uudelleen.',

  // Frame 14's two app-drawn rows and the screens behind them (ADR-039). Each screen's title is
  // also the frame's row label, as the saved-plan list's is.
  'privacy.accountSecurity.eyebrow': 'TILI / OFFLINE · TILI JA TURVALLISUUS',
  'privacy.accountSecurity.title': 'Tili ja turvallisuus',
  'privacy.accountSecurity.intro': 'Mitä sovellus tietää tilistäsi ja mikä pitää sen tallessa.',
  'privacy.accountSecurity.none': 'Istuntoa ei ole käytössä. Kirjaudu sisään aloittaaksesi.',
  'privacy.accountSecurity.reach.title': 'Sähköposti ja salasana ovat avain',
  'privacy.accountSecurity.reach.body':
    'Sisäänkirjautuminen lähettää sähköpostin ja salasanan Pickyn tilipalveluun, joka tarkistaa ne. Sovellus ei tallenna omaa salasanaa.',
  'privacy.accountSecurity.session.title': 'Istunto',
  'privacy.accountSecurity.session.where.label': 'Missä se on',
  'privacy.accountSecurity.session.where.value': 'Laitteen suojatussa tallennustilassa.',
  'privacy.accountSecurity.session.where.hint':
    'iPhonessa avainnipussa, Androidissa avainsäilössä, luettavissa vain laitteen ollessa auki. Selaimessa se pysyy välilehden muistissa.',
  'privacy.accountSecurity.session.lifetime.label': 'Kuinka kauan se kestää',
  'privacy.accountSecurity.session.lifetime.value': 'Uusitaan, kun käytät sovellusta.',
  'privacy.accountSecurity.session.lifetime.hint':
    'Jokainen kirjautuminen on lyhytikäinen, ja tilipalvelu uusii sen, joten sinulta ei kysytä uudelleen.',
  'privacy.accountSecurity.session.ends.label': 'Mikä sen päättää',
  'privacy.accountSecurity.session.ends.value': 'Uloskirjautuminen tai palvelun päätös.',
  'privacy.accountSecurity.session.ends.hint':
    'Uloskirjautuminen ilmoittaa myös tilipalvelulle, joten istuntoa ei voi enää uusia.',
  'privacy.accountSecurity.absent.title': 'Ei vielä täällä',
  'privacy.accountSecurity.absent.service':
    'Nimeäsi ja sähköpostiosoitettasi ei voi vielä muuttaa sovelluksessa.',
  'privacy.accountSecurity.absent.email':
    'Sähköpostiosoitettasi ei voi vielä muuttaa sovelluksessa.',
  'privacy.accountSecurity.absent.devices': 'Laitelistaa ei ole, eikä toista istuntoa voi päättää.',
  // Deleting the account at the service (ADR-065, the API plan's phase 5).
  'privacy.accountSecurity.delete.title': 'Poista tili',
  'privacy.accountSecurity.delete.body':
    'Tämä poistaa tilin Pickyn tilipalvelusta ja anonymisoi sen käynnit ja raportit. Tätä ei voi perua. Vahvista syöttämällä salasanasi.',
  'privacy.accountSecurity.delete.password': 'Salasana',
  'privacy.accountSecurity.delete.action': 'Poista tili pysyvästi',
  'privacy.accountSecurity.delete.refused': 'Salasana ei täsmännyt. Mitään ei poistettu.',
  'privacy.accountSecurity.delete.unavailable': 'Tilipalvelu ei vastannut. Mitään ei poistettu.',
  'privacy.accountSecurity.delete.deviceNotCleared':
    'Tili poistettiin, mutta puhelin ei voinut tyhjentää tietojaan. Kirjaudu ulos ja yritä uudelleen.',
  'privacy.accountSecurity.signOut.note':
    'Uloskirjautuminen poistaa tältä puhelimelta käyntien seurannan suostumuksen, tallennetut paikat ja jonossa olevat raportit ja pudottaa sitten istunnon.',

  // The notice, in the app's own words (ADR-039). Terms and a privacy notice are not invented
  // here; the last card says what is still owed instead.
  'privacy.termsPrivacy.eyebrow': 'TILI / OFFLINE · KÄYTTÖEHDOT JA TIETOSUOJA',
  'privacy.termsPrivacy.title': 'Käyttöehdot ja tietosuoja',
  'privacy.termsPrivacy.intro':
    'Mitä tällä puhelimella on, miksi kukin tieto on olemassa ja miten se poistuu.',
  'privacy.termsPrivacy.held.title': 'Tällä puhelimella',
  'privacy.termsPrivacy.held.empty': 'Sinusta ei ole vielä mitään tällä puhelimella.',
  'privacy.termsPrivacy.held.readFailed':
    'Kaikkea puhelimen sisältöä ei voitu lukea, joten alla oleva luettelo on puutteellinen.',
  'privacy.termsPrivacy.record.account.label': 'Tilisi',
  'privacy.termsPrivacy.record.account.value':
    'Nimi, jolla loit tilin, sekä osoite tai numero, jonka syötit.',
  'privacy.termsPrivacy.record.account.hint':
    'Vain sovelluksen muistissa: sovelluksen sulkeminen hävittää sen, ja uloskirjautuminen pudottaa sen myös.',
  // The English label is “Visit tracking consent”; the Finnish kept the frames' heavier word after
  // the copy changed, which the claims guard found (ADR-047, docs/copy-claims-audit.md).
  'privacy.termsPrivacy.record.consent.label': 'Käyntien seurannan suostumus',
  'privacy.termsPrivacy.record.consent.value':
    'Se, suostuitko käyntien seurantaan, ja milloin päätit niin.',
  'privacy.termsPrivacy.record.consent.hint':
    'Muutetaan yksityisyysasetuksissa; pois kytkeminen kirjoittaa kieltäytymisen suostumuksen tilalle.',
  'privacy.termsPrivacy.record.plan.label': 'Tallennetut paikat',
  'privacy.termsPrivacy.record.plan.value': 'Tallentamasi alueet tunnisteinaan.',
  'privacy.termsPrivacy.record.plan.hint':
    'Poistetaan alueen oman näkymän kirjanmerkillä; uloskirjautuminen poistaa koko luettelon.',
  'privacy.termsPrivacy.record.queue.label': 'Synkronointia odottavat käynnit',
  'privacy.termsPrivacy.record.queue.value':
    'Raportit, joita tämä puhelin pitää sisällään, ja niihin kirjoittamasi tiedot.',
  'privacy.termsPrivacy.record.queue.hint':
    'Luetteloissa synkronointikeskuksessa; uloskirjautuminen poistaa ne.',
  'privacy.termsPrivacy.record.outbox.label': 'Lähettämistä odottavat käynnit',
  'privacy.termsPrivacy.record.outbox.value':
    'Kunkin päättyneen käynnin vyöhyke sekä alku ja loppu, kunnes vyöhykepalvelu on saanut ne.',
  'privacy.termsPrivacy.record.outbox.hint':
    'Lähetetään, kun sovellus on verkossa; uloskirjautuminen poistaa ne.',
  'privacy.termsPrivacy.rights.title': 'Oikeutesi ja missä ne ovat',
  'privacy.termsPrivacy.rights.see.label': 'Katsoa',
  'privacy.termsPrivacy.rights.see.value':
    'Jokainen yllä oleva tieto on luettavissa siellä, missä se on: paikat Tallennetut paikat -näkymässä, raportit synkronointikeskuksessa, suostumus ja tili täällä.',
  'privacy.termsPrivacy.rights.copy.label': 'Ottaa kopion',
  'privacy.termsPrivacy.rights.copy.value':
    'Kopio otetaan näkymässä Omat tietosi: yksi tiedosto, joka sisältää yllä olevat tiedot ja luovutetaan laitteen omaan jakovalikkoon.',
  'privacy.termsPrivacy.rights.correct.label': 'Korjata',
  'privacy.termsPrivacy.rights.correct.value':
    'Tallennettu paikka korjataan poistamalla se; tilin omia tietoja ei voi vielä muuttaa, koska niitä hallinnoivaa palvelua ei ole.',
  'privacy.termsPrivacy.rights.delete.label': 'Poistaa',
  'privacy.termsPrivacy.rights.delete.value':
    'Uloskirjautuminen poistaa kaikki yllä olevat tiedot tältä puhelimelta.',
  'privacy.termsPrivacy.leaves.title': 'Mikään ei lähde tältä puhelimelta',
  'privacy.termsPrivacy.leaves.body':
    'Tilipalvelua, aluelähdettä eikä sääpalvelua ole kytketty, joten sovellus ei lähetä mitään minnekään. Sen pitämiä raportteja ei ole koskaan siirretty palvelimelle.',
  'privacy.termsPrivacy.notice.title': 'Kirjallinen ilmoitus',
  'privacy.termsPrivacy.notice.body':
    'Tietosuojailmoitus ja käyttöehdot ovat vielä kirjoittamatta, ja tämä näkymä on se paikka, johon ne tulevat. Sen, mitä sovellus voi tänään kertoa, näet yltä: pitämänsä tiedot, miksi kukin on olemassa ja miten se poistetaan.',

  // The export path open question 23 names as owed, and the screen it is used from — drawn from the
  // app's own vocabulary because the design never drew it. What can leave the phone is the user's own
  // choice in the platform's sheet; nothing the app does sends anything.
  'privacy.export.eyebrow': 'TILI / OFFLINE · OMAT TIETOSI',
  'privacy.export.title': 'Omat tietosi',
  'privacy.export.intro':
    'Kopio siitä, mitä tämä puhelin säilyttää, muodossa jonka toinen työkalu voi lukea.',
  'privacy.export.contents.title': 'Mitä kopio sisältää',
  'privacy.export.contents.empty':
    'Sinusta ei ole vielä mitään tällä puhelimella, joten kopio olisi tyhjä.',
  'privacy.export.contents.consent.on': 'Käyntien seuranta päällä',
  'privacy.export.contents.consent.off': 'Käyntien seuranta pois päältä',
  'privacy.export.format.title': 'Tiedosto',
  'privacy.export.format.body':
    'Yksi JSON-asiakirja: muodon nimi, kopion tekohetki ja alla olevat tietueet kokonaan. Siinä ei ole mitään, mitä sovelluksella ei ole — ei salasanaa eikä avainta, koska sovelluksella ei ole niitä.',
  'privacy.export.share.label': 'Jaa kopio',
  'privacy.export.share.noteTitle': 'Minne kopio menee',
  'privacy.export.share.note':
    'Laitteen oma jakovalikko avautuu, ja sinä valitset, minne kopio menee. Sovellus ei lähetä mitään itse.',
  // The account service's own copy (ADR-065, the API plan's phase 5).
  'privacy.export.service.title': 'Tilipalvelun kopio',
  'privacy.export.service.body':
    'Pickyn tilipalvelu säilyttää profiilisi, suostumuksesi, käyntisi ja raporttisi. Tämä kopio tulee suoraan siltä.',
  'privacy.export.service.label': 'Jaa palvelun kopio',
  'privacy.export.service.sheetTitle': 'Pickyn tilipalvelun tiedot',
  'privacy.export.service.failed': 'Tilipalvelu ei voinut luovuttaa kopiotaan. Yritä uudelleen.',
  'privacy.export.share.shared': 'Kopio luovutettiin jakovalikkoon.',
  'privacy.export.share.dismissed': 'Jakovalikko suljettiin valitsematta kohdetta.',
  'privacy.export.share.failed': 'Kopiota ei voitu luovuttaa.',

  // Frames 15–18, the planned marketplace as a demo. The frame's own disclosure is kept in words
  // a reader cannot miss: nothing here charges, sends or receives anything.

  // Screen 15.
  'market.eyebrow.browse': 'MARKKINAPAIKKA · PAIKALLINEN SATO',
  'market.title.browse': 'Lähiseudun sato',
  'market.unavailable': 'Kauppapaikka ei ole juuri nyt käytettävissä.',
  'market.search.placeholder': 'Marjoja Jyväskylän läheltä',
  // The frame's “Browse 12 local listings” with the app's own number in it, so the sentence and
  // the count the search leaves cannot disagree; Finnish writes the same word for both numbers.
  'market.browse.count.one': 'Selaa {count} paikallista ilmoitusta',
  'market.browse.count.many': 'Selaa {count} paikallista ilmoitusta',
  'market.browse.none': 'Ei hakutuloksia.',
  'market.card.price': '{amount} € / kg',
  'market.card.available': '{available} kg saatavilla · {place}',
  'market.card.availableAway': '{available} kg saatavilla · {place}, {distance} päässä',
  'market.card.seller': '{name} · {rating} · {reviews} arvostelua',
  'market.card.open': 'Avaa {name}',

  // Screen 16.
  'market.eyebrow.listing': 'MARKKINAPAIKKA · ILMOITUS',
  'market.listing.headline': 'Metsästä pöytääsi.',
  'market.listing.price': '{amount} €/kg',
  'market.listing.stock': '{species} · {available} kg saatavilla',
  'market.listing.harvested': 'Poimittu {date}',
  'market.listing.pickup': 'Nouto · {place} {window}',
  // The frame's own delivery line (272x18, node `5:23866`) is one line, and the app draws it in a
  // 13 px slot beside its truck glyph: “Paikallinen toimitus sopimuksen mukaan chatissa” needs
  // three lines there. The wording keeps what the line is for — delivery is agreed, not booked.
  'market.seller.meta': 'Vahvistettu myyjä · {rating} / 5 · {reviews} arvostelua',
  'market.seller.metaUnverified': '{rating} / 5 · {reviews} arvostelua',
  'market.listing.contact': 'Ota yhteyttä',
  'market.listing.contactA11y': 'Ota yhteyttä: {name}',
  'market.listing.order': 'Tilaa marjoja',
  'market.listing.escrow': 'Maksa myyjälle, kun noudat marjat. Picky ei käsittele maksuja.',

  // Screen 17. The sample exchange, in Finnish.
  'market.eyebrow.chat': 'MARKKINAPAIKKA · KESKUSTELU MYYJÄN KANSSA',
  'market.chat.listing': '{name} · {price}',
  'market.chat.listingMeta': '{available} kg saatavilla · {place}',
  'market.chat.read': 'Luettu',
  'market.chat.author.picker': 'Sinä',
  'market.chat.author.seller': 'Myyjä',
  'market.chat.messageA11y': '{author}: {text}',
  'market.chat.composer': 'Kirjoita viesti…',

  // Screen 18.
  'market.eyebrow.order': 'MARKKINAPAIKKA · TILAUS',
  'market.order.title': 'Marjasi on varattu',
  'market.order.confirmed.body': 'Myyjä on saanut tilauksesi. Maksa noudon yhteydessä.',
  'market.order.by': '{seller} · Poimittu {date}',
  'market.order.line': '{kilograms} kg × {unit}',
  'market.order.delivery': 'Nouto · ei toimitusmaksua',
  'market.order.total': 'Yhteensä',
  'market.price.symbol': '{amount} €',
  'market.order.pickup.title': 'Nouto: {name}',
  'market.order.pickup.meta': '{time} · {place}, {town}',
  'market.order.status.confirmed': 'Myyjä on vahvistanut',
  // The frame's hold message is two lines in its 282 px box (node `5:23987`) and the Finnish of the
  // first wording needed three. Same claim, the seller named in fewer words.
  'market.order.message': 'Viesti myyjälle {name}',
  'discover.season.figures.loading': 'Luetaan kauttasi…',
  'discover.season.figures.failed': 'Kautesi lukuja ei voitu lukea.',
  'discover.season.chart.empty': 'Ei vielä punnittua satoa.',
  'discover.season.history.empty': 'Ei vielä raportteja. Päätä käynti lisätäksesi sellaisen.',
  'discover.zoneReports.week.one': '1 raportti viimeisen 7 päivän aikana',
  'discover.zoneReports.week.many': '{count} raporttia viimeisen 7 päivän aikana',
  'discover.route.directions': 'Reittiohjeet karttasovelluksessa',
  'discover.route.noPosition': 'Salli sijainti nähdäksesi, kuinka kaukana alue on.',
  'discover.route.compass.n': 'Pohjoiseen',
  'discover.route.compass.ne': 'Koilliseen',
  'discover.route.compass.e': 'Itään',
  'discover.route.compass.se': 'Kaakkoon',
  'discover.route.compass.s': 'Etelään',
  'discover.route.compass.sw': 'Lounaaseen',
  'discover.route.compass.w': 'Länteen',
  'discover.route.compass.nw': 'Luoteeseen',
  'discover.details.reports.open': 'Katso alueen raportit',
  'discover.details.navigate.plain': 'Reitti',
  'discover.alert.headline.zone': '{species} · {zone}',
  'discover.alert.open': 'Avaa {zone}',
  'discover.alert.empty': 'Ei kypsien marjojen hälytyksiä juuri nyt.',
  'discover.alert.notification.title': 'Marjahälytys: {species}',
  'discover.alert.readFailed': 'Hälytyksiä ei voitu lukea.',
  'offline.sending': 'Lähetetään…',
  'market.browse.empty': 'Marjoja ei ole juuri nyt myynnissä.',
  'market.readFailed': 'Markkinapaikkaa ei voitu lukea.',
  'market.card.sellerNew': '{name} · Uusi myyjä',
  'market.seller.new': 'Uusi myyjä · ei vielä arvioita',
  'market.seller.newVerified': 'Vahvistettu myyjä · ei vielä arvioita',
  'market.listing.unknown': 'Ilmoitusta ei löytynyt.',
  'market.listing.soldOut': 'Loppuunmyyty',
  'market.chat.empty': 'Ei vielä viestejä. Kysy myyjältä marjoista tai noudosta.',
  'market.chat.send': 'Lähetä viesti',
  'market.chat.sendFailed': 'Viestiä ei voitu lähettää.',
  'market.order.form.title': 'Tilaa marjoja',
  'market.order.form.kilograms': 'Montako kiloa?',
  'market.order.form.kilogramsInvalid': 'Anna 0,1–{available} kg.',
  'market.order.form.pickup': 'Noutoaika ({window})',
  'market.order.form.pickupInvalid': 'Anna aika muodossa 18:30.',
  'market.order.form.place': 'Varaa marjat',
  'market.order.form.placing': 'Varataan…',
  'market.order.form.failed': 'Tilausta ei voitu tehdä. Varasto on voinut muuttua.',
  'market.order.status.pending': 'Varattu · odottaa myyjää',
  'market.order.status.completed': 'Noudettu',
  'market.order.status.cancelled': 'Peruttu',
  'discover.zoneReports.heading': 'Alueen raportit',
  'privacy.marketplace.title': 'Marjatori',
  'privacy.marketplace.subtitle': 'Osta ja myy ylimääräisiä marjoja läheltä',
};
