# Map V2 — verification and handover

Date: 2026-12-06. Branch: `arena/06010608-borobiya`.

## Release status

**Opt-in implementation; complete replacement NOT finished.** V2 is registered at `/_user/map_v2`; the original `/_user/map` is unchanged and remains the fallback. Do not retire V1, redirect its URLs or delete its tests on the strength of the checks below.

The audit, implementation brief, capability inventory, deletion report, two review passes and remaining acceptance gates are in [MAP_V2_SPECIFICATION.md](MAP_V2_SPECIFICATION.md).

## Executed checks

| Check | Result | Evidence boundary |
| --- | --- | --- |
| Frozen dependency installation | Passed with repository-pinned Bun 1.4.3 | Application dependencies unchanged; pinned development-only axe integration and its lockfile entries added. |
| Repository lint | Passed | ShellCheck, Ruff, Markdown, environment documentation, task and workflow validation. One pre-existing malformed inline backtick was corrected. |
| Shared/server/client typechecks | Passed | Includes V2 Vue components, both Playwright configurations and local browser scenarios. |
| Shared Vitest suite | 65 passed, 11 files | Contracts; not backend deployment acceptance. |
| Server Vitest suite | 607 passed, 60 files | Includes existing PGlite/API tests; not a live server or GPS device. |
| Client Vitest regression | 2,020 passed, 321 files | Includes V2/motion, telemetry and navigation observation safety tests. Existing V1 tests retained; intentional shell source-contract expectations updated. |
| Focused V2 and motion tests | 72 passed, 17 files (within focused GPS run) | Companion geometry/frame lifecycle/visibility revocation, mission consent/revocation, offer query validation, canvas hold lifecycle, policy, storage CRUD/account isolation, loading-style/overlay restoration/removal, pending-GPS trip handoff, remote-assignment cleanup, revoked companion lookup, committed Back history/overlay ownership and deferred-query cleanup, independent mission session/route/GPS coordination, map ownership/style/hidden-section cleanup, boolean reduced-motion adaptation, modal isolation/restoration/disposal, reactive telemetry/retry consent and SFC compilation. |
| Chromium local UI | 61 passed | Intercepted same-origin API/config/style/geocoder/router responses; actual Vue/Vuetify components and MapLibre canvas execute. |
| Focused navigation safety regression | 156 passed, 21 files | All V2/motion plus mission navigation, own-map position, trip routing and shared telemetry. Includes original behavior assertions. |
| Prior focused V2/submission compatibility | 104 passed, 19 files | Includes requester cancellation, sharing session fence, form/picker source contracts and all V2 controllers; overlaps the full client suite. |
| Rendered automated accessibility | No violations in selected rule tags/surfaces | axe WCAG 2/2.1 A/AA and 2.2 AA; light desktop and dark reduced-motion phone. Not full conformance or screen-reader acceptance. |
| Production client build | Passed | Existing MapLibre chunk-size warning remains (about 1.09 MB uncompressed); not claimed to be a 5/5 performance benchmark. |
| Patch whitespace | Passed | `git diff --check`. |

The local browser scenarios exercise:

1. One map canvas through section changes, upper-left menu, absence of the floating proposal launcher, and integrated SOS opening.
2. Origin-first selection, back to origin, and step-aware geocoder selection without GPS permission.
3. Unverified assignment: map browsing allowed, new-route creation blocked, History disabled, Sharing available.
4. 390×844, 320×568 and 844×390 bounds/overflow checks with dark/reduced-motion preferences. The selectable pin is checked against the picker rectangle so the selected point cannot be hidden behind the card.
5. Manual route planning, alternate route selection, transport confirmation, pending-GPS guidance, navigation-mode locks and confirmed trip termination.
6. Saved-place create/rename/delete through mounted controls, including local-storage verification.
7. Search result selection from actual map markers.
8. Sharing/History open/close, focus restoration and canvas persistence.
9. Direct-mode canvas hold selects the held origin once; release does not accidentally choose the destination.
10. Exact offer deep-link selection on desktop and phone, query consumption and focus restoration without replacing the map or leaving V2. Invalid/missing IDs show a warning instead of selecting an unrelated offer.
11. A pending-GPS trip survives opening an offer; only explicit trip-ending/acceptance confirmation stops it and opens the assigned mission on V2 (intercepted acceptance API).
12. Mission search cancellation, list and map-marker selection, second explicit consent, intermediate-stop insertion and preservation of the fixed incident coordinates. Search does not create a personal destination.
13. Named companion controls and coincident-peer chooser on desktop/phone, including dark/reduced motion, Escape/close focus return and the visibility switch.
14. Offscreen cues activated by keyboard reframe the map without opening details; out-of-installed-coverage peers instead open useful coordinate details rather than attempting an impossible camera movement.
15. Real SPA history Back dismisses the share form before its list, and a companion detail before leaving the map route. Focus returns to the initiating control; the subsequent Back can navigate normally.
16. Periodic share-list verification with a controlled clock removes revoked markers, private details and an open all-revoked group chooser. These are HTTP-fixture revocations, not live socket acceptance.

## Follow-up parity increment — 2026-12-06

Implemented three bounded gaps: long-press selection in the explicit Trips direct picker; V2-local offer/inbox query review; and assignment-scoped mission search stops. The shared mission workspace and inbox default to V1 destinations unless explicitly configured by V2. Offer lookup is limited to the currently loaded inbox page: a missing ID is reported honestly, with refresh/list actions, rather than triggering a fabricated single-offer API or silently choosing another offer.

First review traced pointer listeners, router query ownership, trip-ending consent and mission waypoint mutation. A separate second pass checked renderer cleanup, stale search selection, assignment/session revocation, double-submit and post-hold click behavior. Fixed stale result-marker removal, cleared mission search on assignment/verification changes, preserved exact search-snapshot validation, and added an expected-mission guard at the shared waypoint boundary. No tests or resources were removed. One additional existing source-contract assertion now checks the configurable mission destination and its V1 default.

The initial new mission browser scenarios exposed an inadequate opaque-token fixture; the shared mission view requires matching owner/session claims. The local fixture now uses a synthetic, non-production session-shaped token. It is never sent to a real backend. At that increment, the full browser run passed all 17 scenarios and the focused executable/compatibility run passed 55 tests in 13 files. These are local UI/safety checks, not live mission/GPS acceptance.

## Companion controls and secondary Back increment — 2026-12-06

Added pure screen-space layout plus a declarative companion layer in Sharing. Current authorized peers receive named 144×60 controls; overlapping projected controls become a keyed chooser, never hidden hit targets. The geographic peer snapshots and halo positions are not modified. Offscreen controls stay in the free map rectangle clear of the mobile dock and desktop tools. A peer outside the installed bounds remains inspectable but cannot cause an unfulfillable camera action. No additional socket connection, GPS watch or dependency was added by the layer.

Camera events are coalesced to one projection pass per frame. Executable tests cover stable identity across fixes, maximum-size grant layout, all four edges, visibility/revocation before the next frame, and map/listener/frame cleanup. Detail reads additionally have visibility/token revocation tests. Sharing/History secondary surfaces expose deepest-first dismissal. The shared form's optional parent-managed Back mode preserves its legacy default and does not cancel an in-flight submission; its nested device chooser is a separate dismissal step.

**Review 1 — ownership and behavior:** traced allow-list checks, grouping/selection, reduced-motion camera actions, form submission protection, route guards and focus return. Browser checks caught an unbound native frame-scheduler call, fixed with explicit wrappers. The Back scenario then caught lost custom attributes on the shared form's multi-root template; overlay ownership is now bound explicitly, not assumed to inherit.

**Review 2 — failure/lifecycle pass:** verified immediate withdrawal/visibility cleanup and stable keyed controls; fixed an all-revoked chooser retaining its selected IDs, out-of-coverage camera behavior, a late history response potentially reframing Sharing, and old-map overlay cleanup. Added revocation and out-of-coverage browser checks. Three existing source-contract assertions were updated for optional managed Back; none was deleted or skipped. The first full client run identified the last nested-chooser source string that needed this intentional update.

Focused V2 plus the two initial compatibility files: 54 passing tests in 13 files. The nested-chooser compatibility file separately passes all 8 tests. At the companion increment, the local browser suite had 25 scenarios. At that point, global/Missions/offer/SOS/native-device Back combinations and the nested device chooser during a live server submission are not signed off by these checks.

## Mission/offer/search and app-owned Back increment — 2026-12-06

The V2 shell now uses the last **committed** SPA history index for both route-update and route-leave guards. Back dismisses only the highest active, explicitly owned overlay. App-owned SOS/sidebar dismissal goes through a typed injection bridge to mounted component methods, never the SOS store's bare boolean. Legacy routes keep native defaults through optional props. Unknown framework overlays retain native ownership; the bridge does not close hidden tools beneath them.

Added five executable guard/ownership tests and eight mounted browser scenarios. Browser cases cover nested offer confirmation -> query-backed review -> prior route, repeated Back during held offer acceptance, mission search/stop consent and nested stop editing, app sidebar/SOS above mission tools, route-delete cancellation preserving a stop, held mission cancellation, trip save/delete cancellation, and phone dark/reduced-motion SOS creation with nested new-request/cancellation consent. Held requests resolve to local fixture responses; no production writes occur. The full Chromium suite passes **33/33**. Final repository lint and all typechecks pass; shared **65/11**, server **607/60** and client **1,998/316** tests pass, and the production build succeeds with the existing MapLibre size warning. The final client rerun follows six intentional compatibility source-contract updates; no tests were skipped or removed.

**Review 1 — navigation and write ownership:** traced Vue Router's aborted-pop restoration and Vuetify's native Back filtering. Framework native handling skips targets marked `replaced`; V2-owned dialogs therefore use explicit adapters, including the app's SOS/sidebar and mission menu. Offer-query replacement is deferred until the cancelled pop restores history, so the previous route entry is not overwritten. The first new fixture failures were traced to pushing before router readiness (the intended previous entry had never been committed); the SPA helper now awaits readiness. Browser assertions check the restored history index as well as visible UI and URL. Pending offer acceptance, mission cancellation and SOS creation remain mounted through Back and settle without an implicit second write.

**Review 2 — independent failure/lifecycle pass:** checked forward/auth navigation, disposed listeners, deferred-action invalidation, hidden workspace ownership, nested consent and focus return against the final implementation. Added a precise trip-dialog surface discriminator: an automatic arrival above end-trip consent must dismiss arrival, not the underlying end confirmation. This ordering is unit-covered; real GPS-triggered stacked arrival remains unverified. Confirmed cancellation does not submit a decision, clear a destination/incident/stop or stop guidance. Reviewed optional V1 defaults and preserved all source-test files; six intentional existing source contracts were updated for configurable Back ownership without weakening their scrollability, explicit-confirmation or write-protection checks. Fixed SOS dock focus return and added phone pending-creation/nested-consent coverage.

Not signed off by this increment: arbitrary third-party/native popovers, cross-document browser exit, native hardware Back, keyboard/screen-reader acceptance across every mission surface, in-flight SOS **cancellation**, or the sharing device chooser with a live pending write. Mission-shell decomposition and real backend/GPS/socket acceptance remain open.

## Independent V2 mission composition — 2026-12-06

Replaced the legacy mission-view embedding with dedicated V2 coordinator/map-adapter/route/stops/cancellation composition. Shared safety/domain controllers, live team room, progress and information remain reused. V2 owns one canvas, one bounded card surface and its private map resources; changing sections hides mission overlays without stopping explicitly started foreground guidance. Matching owner/session plus verified assignment gates target access; revocation, terminal/session changes and disposal invalidate pending work and revoke private state.

Added **9 executable tests in 3 files** (coordinator 5, renderer 3, motion adapter 1), with the existing structure test requiring the new composition. Added **8 mounted browser scenarios**: route/transport/guidance at desktop and phone widths; typed/map/center stops with reorder/remove; a held status write that cannot advance twice; clock-driven assignment failure/recovery; mission picker/tool bounds and unobscured center at 390×844, 320×568 and 844×390. All 33 previous scenarios remain, including held cancellation and nested Back behavior. Browser GPS uses synthetic Playwright coordinates; polling/status changes use intercepted HTTP. These do not prove a real GPS watch, backend or socket integration.

**Review 1 — behavior and boundaries:** inspected all rendered actions against the shared domain interfaces, fixed missing picker mode controls and route-card/picker visibility, and ensured normal/reduced motion are correctly distinguished. The shared VueUse preference is a string; the adapter now returns a reactive boolean rather than treating both strings as reduced motion.

**Review 2 — independent failure/lifecycle check:** traced strict session matching, same-session token renewal, assignment/terminal revocation, late target and save responses, queued focus disposal, old-map listener/source teardown, hidden overlay withdrawal and style restoration. Center confirmation now checks active picking/mode, theme repaint does not reframe, and an open picker can always be cancelled even at six stops. Restored motion exposed companion entry focus timing; immediate opt-in V2 sheet focus plus after-leave peer restoration fixes the original Escape assertion without changing the V1 default. No tests/resources were removed or skipped.

The final full battery is summarized above. Remaining native/backend/GPS/device/full visual-accessibility and performance gates are unchanged; completing this bounded composition increment does **not** authorize V1 retirement or claim a 5/5 score.

## Requester cancellation and nested sharing submission safety — 2026-12-06

Added eight intercepted-service browser cases: requester SOS cancellation through a held failure and explicit successful retry; accepted-mission conflict with no false cancellation or implicit retry; held priority-device retry with selection locked and failure/success outcomes; idle device chooser Back and Escape preserving its draft; nested sharing history calendar/clock Back at desktop and phone widths; and a held history grant that cannot be dismissed or duplicated by Back/Escape. Body assertions verify the selected cancellation reason/text, priority device and history recipients/window, rather than counting clicks alone.

**Review 1 — behavior/overlay ownership:** verified nested dismissal does not close the underlying form/list or submit a write. Known sharing calendar/time dialogs now opt into V2-owned Back; their legacy defaults remain native. Fixed missing requester-cancellation focus return and phone picker focus restoration found by the mounted checks. Start/end date/time fields now have unique generated labels, not just aria-labels overridden by Vuetify's label association.

**Review 2 — independent lifecycle/failure pass:** checked same-login renewal, new-login invalidation, late conflict/device lookup replies, duplicate confirmation, controller-level pending close guards and after-leave disposal. Two additional executable requester tests exercise held writes across JWT renewal and old-login conflicts settling during a new write. Device retry snapshots the validated selected device before async refresh; input/confirm locks prevent changing consent while waiting. Inactive/disposed picker events cannot change a closed form. Existing session-fence regressions remain; no test was skipped or removed.

The focused V2/submission compatibility run passes **104 tests in 19 files**; the complete local Chromium run passes **49/49**. The initial full client run caught one remaining source contract pinned to the old disabled-only picker guard. It now requires both date/time handlers to reject disposed, disabled or inactive events; this is a stronger assertion, not a removed check. Exact full-regression results appear in the table above. A held intercepted HTTP response is not a real backend write, and simulated keyboard/SPA Back is not native hardware or cross-document exit acceptance. V1 retirement remains prohibited.

## SOS incident popover and rendered accessibility — 2026-12-06

Added four multi-option incident-selector cases (Back/Escape × desktop/phone) plus four representative axe scenarios. The popover closes before its SOS sheet; selection and description, mission tool, current URL and one canvas survive. Focus returns to the combobox and then the SOS launcher; dismissals issue no SOS POST. Background inert assertions cover both the app root and the separately teleported sidebar launcher. Five executable isolation tests cover prior values, root replacement, nesting, ancestor exclusions, coalescing, synchronous observer batches and disposal.

Rendered WCAG 2/2.1 A/AA and 2.2 AA scans use pinned development-only `@axe-core/playwright` 4.14.1 without rule exclusions. They cover Trips, sidebar menu, search, SOS (including its open incident list), companion list, sharing form, history calendar/day/year/month/clock, mission progress, route and stop editor. Both light desktop and dark reduced-motion phone are included. Fixed accessible-label mismatches, selected dock contrast, sidebar navigation roles, muted location-hint contrast and background launcher interference. Calendar controls use the supported Vuetify slot and keep the visible month/year in their accessible name; mounted tests verify switching and selecting those views.

**Review 1 — ownership and interaction:** traced the known select menu through the existing highest-overlay Back adapter, pending-write guards and parent dismiss/focus sequence. Kept legacy native Back and the no-hidden-tool-dismissal rule for unknown overlays. Verified actual keyboard opening/selection rather than forcing a click through Vuetify's overlaid input. Calendar action/disabled-boundary wiring remains supplied by Vuetify. No test was deleted or skipped.

**Review 2 — independent lifecycle/regression pass:** checked restoration of pre-existing inert values, modal nesting, root replacement, dialog-ancestor safety and scope cleanup. The first full regression exposed seven unchanged focus assertions failing because an unnecessary observer microtask delayed removal of inert. Synchronizing within the already-batched observer fixes those cases; the targeted rerun passes all seven. Corrected the typed menu-props binding and explicit HTMLElement types in the new browser inert assertions; no type suppression or assertion weakening. A later concurrent full run passed 55/57 but timed out setting up the two new desktop SOS cases; the final browser validation is run without competing builds, and axe-bearing incident cases use the same 90-second overall budget as mission scans (ordinary assertion timeouts unchanged).

These are local intercepted-service and automated rule checks, not full WCAG conformance, screen-reader speech, cross-document/native Back, real backend/GPS, physical-device or performance acceptance. The final sequential browser run passes **57/57** (5.5 minutes), including all eight added scenarios, with no retries or skipped tests. Focused V2/motion passes **69/16**; full client **2,014/320**, shared **65/11**, server **607/60**, typechecks, frozen install and production build pass. The existing MapLibre chunk-size and upstream Zod pure-annotation warnings remain. Repository lint and patch whitespace also pass. V1 and all active resources/tests remain.

## Navigation GPS quality and recovery — 2026-12-06

The mission GPS browser adapter now preserves observation accuracy/time instead of turning every delivered coordinate into fresh evidence. The shared mission navigation controller requires valid metadata, rejects >80 m/unknown/invalid accuracy, expired or future timing and out-of-order samples, and expires usable cached observations at their original 20-second deadline. New coarse evidence withdraws a previous live fix; an older replay cannot withdraw newer evidence or acquire a fresh lifetime. Recenter checks wall-clock age even if a browser has delayed the expiry timer. A transient outage keeps the watch for recovery; denial and pagehide stop it and require explicit restart. The fixed mission endpoint, selected route and existing server mutation boundaries remain unchanged. V1 retains its view and uses this same stricter domain controller.

Trips now shows the detailed private GPS failure inside guidance and offers explicit retry only when that watch stopped. Retry cannot restart an idle/disposed journey or alter its destination/route; it does not create a sharing grant or repeat trip consent. When a successful retry removes its button, focus moves to the named guidance region. Speed ages on the existing one-second clock and refreshes immediately at start/new observation rather than waiting for a later tick. Added three mission observation/deadline tests, two reactive telemetry tests and one trip retry-boundary test. All previous mission navigation behavior assertions remain, using realistic accuracy/time fixtures.

**Review 1 — ownership/consent:** followed native observation → domain fix → camera/incident distance, and stopped-watch retry → existing trip route. Four new actual Vue/MapLibre browser scenarios simulate native geolocation at desktop/phone, including dark reduced motion. They inspect denial/error text, keyboard focus, weak/cached/silent/timeout recovery, live-distance withdrawal, explicit restart, one canvas, page errors and representative axe scans. Explicit trip start still records its existing single `/location/trip` POST; recovery/retry does not repeat it. Mission recovery does not repeat the suggested-route POST; explicit navigation restart retains the existing persistence action.

**Review 2 — independent lifecycle/failure pass:** traced old-generation callbacks, same-session renewal vs replacement, owner/assignment/route/profile changes, sync denial/native setup, disposer failures, timer cancellation and background/pagehide. Closed a delayed-timer recenter gap and guarded synchronous revocation during fix updates. Kept timestamp wall-clock validation separate from the injected camera-throttle clock. Browser assertions account for the pre-existing shell presence watch and prove no extra watcher is created by transient recovery. Telemetry depends on a narrow read-only reactive interface, so tests can exercise real refs without mocking computed implementation details; initial typecheck feedback prompted this correction, not a suppression.

The first complete browser run passed 60/61 and caught one transient phone recovery assertion. Diagnostic runs showed that Playwright's automatic virtual clock can quantize wall time backwards between evaluations; the test fixture now explicitly advances virtual time between observations instead of weakening the production replay guard. The four new cases subsequently pass **12/12** across three repetitions. Temporary diagnostics were removed. The subsequent complete Chromium run passes **61/61** in 6.2 minutes with no retries or skipped tests.

This is simulated native-boundary evidence, not a real GPS/permission dialog, physical phone, background operating-system, live server/socket, screen-reader or complete parity acceptance. No active resources/tests were removed or skipped. Final focused navigation safety checks pass **156/21** (including **72/17 V2/motion**), full client **2,020/321**, shared **65/11** and server **607/60**. Repository typechecks, lint, production build and patch whitespace pass. Existing MapLibre size and upstream Zod annotation warnings remain. See the executed-checks table for the current overall evidence.

## Reproduction

From the repository root, run `bun run lint`, `bun run typecheck`, `bun run test`, and `bun run build`.

Install the pinned Playwright browser in `packages/client`, then run `bun run test:e2e:map-v2` there. This suite starts a local Vite server on port 5173, uses only local intercepted services and is also configured in `.github/workflows/map-v2-ui.yml`. The optional `MAP_V2_CHROMIUM_PATH` environment variable supports an existing Chromium executable. It is test-runner configuration, not browser application configuration.

The existing `test:e2e` command remains dedicated to its explicitly configured real target. Local mock scenarios live in `e2e-local`, outside that suite's discovery path. No production authentication bypass, credentials, recorded personal coordinates, screenshots or traces were added.

## Remaining work (not verified or declared complete)

- Finish remaining mission interaction/visual parity and Back acceptance beyond the locally checked V2-owned dialogs: unknown framework popovers and cross-document/native-device navigation. Requester SOS cancellation and sharing-device/history writes now have held-HTTP browser coverage, but still need real-backend/device acceptance. Companion controls are implemented in Sharing, not claimed as full assistive-technology or device acceptance.
- Test real map tiles, real GPS denied/weak/stale/recovery, server-confirmed acceptance during navigation, assignment transitions/completion, live sharing expiry/revocation/reconnect and priority-device behavior on authenticated devices.
- Perform full phone/tablet/desktop visual and assistive-technology acceptance, not only local browser geometry checks.
- Only then reverse-reference V1 dependencies, publish the deletion inventory, remove obsolete V1-only code/tests and redirect old bookmarks preserving query/hash.

No files have been deleted as obsolete. The user explicitly authorized committing and pushing the current verified opt-in implementation before continuing the remaining work. This checkpoint does not sign off the complete replacement or authorize V1 retirement.
