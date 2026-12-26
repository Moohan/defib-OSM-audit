# Data use, privacy and service behaviour

Read this before running the Defib Register ↔ OSM Survey app. The application is designed for an individual to run locally with their own authorised copy of a register workbook. It is not a hosted service or a public-facing defibrillator map.

## The Circuit workbook

The terms supplied with the 1 December 2026 workbook state that the data must not be used commercially or in the creation of an app or map for the public. They also require a link to The Circuit Defib Finder and an emergency statement on any public-facing webpage.

This project is a local, personal field-survey tool. Use only a workbook you are authorised to access and follow the terms supplied with that copy. Do not publish or redistribute the workbook, register-level records, derived register-level maps or survey exports. The software being publicly readable does not grant permission to publish register data or its derivatives. Ask the data provider for clarification where permitted use is uncertain.

The app includes a link to [The Circuit Defib Finder](https://www.defibfinder.uk/) and the required emergency notice:

> Is this an emergency? This website is used to locate defibrillators, but it is not intended for use in an emergency. If you require urgent medical assistance, call 999 now.

> If you witness a cardiac arrest, call 999.

## Where data goes

| Data | Processing and destination |
|---|---|
| Selected workbook | Parsed in the browser using SheetJS. The workbook and its rows are not uploaded to the local server, GitHub, Nominatim, Overpass or Spatial Hub. |
| Register coordinates and attributes | Retained in browser memory for the active session and compared locally. |
| Local-authority name | Sent to the local server to look up the corresponding OSM boundary with Nominatim. |
| OSM query | The local server sends an area ID and a fixed query for defibrillator tags to Overpass. It does not send register records or coordinates. |
| Spatial Hub query | The local server sends the selected authority name and a fixed query for defibrillator features. It does not send workbook data. |
| Spatial Hub AuthKey | Read by the local server from `spatialhub_authkey.txt`. It is not returned to the browser or written to application logs. |
| Survey status and notes | Stored in that browser's local storage. They are not synchronised. Export the survey CSV to keep a copy. |
| Map tiles | Requested by the browser for the map area currently displayed, with OpenStreetMap attribution. |

The local server caches OSM boundary lookups in memory for 30 days and Overpass responses for six hours. These caches contain no Circuit workbook data and are cleared when the server stops. Spatial Hub responses are not cached by the server.

The server exposes only `index.html`, `app.js`, `matching.js`, `survey-export.js`, `styles.css` and the app's API routes. It does not provide directory listings or serve workbooks, exports, Python files or arbitrary files from the project directory.

## Configure Spatial Hub Scotland

1. Register for a personal account at [Spatial Hub Scotland](https://data.spatialhub.scot/user/register) and sign in. Spatial Hub generates a personal AuthKey for the account.
2. In the application directory, create the local key file. This command prompts without echoing the key:

   ```sh
   read -rsp "Spatial Hub AuthKey: " key
   printf '%s' "$key" > spatialhub_authkey.txt
   unset key
   chmod 600 spatialhub_authkey.txt
   ```

3. Restart `server.py` and reload the app. The status message should confirm that a local key is configured.

The key file is excluded by `.gitignore` and is not served by the local web server. Keep it private and do not use a key copied from a public preview map. Spatial Hub warns that exposing a personal key in a public-facing app can disclose account access. Keep this app on localhost or a trusted private network; do not port-forward it.

If the WFS request returns 403, check the key and account access. Contact `spatialhub@improvementservice.org.uk` if necessary.

## Source coverage and matching limitations

- The Circuit workbook is the user's supplied register extract. Its scope and terms are determined by the data provider.
- OSM is community-maintained and may be incomplete or out of date. The app queries `emergency=defibrillator`; older `emergency=aed` and `medical=aed` tags are optional and excluded by default.
- Spatial Hub Scotland's [Safety Features – Scotland](https://data.spatialhub.scot/dataset/safety_features-is) is an annual compilation of local-authority submissions. Coverage varies by authority; an empty result does not mean an area has no defibrillators. The source dataset and its metadata should be checked for current update dates, licence and attribution before any redistribution.
- A proximity match does not prove that two points describe the same device. Names, access information, locations and availability must be checked.
- An unmatched record is not proof that a defibrillator is absent from OSM. It is a lead for field verification.
- Ways and relations in OSM are represented by their centre coordinate, which can affect measured distance.

The default matching radius is 30 metres and can be adjusted between 5 and 250 metres. Candidate pairs are considered from shortest to longest distance; each register record and OSM object is assigned at most once. Where either side has multiple candidates within the radius, the possible match is flagged as ambiguous. This is a review aid, not an authoritative reconciliation.

## Network and service policies

- Nominatim is used for a one-off local-authority boundary lookup. The local server uses an identifying User-Agent, caches lookups for 30 days and spaces uncached requests by at least 1.1 seconds.
- Overpass is used for one local-authority query of OSM defibrillator objects. The app uses the configured Overpass service, caches identical queries for six hours and spaces uncached requests by at least 10 seconds.
- Spatial Hub is queried only after the user selects an authority and enables the source.
- Standard OpenStreetMap raster tiles are used for the visible map. The app does not bulk-download tiles or provide offline tile storage.

These are shared, best-effort services. Do not repeatedly retry failed requests, automate repeated area queries or use the app as a high-volume service. Review the current policies before distributing changes:

- [OpenStreetMap Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/)
- [Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/)
- [Overpass API guidance](https://wiki.openstreetmap.org/wiki/Overpass_API)
- [Private.coffee Overpass service](https://overpass.private.coffee/)

A local proxy is used because browser JavaScript cannot set the HTTP User-Agent header required by Nominatim and Overpass.

## Running on a trusted private network

By default, the server binds to `127.0.0.1` and is available only on the same computer:

```sh
python3 server.py
```

To access it from another device on the same trusted home network:

```sh
python3 server.py --host 0.0.0.0 --port 8000
```

Restrict port 8000 to the trusted LAN using the host firewall. Do not configure router port forwarding or expose the server to the internet. Each person should run their own private instance and use their own authorised workbook.

## Files that must stay local

Never commit or upload:
- Circuit workbooks or register extracts.
- Survey CSV exports or other derived register-level records.
- `spatialhub_authkey.txt` or any personal AuthKey.

The repository's `.gitignore` excludes common spreadsheet and export formats and the key file, but always inspect `git status` and the staged changes before committing.

## Licences and attribution

The MIT licence applies only to project code and documentation authored in this repository. It does not grant rights to The Circuit data, OSM data, Spatial Hub data, map tiles or third-party libraries.

OSM data is available under the [Open Database Licence](https://www.openstreetmap.org/copyright). Spatial Hub's published dataset metadata identifies its own open-data terms; check the current metadata for the dataset being used before redistributing data. The app displays the Spatial Hub attribution:

> Contains OS data © Crown copyright and database right 2026 and Scottish local authority data from the Spatial Hub.

Third-party libraries loaded by the browser include SheetJS, Leaflet and Leaflet.markercluster. Their own licences and terms apply.
