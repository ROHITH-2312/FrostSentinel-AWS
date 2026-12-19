# FrostSentinel AI frontend

The React and Vite source for the winter shift demo is in this folder. In the downloadable ZIP, open the standalone FrostSentinel.html in the parent folder for a quick preview.

## Local development

Use Node.js 22.12+ or a current Node.js 24 LTS release. In File Explorer, open the frontend folder containing package.json. Type cmd into the address bar and press Enter.

```cmd
npm ci
npm run dev
```

Open the local address printed by Vite. Leave the terminal running while editing. Stop it with Ctrl+C.

## Checks and builds

- `npm test` runs the sample data and scheduling tests.
- `npm run build` creates a static web build in dist. Serve that directory over HTTP.
- `npm run preview` previews the last web build.
- `npm run offline` builds the web app and refreshes ../FrostSentinel.html. The bundled page embeds scripts, styles, icons, fonts, imagery and third-party notices. It has no external runtime dependencies.

## Project structure

- `src/App.jsx` owns navigation and shared shift state.
- `src/shift.js` contains the four sample two-hour windows, guard fixtures, scenario thresholds, comparison, fallback cover, and simulated conflicts.
- `src/components` contains the forecast and chart, exposure list, comparison, conflict test, bilingual sample briefing, absence dialog and scenery.
- `src/index.css` contains the responsive layouts, typography, motion and reduced-motion rules.
- `src/assets` contains the original winter illustration assets. `public/third-party.txt` contains third-party license notices.

The frontend uses sample data in memory, and refresh resets the state. Both the lock simulation and the email preview are local demonstrations. There is no cloud connection. The date is the device-local date on which the shift starts. Between midnight and 06:00 the app shows the previous evening’s date.

## Demo calculations

A cold wave subtracts 6°C from each baseline temperature. Manual severity changes affect window counts and the comparison without changing the thermometer readings. The Exposure list starts with sample totals and adds two hours to the available replacement with the lowest total, breaking ties by the demo risk score. The comparison uses the sample peak hours and estimates severe slots by splitting them across up to two available guards. These rules are for demonstration only.
