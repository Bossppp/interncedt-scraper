# CEDT Intern Viewer (part 2)

Shows the openings scraped from cedtintern.cp.eng.chula.ac.th as cards, with filters and a
"ที่ฝึกงานใกล้ฉัน" (near me) mode.

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

## Data flow

1. Part 1 (`../cedt_intern_scraper.ipynb`) writes `../cedt_openings_raw.json`.
2. The page reads that file **on every request**, and the open tab polls `/api/openings`
   every 30 s (and on window focus). A new scrape shows up without restarting or reloading.
3. Office coordinates live in `data/geocache.json`. When a scrape brings a new address, the
   server geocodes it in the background. You can also run it yourself:

   ```bash
   pnpm geocode
   ```

Geocoding order: the Google Maps link the company pasted → Google Geocoding API (only if
`GOOGLE_MAPS_API_KEY` is set) → OpenStreetMap Nominatim (free) → district/postcode centre.
Distances from district-level pins show with a `~`. To fix a wrong pin, edit its entry in
`data/geocache.json` (set `lat`, `lng`, `"source": "manual"`). Existing entries are never
overwritten.

## Near me

The browser's Geolocation API gets your position. It works on `localhost` or HTTPS, and you
don't need a Google key for it. Cards then sort by straight-line distance, and you can filter by
radius. **นำทาง** opens Google Maps directions (public transit) from where you are.
**เริ่มจากจุฬาฯ** uses the Faculty of Engineering as the starting point instead.

## Optional `.env.local`

```bash
OPENINGS_JSON_PATH=/path/to/cedt_openings_raw.json   # default: ../cedt_openings_raw.json
GOOGLE_MAPS_API_KEY=...                              # more accurate geocoding of Thai addresses
ATHENA_SESSION=...                                   # athena_session cookie, to show company logos
```

Company logos need the login cookie. Without `ATHENA_SESSION` the cards show initials instead.
Logos are cached in `data/logos/` (git-ignored).
