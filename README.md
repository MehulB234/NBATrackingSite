# Courtside IQ

NBA betting analytics dashboard foundation for the 2026–27 season. The app starts with no wager records and never seeds demo or historical betting data.

## Getting started

```sh
npm install
npm run dev
```

## Scripts

- `npm run dev` — start the Vite development server.
- `npm run build` — type-check and create a production build.
- `npm test` — run the Vitest suite.
- `npm run lint` — run Oxlint.

## Structure

- `src/components` — shared dashboard shell and presentation components.
- `src/pages` — overview, bet history, market/player analytics, calendar, add bets, and settings.
- `src/types` — shared bet model.
- `src/utils/analytics.ts` — centralized calculations based on entered, settled bets.
- `src/data/betRepository.ts` — repository contract for a future persistent data adapter.

New entries are currently held in memory for the active browser session. They are cleared when the page reloads; Supabase and durable storage are not connected yet. Analytics remain empty until actual bets are entered.
