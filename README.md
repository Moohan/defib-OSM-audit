# Defib Register ↔ OSM Survey

A locally run survey tool for comparing an authorised defibrillator register workbook with [OpenStreetMap](https://www.openstreetmap.org/) and the Spatial Hub Scotland Safety Features layer. It helps identify records and locations to check in person.

**This is a personal field-survey tool, not a public defibrillator finder.** The repository contains software only; it does not contain a register extract or survey records.

## Quick start

Requirements: Python 3.10 or later, a modern browser and an internet connection.

```sh
git clone 'https://github.com/Moohan/defib-OSM-audit..git'
cd 'defib-OSM-audit.'
python3 server.py
```

Open http://127.0.0.1:8000. Select your own authorised workbook, choose a local authority and load the available comparison sources.

To use Spatial Hub Scotland, configure your own personal AuthKey as described in [Data use and privacy](DATA-USE.md). The app works without Spatial Hub access.

## Survey workflow

1. Load the workbook in the browser and select a local authority.
2. Compare its records with OSM. Spatial Hub results appear as a separate reference layer.
3. Review possible matches, ambiguous pairs and unmatched records. A proximity match is a lead for review, not proof that two records describe the same device.
4. Record field-survey status and notes, then export the survey CSV.

Survey notes are stored in that browser's local storage. Export the CSV regularly to keep a separate copy.

## Data use and privacy

Use only a workbook you are authorised to access, and follow the terms supplied with that copy. The terms supplied with the December 2026 Circuit extract restrict commercial use and public-facing register-derived apps, maps and data. Do not publish or redistribute register records, derived register-level maps or survey exports.

The workbook is parsed locally in your browser; it is not uploaded to this server. The Spatial Hub key stays on the local server. Keep the app on localhost (or a trusted private network), do not port-forward it, and never commit your workbook, exports or key. Read [DATA-USE.md](DATA-USE.md) before using the app or sharing results.

This tool is not intended for emergency use. For current public defibrillator information, use [The Circuit Defib Finder](https://www.defibfinder.uk/). If you witness a cardiac arrest, call 999.

## Development

The project uses Python's standard library and Node.js built-in test runner; no third-party development packages are required.

```sh
python -m unittest discover -s tests -v
node --check matching.js
node --check app.js
node --test tests/*.test.js
```

The Python checks use a local test server and do not contact external services. See [DATA-USE.md](DATA-USE.md) for service behaviour, data flows and operational limitations.

## Licence

The project code and documentation are available under the MIT Licence. This licence does not apply to The Circuit data, OpenStreetMap data, Spatial Hub data, map tiles or third-party libraries and services.
