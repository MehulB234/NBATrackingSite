# Courtside IQ

NBA betting analytics dashboard for the 2026–27 season, initialized from the committed historical wager dataset.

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
- `src/pages` — overview, bet history, market/player/timing/collaboration analytics, calendar, add bets, and settings.
- `src/types` — wager model and supported statistical market, classification, direction, and result types.
- `src/utils/analytics.ts` — centralized season, daily, monthly, market, direction, player, timing, collaborator, classification, cumulative-profit, drawdown, and streak calculations.
- `src/data/betRepository.ts` — repository contract for a future persistent data adapter.
- `src/data/historicalBets.ts` — 146 actual historical wagers, retaining source IDs and original list order.
- `src/data/appData.ts` — one-time dataset initialization and versioned localStorage persistence for wagers and aliases.
- `src/data/playerAliases.ts` — configurable exact-match player alias map and resolver.

Statistical markets are PTS, REB, AST, 3PM, PR, PA, RA, and PRA; PARLAY is reserved for multi-leg wagers. Combo props (PR/PA/RA/PRA) are not parlays. Official, ladder, and lotto are wager classifications, while dejuicer parlay, overnight, and hook loss are independent indicators. Ladders and lottos retain their statistical market when known.

Profit, ROI, and performance summaries use actual entered wagers only. Pending bets are excluded from settled financial totals; push stake is excluded from ROI; ladder and lotto financials contribute to overall performance but remain outside the official record. Timing and collaborator summaries are analytical groupings that can overlap; overall season totals always count each wager once. Player analytics use canonical names resolved from exact aliases and exclude PARLAY wagers to avoid attributing a multi-leg result to a single player. Units and percentages are formatted to two decimal places in the UI.

On first use, the dashboard seeds the historical dataset and then persists wagers and alias mappings in localStorage. Subsequent visits load the saved record instead of reseeding, so new entries survive reloads without duplicating historical wagers. Historical IDs and source ordering are preserved; same-day streaks follow list order, not a claimed settlement sequence. Supabase is not connected.
