# BLP Inventory 2.0 - Complete Architecture & Technical Reference

This document provides a comprehensive technical overview of the **BLP Inventory 2.0** application architecture, hosting, database schema, data synchronization, authentication, and state management. It is designed for developers and AI coding agents (such as Claude Code, Cursor, or Codex) to quickly understand the entire codebase.

---

## 1. Project Overview & Hosting Architecture

**BLP Inventory 2.0** is an interactive, real-time inventory management application tailored for film production crews, lead gaffers, riggers, and equipment warehouse managers. It manages film lighting gear, grip equipment, cables, power distribution, vehicle assignments, and consumable supplies across filming locations.

### Deployment & Infrastructure

- **Web Application**: Hosted on **Vercel**, auto-deployed from the `main` branch of GitHub repository [`https://github.com/PetMatejda/blp-inventory-2`](https://github.com/PetMatejda/blp-inventory-2).
- **Android Mobile Application**: Implemented via **PWA / WebAPK** architecture. The web app contains a fully compliant PWA Web App Manifest (`public/manifest.json`) and service worker hooks, allowing users to install it on Android devices as a native standalone app with custom film studio icons (`public/icon-192.png`, `public/icon-512.png`). Both web and mobile versions share **100% identical codebase and cloud database**.
- **Build Toolchain**: React 18, Vite 5, Tailwind CSS, Lucide React icons.

---

## 2. Cloud Backend & Firebase Architecture

- **Firebase Project ID**: `blp-inventory` (free Spark plan — no Cloud Storage)
- **Auth Domain**: `blp-inventory.firebaseapp.com`

### Database Schema (Cloud Firestore) — one document per record

| Collection | Document | Notes |
|---|---|---|
| `jobs/{id}` | `name, client, assignedGaffer, blpResponsible, riggingDate, deriggingDate, status (ACTIVE/ARCHIVED), mode (LOADING/DERIGGING), vehicleIds, updatedAt, updatedBy` | |
| `jobItems/{id}` | `jobId, catalogId, name, category, quantityRequested, quantityLoaded, status, serialNumber, barcode, isAdHoc, bundleTag, damageSeverity, damageNotes, photoUrls, updatedAt, updatedBy` | |
| `catalog/{id}` | `name, category, weight, power, image, serialPrefix, barcode, availableCount, isBundle, bundleItems` | |
| `consumables/{id}` | `name, category, state (0 OK / 1 50% / 2 REFILL), stateLabel` | |
| `auditLogs/{id}` | `timestamp, user, jobId, action, detail, type` | append-only (rules) |
| `photos/{id}` | `dataUrl (JPEG ≤ ~700 kB), kind, jobId, itemId, createdAt, createdBy` | referenced as `photo:<id>` |
| `stockLevels/{catalogId}` | `inStock, onJob, inService, missing` — counts change only via atomic `increment()` | |
| `stockUnits/{id}` | `catalogId, code, serialNumber, status (IN_STOCK/IN_SERVICE/RETIRED)` — labelled units (lights, ballasts) | |
| `movements/{id}` | `type (INIT/RECEIPT/ISSUE/RETURN/MISSING/TO_SERVICE/FROM_SERVICE/RETIRE/STOCKTAKE), catalogId, qty, jobId, unitCode, note, user, timestamp` | append-only |
| `stocktakes/{id}` | `status (OPEN/APPROVED/CANCELLED), category, startedBy, approvedBy, summary, differences` | |
| `stocktakeLines/{stocktakeId_catalogId}` | `expected (snapshot), counted / scannedUnitIds + extraCount, open` | |
| `meta/migration_v3` | `status (running/done), startedAt, finishedAt, by, counts` | one-time migration marker |
| `users/{uid}` | `uid, name, email, role, avatar, updatedAt` | approved read all (names to assign tasks), write own profile only |
| `tasks/{id}` | `title, note, status (TODO/DOING/DONE), statusAt, assigneeUid, assigneeName, jobId, dueDate (YYYY-MM-DD or ''), assignedAt, assignedByUid, assignedByName, assigneeSeenAt, createdAt, createdBy, createdByName, updatedAt, updatedBy, doneAt, doneByUid, doneByName` | approved read/create/update; `createdBy` = author, cannot change; only the author deletes |
| `inventory_store/blp_main_store` | legacy single document | **read-only backup** after migration |

**Photos** are stored as Firestore documents (Storage needs the paid Blaze plan). `photoService.savePhoto()` shrinks a photo on the phone (max 1280 px JPEG, EXIF/GPS stripped, re-compressed until it fits) and returns `photo:<id>`; `usePhotoSrc()` / `ItemThumbnail` resolve it. Moving to Storage later only touches `photoService.js`.

---

## 3. Data Layer & Offline Sync

```
Screen ──► InventoryContext (same API as before)
              │ actions                 ▲ live data (onSnapshot per collection)
              ▼                         │
        inventoryActions.js ──► inventoryRepo.js ──► Firestore SDK + persistent cache (IndexedDB)
        (rules: domain/items.js)                         │  queued writes survive restarts/offline
                                                         ▼
                                                   Cloud Firestore ──► other devices (realtime)
```

- **Offline first by the SDK**: `firebase.js` initialises Firestore with `persistentLocalCache` (multi-tab). Writes apply locally at once, are queued while offline and sent when the device is back online. No custom localStorage cache, merge or tombstones.
- **Per-record writes**: each action updates only the affected documents (plus an audit entry) in one batch, so two people editing different items never overwrite each other. Same-document conflicts are last-write-wins per field set.
- **Sync status**: `hasPendingWrites` from snapshot metadata → `syncStatus` (`synced` / `syncing` / `offline` / `error`). "Odeslat a ověřit" calls `waitForPendingWrites`.
- **Business rules** live in `src/domain/items.js` as pure functions (state machine, bundles, templates) and are unit-tested.
- **Migration** (`src/services/migration.js`): on first sign-in of an approved user, a transaction claims `meta/migration_v3`, the legacy document is converted (deleted records skipped via tombstones, duplicates merged, IDs made unique, audit trimmed to 300) and written in batches of ≤ 400. Other devices skip it. The legacy document is never modified.

---

### Warehouse (Sklad)

- **Tracking**: lights and ballasts per unit (labels, `stockUnits`), everything else by count; switchable per catalog item (`catalog.trackingType`). Locations: warehouse, job, service (+ missing).
- **Job cycle** (`src/services/stockActions.js`, rules in `src/domain/stock.js`):
  `LOADING` → *Zahájit derigging* issues loaded pieces (`job.issued`, `ISSUE` movements) → `DERIGGING` → *Zahájit naskladnění* (`RESTOCK`, counts start at 0) → *Dokončit naskladnění*: returned → warehouse, damaged → service, rest → missing; job archived. Going back to rigging cancels the issue. Jobs started before stock tracking (no `job.issued`) do not change counts except damaged → service.
- **Availability**: owned (warehouse + jobs + service) − requested by other ACTIVE jobs overlapping in dates − requested here; shortage shown on item cards while rigging and when adding from the catalog.
- **Stocktake**: lines snapshot the expected warehouse count; several people count at once (scanned units via `arrayUnion`); approval applies `counted − expected` as an increment (deliveries during the count are kept) and settles pieces recorded as missing. CSV exports for stock, movements and stocktakes.
- **Job progress** is counted in pieces.
- **Hardware barcode readers** (`src/hooks/useBarcodeScanner.js`): USB/Bluetooth readers type fast + Enter; a burst detector turns that into a scan anywhere on the screen (not while typing in a field or with a dialog open). Packing → `scanOnJob`; Sklad › Stav → item detail; Inventura → unit counted / count dialog; Katalog → add to the selected job.
- **Catalog repair**: `migration.restoreCatalog` is kept (tested) but no longer reachable from the UI — the buttons were removed before going live.
- **Local cache maintenance** (`src/services/cacheMaintenance.js`): Firestore uses a single-tab persistent cache (`persistentSingleTabManager`; other tabs use memory). `…/?reset-cache=1` (or Settings › "Vymazat offline data") deletes the Firestore IndexedDB cache **before** Firebase starts (`main.jsx` loads the app afterwards) — the fix for a damaged cache that hangs the page / "Out of Memory". Legacy localStorage keys of the single-document version are removed at start.
- **Search & filter chips** (`src/domain/search.js`, `src/domain/lightGroups.js`): every search field uses `matchesSearch` (case / diacritics / extra spaces ignored, words in any order) and `SEARCH_INPUT_PROPS` (no autocorrect — iOS rewrites equipment names). While searching, the category chip is ignored. In Sklad › Stav and Katalog the `Světla` category is split into chips LED · HMI / Tungsten · Balony · Ostatní světla, derived from the item name (`FILTER_CATEGORIES`, `filterIdOf` in `categoryIcons.jsx`); the stored category stays `Lights`.
- **iPhone status bar**: the installed app draws under the status bar (`black-translucent`), so the top bar is `h-app-bar pt-safe-top` and bars pinned below it use `top-app-bar` (Tailwind spacing in `tailwind.config.js`).
- **Bundle**: camera scanner (`html5-qrcode`), PDF, QR generator and the Sklad / Historie screens load on demand; Firebase and React are separate cached chunks.
- **Labels & scanning** (`src/domain/labels-qr.js`, `stockActions.scanOnJob`, `LabelPrint.jsx`):
  - Codes are compared through `codeKey` (trim, lower case, leading zeros of all-digit codes dropped): the old Comsys barcode labels read `000241`, the unit is stored as `241`. `catalogIdsByCode` lets the search fields in Sklad › Stav and Katalog find an item by a typed unit code / barcode.
  - Old Comsys labels: the barcode is `EC` + Comsys' internal piece id (`EC502` for evidence number `000241`). Imported once from the Comsys export `evcisla_full.xls` by `scripts/comsys/barcodes.mjs` into `stockUnits.barcode` (labelled units) and `catalog.pieceBarcodes` (pieces of items tracked by count → the scan means the item, +1 pc).
  - Camera (`ScannerScreen.jsx`): formats limited to those on equipment; ZXing's "try harder" is switched on (`enableThoroughDecoding`) so iPhones read 1D barcodes in any rotation.
  - Payloads: labelled unit → its code (`FLT-MOD-001`); item tracked by count → `BLP:<catalogId>`; EAN and serial numbers still work.
  - *Vytvořit štítky* labels pieces already in stock (no count change, `LABEL` movement); codes `<serialPrefix>-001…`.
  - Print: A4 sheet 3 × 8 labels 70 × 37 mm (`#label-print` print CSS in `index.css`), QR via `qrcode` (loaded on demand).
  - Scan on a job by phase: Rigging +1 and the unit is recorded on the job (`jobItems.unitIds`, `stockUnits.jobId`), never twice, service/retired refused; Derigging packs (`packedUnitIds`, line packed when all pieces scanned); Restock +1 back (`returnedUnitIds`, unit leaves the job). Units not scanned back are set `MISSING` and listed by code; a stocktake scan or setting the unit back to "Ve skladu" (`FOUND` movement) returns them.

---

## 4. Authentication & Authorization

Implemented in `src/services/firebaseAuth.js` and `src/components/auth/AuthModal.jsx`:

- **Google OAuth** (popup, redirect fallback for WebViews) and **e-mail + password**. E-mail accounts must verify their address (verification link sent on registration / login).
- **Access control is in Firestore rules** (`firestore.rules`): only signed-in users with a **verified e-mail on the approved list** can read or write data. To add a team member, add the e-mail to the list and publish the rules (Firebase Console → Firestore → Rules).
- The shared test login (`blp/blpblp`) and anonymous sessions were removed.
- Session persists via `browserLocalPersistence`; a `null` Firebase user means signed out.
- Roles: everybody is `ADMIN` for now (`isAdmin()` returns true).

---

## 5. Modes & Operational Rules

### Job Modes

Jobs can operate in two distinct modes:

1. **`LOADING` Mode (Ze skladu na plac)**:
   - Progress Bar: **Emerald Green (`bg-emerald-500`)** labeled `PRŮBĚH NAKLÁDKY (NA PLACE)`.
   - Right Swipe: Sets status to `LOADED` (Na place / Naloženo).
   - Left Swipe: Resets status to `PENDING` (K naložení).
2. **`DERIGGING` Mode (Vracení z placu do auta/skladu)**:
   - Progress Bar: **Cyan Blue (`bg-cyan-400`)** labeled `PRŮBĚH DERIGGINGU (SBALENO K ODVOZU)`.
   - Right Swipe: Sets status to `PACKED` (Sbaleno k odvozu).
   - Left Swipe: Returns item status to `LOADED` (Na place / Naloženo).

### Item Card UI & Status Accent Bars

Item cards in `ItemSwipeCard.jsx` feature a dedicated 12px left accent bar with explicit status colors:
- 🟢 **Emerald Green (`#10b981`)**: `LOADED`
- 🔷 **Cyan Blue (`#06b6d4`)**: `PACKED`
- 🔴 **Bright Red (`#ef4444`)**: `DAMAGED`
- 🔘 **Slate Gray (`#475569`)**: `PENDING`

### Thumbnail Fallback System

Catalog items may carry an `icon` (equipment type: balloon shapes, LED panel / net, ballast, cable, fan…; list in `ITEM_ICONS`, `src/utils/categoryIcons.jsx`). `getItemMeta(item)` returns the category label/colour with that icon; without one the category icon is used. Job items copy the icon from the catalog.

### Navigation & Přehled

- **Bottom bar** (`BottomNavBar.jsx`): Přehled · Balení · Sklad · Úkoly (badge = my open tasks) · Osobní. Auta are in the side menu.
- **Přehled** (tab id `dashboard`, `JobDashboard.jsx`): `TodaySummary` (rules in `src/domain/today.js`, pure, tested) shows today's and tomorrow's agenda from `meta/productionCalendar` + active app jobs (max 4 per day, rest → Osobní › Kalendář) and, on a workday without my record, „Zapsat dnešní docházku“ which opens `EntrySheet` with my usual times (on a weekend / holiday only a small row „Pracuješ dnes? Zapsat docházku“, `attendance.optional`), and `MyTasks.jsx`: my three most pressing open tasks (`myTopTasks`: nearest deadline, in progress, oldest) with a „Hotovo“ button (undo toast), „N nových úkolů od …“, link to Úkoly with „Jen moje“. Then `AlertsSummary`, then the active jobs as compact cards, earliest first, jobs without a date under them (`sortJobsForHome`; `riggingDate` / `deriggingDate` are optional, `''` = no date yet, never defaulted to today) with a „dnes / zítra / za 5 dní / probíhá“ chip (`jobWhen`); the archive is a link under the list. The „Přidat“ button bottom right opens a menu: Nový úkol (lazy `TaskSheet`), Nová zakázka, Skenovat (current job). Parts with nothing to say are hidden. On top of `TodaySummary` is today's date and a 7-day strip (`week`: a dot per event colour, a tap opens the calendar); under the attendance tile „Chybí docházka za N dní“ (`missing`: workdays of the last 7 days without my record, never before my first record; from `MANDATORY_FROM` = 1 Jan 2027 for everybody, days from that date on) with day chips opening `EntrySheet`. From `lg` up the screen has two columns: today + alerts left, jobs right.
- **Task order and automatic cards**: up / down in a column = priority, no priority field. `order` (number, lower = higher) is written by `reorderTask` → `reorderPatches` (`src/domain/tasks.js`): tasks from the top down to the moved one get a fixed place, the rest stays sorted by deadline and age; changing the column clears `order`. What burns (`isUrgent`: after the deadline, due today or tomorrow) is shown first in its column under "Hoří", sorted by deadline only; such a card has no grip and `reorderTask` leaves it out. UI: the grip on `TaskCard` (pointer drag, arrow keys) and dropping a card inside its own column on a computer. `vehicleTasks` adds STK / vignette cards (`auto: true`, not stored) to „K udělání“ (`autoCards`; on top until somebody moves them – their hand-given place is kept in `meta/taskBoard.autoOrder` by `sourceKey`, because the cards themselves are not documents); „Vezmu si to“ creates a real task with `sourceKey` (`vehicle-<id>-<kind>-<due>`), which hides the card. Missing attendance (`missingDays` in `src/domain/attendance.js`, shared with Přehled) is one alert in group `attendance`.
- **Nákup** (tab id `shopping`, `src/components/shopping/ShoppingScreen.jsx`, rules `src/domain/shopping.js`, actions `src/services/shoppingActions.js`, collection `shopping`): one shared list of things the company ran out of – no assignee, deadline, amount or category. Item: `name`, `note`, `addedBy`, `addedByName`, `createdAt`, `boughtAt` (`''` while it waits – the listener loads open items + bought in the last 90 days), `boughtByUid`, `boughtByName`. Adding the same name again only updates the note; chips = most often bought here (`suggestions`), bought items show for 3 days. Ways in: one card „Nákup · N věcí“ on top of „K udělání“ in Úkoly while something waits (`shoppingTasks`, not stored; „Vezmu si to“ creates a real task with `sourceKey: 'shopping'` whose card shows the live list via `withLiveShopping`; a tap on either opens the list), Přidat › Koupit (`navFocus { type: 'shoppingAdd' }` focuses the input) and the side menu. Deliberately not on Přehled, not in the bottom bar and not in Upozornění. The „Přidat“ button (`src/components/common/AddMenu.jsx`) is on Přehled and on Úkoly (`jobs={false}`: only Nový úkol and Koupit).
- **Co je nového** (`WhatsNew.jsx`, text in `src/data/whatsNew.js`): shown once per user after sign-in. Seen = `users/{uid}.newsSeen === WHATS_NEW.version` (and `localStorage` `blp_news_seen` so it does not flash before the profile loads). `RELEASES` is a list, newest on top; a person sees the items of every release newer than their `newsSeen` (`unseenNews`), so someone who skipped a few days misses nothing. A new note = a new release on top with a higher `version` and 1–3 items; drop releases older than about a month.
- **Návod** (`public/navod.html`, static, linked from the login page, Nastavení, side menu and the news window): chapters switched on top (Co kde je · Novinky · Instalace · Pomoc; deep links `#novinky`, `#instalace`, `#pomoc`), inside „Co kde je“ one tab per bottom-bar section. Keep it short and visual: icon rows and step chips, one screen per chapter, no long text. Update it with every change of navigation or a new section.
- **Side menu** (`SideMenu.jsx`, opened by the profile button top left, Back closes it): Auta (badge), Kalendář jobů, Hry, Historie změn, Nastavení, Návod. Calendar / games use `setNavFocus({ type: 'calendar' | 'games' })` + tab `personal`. Going somewhere from a closing layer uses `afterLayerClosed(fn)` (`useBackLayer.js`): it waits for the layer's own history step back, otherwise the new tab's history entry is eaten and one later Back press is lost. (In `vite` dev, React StrictMode mounts sheets twice and Back does not close them – production only.)

### Úkoly (task board)

- Collection `tasks`, rules in `src/domain/tasks.js` (pure, tested), actions in `src/services/taskActions.js` (no audit entries – the task keeps who/when itself).
- Columns K udělání → Dělá se → Hotovo. **Swipe right = one step forward, left = one step back** (`TaskCard.jsx`, pointer events, `touch-action: pan-y`, 72 px threshold, buzz, toast „Vrátit“). Taking an unassigned task into Dělá se (swipe or „Vezmu si to“) assigns it to me; Hotovo records who and when.
- Phone: sections under each other. Computer (`(min-width: 1024px) and (any-pointer: fine)`): three columns, the mouse drags cards (HTML5 drag and drop) to any column (`moveToPatch`), a finger on a touch screen still swipes. The status can also be set in the task detail.
- **Deadline** (`dueDate`, optional): chip on the card (`dueInfo`: red after the deadline, amber today / tomorrow), tasks with a deadline sort first. After the deadline the task is in Upozornění (`overdueTasks` → `alerts.js`, group `tasks`): critical when it is mine or nobody's, warning when I set it for someone else; other people's overdue tasks are not shown. The alert opens the task (`navFocus { type: 'task', id }`).
- **New for me**: giving a task to somebody else stores `assignedBy*` and clears `assigneeSeenAt` (`assignPatch`). Until the assignee opens Úkoly, Přehled says „N nových úkolů od …“ and the bottom-bar badge is red (`newForMe`); the board then marks them „Nové“ for that visit and writes `assigneeSeenAt` (`markAssignedSeen`). No push notifications.
- Hotovo shows the last 14 days (`DONE_DAYS`), older behind „Zobrazit starší“. The listener loads only open tasks and those finished in the last `DONE_LOAD_DAYS` (31) days (`or(doneAt == '', doneAt >= …)` in `inventoryRepo.js` – every task must have `doneAt`, `''` while open); older finished tasks stay in Firestore but are not shown. „Jen moje“ = assigned to me (remembered per phone in `localStorage`).
- People to assign: `users` filtered by the approved e-mail list (`teamMembers`, `api/_lib/approvedEmails.js`).

### Vehicles (Vozidla)

- Collection `vehicles`: `name`, `plate` (unique, upper case), `model`, `color`, `transmission`, `fuel`, `stkDue` (`YYYY-MM` = until the end of that month, or `YYYY-MM-DD`), `vignetteDue` (`YYYY-MM-DD`), `note`, `active` (retired = hidden from pickers, kept on old jobs), `order`.
- Rules in `src/domain/vehicles.js` (pure, tested): STK warns 60 days ahead, vignette 30, red within 7 days and after expiry; a deadline that runs out before the job's derigging date is a warning in the job form.
- UI: side menu › Auta (`VehiclesScreen`, add / edit / retire / delete when unused; badge = vehicles with a deadline due), `VehiclePicker` in New / Edit job, vehicles on the job card and in the handover protocol (name + plate). Actions with audit: `src/services/vehicleActions.js`.

### Upozornění (alerts)

- `src/domain/alerts.js` `buildAlerts(data, today)` (pure, tested) collects: vehicle STK / vignette (only in the last 7 days or after the deadline – before that the card in Úkoly is enough; `info` „řeší <name>“ once somebody has an open task with that `sourceKey`), pieces missing after a job (critical), pieces in service, damage on active jobs (warning), open stocktake (info). Each alert has a `target` that `openTarget()` (context) opens: Auta with that vehicle, Sklad › Stav with that item's detail (`navFocus`), the job, Sklad › Inventura.
- Bell in the top bar (badge = critical + warning) → `AlertsScreen` (counts by urgency, filter by area, sections Hned řešit / Brzy / Pro informaci). Dashboard shows `AlertsSummary` (top 3 urgent) only when something is urgent, and leaves out alerts with `home: false` – what Přehled already shows elsewhere (missing attendance, my own overdue tasks). The Auta badge in the side menu counts every vehicle with a deadline coming up (`fleetAlerts`), not only the ones in the bell.
- The Brácha (consumables) section was removed from the UI in 11/2026; the `consumables` collection and `updateConsumableState` action remain, unused.
- Seed of the fleet from the whiteboard: `scripts/seed-vehicles.mjs`.

### Games (Osobní › Moje › „Čekáš na place?“)

Three small games for waiting on set, loaded lazily from `src/components/game/GameCard.jsx`. No sound, no notifications. The only link from a work screen is a quiet line in the packing list when nothing is left to do ("Máš hotovo? Tak trénuj", below the main phase button; `setNavFocus({ type: 'games' })` scrolls Osobní to the games).

- **Udrž balón** (`BalloonGame.jsx`, canvas): pure simulation in `src/domain/balloonGame.js` (seeded, tested) — drag moves the rope, wind pushes the balloon, score = seconds with every actor in the light; a second actor comes at 40 s.
- **Silikonová lázeň** (`FlatLightGame.jsx`, canvas; simulation in `src/domain/flatLightGame.js`, seeded, tested) — the story of making indoor flat lights rain-proof for the Hanyš crane. Phase 1 (workshop, 25 s, max 6 lights): drag a flat light under the silicone, hold, pull out slowly; shallow / short dips and fast pulls leak, long dips are too thick and overheat. Phase 2 (night on the crane): drag the crane arm so the actor stays under a working light, tap a light to switch it off so it dries / cools; score = seconds lit. The flat light is drawn after the real one (frame with two cross-bars, three pairs of LED strips, black driver box, red/black cable).
- **Filmový kvíz** (`QuizGame.jsx`): 10 questions per round, 15 s each, 100 points + up to 50 for speed (`src/domain/quiz.js`). Questions in `src/data/quizQuestions.js` (first answer is the correct one; add new ones at the end). Seen questions are remembered per phone in `localStorage` (`blp_quiz_seen_v1`).
- **Leaderboards**: collections `gameScores`, `flatScores` and `quizScores`, documents `{uid}_{week}` and `{uid}_all` with `{ uid, userName, week ('2026-W47' | 'all'), best, bestAt, plays }` (`src/domain/gameScores.js`, `src/services/gameActions.js`). The listener loads last week onwards plus the all-time records. Rules: everyone approved reads, each person writes only their own document, `best` can never go down, no deletes. A refused write stays silent (must never lock the app).
- **Attendance bonus** (`hasAttendanceBonus`): today's attendance record (on a weekend / holiday the last working day) gives an extra life in the balloon game (one continue after „Stop!“), one well-made spare light on the crane and a 50:50 joker in each quiz round. Playing itself is unlimited. Nothing in the games is tied to loading or stock, so nobody clicks inventory for points.

### ZapSklad import

`scripts/zapsklad/`: `read_xlsx.py` (Excel export → JSON) → `build-plan.mjs` (merges names into models, category, icon, SERIAL/QUANTITY, labelled units with the old inventory number as code) → `upload.mjs` (admin write via `gcloud auth print-access-token`). IDs are deterministic (`zs-…`), so a fresh export re-imports over the same records. The "Obnovit / Doplnit katalog" buttons were removed (the demo catalog must never reach production data).

### Comsys comparison (one-off, 16 Nov 2026)

`scripts/comsys/`: `read_xls.py` (report "Přehled evidenčních čísel", `.xls`, needs `xlrd`) → `dump-live.mjs` (reads the live collections) → `build-delta.mjs` (delta plan + Markdown preview; nothing is written) → `apply.mjs <plan> --confirm` (one atomic commit). Unlike the ZapSklad upload it never replaces whole records: counts change by `increment`, existing records get only the listed fields. Rules used: everything in the warehouse, items missing from the export are deleted, Comsys kind numbers are kept in `catalog.comsysZn`. Free-text notes are turned into unit fields by `notes.mjs` (`condition` A–D, `led`, `serialNumber` = maker's number, `note`); the unit list in Sklad › item detail shows them (`unitDetails` in `src/domain/stock.js`). No recurring sync — which system is the main one has not been decided.

Component `src/components/common/ItemThumbnail.jsx` renders image previews. If an image fails to load (404, CORS, offline), it automatically renders a styled category icon card (e.g. Light bulb for Lights, Tripod for Grip, Cable plug for Cables). Photos taken in the app (`photo:<id>`) are resolved through `usePhotoSrc()`.

---

## 6. Directory Structure & Key Files

```
blp-inventory-2/
├── src/
│   ├── domain/items.js              # Item state machine, bundles, templates (pure, tested)
│   ├── services/
│   │   ├── firebase.js              # Firebase init, Firestore persistent cache, emulator switch
│   │   ├── firebaseAuth.js          # Google / e-mail auth
│   │   ├── inventoryRepo.js         # Firestore collections: listeners + writes
│   │   ├── inventoryActions.js      # Everything a user can do (writes + audit)
│   │   ├── migration.js             # One-time legacy document → collections
│   │   ├── tombstones.js            # Legacy deletion markers (used by migration only)
│   │   ├── photoService.js          # Photos as Firestore docs, usePhotoSrc()
│   │   └── pdfService.js            # Handover protocol PDF
│   ├── context/InventoryContext.jsx # React state from live data, action API for screens
│   └── components/…                 # Screens and modals
├── tests/                           # Vitest unit tests (npm test)
├── tests-rules/                     # Firestore rules tests (emulator)
├── scripts/emulator-seed.mjs        # Seeds local emulators with legacy data + test user
├── firestore.rules                  # Security rules (publish in Firebase Console)
├── firebase.json                    # Emulator config
└── .github/workflows/ci.yml         # CI: tests, build, rules tests
```

---

## 7. Developer & Build Commands

- `npm run dev` — development server
- `npm run build` — production build (`dist/`)
- `npm test` — unit tests (domain, actions, migration, photos, protocol)
- `npm run test:rules:emulator` — Firestore rules tests (needs Java; CI runs them)
- **Local testing against emulators** (never touches production data):
  1. `npm run emulators` (needs Java, e.g. Android Studio's `jbr` via `JAVA_HOME`)
  2. `node scripts/emulator-seed.mjs` — legacy data + test user `admin@blp.cz` / `emulator-test-123`
  3. `VITE_USE_EMULATORS=true VITE_FIREBASE_PROJECT_ID=demo-blp npm run dev`
- **Note**: npm/Vite may fail inside the OneDrive folder (OneDrive locks `node_modules`); keep the working copy outside OneDrive.
- **Git Repository**: `https://github.com/PetMatejda/blp-inventory-2.git`
