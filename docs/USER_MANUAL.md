# Borobiya — User Manual

> **For end users (requesters, rescuers, admins).** Step-by-step instructions with a few real UI captures and remaining `[Screenshot: ...]` placeholders. Captures of unverified flows must not be presented as evidence that an API, live map, rescue dispatch, or physical device worked.

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [Access & Requirements](#2-access--requirements)
3. [Registration](#3-registration)
4. [Login](#4-login)
5. [Forgot Password](#5-forgot-password)
6. [Onboarding After Admin-Created Account](#6-onboarding-after-admin-created-account)
7. [Theme](#7-theme)
8. [Map Basics](#8-map-basics)
9. [Search — Planned](#9-search--planned)
10. [Routing & Navigation — Partially available](#10-routing--navigation--partially-available)
11. [Live Location Sharing](#11-live-location-sharing)
12. [History Sharing](#12-history-sharing)
13. [Active Devices & Priority Device](#13-active-devices--priority-device)
14. [SOS — Requesting Help](#14-sos--requesting-help)
15. [SOS — Admin Dispatch](#15-sos--admin-dispatch)
16. [SOS — Responding as Rescuer](#16-sos--responding-as-rescuer)
17. [Mission Statuses During Rescue](#17-mission-statuses-during-rescue)
18. [Cancellation — Partially available](#18-cancellation--partially-available)
19. [History & Rating](#19-history--rating)
20. [Admin — User Management](#20-admin--user-management)
21. [Admin — Categories & Incidents](#21-admin--categories--incidents)
22. [Troubleshooting](#22-troubleshooting)
23. [Quick Reference](#23-quick-reference)

---

## 1. Introduction

**Borobiya** helps you share your live location with trusted contacts and request/receive emergency rescue coordinated by an admin. Works on browser and Android, even on a local network without internet (if your organization runs the local server).

Roles:

- **User** — shares location, sends SOS, rescues others.
- **Admin** — manages users, categories, incident types, dispatches rescuers.

---

## 2. Access & Requirements

- **Web:** Open `https://borobiya.yourdomain.com` (or `http://borobiya.local` on LAN) in Chrome/Firefox/Edge. The public home (`/_public/landing`) introduces the available companion, optional location-sharing and SOS flows and links directly to registration/login; it is not a live map. **وضعیت سرور** (`/_public/health`) probes only the same-origin API when opened or retried and does **not** certify map tiles, GPS, realtime sharing or rescue availability.
- **Android:** Install APK `Borobiya.apk` → allow Location + Camera. No Play Store required if sideloaded.
- **Location permission:** Allow “While using app” (browser: Allow Location prompt).
- **Offline note:** Map still loads offline on LAN; SOS/admin alerts need LAN connection to server.

---

## 3. Registration

1. Open the standalone **Login** screen (it has its own brand/home link and appearance toggle rather than the signed-in app bar) → click **Create account**.
2. Fill:
   - **Username** — 3–30 chars, lowercase letters/digits/underscore only (e.g., `ali_123`).
   - **Password** — 8–1024 characters, include a letter and a decimal digit (Persian-script characters are accepted).
   - **Confirm Password** — same as password.
   - **Security Questions** — pick **5 different** questions from the list, type your answers.
     - Answers are **case-insensitive** (e.g., “Tehran” = “tehran”). Trim spaces.
3. Click **Register**.

[Screenshot: Register form with 5 question pickers]

> ⚠️ If you see “Duplicate question” error, pick a different question in the dropdown.

---

## 4. Login

1. Open **Login**. This full-height account screen has a small brand/home link and theme control, not the signed-in app bar or footer.
2. Enter **Username** + **Password** → **Sign in**.
3. Rescuer/user accounts open the full-screen **Map** (`/_user/map`) by default; admin accounts open user management. If your account was created without security questions, first complete **Security Questions** (§6). An explicit, safe return link to another page still takes precedence.

To sign out, open the account menu in the top bar (or the map's top-left menu), select **خروج از حساب**, and confirm **بله، خروج از حساب**. Choose **انصراف** (or dismiss the dialog) to stay signed in.

**Login form, before entering credentials** (desktop and phone widths):

![Persian login screen at desktop width: empty username and password fields, recovery link, sign-in button and create-account link.](./screenshots/login-desktop.png)

![Persian login screen at phone width: empty username and password fields, recovery link, sign-in button and create-account link.](./screenshots/login-mobile.png)

These are captures of the **production client build** at `/_auth/login` in headless Chromium 141 (1280 × 800 desktop; 390 × 844 phone viewport, full-page image 390 × 959). No credentials were entered, no API/database was running, and neither sign-in nor the post-login map is verified by these images. These screenshots predate the self-hosted Vazirmatn font; Persian text may use this environment's fallback and can differ from the current build, which now bundles Vazirmatn for devices without it installed.

Errors:

- **Invalid credentials** — wrong username or password.
- **Account inactive** — an administrator can reactivate the account on the Users screen. An inactive account cannot sign in, and deactivation revokes its existing sessions.
- **Account suspended** — a separate persisted suspension flag prevents login even if the account is active. Rate limits alone do **not** automatically suspend accounts. Contact the service operator; this build has no admin unsuspend control or automatic 24-hour unlock.
- **Already authenticated** — you are already logged in; go to the Map.

---

## 5. Forgot Password

1. On Login → **Forgot password?**
2. Enter your **Username** → **Continue**.
3. Server shows **3 of your 5** questions (random, server-chosen) — answer them.
4. If all 3 correct, you get a **10-minute window** to set a new password.
5. Enter **New Password** + **Confirm** → **Reset** → login with new password.

[Screenshot: Forgot — step 2 answer 3 questions]

> Answers are compared case-insensitive; leading/trailing spaces ignored.

If answers fail: try trimming/lowercasing, verify you picked correct questions at registration.

---

## 6. Onboarding After Admin-Created Account

If admin created you (`mustCompleteSecurityQuestions` flag):

1. On first login you see **“Complete security questions to continue”** — you cannot use other pages until done.
2. Select **5 unique** questions + answers → **Save**.
3. The authenticated map (`/_user/map`) becomes available; an admin-created user must complete this step before opening other user pages.

[Screenshot: Complete security questions forced screen]

---

## 7. Theme

- Use the account menu in the top bar, or the map's top-left menu, to choose **System**, **Light**, or **Dark**.
- The app and MapLibre view follow the resolved theme; style changes retain the current map instance and camera.
- The preference is stored in local browser storage. Tehran rendered on the target VM, but total light/dark switch latency has not been measured in a live browser. The configured 150ms value is the paint transition, not an end-to-end SLA; see P1-M1 in [`PROGRESS.md`](./PROGRESS.md#phase-1-acceptance-follow-ups).

[Screenshot: Theme menu + light and dark map]

---

## 8. Map Basics

Open **Map** (`/_user/map`) for the full-height MapLibre view. It is the user home screen after login; the former dashboard address now redirects here. Sharing lists and broadcaster-device choices are on **Location Shares** (`/_user/location-shares`); outgoing live-location updates begin automatically only while a live share, trip, or mission is active. The map starts at the configured offline region and follows the selected app theme. After you allow GPS, the authenticated full map automatically shows your private live position as a blue crosshairs target with a soft halo (not a destination pin), and centers on its first fix (unless you already moved the camera).

- **Pan:** drag the map.
- **Zoom:** scroll/pinch the map (the companion map no longer shows the `+`/`−` buttons; other embedded maps retain their zoom controls).
- The compass arrow remains MapLibre's native control, now in the action rail alongside the SOS and recenter controls. Tap it to return north-up, or drag it to rotate/pitch. The map scale remains visible.
- If map settings are unavailable, the view uses safe default bounds and zoom. Map resource errors show a retry toast; previously cached resources may still be displayed.
- The first map visit needs the local Map Server. The browser cache stores map resources after a successful load on secure origins (HTTPS or localhost); already-loaded tiles also remain in MapLibre's in-memory cache for the current page session.

**On this screen:** the map has no app bar or redundant page title. The icon button at the physical top-left opens a sidebar with page links, your account, theme settings and confirmed logout; tap outside it, press Escape/Back or use Close to dismiss it. Phones keep the map full-screen: choose Missions, Trips, Sharing or History at the top; Search, History and Companions open as full-screen dialogs. Missions and History are unavailable during active trip navigation; Trips and History are unavailable during an active mission. Sharing and the offer bell remain accessible in either state. Accepting an offer during a trip first asks explicitly to end the trip; if acceptance fails the trip is not restored. Scroll each dialog's content below its fixed title; its complete controls and results use the available width rather than a smaller nested card. Tablet/desktop keep the full map-side panels. The recenter icon near SOS centers the map on your own private GPS fix; the compass arrow above recentering returns the map to north-up. If a fix is still pending, tapping it waits for the next one; after permission/error, tapping it retries. If your position is outside the installed offline map region, it cannot be centered and the control explains why. Opening the map only watches GPS locally while it is visible; logging in or opening the map does **not** record location history or share your position. A live share, active trip, or active mission starts the appropriate publisher automatically; stopping the activity ends its recording unless another permitted activity remains. Leaving the map, signing out or changing accounts stops the private map watch. Turning off map companion *visibility* does not stop an outgoing share; revoke that share under **اشتراک‌های من** to end it.

- **جست‌وجوی مکان** — open Search from the bottom-right button beneath SOS in any phone map tab for a full-screen dialog (or use the search panel on tablet/desktop). Search the current viewport by default, or switch to the whole installed offline map (moving the map returns to viewport search); up to 30 top results in the chosen area are listed. Press the map-marker button **next to the search field** (labeled «نمایش همهٔ نتایج روی نقشه»; icon-only on narrow phones) to close the phone dialog and show all results as numbered amber POI markers in a fitted map view. Tap a marker, or focus it and press Enter/Space, to select that place and automatically open its details; the selected POI becomes a purple pin and the other hits remain available on the map. Choose a listed result instead to close the phone dialog, move the map to its location, show its purple pin above the details sheet, and open the same place-details bottom sheet with name, address, type and coordinates. Use the header **گزینه‌های مقصد** menu to copy destination coordinates (latitude, longitude) or a resolved destination address; if the address is still unavailable, its copy action is disabled and a failed lookup can be retried. On HTTP or without clipboard permission, select the text shown in the menu to copy manually. The separate info/address disclosure is gone because start/end address rows are already in the planner. The header **X** asks for confirmation before deleting the destination and route: choose **حذف مقصد و مسیر** to remove them, or **انصراف**, Escape or Back to keep them. Use Escape/Back or the return-to-map action from the planner to dismiss it **without** deleting the route. The pin remains available to reopen it by tap/keyboard. Search results are kept when you reopen Search. After showing them on the map, pan or zoom to search the new visible area automatically: results outside the changing bbox disappear from both the list and map during the gesture, before the new search begins; up to 30 top results for that bbox replace the pins when the search completes. During a pending or failed refresh, only earlier results still inside the new bbox may remain, with a status and retry. On phones, after closing a place sheet, use **همهٔ نتایج** on the map to fit the current-bbox POIs back into view without reopening Search. Tapping a map POI keeps your current zoom rather than forcing a close-up. Editing the query, explicitly changing search scope or signing out clears the old POIs; moving the map removes out-of-bbox POIs and replaces the visible-area results. Personal trip destinations outside the installed offline bounds cannot be selected; mission incidents and intermediate stops may lie outside that coverage, where offline tiles/routes may be unavailable. In Missions, selecting a result proposes an intermediate stop, which requires confirmation and never replaces the incident. From Sharing or History, choosing a place opens its trip planner in Trips; dismissing Search without choosing returns to the original tab. On short screens, scroll the dialog or the detail sheet instead of shrinking their contents.
- **تاریخچهٔ مسیر / پخش حرکت** — on phones open History from the dock into a full-screen, scrollable dialog. Its full-size playback controls are visible immediately; Close/Escape returns to the map. A direct link to shared history also opens the controls. On wider screens the in-flow/side panel is available when the History mode is selected. Pick your own track or a companion's grant, choose 1/7/30 days or type a window, then scrub or play at 1×/4×/16×/60×. For a typed window, **نمایش** checks both dates before replacing the map track; an invalid, reversed or future-start range identifies the field to fix and keeps the previous valid track visible if one exists. Pressing **نمایش** again on an unchanged preset retries its exact original range, even across a daylight-saving clock change. The grey dashed line is the whole recorded path, the solid one is what has been played, and the caption says when the server sampled the window (`maxPoints`) rather than showing every point.
- **همراهان** — the companion card sits at the bottom-left of the desktop map (below the other side panels), stacks below the map on tablets, and opens as a full-screen dialog on phones. Broadcast/GPS errors and device-priority warnings appear in a framed, high-contrast alert inside this card (open «همراهان» on a phone to read it); check GPS permission, connectivity or the chosen device; an active activity retries automatically. It lists authorized companions; it does **not** start or stop your outgoing broadcast. Its **اشتراک موقعیت** action opens the recipient form full-screen on phones and as a bounded, scrollable dialog on tablet/desktop. Device settings remain on their dedicated page. A switch hides/shows **incoming** companions' initial-based profile avatars on this map without stopping the connection or outgoing sharing. Each avatar is a compact 32px portrait inside a 44px keyboard/touch target; tap it to open the companion's bottom sheet without moving the map. Or choose a positioned companion from the list to close the phone modal, center once (if within installed offline bounds), and open the same sheet. Waiting-for-position list entries cannot be selected. The sheet shows the granted username, available **public** profile category/rating/online state, shared coordinates, GPS accuracy and fix freshness/time, plus a local-map reverse-geocoded address when available. There is no companion photo or private contact profile in the share contract; the avatar uses the username's initial and unavailable details are identified as such. A last known position with unknown timestamp is labelled old/unknown; a silent peer greys after 45 seconds, then disappears after 30 minutes of silence. Hiding companions, losing the share or changing accounts immediately removes the selection and its details. If a list read fails, the panel says so and offers a retry. A peer outside the installed offline region can still be opened for details, but the map cannot center on it and the list reports that limit.

- **انتخاب مقصد و مسیر** — hold a point on the map to select and center it without changing zoom; the destination sheet leaves the map visible. Its address rows may show a provisional origin when GPS is weak. **ارسال** opens the device's share dialog for a link to the selected point (not a live-location grant); if unavailable, the app tries to copy the link, then offers selectable text if copying also fails. **سفر** opens the Travel plan with approximate distance/time and the current transport and route; estimates have no live traffic data. To plan from somewhere other than your GPS position, choose **انتخاب مبدأ روی نقشه** (or **تغییر مبدأ روی نقشه**) in the destination/Travel sheet. Move the map under the fixed pin and confirm, or switch to **لمس نقشه** to select directly; the close button and Escape cancel without changing the previous origin. The sheet labels the result **مبدأ دستی** and reverse-geocodes that point even without GPS. **بازگشت به مبدأ GPS** removes the manual preview and recalculates from your device, or waits for a fix. GPS movements do not overwrite a manual preview; changing transport keeps it, while selecting a new destination or signing out clears it. The map's manual-origin marker is not your live location. **انصراف** in Travel returns to the destination sheet without deleting the point. The header **X** is different: it asks for confirmation before removing the destination and route. On phones the Search/History/Companions dock stays below the route sheet; SOS, route choices and map controls remain accessible. Open Companions to reach the full-screen location-sharing form without deleting the destination.
- **انتخاب مسیر یا وسیلهٔ دیگر** — from Travel, **مسیرها** opens its own route-choice sheet; the **انتخاب مسیر** icon beside SOS also opens it for the selected destination. Each route card shows approximate time and distance. Tap a card to *preview* its line and metrics, then use **تأیید مسیر** to commit it and return to the planner. **بازگشت**, the header Back button or Escape cancels the preview without changing the selected route (provided the route batch has not changed). If guidance was active when you opened route choices, it pauses for editing; resume from the planner. **وسیلهٔ حرکت** opens a *separate* transport-choice sheet, not an inline expansion in the Travel card. Select car, bicycle or walking, then **تأیید وسیله** to recalculate routes for a changed mode; Back/Escape or **بازگشت** keeps the original mode. A newly calculated route may offer only one option.
- **راهبری مسیر روی نقشه** — from Travel, choose **شروع سفر** when planning from GPS. If the preview starts from a manual origin, the action says **شروع راهبری از GPS**: the preview is discarded and a new route is calculated from your real position; it never starts live guidance at the chosen point. Without any GPS fix, the action says **شروع و انتظار برای GPS**: the app records the request and waits for positioning/routing before following a route. A weak fix likewise cannot produce reliable follow guidance until the route and position are usable. It does not invent a speed or arrival time while GPS is stale/weak, a route is missing or replanning is in progress. The compact guidance card shows your **current GPS speed** in km/h (only for a fresh, sufficiently accurate speed reading), **حد مجاز** as unavailable (the offline routing graph has no verified legal speed-limit source), and **approximate time remaining** from route progress. These are not traffic-aware arrival promises; follow posted limits and road signs. **ویرایش سفر** pauses guidance and returns to Travel without deleting the route; **پایان سفر** stops guidance and clears the destination/route, rather than merely returning to Travel. The on-screen buttons are short to fit one row; their accessible labels spell out the full actions. On a phone this is a compact bottom sheet replacing the three-item map dock while leaving the map visible. Tap **جست‌وجوی مکان** in that sheet to search the visible map or installed map library; scroll the results and choose a place to open its planner. **نقشه** frames current results as numbered selectable pins, pauses GPS camera following, and keeps pins until recenter/follow (or starting/ending a trip). Close the full-screen Search dialog with its X, Escape or Back. SOS and other map controls remain accessible. When a sufficiently accurate fix places you near the destination (roughly 25 m), guidance stops, the route clears, and a confirmation dialog names the destination and reminds you to verify your surroundings. An in-app chime may sound if the browser permits it; the dialog stays visible if audio is blocked. Dismiss it with **متوجه شدم**, Escape or Back. GPS proximity does not prove the entrance is accessible or the area is safe.

**Map points:** the same visual vocabulary is used in Dispatch and the user map: **!** marks an SOS (also the fixed mission destination), **A/B** mark a planned route start/end, numbered squares mark intermediate stops, **✚** identifies a mission helper and **+** a qualified nearby responder; requester/director marks show their own initials. These shapes and letters supplement color. Each selectable DOM point has a full screen-reader label. Dispatch shows only severity-colored incident points until one is selected; then its incident type appears beside it and qualified nearby responders show their usernames. No repeated incident/severity labels or persistent key occupy the map. In Trips the route points are visibly labeled «مبدأ» (or «مبدأ دستی» for a manual preview) and «مقصد». In an active Mission the incident is «حادثه», your own authorized shared responder point is «خودم», and an authorized center broadcast is «مرکز»; the center is absent when sharing is off or permission is withheld. When route pins or companions share an exact coordinate, their touch targets spread apart while private GPS stays anchored to its fix. In Dispatch, nearby responders cluster as a numbered point: tap to zoom; at maximum zoom the named responder list remains selectable. Tapping overlapping SOS/responder points opens a bounded choice list so one cannot mask another. Dispatch responder points are verified suggestions' *last recorded* positions, not live tracking; manual search never exposes coordinates.

**Current scope:** private own GPS, live companion markers, place search, reverse-place lookup, private point navigation and history playback are on the map. Broadcasting (geolocation → socket) still needs a separate explicit action; mission-specific route planning uses the same full-screen map canvas in Missions mode. Mission search results can only be explicitly added as intermediate stations, never replace the incident.

[Screenshot: Full-height map view — requires an authenticated session]

---

## 9. Search — Planned

A unified, site-wide Search page remains planned. Map place/address search is available in the **جست‌وجو** tool on `/_user/map` (see [Map Basics](#8-map-basics)); reverse-place lookup is available by selecting a point on that map. Username search is available in the location-sharing recipient picker.

---

## 10. Routing & Navigation — Partially available

The accepted offer remains on the single full-screen map. On an active mission, open **مأموریت‌ها** (`/_user/map?tab=missions`) and choose **رفتن به محل حادثه**. The map retrieves the incident for your assigned active mission, including after a reload. Choose **خودرو** (car), **دوچرخه** (bicycle), or **پیاده** (foot); then select **اجازهٔ موقعیت و دریافت مسیرها** to allow GPS and ask the local offline routing gateway for routes. Without location permission, the incident remains visible but no starting point or route can be calculated. You may refresh your location and retry, switch transport, and choose any offered route to preview it on the map. Before requesting a route you may add up to six intermediate stops by enabling map-point selection and clicking the route map, or by typing valid WGS84 latitude/longitude. The list can be reordered by drag-and-drop or the accessible up/down buttons, and stops can be removed. The **بهینه‌سازی ترتیب ایستگاه‌ها (TSP)** switch asks the *local* OSRM graph to reorder only intermediates; A (your position) and the incident stay fixed. After routing, the A-to-incident slider reads out each visited stop in the returned order. Editing stops clears stale route choices; stop navigation before editing. Multi-stop and optimized routes may offer only one option. These route-stop edits are temporary and do not change the incident, mission or SOS record. Distance and time are approximate estimates, not traffic-aware arrival promises. The local road graph may return only one option (or none); when separately staged offline terrain tiles cover the *entire* chosen route, estimated ascent/descent appears with a Mapzen/Tilezen source-credit link. For bicycle and walking routes an approximate elevation chart also appears in each available route card, with start/end and low/high text; the car card shows ascent/descent without a chart. Otherwise elevation is explicitly unavailable for that route and no chart is drawn. Up to three cards show the alternatives OSRM actually returned, which can be just one. The OSM road graph alone does not provide elevations. Terrain estimates are not safety-grade. Choose a route and select **شروع راهبری** (Start Navigation) to follow your live GPS position with a transport-specific camera and route-direction bearing. **توقف راهبری** (Stop Navigation), signing out, or ending the mission stops the foreground navigation watch. Closing the route panel or switching to Sharing keeps mission guidance active; use Stop explicitly before changing route choices. You must stop before switching routes or transport. This is map-follow guidance, **not** spoken turn-by-turn instructions or a guaranteed ETA. In the mission map, **موقعیت اعضای مأموریت** shows separate requester, rescuer and admin markers. The requester sees the same panel on the selected accepted request in **سوابق درخواست‌های من**; the admin sees it for the selected accepted request in **مرکز پایش و اعزام**. The map frames the first arriving markers and **نمایش همهٔ اعضا** recenters all visible ones. The rescuer’s mission-room location is shared automatically for the entire verified active mission, subject to device GPS permission; there is no manual mission-sharing toggle. The requester also publishes automatically during an active mission; no manual general broadcast is needed. Signing out, disconnecting, denying GPS permission or ending the mission stops the rescuer publisher; switching map tabs does not. The map's position label says **موقعیت تازه** only for a fix received in the last 30 seconds; **اشتراک آغاز نشده** or **موقعیت قدیمی** does not mean the person is offline. The separate **اتصال درخواست‌کننده/امدادگر** badges show socket-session presence (with a five-minute disconnect grace period), not GPS consent. No earlier positions are replayed when opening the panel.

---

## 11. Live Location Sharing

### Share

1. Open **اشتراک موقعیت** (`/_user/location-shares`) → **اشتراک تازه**. You can also open the recipient form from **همراهان** on `/_user/map`.
2. Search for a username (at least two characters), optionally filter to online accounts, and select one or more companions.
3. For a live share, choose a duration preset or slider value (15 minutes–30 days), or **تا وقتی خاموش کنم** for an open-ended share that you must revoke yourself.
4. Add an optional note and press **اشتراک‌گذاری**. If the server requires a broadcaster device because multiple sessions are active, choose one in **کدام دستگاه موقعیت بفرستد؟** and press **ادامه**.
5. A live grant starts outgoing GPS updates automatically on the selected device, subject to permission and connectivity. Revoke the grant to stop it. History grants only grant access to already recorded points and never start GPS. There is no manual broadcast button.

[Screenshot: Share dialog with companion picker and live-duration presets]

### Manage

- **اشتراک‌های من**: review your outgoing live shares and choose **لغو** to confirm revocation. Server-side authorization stops new access after revocation; a recipient's already displayed last position may remain until its map receives the end notification or refreshes. Closing a grant does not erase positions already seen or copied by a recipient.
- **از دیگران**: review incoming live shares and history grants. For a received history grant, **پخش در نقشه** opens its playback on `/_user/map`.

### Live Updates

- With an active broadcast and a usable GPS fix, the selected device sends throttled Socket.IO updates (the client interval is 4 seconds); a stationary active watcher sends keepalives. This is not a guaranteed delivery rate: GPS, browser backgrounding, network and device priority can interrupt it.
- Authorized companions on **`/_user/map`** can see the last received fix. Revocation stops server-side access to new updates; timed grants expire at their deadline and a server maintenance sweep runs approximately every minute. Connected maps handle an end event, and the companion list also rechecks active grants; a disconnected/stale map is not guaranteed to remove a cached marker instantly. Check the share list and refresh the recipient map if its display seems stale.

---

## 12. History Sharing

1. Open **اشتراک موقعیت** (`/_user/location-shares`) → **اشتراک تازه** → **تاریخچه مسیر**.
2. Select companions, choose a recent-window preset (1, 6, 24 or 72 hours, or 7 days) or set **از زمان / تا زمان** within the server's configured maximum share window, and optionally set **حداکثر تعداد نقاط**. This grants access to recorded points in that window; it does not start live broadcasting.
3. Press **اشتراک‌گذاری**. Recipients find the grant under **از دیگران** → **پخش در نقشه**; on `/_user/map` they can choose **مسیر همراهم** in the **تاریخچهٔ مسیر** panel, then scrub, refresh or play at 1×/4×/16×/60×.

[Screenshot: History share date picker + polyline playback]

> Recorded points older than the configured retention window (90 days by default) are pruned by a daily server job; deletion is not instantaneous at the cutoff and a server failure may delay it. Owners can revoke a history grant under **بازه‌های تاریخچه** on `/_user/location-shares`; this removes access, **not** copies already seen or the underlying recorded history.

---

## 13. Active Devices & Priority Device

If your account has multiple active sessions (for example, phone and laptop), a **live-share creation request** without a broadcaster-device choice may be rejected. The sharing form then opens **کدام دستگاه موقعیت بفرستد؟**; select one of the listed sessions and press **ادامه** to retry that grant. This choice pins the broadcaster for the grant; the live grant automatically starts GPS on that device while it remains active. The SOS rescuer flow does not use this live-share chooser.

Manage the broadcaster on **`/_user/location-shares`**: choose the **اشتراک‌های من** tab, then choose a device beside each live recipient and press **اعمال**. A confirmation lets you assign the current device to all eligible live shares; partial failures are reported. The **از دیگران** tab lists live and history access others gave you. Expired shares cannot be silently restarted through the device selector.

See **`/_user/devices`** for the account's **currently signed-in sessions**, their device labels, connection status, last activity and last credential-exchange IP. IP is not a verified physical location. To end another session, press **پایان نشست** and confirm; its access token and live socket stop working. If it was broadcasting, check the affected share pins afterward. Use **خروج** in the account menu to end this current session. Sessions that already logged out are not shown as login history.

Two things these controls will not do, both of them deliberate:

- **It does not extend a share.** Changing the device of a timed share keeps the expiry exactly where it is; if it were to run out in under a minute, the change is refused and you are told to open a fresh share instead.
- **It lists live sessions only.** A device you have logged out of is absent rather than shown as “offline”, and a share still pinned to a device that just left keeps showing that id as “no longer in the list” until the server re-points it (or you choose a new one).

In a native (Android) build the device column is filled from the platform: brand and model, e.g. `Samsung Galaxy S23`. The name **you** gave your phone in its own settings is never sent — it is personal data, and on recent iOS it is a generic string anyway. If the platform cannot be read at all, nothing is sent and the label is derived from the browser instead, so a login is never refused because a device name could not be read.

---

## 14. SOS — Requesting Help

> **Current status:** Requester SOS filing and optional photo upload are implemented across API and client (`POST /_user/sos/requests`, `POST /_user/sos/requests/:id/photo`). The global SOS button opens the request sheet; admin `sos:new-request` broadcast, participant/admin signed-photo read-back, requester SOS history and rescuer mission history are also implemented. Live API, target-VM and device acceptance are not established by this manual.

### Big red SOS button

- Always visible across all authenticated screens after security-question onboarding: floating **SOS امداد** red button in the corner.

### Steps

1. Tap **SOS امداد** from an authenticated screen after completing security-question onboarding to open the bottom sheet; the old Dashboard URL redirects to Map.
2. Fill:
   - **Severity (`شدت حادثه`):** `کم‌خطر` (Low) / `متوسط` (Medium) / `بحرانی / فوری` (High).
   - **Incident Type (`نوع حادثه`):** loaded live from `/_public/incident-types` (configured by an administrator).
   - **Description (`شرح وضعیت و نیاز امدادی`):** 10–500 characters describing the emergency.
   - **Location (`موقعیت حادثه`):** automatically probes device GPS (`isManual: false`), or tap anywhere on the embedded map / drag the red pin / enter `lat` & `lon` coordinates (Persian or Latin digits) if GPS is unavailable (`isManual: true`).
   - **Photo (`تصویر صحنهٔ حادثه`, optional):** **ثبت با دوربین** (rear camera hint) or **انتخاب از گالری** — JPEG, PNG, or WebP up to 5 MB.
3. Tap **ارسال درخواست امداد فوری** → files the SOS (`status = pending`) and returns your tracking ID; if a network error interrupts optional photo upload after the SOS row is created, **تلاش دوباره برای ارسال تصویر** retries only the photo upload without creating a duplicate emergency request.

[Screenshot: SOS form with severity + map picker + photo]

> After sending, you can **track** your SOS in **History** or watch map for incoming rescuer.

---

## 15. SOS — Admin Dispatch

> **Current status:** The admin SOS queue, candidate picker and dispatch endpoint are live. VM and physical-device acceptance still require verification.

*Admin only (`/_admin/dispatch`).*

1. New SOS appears: **pulsing red marker** + sidebar alert with severity color.
2. Click an SOS → the existing map focuses the incident, then frames it together with up to 10 qualified nearby rescuers when their recorded positions arrive. Teal dots (username labels where space permits) distinguish rescuers from severity-colored SOS markers; **these are last recorded locations, not live positions**. Use **حادثه و امدادگران** to reframe both or the map button beside a rescuer to focus that dot. If none has a verified position, the map says so; switching SOS requests clears the former SOS's dots.
3. For a known username, enter at least two characters in **جست‌وجوی امدادگر با نام کاربری** and press **جست‌وجو**. This deliberate manual lookup can include active, free accounts without GPS or the matching category, but it never reveals their saved position or distance and does **not** add them to the map. Clearing the search and searching restores the nearest qualified list. Missing accounts may be inactive, suspended, busy or the requester; manual dispatch with missing GPS/specialty requires separate confirmation, and the server still rechecks availability.
4. Each responder shows **distance, rating, category, last active**. Select multiple responders across searches; chosen usernames remain listed as removable chips until you switch SOS requests or dispatch.
5. Select **one or more** → **Dispatch**.
6. Rescuers receive **proposal** (bell icon) instantly.

[Screenshot: Admin alert + nearest responders list]

If rescuer cancels later, you see **red flash “NEEDS REPLACEMENT”** → re-dispatch to next candidates.

---

## 16. SOS — Responding as Rescuer

> **Current status:** The proposal inbox and accept/decline actions open from the map bell (not a separate page). After acceptance, the inbox links to the **Missions** mode on the same full-screen map. This mode implements route preview, foreground GPS-follow navigation, explicit status controls and automatic rescuer mission-room location sharing. A map position badge shows fix freshness, not guaranteed human presence; live browser/VM acceptance remains open.

### Inbox

- **Map bell icon** with pending count → open the right-hand sidebar, choose an offer or select **بررسی همهٔ پیشنهادها**. On other pages the top-bar bell takes you to the same map workspace. The old `/_user/proposals` address redirects to the map. Select an offer to see its incident and requester, description, incident coordinates, and photo (if attached). Choose “محاسبهٔ فاصله با اجازهٔ شما” for an optional straight-line distance; it is **not** a travel-time estimate. The photo uses a short-lived participant-only URL; you can request it again if it expires.

### Rules

- You see **multiple proposals**, but can **accept only ONE** at a time.
- If `On Mission`, no new proposals come in (until you complete/cancel).

### Accept

1. Tap **Accept** on a proposal.
2. Confirm the decision; other proposals auto-decline after acceptance.
3. The accepted mission ID is shown. Open **مأموریت‌ها** on the same map for incident location, route preview, explicit GPS-follow navigation and mission status controls that remain available after a reload.

[Screenshot: Proposal inbox + Accept]

---

## 17. Mission Statuses During Rescue

The authenticated rescuer advances an active mission through ordered status controls. A GPS fix does **not** automatically change the mission step. The requester and admin can view the server-timestamped status timeline; foreign mission histories are not visible.

Rescuer opens **مأموریت‌ها** (`/_user/map?tab=missions`) and taps the next-stage button below the five-step progress row. Only the assigned rescuer can update the mission; each button becomes available after the server confirms the preceding step. The route button and GPS navigation do not advance the status:

| Step | Status | When |
|------|--------|------|
| 1 | **On the way** — `در راه` | Tap **شروع حرکت؛ در راه هستم** after beginning the journey |
| 2 | **Arrived** — `رسیده به محل` | Tap **به محل حادثه رسیده‌ام** after arriving (not GPS-triggered) |
| 3 | **In Progress** — `در حال امدادرسانی` | Tap **امدادرسانی را آغاز کردم** |
| 4 | **Completed** — `پایان یافته` | Tap **امدادرسانی پایان یافت** when done |

If an update fails or its result is uncertain (including an HTTP 409 conflict), use **تازه‌سازی وضعیت** to read the server before trying the next button; the prior step is not optimistically marked complete. Completion displays a confirmation and removes the active mission. Each committed update appears as a timeline to the requester and admin. If the mission timeline’s Socket.IO connection fails, an authenticated read-only event stream checks for changes roughly every 15 seconds and asks the page to reload its authorized timeline. It may be delayed; it does not share GPS or replace the mission-location socket. Reopen or retry the timeline if both transports are unavailable.

[Screenshot: Mission timeline with 4 steps]

---

## 18. Cancellation — Partially available

> **Current status:** A requester can cancel a newly submitted request *before a rescuer accepts* from the SOS confirmation sheet. A rescuer can cancel an active mission from `/_user/map?tab=missions` (also accessible after reload). Requester cancellation also works after an accepted mission (T3.6.4). Requester SOS History is now live at `/_user/sos-history` (T3.7.1). The admin replacement alert is live (T3.6.5); the dedicated re-dispatch workflow polish (T3.6.6) remains open.

### If you are the requester (need to cancel SOS)

1. Immediately after submitting, choose **لغو این درخواست** (Cancel this request) on the SOS confirmation sheet. If you already closed the sheet, open **درخواست‌های من** (`/_user/sos-history`) and select the request; the same reason/confirmation dialog is available for pending, dispatched and accepted requests.
2. **Must select reason:**
   - Need no longer exists
   - I resolved myself
   - Someone else helped
   - Sent by mistake
   - Other (→ type custom 10–200 chars)
3. Read the warning and select **تأیید لغو درخواست** (Confirm cancellation). The SOS is marked `cancelled_by_requester`, pending offers are withdrawn, and any accepted active missions are stopped safely with their rescuers released unless they have another active mission.

### If you are the rescuer (cannot continue)

1. Open **مأموریت‌ها** (`/_user/map?tab=missions`), then in your active mission choose **بیشتر → قادر به ادامه نیستم** (More → Unable to continue).
2. **Must pick reason:**
   - Physical inability to reach
   - Vehicle breakdown
   - Personal emergency
   - Insufficient expertise
   - Unsafe conditions
   - Other → (requires custom text, **needs admin approval** if “other”)
3. Read the warning and **confirm** → your mission stops, you become eligible for another offer, and the server sends an urgent event to the admin room. The dispatcher sees an urgent admin-only alert; this does **not** re-dispatch by itself.
   - Do this rarely: max 3 requests/hour; the third cancellation in a UTC day is flagged for review. “Other” additionally needs admin approval of the reason.
   - If the server reports a status conflict, Confirm stays disabled. Use **تازه‌سازی وضعیت** inside the dialog; only a successful read of the still-active mission permits another attempt. If the mission changed, close the dialog and review the new mission before confirming anything.

[Screenshot: Cancel with reason picker — requester vs rescuer]

### Admin view on rescuer cancel

- An authenticated admin receives a red flashing **NEEDS REPLACEMENT** alert with a **مشاهده و اعزام** (View and dispatch) link. The alert sounds three high-priority notes unless muted or blocked by browser autoplay. The visual warning is always present even without sound.
- Open the linked SOS in `/_admin/dispatch`. A `cancelled_by_rescuer` request stays in the pending queue after reload, with a red badge and explanatory detail panel. If another rescuer is still active on the request, do not re-dispatch: the console first checks the server’s authoritative status and keeps dispatch disabled.
- The cancellation banner may show the rescuer’s **last-known** location and a review-required flag (admin only; this is not a live location feed). Select eligible responders in the existing nearest-responder panel and dispatch; the live notice clears after success. Dismissing the banner does not remove the request’s replacement badge. Re-dispatch workflow polish remains T3.6.6.

### No automatic SOS timeout or escalation

The current server does **not** automatically expire a pending SOS after 24 hours or send an admin alert after six hours `on_the_way`. The `expired` status exists in the shared contract, but no such scheduler is running. Use the request history to check the actual status and the reason-gated cancellation action if the request should be withdrawn. **For an emergency, contact local emergency services directly; do not wait for this app to escalate or time out a request.**

---

## 19. History & Rating

> **Current status:** Both history pages and the rating API are live. The requester's rating is saved once per completed mission; the rescuer's cached average is used when distance ties are broken in nearest-responder dispatch.

- **Request History** (`/_user/sos-history`): your SOS requests, status, saved incident location, secure evidence image, reason-gated cancellation, and a selectable timeline for each mission. Reopen a request after closing the SOS sheet; foreign request links cannot display other people’s data.
- **Mission History** (`/_user/mission-history`): paginated missions you served, recorded status and cancellation reason, requester stars (if given) and the server-timestamped timeline. The current active mission remains at `/_user/map?tab=missions`. Links to another person's mission are refused without showing their details.

### Rating

- Open **Request History** and choose a request, then select a **completed** mission. Choose 1–5 stars, optionally add up to 500 characters, and select **ثبت امتیاز**. The saved score appears on your request and the rescuer's mission history. Each mission accepts only one rating; if another tab submits it first, refresh to see the score already stored. Ineligible missions do not show the rating form.
- The rescuer's cached average (`users.avg_rating`) affects future dispatch distance ties; individual comments are not displayed to other users.

---

## 20. Admin — User Management

*`/_admin/users`*

- **List:** Search by username, filter active/inactive and assigned/unassigned responder category; paginate. The table shows username, role, categories, active status and join date. There is no suspension filter here.
- **Activate/Deactivate:** Use the row switch and confirm. Deactivation blocks new login, invalidates existing sessions and writes an audit event. It does **not** pause or cancel existing SOS/mission rows; coordinate any active rescue separately and verify its server status. Reactivation requires a fresh login.
- **No detail drawer or delete control** on this screen. It does not expose another user's devices, shares or mission history, and it cannot unsuspend an account.

[Screenshot: Admin users list and activation confirmation — requires an admin session]

---

## 21. Admin — Categories & Incidents

*`/_admin/categories`, `/_admin/incidents`* — live since T3.1.5

- **Incident Types:** Create `name, icon, color, description` (e.g., Fire 🔥 red) → used in SOS dropdown. The slug is derived from the name when the field is left empty; a name with nothing slug-shaped in it (a Persian-only label is normal here) has to be given one by hand, and the form says so before the server has to. Renaming is allowed, and a taken slug is refused with a `409` naming the type that holds it.
- **Categories:** Create `name, description` + select **multiple incident types** it contains + **assign or remove users** in that category. Each category card lists its current members (`id`, `username`, `displayName`) with per-member removal, and re-assigning an existing member remains an idempotent `200` no-op.
- All users start **in no category**; admin assigns; user can be in **multiple categories**. An empty catalog is the shipped state: nothing is seeded, so the SOS form has no options until an admin adds them.

[Screenshot: Category form with incident Type multi-select + user assignment]

---

## 22. Troubleshooting

| Symptom | What to do |
|---------|-----------|
| Map reports **WebGL2 is required** or **GPUInitializationError** | This is browser/device graphics support, **not a map-server or tile-cache error**. Update the browser and GPU drivers, enable browser hardware acceleration, restart the browser, then use **بررسی دوبارهٔ نقشه**. On a remote desktop or VM, verify that its browser session exposes WebGL2 (in Chrome/Chromium, check `chrome://gpu`). A device/session without WebGL2 cannot render this vector map; the app does not provide a raster fallback. Do not make location-dependent dispatch/navigation decisions from a blank map. |
| Map reports tile/style network failure | Check LAN to the map server; reload or use Retry; if offline, previously cached tiles may be available. |
| Location not sharing | Allow Location permission; check priority device; ensure GPS on |
| Cannot login, inactive | Ask an administrator to reactivate the account; then sign in again |
| Cannot login, suspended | Contact the service operator; reactivation in Users does not remove suspension, and there is no automatic 24-hour release or admin unsuspend screen |
| Cannot accept SOS | You may be On Mission — complete/cancel first |
| Photo upload fails | Under 5MB, jpg/png/webp; retry with smaller |
| Security answer rejected | Answers are case-insensitive & trimmed — try lowercase |
| Android crash | Reinstall APK; allow permissions; clear app cache |

---

## 23. Quick Reference

| Action | Where |
|--------|-------|
| Register | `/_auth/register` |
| Login | `/_auth/login` |
| Forgot password | `/_auth/forgot-password` |
| Location Shares | `/_user/location-shares` |
| Full map (live companions + playback) | `/_user/map` |
| Active sessions and termination | `/_user/devices` |
| Broadcaster for each location share | `/_user/location-shares` → اشتراک‌های من |
| Rescue proposals (map bell) | `/_user/map` |
| Active rescuer mission | `/_user/map` (Missions tab; old `/_user/mission` redirects) |
| SOS request history & cancellation | `/_user/sos-history` |
| Rescuer mission history | `/_user/mission-history` |
| Settings *(planned)* | `/_user/settings` |
| Admin Dashboard *(planned)* | `/_admin/dashboard` |
| Admin Users | `/_admin/users` |
| Admin Categories | `/_admin/categories` |
| Admin Incidents | `/_admin/incidents` |
| Admin Dispatch | `/_admin/dispatch` |

Need help? Contact your Borobiya admin or open an issue at `github.com/komeilm76/borobiya` with steps & screenshot.

