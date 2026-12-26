# Refactor and Performance Audit — 2026-12-15

Scope: the four user map tabs (missions, trips, history, share-location), the
shared distance/sheet-measurement helpers, dead code, API role limits on the
server and the client, floating-action-button overlaps on mobile and desktop,
and the initial-load weight of the web app on weak connections.

Numerical behavior changes were compared against the former implementations
with fuzzed inputs; structural and loading changes were verified with focused
tests, production builds, and source/route inventories. Retired source files
were moved to `junk_finded_codes/` with their history preserved by `git mv`.

## Measured initial load (gzip), before and after

| Asset | Before | After |
|---|---|---|
| `index` JS (entry) | ~86 KiB gzip | ~69.4 KiB gzip |
| Vue vendor JS | ~44 KiB gzip | ~44 KiB gzip |
| Vuetify JS | ~97 KiB gzip | ~97 KiB gzip |
| Vuetify CSS (full library stylesheet) | ~64 KiB gzip | ~36 KiB gzip (per-component Sass) |
| App CSS (`index`) | ~66 KiB gzip, 405 KiB raw, 7477 MDI classes | ~11.7 KiB gzip, 53 KiB raw; auth/public CSS lazy-loaded |
| Auth + public CSS | eager ~8 KiB gzip combined | lazy chunks (~7.9 KiB gzip combined), loaded only on matching routes |
| MDI icon font | 394 KiB woff2 (+ eot/ttf/woff variants) | 14 KiB single subset woff2 |
| Socket.IO client | preloaded on every page (~13 KiB gzip) | lazy, only when realtime starts |
| Admin SOS store | bundled into the entry for everyone | separate chunk, admins only |
| **Total initial preload** | **~808 KiB gzip** | **~205 KiB gzip** |

At 400 kbps that is roughly 16 s improved to roughly 4.2 s of preload before
the app is interactive; the map, routing and mission chunks stay lazy as before.

## What changed

### Icon font subset (the single biggest win)

- New generator `packages/client/scripts/subset-mdi-icons.py` scans client
  sources and the Vuetify library for quoted `mdi-*` literals, maps them to
  codepoints from the upstream `@mdi/font` CSS package, and subsets the woff2
  with fontTools. Output: `src/assets/materialdesignicons-subset.woff2` (14 KiB)
  plus `src/styles/mdi-subset.css` (220 classes). `main.ts` imports only the
  subset now.
- Guard test `packages/client/src/styles/mdi-subset.test.ts` fails the suite if
  a production source references an icon missing from the subset, if the subset
  grows unexpectedly, or if more than one font file ships.
- Real bug fixed along the way: `PlaceholderPage.vue` used `mdi-sparkles`,
  which does not exist in `@mdi/font` 7.4.47 (the icon rendered blank). It now
  uses `mdi-auto-fix`. Re-run the generator after adding any new icon name.

### Socket.IO no longer leaks into the entry bundle

`useLiveLocationBroadcast.ts` imported its event constants from
`services/socket.ts`, which opts the whole socket.io-client chain into the
entry preload for every visitor, including guests. The constants now come from
the pure `services/socket-events.ts`, and the socket type is type-only, so the
entry no longer references the socket chunk; it loads lazily like every other
realtime surface.

### Admin store is lazy and admin-only

`App.vue` previously imported the admin SOS store eagerly, so its 16 KiB chunk
was downloaded by every guest and ordinary user. The store is now loaded
asynchronously only when the session is authenticated, has the admin role, has
a user id, and onboarding is finished. A session-switch guard prevents a stale
async result from attaching an admin store to a later non-admin session. The
admin dispatch view's static import resolves to the same Pinia singleton, so
behavior is unchanged.

### Broadcast runtime and app heartbeat are deferred for guests and admins

`App.vue` used to import and instantiate the live-broadcast store in the entry
shell. That store pulls in priority-device reads, geolocation publishing and
realtime lifecycle logic even for public and login routes. It now loads only
when an authenticated, onboarded user session is verified. The loader captures
the account/session identity and ignores a stale module completion after logout
or account switch; overlapping account loads have separate fences. Map routes
retain their own imports and share the same Pinia instance; app-level lifecycle
watchers reattach mission/navigation reasons once the lazy store arrives, so
existing activities remain app-owned across navigation.

In the production build, the initial JS entry fell from 286.13 KiB raw / 83.77
KiB gzip to 269.47 KiB / 79.08 KiB (a 4.69 KiB gzip reduction). The separate
broadcast chunk is 15.59 KiB raw / 5.57 KiB gzip and is requested only after a
verified user session; guests and admins do not download it from the app shell.

The app-shell 30-second heartbeat maintains mission-location leases and refreshes
sharing-device priority for signed-in user sessions. It previously ran for
logged-out guests and admins, waking tabs with no work. The interval now starts
only for an authenticated, onboarded user and is cleared when that eligibility
ends. The startup-budget suite guards both lazy loading and heartbeat teardown.

### User-only mission and proposal stores are lazy

The shell previously imported the proposal inbox and both requester/rescuer
mission-share stores for every audience. `useAppActivityStores` now loads those
modules together only after the authenticated user, onboarding state, and
account/session key are valid. The stores remain app-scoped in the shared Pinia
instance, preserving GPS and mission continuity across route changes. Identity
fences discard late imports after logout or account switching, and the global
proposal controls wait until the inbox store is ready. Post-login assignment
checks also dynamically import the rescuer store only for eligible user
sessions. A focused composable test covers guest gating, logout cleanup, and a
late completion from the previous account.

The production entry fell from 271.47 KiB raw / 79.92 KiB gzip to 237.36 KiB /
69.38 KiB gzip (34.11 KiB raw and 10.54 KiB gzip removed). The remaining
proposal-inbox, requester-share, and rescuer-share modules are separate async
chunks; no map or admin store behavior was moved into route-local lifetimes.

### Audience CSS follows route usage

Removed the eager `auth.css` and `public.css` imports from `main.ts`. A
`beforeResolve` guard loads the matching stylesheet before rendering auth,
public, onboarding-security-question, and public 404 routes; user/admin routes
do not request either stylesheet. This includes App.vue's auth/public chrome
because the guard runs before the route commits. A policy test covers route
families; the production build emits independent `auth` and `public` CSS chunks.
Those chunks are ~7.9 KiB gzip combined and no longer block map-first startup.

### VM build emits static gzip sidecars

The client build now emits `.gz` sidecars for sizeable HTML, JS, CSS, JSON,
SVG and worker assets using gzip level 9. The VM Nginx serves these through
`gzip_static` when the client advertises gzip, while retaining runtime gzip as
a fallback. A measured build emitted 91 sidecars (3,908 KiB raw to 1,059 KiB
compressed); the level-9 output was 15.4% smaller than level-1 gzip for the
same assets. This reduces transfer bytes relative to the VM's default gzip
level and avoids per-request compression work. The standard Nginx image's
`gzip_static` module is assumed; deployment should still be smoke-tested on
the prepared VM. Brotli remains a separate option if the VM image gains a
verified Brotli static module.

### Vuetify CSS is component-scoped

Added `sass` as a client dev dependency, enabled the Vuetify plugin's Sass
component-style mode, and removed the eager `vuetify/styles` import. The build
now emits component styles alongside their static or lazy component chunks.
The initial stylesheet pair is ~47.8 KiB gzip (36.1 KiB Vuetify + 11.7 KiB app
CSS), down from ~130 KiB combined; route CSS stays with route chunks. Build
passed; manual browser visual verification remains recommended.

### Legacy admin SOS delete is in the API contract

Added the existing `DELETE /admin/sos/:id` operation to `apiRoutes.admin` with
UUID parameter validation, a strict `{ deleted: true, id }` response, the
existing 400/401/403/404/409 errors, and admin access metadata. Its runtime
path deliberately remains unchanged for compatibility. The OpenAPI implemented
operation set and PGlite contract suite now exercise it, including deletion of
a terminal SOS request; route inventory is 72.

### One distance implementation (`geo/distance.ts`)

Haversine existed in four copies (including the SOS proposal card) and
distance formatting in two, with different rounding. They now delegate to
one pure module for distance math:

- `haversineMetres(latLonA, latLonB)` — radius 6371000 m, inputs clamped.
  Equivalence proof: 200,000 fuzzed coordinate pairs plus edge cases
  (identical points, antipodal, poles); zero mismatches above 1e-6 m against
  all former copies, including a separate 200,000-pair comparison for the
  SOS proposal presentation.
- `formatDistanceFa(metres)` — picks the unit after rounding, memoizes one
  `Intl.NumberFormat("fa-IR")`, returns the "unknown" label for invalid or
  negative input. Verified identical to the old responder formatter on a
  200,000-value sweep. The old route formatter differed only where it was
  wrong: at exactly 999.5 m it printed `۱٬۰۰۰ متر` (one thousand, wrong unit
  after rounding) and for invalid input it printed `NaN کیلومتر` /
  `∞ کیلومتر`; those inputs are unreachable behind the existing guards, and
  the new output (rounded, correct unit, `نامشخص` for invalid) is asserted by
  `geo/distance.test.ts`.

Existing exported names are kept as thin delegating wrappers
(`incidentDistanceMetres`, `pointDistance`, the private trace-geometry
distance, `formatRouteDistance`, `formatResponderDistance`), so no call site
changed behavior except the documented boundary fix. A project-wide search
with several patterns confirmed no other copies remain.

### One sheet-measurement mechanism (`map/sheet-height.ts`)

Four near-identical watchers measured bottom sheets and wrote CSS variables
(`--bb-map-navigation-sheet-height`, `--bb-map-point-sheet-height`,
`--bb-map-mission-sheet-height`, plus the trip-picker heights). They are now
one composable, `useSheetHeightVar`, plus a pure `measureSheetPx` for the
arithmetic. The composable owns the post-flush watch, `nextTick` settling, the
`ResizeObserver`, the window resize listener, and — critically — removal of
the CSS variable on cleanup and whenever the gate turns false, which was
re-implemented (and easy to forget) in each old copy. `sheet-height.test.ts`
pins the measurement math and the single cleanup-ownership point. The trip
pickers now use `measureSheetPx` for their `Math.ceil(rect.height)` writes.

### Dead code moved to `junk_finded_codes/`

Ten files with zero production references were moved with `git mv` so history
survives and the move is trivially reversible:

- `components/map/OwnPositionBar.vue` and its two tests (tests in the tree
  actually asserted the map must not contain it).
- `map/own-position.ts` and its test — its only production consumer was the
  bar above.
- `components/map/ReverseAddressSheet.vue` (the live reverse-geocode flow uses
  `use-reverse-place.ts`, which stays).
- `composables/useAsyncAction.ts` and its test (a generic helper never adopted).
- `views/_auth/PlaceholderView.vue`, `views/_public/PlaceholderView.vue`
  (unrouted, zero references).

A zero-reference scan over 219 production files (corpus includes tests, e2e and
configs) found no other orphans except the expected `env.d.ts`. Tests that
referenced the moved files were updated in the same change.

## Tab flow findings (missions, trips, history, share-location)

The four tabs are modes of the single persistent map workspace
(`UserMapView.vue`), selected with the `tab` query parameter and gated by
`map-mode-policy.ts`. Notable observations from the audit, with the practical
fixes already applied marked:

- Missions tab is disabled for non-`user` roles. Admins work in dispatch, but
  an admin testing the user flow cannot open the missions tab. Practical fix
  candidate: allow admins to open it read-only, mirroring how admins already
  receive mission presence through sockets.
- Trip planning is a two-step flow (origin by touch, destination by
  long-press) with route-choice and transport-choice sheets. The sheet heights
  for the planner are now measured by the shared composable, so the planner,
  the navigation sheet and the mission sheets all clear the floating buttons
  through one mechanism instead of four.
- History playback and live sharing were already built on shared primitives
  (polyline decoding is shared via `sos/route-preview.ts`; elevation charting
  is a pure module plus a Vue wrapper, not a duplicate). No structural change
  was needed there beyond the distance/formatting unification.

## Floating action buttons (overlap audit)

Geometry per state was traced across `App.vue` (global SOS button),
`tailwind.css` (shell-level `:has()` rules), `UserMapView.vue` (map controls)
and `UserMissionView.vue` (mission controls). Findings:

- The rail arithmetic is consistent: the global SOS button sits one 48 px row
  above Location/Search on desktop, and on phones it is lifted above whichever
  sheet is open using the measured CSS variables (with bounded fallbacks,
  e.g. `--bb-map-point-sheet-height` capped so SOS never hides behind the top
  tabs on short phones). Mission legend/info actions and the map-focus pair
  use the same measured variable, so all four file owners now read from the
  single measurement point.
- Remaining risk is structural, not arithmetic: positions are owned by four
  files coupled through `:has()` selectors and class names, so renaming a view
  class silently un-pins a button. The existing source-contract tests
  (`map-floating-action-shape`, `user-map-control-clearance`,
  `user-map-mobile-layout`) pin most of these strings.
- No browser is available in this environment, so pixel verification was not
  possible here. Recommended next step: a screenshot matrix (idle, trip
  planner, navigating, mission steps, mission tool dock, waypoint picking) at
  360x640, 390x844 landscape, and desktop widths, before any further geometry
  change. The refactor above deliberately preserves every measured value.

## API roles audit (server and client)

72 routes are declared in the shared contracts (`packages/shared/src/api`),
plus 6 server-registered literal routes and the public photo route. The server
guard model is sound:

- `/_user` is covered by one global `preHandler` (live session, active and
  unsuspended account, role match, security-questions gate). Every `/_user`
  handler additionally checks `request.authenticatedUser`.
- `/_admin` has no global hook; each handler calls `authorizeAdmin` (verified
  counts: categories 5/5, incidents 3/3, operations 3/3, SOS 7/7, users 5/5).
  A mounted-app test (`prefix-guards.test.ts`) proves an ordinary user's token
  is rejected with 403 `ADMIN_REQUIRED` before any admin store is touched, and
  that guest-only auth mutations reject already-authenticated callers.
- Socket handshakes re-run the same account checks; admins alone join the
  admin room, and mission location writes are policy-checked per mission.

Two findings:

1. Orphan route outside the contract: `DELETE /admin/sos/:id` in
   `admin/sos.ts` remains at its existing legacy path to avoid a runtime API
   change, but is now explicitly represented by `apiRoutes.admin.deleteSosRequest`
   with UUID params, deletion response/error schemas, and admin access metadata.
   The shared catalog now contains 72 routes; the end-to-end PGlite contract
   test exercises terminal-request deletion and verifies the row is removed.
   The route path's missing `/_` prefix remains a documented legacy exception.
2. Tab query values were swept for misspellings (`mossions`, `missons`,
   `misions`) across client, server and shared sources: none found. The
   canonical values (`missions`, `trips`, `sharing`, `history`) are used
   consistently in `map-mode-policy.ts` and the workspace tab handling.

Client-side role limits mirror the server (missions tab disabled for
non-users, admin screens behind the router guard), consistent with the audit.

## Follow-up bottlenecks — for user review

The high-confidence contract and CSS improvements are now implemented. Remaining
items below need deliberate quality/product trade-offs.

1. Vuetify styles are generated per-component with the `sass` dev dependency
   and `vite-plugin-vuetify`'s `styles: "sass"` mode. Eager Vuetify CSS fell
   from ~509 KiB raw / ~64 KiB gzip to ~269 KiB / ~36 KiB; dynamic-route
   component styles are emitted as route CSS chunks. The initial HTML now
   references the 36.1 KiB Vuetify stylesheet plus 11.7 KiB app CSS, versus
   ~130 KiB combined gzip before. Build-level check only; a real-browser visual
   pass remains advisable for rarely opened components.
2. Font loading: Vazirmatn ships as three woff2 subsets (~101 KiB total).
   Confirm the landing and auth pages only need the subsets they actually
   render; the map-first session needs Arabic-script + Latin. Brotli sidecars
   could further reduce transfer size if the VM image is extended with a
   verified Brotli static module; current portable serving uses build-time gzip.
3. Entry JS composition: the entry carries Zod (~362 KiB raw in the sourcemap
   attribution) and VueUse (~334 KiB) before lazy routes load. Candidates:
   defer non-critical schemas behind the screens that need them, and audit
   VueUse imports for tree-shaking losses. Needs care — schema validation is
   a correctness feature, not decoration.
4. User-only proposal and mission activity stores are now deferred behind the
   verified account/session gate while remaining app-scoped. Auth, theme, and
   the lightweight SOS-sheet state remain in the shell because their controls
   are visible across audiences or become immediately available at sign-in.
5. MapLibre (1,095 KiB raw chunk, ~298 KiB gzip, plus a 519 KiB worker) loads
   only when the map opens — correctly lazy, but it is the largest single
   jump in the session. Nothing to do without dropping vector-map quality;
   listed for completeness.
6. Persian date/time and number presentation use bounded, shared Intl
   formatter caches. Locale identifiers are canonicalized so equivalent BCP-47
   casing/aliases share entries; only recognized Intl options enter cache keys,
   which are sorted deterministically with undefined properties omitted. This
   avoids cache collisions or serialization failures from irrelevant metadata.
   `datetime/format-fa-datetime.ts` caches
   date/time formatters by locale/options, preserves caller-selected calendar,
   time-zone and date/time style, and gives each UI an explicit invalid-data
   fallback, including finite timestamps outside JavaScript's valid Date range.
   `datetime/format-fa-number.ts` caches number formatters by locale/options
   while matching native `toLocaleString` defaults and caller-selected
   precision. Default Persian number, date-only, time-only, and full-date
   formats use lazy singleton fast paths. Empty or default-equivalent options
   also reuse those instances, including caller-created date/time option sets.
   Other variants share an LRU budget,
   so each family stays capped at 32 instances total. This prevents arbitrary
   locale/option combinations from accumulating for the app's lifetime while
   keeping defaults out of key-normalization work. Persian numeric presentation
   across map pins, companion details, navigation, route and elevation labels,
   broadcast status, mission progress, history playback, sharing, proposal
   inboxes, admin counts, and user history now uses the shared formatter
   instead of repeatedly constructing locale formatters in update/render paths.

## Verification performed

- Fuzz equivalence harnesses (bun) for haversine and both old formatters:
  200,000 coordinate pairs and a 200,000-value distance sweep, plus edge
  cases. Results recorded under "One distance implementation" above.
- `bun run typecheck`: clean.
- Targeted suites for touched areas include geo/distance, Persian date/time,
  history-window/DST presentation, history playback, SOS proposal presentation,
  route-preview, admin SOS alerts, mission incident-distance/trace-geometry,
  point-route, sheet-height, MDI subset, font loading, startup budget,
  broadcast, responder icons, and map/mission clearance contracts. Passing
  focused suites are noted in the relevant turn verification.
- Date/time formatter output matched native Intl output across 20,000
  generated instants, six option sets and three time zones; targeted date,
  history/DST, playback and dispatch suites passed (70 tests).
- Full root test run passed: 11 shared test files / 65 tests, 60 server files /
  607 tests, and 306 client files / 1,957 tests. This includes the admin SOS
  contract update, lazy-style/date-formatting/gzip changes, account-fenced lazy
  broadcast loading, and the user-only app heartbeat.
- Root `bun run typecheck` passed for shared, server, and client packages.
- Production client build passed with per-component Vuetify Sass and generated
  verified gzip sidecars; the preload graph continues to show Socket.IO and
  admin SOS outside the entry preload list. All 53 offline VM quickstart tests
  passed; Nginx parity compares shared proxy behavior separately from VM-only
  static SPA and compression behavior.
- `bun run lint` cannot complete in this sandbox because `shellcheck` is not
  installed; the hook's typecheck passed, and lint otherwise remains
  unverified.

## How to regenerate the icon subset

Run `python3 packages/client/scripts/subset-mdi-icons.py` after adding or
removing any `mdi-*` icon name in client sources. The guard test
`mdi-subset.test.ts` will fail until the subset is regenerated.
