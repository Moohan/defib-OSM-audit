# Defib Register ↔ OSM Survey

A local tool for comparing an authorised defibrillator-register workbook with OpenStreetMap (OSM) and Spatial Hub Scotland, then preparing an in-person survey.

The source code is public, but the tool is designed for **private local use**. It is not a public defibrillator finder or an emergency service.

> **Is this an emergency? Call 999.** For public defibrillator information, use [The Circuit Defib Finder](https://www.defibfinder.uk/).

## Run locally

Requirements: Python 3.10 or later and an internet connection for map tiles and the selected data services. The server uses only the Python standard library; no Python packages need to be installed.

```sh
git clone https://github.com/Moohan/defib-OSM-audit..git
cd defib-OSM-audit.
python3 server.py
```

Open http://localhost:8000, choose your own authorised workbook, select a local authority and load the comparison. Work through the possible matches and unmatched records, record survey outcomes and notes, then export the survey CSV.

The server binds to `127.0.0.1` by default. Keep it on your computer or a trusted private network; **do not port-forward it or expose it to the internet**.

## Optional: Spatial Hub Scotland

Spatial Hub provides an additional, independent defibrillator layer for some Scottish local authorities. Coverage varies; an empty result does not mean there are no defibrillators.

1. Create your own [Spatial Hub Scotland account](https://data.spatialhub.scot/user/register) and obtain your personal AuthKey.
2. In the project directory, create the local key file:

   ```sh
   read -rsp "Spatial Hub AuthKey: " key
   printf '%s' "$key" > spatialhub_authkey.txt
   unset key
   chmod 600 spatialhub_authkey.txt
   ```

3. Restart the server and reload the page. The app reports whether the key is configured.

The key file is ignored by Git and is not served to the browser. Never commit or share your AuthKey.

## How the comparison works

- The selected workbook is read in the browser. Register rows, names, addresses and coordinates are not uploaded to the local server or sent to Nominatim, Overpass or Spatial Hub.
- Nominatim receives the selected local-authority name to find its OSM boundary. Overpass receives the boundary area ID and a query for OSM defibrillator objects in that area.
- Spatial Hub requests are made by the local server using your key. The workbook is not sent to Spatial Hub.
- Candidate matches use straight-line distance, with each register record and OSM object used at most once. Multiple candidates are flagged as ambiguous.
- Spatial Hub results remain a separate layer; they are not automatically matched to the register or OSM.
- A proximity match is not proof that two records describe the same device. Unmatched records are survey leads, not confirmed omissions.
- Survey statuses and notes are saved in this browser's local storage. They are not synchronised or backed up; export the survey CSV to keep a copy.

## Data and use limitations

This repository contains software only. Do not add workbook extracts, register records, survey exports, API keys or other private data to Git.

The Circuit workbook is subject to the terms supplied with your own authorised copy. Those terms may restrict commercial use, public maps and redistribution of register-derived information. This project's MIT licence does not change the workbook's terms or grant permission to publish its data. Check your copy's terms before use or sharing.

OSM data is community-maintained and may be incomplete or out of date. Spatial Hub is an annual compilation of local-authority submissions with variable coverage. Confirm locations, access arrangements and availability during fieldwork. Follow the [OSM service policies](https://operations.osmfoundation.org/policies/) and use shared services responsibly.

The code does not create OSM changesets or automatically update OSM. Survey findings must be reviewed before any mapping edits are made.

## Development

The repository has no third-party Python dependencies. Run the local checks with:

```sh
python -m unittest discover -s tests -v
python -m py_compile server.py
node --check app.js
node --test tests/*.test.js
```

GitHub Actions runs these checks on pushes and pull requests. Dependabot checks the GitHub Actions dependencies weekly.

## Licence

The software and documentation in this repository are available under the MIT Licence. See [LICENSE](LICENSE). This licence does not apply to The Circuit workbook, OSM data, Spatial Hub data or third-party libraries and services; their own terms apply.
