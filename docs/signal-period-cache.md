# Hintajaksoon sidottu signaalivälimuisti: Pages-katselmointi

Tämä on katselmointiehdotus. Ei käyttöönottoa, Cloudflare-asetusten
muutoksia, uusia kuukausikuluja eikä väitettä kiintiösäästöstä.

## Toteutus ja sopimus Coren kanssa

- Vain täsmälliset polut `/signal/spot`, `/signal/cheapest-hours` ja
  `/signal` siirtyvät Workerissa kiinteästä 300 sekunnista Coren
  opt-in-ohjaukseen. Muut nykyiset reitit eivät muutu. Niistä vain
  `GET /signal/spot` voi ilmoittaa myönteisen Cloudflare-reunavälimuistin
  TTL:n; kaksi muuta ilmoittavat ulommalle tasolle aina `no-store`.
- Core lähettää `Cloudflare-CDN-Cache-Control: max-age=N` ja
  `X-Elecz-Cache-Expires-At` (alkuperäinen Unix-aika sekunteina) vain
  kelvolliselle 200-vastaukselle. Core vastaa hinnan todellisesta
  markkinajaksosta, muista tuoreusrajoista ja stale/fallback-tunnistuksesta.
  Worker ei päättele niitä vastauksen sisällöstä. Jos jompaakumpaa
  kelvollista otsaketta ei ole, vastaus kulkee läpi ilman cache-talletusta.
- Worker tarkistaa aikarajan uudelleen jokaisella osumalla. Se säilyttää
  alkuperäisen päättymishetken, laskee jäljellä olevan TTL:n alaspäin
  pyöristettynä eikä kirjoita osumaa takaisin. Alle viiden sekunnin
  käyttöaika ei kelpaa kumpaankaan uuteen välimuistiin. Ulomman tason
  `must-revalidate` ei salli vanhan vastauksen tarjoamista uudelleen.
  Absoluuttinen otsake on diagnostiikkaa, ei Cloudflaren oma TTL-sääntö.
- Vain 200 GET voi täyttää kolmen reitin uuden Worker-välimuistin.
  Origin-otsakkeen sisältävät CORS-pyynnöt sekä evästeelliset,
  tunnistautuneet, ehdolliset ja Range-pyynnöt ohittavat sen. Mahdollista Set-Cookie-vastausta tai muuta kuin Accept-Encoding
  -varianttia ei talleteta. Avaimessa on alkuperäinen host, polku ja koko
  kyselymerkkijono järjestyksineen ja toistoineen. Uusi
  `/__elecz-cache/signal-period-v1`-avainavaruus ei lue aiempia 300
  sekunnin vastauksia. `/go/` ja `/mcp` eivät käytä sitä. Välimuistivirhe ei
  estä Render-vastausta. Selaimelle lähtevä Coren Cache-Control säilyy
  sekä missillä että osumalla; CF:n nykyisen 60 s säännön muuttaminen ei
  kuulu tehtävään. Uuden välimuistin tuoreustakuu ei koske selaimen jo
  aiemmin tallentamaa kopiota.

## Mitä Cloudflare takaa ja mitä ei

[Workers Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/)
tekee osuman vasta Workerissa, joten `caches.default` ei ohita Workeria.
[Cloudflaren välimuistikerrokset](https://developers.cloudflare.com/cache/concepts/cache-responses/)
kuvaavat tavallisen vyöhykkeen CDN-välimuistin Workerin takana.
[Erillinen Workers Caching](https://developers.cloudflare.com/workers/cache/)
voi ohittaa koodin suorituksen välimuistiosumalla, mutta sen soveltuvuutta
nykyiseen Pages-projektiin ei ole varmistettu eikä sitä oteta käyttöön.
[Cloudflaren hinnoittelu](https://developers.cloudflare.com/workers/platform/pricing/)
laskee myös Workers Caching -osumat pyyntökiintiöön. Vähemmän
Render-kutsuja, vähemmän koodin suorittamista ja vähemmän kiintiöön kirjattuja
pyyntöjä ovat kolme eri asiaa. Jos kiintiöön kirjattu osuus ei laske,
muutos ei ratkaise kiintiökysymystä. Älä avaa ulompaa välimuistia pelkän
kiintiöoletuksen perusteella.

## Mahdollinen käyttöönotto, vaatii erillisen luvan

1. Claude tarkistaa molemmat täsmälliset PR-commitit ja ajaa testit.
   Sakke hyväksyy käyttöönoton erikseen. Core ensin, Pages toisena.
   Älä muuta Cloudflare-sääntöjä tässä vaiheessa.
2. Vertaile Coren suoraa vastausta ja Pages-reittiä esimerkkialueilla,
   joiden hintajaksot ovat 5, 15, 30 ja 60 minuuttia. Tarkista vastausten
   sisältö ja otsakkeet sekä eri alue- ja parametrikyselyt ennen rajaa, aivan
   rajalla ja sen jälkeen. Tarkista myös stale, fallback, virheet ja
   puuttuva opt-in. Cloudflare voi
   [poistaa CDN-ohjausotsakkeen](https://developers.cloudflare.com/cache/troubleshooting/investigating-uncached-responses/)
   asiakasvastauksesta: varmista se suoraan Coresta tai valtuutetulla
   Cloudflare-diagnostiikalla, ei pelkästään selaimen otsakkeista.
3. Nykyisissä Cache Rules -säännöissä on erikseen GET-kolmikko
   (`/signal/spot`, `/signal/cheapest-hours`, `/signal`) asetuksella
   `edge_ttl.mode=bypass_by_default` sekä myöhempi 11.11.2026
   ohitussääntö apex-hostissa (`elecz.com`) poluille, jotka alkavat
   `/signal/`. Jälkimmäinen ei kata paljasta `/signal`-polkua.
   Saman apex-prefiksin 60 s selaimen otsakemuunnos jätetään ennalleen.
4. Vasta erikseen hyväksytyssä kokeessa poikkeus vain apex-hostin
   täsmälliselle `GET /signal/spot`-polulle. Varmista koko
   kyselymerkkijono oikeassa CF-avaimessa sekä Origin-, credential-,
   conditional- ja Range-ohitukset. Käytä Coren ohjaamaa sekuntitason
   TTL:ää ilman kiinteää, statuskohtaista tai minimiaikaa. Ei vanhan
   vastauksen tarjoamista, TTL:n uudelleenkäynnistystä tai fallback/
   virhevastauksen välimuistia. Jos nykyinen Free-kerros ei kunnioita
   näitä ehtoja, jätä ohitus ennalleen. Älä muuta paljasta
   `/signal`-reittiä, muita hosteja tai metodeja.

## Mittaus ja palautus

- Kirjaa kolme täyttä UTC-vuorokautta ennen kokeilua ja kolme sen
  jälkeen, samoilta UTC-tunneilta; huomioi eri viikonpäivät ja
  liikenteen koostumus. Käytä mahdollisuuksien mukaan polkukohtaisten
  Pages Functions -kutsujen nimittäjänä kaikkea vastaavaa asiakaspuolen
  GET /signal/spot -liikennettä. Raportoi erikseen
  [Pages-projektin funktiokutsut](https://developers.cloudflare.com/pages/functions/metrics/)
  suhteessa saman projektin asiakasliikenteeseen sekä tilitason
  kiintiöön kirjatut pyynnöt ja käyttöaste. Älä sekoita subrequesteja
  asiakaspyyntöihin; jos polkukohtaista lukua ei ole, merkitse
  mittausrajoite ääneen.
- Tarkista saman Cloudflare-PoP:n toistopyynnöillä sama URL, toinen
  query ja hintajakson ylitys. Tallenna `CF-Cache-Status`, `Age`,
  absoluuttinen päättymisaika, datan timestamp ja stale/fallback.
  Vertaa `/signal`- ja `/signal/cheapest-hours`-kontrolleihin sekä Coreen
  suoraan. Yksittäinen HIT ei todista Pages-kutsujen tai kiintiöpyyntöjen
  laskua. Tarkista erikseen myös mahdolliset Render-osumat.
- Jos takaraja ylittyy, stale/fallback/virhe osuu välimuistiin, avaimet
  sekoittuvat tai suojaamaton reitti osuu cacheen, palauta ensin
  11.11. ohitussääntö täydessä laajuudessa. Eristä tai tyhjennä vain
  vaikutetut spot-avaimet, jos tämä on erikseen hyväksytty. Palauta
  sen jälkeen Pages-versio/avainavaruus, Core vasta tarvittaessa.
  Pagesin palautus vanhaan versioon palauttaa sen aiemman sisäisen
  300 sekunnin käytöksen; todenna se ja nykyinen selaimen 60 s
  käyttäytyminen erikseen. Älä aloita kokeilua uudelleen ennen uutta lupaa.
- Offline: `node --test tests/signal-period-cache.test.cjs`. Node-testit
  ajavat oikean Worker-entrypointin synteettisellä Renderillä, kellolla
  ja Cache API -kaksoiskappaleella. Ne eivät todista Cloudflaren
  vyöhykkeen tai kiintiölaskurin toimintaa. Oikeaa Cloudflare-esikatselua
  tai tuotantoajoa ei ole tehty.
