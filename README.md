# Field Data (DRAFT)

DRAFT. This is a field data entry app for stray voltage and pool contact measurements. It is used to log site and visit details, open-circuit and shunt box readings at each contact point, photos and skipped readings. It exports a visit package that the field workbook imports.

## Working offline

The app runs in the phone's browser and keeps all visit data on the phone. After the first load, it works with no signal, because the phone stores the app files for offline use. Nothing is uploaded to a server. To move data off the phone, export the visit package from the app.

The visit workflow records pool shell, bonding, deck, and water; 20 kΩ and 300 Ω shunt sag; dual-probe remote earth (about 25 ft / 7.62 m apart, within 2%, then tied together); NEV-50 Lite rotary-switch or banana-plug shunt box; two-line Wenner resistivity; mid-span deck touch points; and utility isolator plus CATV/coax/metallic-pipe bypass checks. Distances and depths show US customary units first, with metric in parentheses.

A practice visit fills every tab with anonymized EXAMPLE / MODELED DATA. The Home screen and top bar open the offline Field Guide (PDF). Open in Pool Heat Map carries the active visit into `docs/pool-heatmap.html`. Saving or editing a visit also updates the heat map handoff, so the map reloads the latest filled-in values even when opened with no query string. The heat map header **← Back to Site Visit** link returns to `../index.html?visit=` for that visit.

The Site screen and the Pool Heat Map both have State and Zone pull-downs from the DRAFT soil library (`soil-library.js`, 50 states / 66 zones). Selecting a zone shows each layer’s soil type, depth in ft (m), and resistivity in Ω·ft (Ω·m) low/typ/high, plus the dry/normal/wet season bracket, confidence badge, and source citation. GA-PIEDMONT keeps the 3-layer model as the default and can switch to optional 4- and 5-layer variants. Field Wenner readings override library values and are labeled measured. The library is a screening template; field Wenner surveys govern final design.

## Installing on an Android phone (Chrome)

1. Open https://jacobcolston28-cloud.github.io/field-data-app/ in Chrome while online.
2. Tap the three-dot menu in the top right corner.
3. Tap **Add to Home screen**, then **Install** (or **Add**).
4. Open the app from the new home screen icon. Wait for it to load once with signal, then check that it opens again with the phone in airplane mode.

Use a practice visit (EXAMPLE data) to try the screens before a real visit. A new practice visit is filled with labeled EXAMPLE pool and stray-voltage readings so you can walk every screen. Delete any visit from the visits list or from the Site screen; the app asks you to confirm first, then removes that visit's readings, notes, and photos from the phone.
