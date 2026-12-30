# University Parking Tycoon

*Eighty Years of Parking Problems. Zero Satisfied Stakeholders.*

A satirical, turn-based campus planning simulation played on a living 3D campus. You are the Vice President for Parking, Transportation, and Strategic Complaints at **Westbridge University** (fictional). Every parking solution creates another parking problem.

It runs entirely in the browser: no backend, no accounts, no external services. Saves go to `localStorage`.

**Languages:** English and Simplified Chinese (简体中文). Switch at any time in **Settings** (on the title screen or in the top bar). The choice is remembered per browser and defaults to Chinese when the browser language is Chinese.

## Quick start

```bash
npm install
npm run dev        # local development server
npm test           # simulation engine test suite (Vitest)
npm run build      # type-check + static production build in dist/
npm run preview    # serve the built site locally
npm run balance    # autoplay archetypal strategies and print their endings
```

## Deployment

The build is a static site with relative asset paths (`base: './'`), so `dist/` works at a domain root or a sub-path.

- **GitHub Pages:** `.github/workflows/deploy.yml` tests, builds, and deploys on pushes to `main`. In the repository settings, set *Pages → Source* to *GitHub Actions*.
- **Cloudflare Pages:** build command `npm run build`, output directory `dist`.

## How a turn works

1. **Agenda**: up to three proposals. Select a building, lot, street or neighboring block on the campus, or open a management drawer (Parking, Transport, Development, Finances, People, Places). Most proposals show their cost, political price and likely vote before you commit.
2. **Event**: one of 43 era-specific, condition-aware events, pinned to a place on campus, with two or three responses.
3. **Five years pass**: demand, finances, politics, path dependence, garage aging and debt. The campus changes with them.
4. **Report**: what moved, how each stakeholder reacted and why, and a cash bridge from opening to closing reserves.

There are five openings: 1948, 1970 and 1990 (to 2025), 2010 (to 2040) and 2020 (to 2050). Each has its own campus, debts, relations and institutional constraint.

## Simulation assumptions

All values are illustrative gameplay parameters in constant game dollars, not historical data.

- **Land**: 20 parcels × 5 units = 100 units, plus four residential blocks and two rail yard parcels that can be acquired. Lots hold 250 spaces, garages 800. The university needs `round(8 · popIndex^0.45)` academic parcels; growth takes vacant land, then greens, then becomes a shortfall.
- **Demand**: `K · popIndex · carShare(a) · priceFactor · (1 − alt) · demandModifier + induced`
  - `carShare(a) = 0.25 + 0.6·a/100`, where `a` is automobile dependence.
  - `priceFactor = x·e^{e} + (1−x)·e^{−e(p−100)/100}`, with elasticity `e = 0.55 − 0.3·a/100` (+0.15 with differentiated pricing). `x` is the exempt share (free faculty or administrator parking). Demand always falls as price rises.
  - `alt` covers regional transit quality and TDM programs, whose effect grows up to 60% as they mature. It is bounded to [−0.2, 0.6].
  - Induced demand moves 40% per turn toward 35% of spare capacity, so it is gradual rather than one-for-one.
  - `K` is calibrated so 1948 demand is 620.
- **Finance (annual)**: revenue = occupied paid spaces × price × compliance (88%, or 100% with enforcement). Costs are operations ($18/space), maintenance (lots $6k; garages $28k, doubled below 40% condition), program costs, debt service, and 4% interest on negative reserves. Construction is a capital cost charged to reserves; garages are partly bond-financed over 20 years.
- **Politics**: each stakeholder index drifts 35% per turn toward a target set by current conditions (shortage, price, spillover, programs, green space). One-time shocks from actions and committees fade.
- **Permit categories**: faculty, staff, students, visitors and hospital employees each have a price, a price sensitivity and their own access to alternatives.
- **Congestion** (0–100) saturates as commuter cars, through traffic and drivers circling for a space approach road capacity.
- **Governance**: small matters are yours. The Board of Trustees, the University Senate and the City Council vote on the rest, based on what a proposal does to their members and how far they trust you. Political capital or a concession can close a gap. Votes are deterministic: the forecast shown is the result. Pledges give capital now and are judged ten years later.
- **Debt**: garages, residences and medical buildings are partly financed by 20-year bonds at the era's rate. Depreciation is reported but is not a cash cost.
- **Emergency pricing**: past the $1M credit line, the CFO raises permit prices without asking.
- **Path dependence**: inertia rises with garages, lots, and entitlements, and decays slowly (faster with TDM). It scales the cost and backlash of conversions, price increases, and revocations. Cancelling programs costs more the longer they have run. Automobile dependence rises with abundant cheap parking and falls with scarcity, pricing, and alternatives.
- **Randomness**: one seeded PRNG (mulberry32) stored in the game state. The same seed and the same decisions reproduce the same game exactly, including after save/load.

## Code layout

```
src/engine/       Pure TypeScript simulation (no React, no Three.js)
  scenarios.ts    The five openings and the initial state
  travel.ts       Demand by permit category, mode choice, congestion, spillover
  finance.ts      Operating statement, bonds, depreciation
  governance.ts   Stakeholders, approval votes, political capital, pledges
  policies.ts     Policies, siting, quotes and availability rules
  events.ts       43 satirical events
  simulation.ts   Turn engine: submitPolicies → resolveEvent → nextTurn
  endings.ts      Ending classification and evaluation
  save.ts         Versioned save/load with validation and v2 migration
src/world/        The 3D campus (Three.js, all geometry generated in code)
  World.ts        Scene, camera, lighting, picking; mirrors GameState
  architecture.ts Buildings, garages, greens and construction sites
  terrain.ts      Streets, river, city frontage, rail line
  traffic.ts      Vehicles and signals
src/ui/           React interface: drawers, selection, turn flow, records
src/i18n/         Language context
src/content/      Planning concepts and historical-source registry
tests/            Vitest suites for the engine
scripts/          Balance autoplay script
```

The interface loads first and Three.js follows as a separate chunk. On slow machines the scene lowers its resolution and then its shadow detail. *Reduce motion* (Settings, or the system preference) stops traffic, the day cycle and camera flights.

## Localization

All player-facing text the engine generates (policy and event text, briefings, history entries, staff notes, endings, evaluations) is stored as a bilingual `{ en, zh }` value. The history log is therefore saved in both languages, and switching language also translates past entries. Interface text is written in both languages where it is used, as `t('English', '中文')`. The test suite checks that every era, policy, event, choice, and generated history entry has non-empty Chinese text. Language never affects the simulation.

Saves use format version 3. Version 2 saves from the original 2D game are migrated on load; version 1 saves are reported as unreadable. Saves can be exported and imported from Settings.

## Historical content policy

The **Concepts** page labels every item as one of: *verified historical reference*, *historical reference (verification pending)*, *general planning concept*, or *fictional simulation*. Westbridge University and all in-game events are fictional and do not describe the University of Pennsylvania or any real institution.

The University of Pennsylvania's 1948 campus plan (the "Martin Plan") is listed as **verification pending**, with a summary and no quotations. To add verified archival material, append entries to `HISTORICAL_SOURCES` in `src/content/concepts.ts` with `status: 'verified'`, a `citation`, and `excerpts`. The engine does not need to change.

## Known limitations

- The 3D campus needs WebGL 2. Without it the game remains playable through the drawers and the Places list.
- Forecasts assume no event occurs.
- Balance has been checked with scripted strategies (`npm run balance`) and automated playthroughs, not extensive human playtesting.
