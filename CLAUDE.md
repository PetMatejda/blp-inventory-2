# Project Instructions for AI Coding Agents (Claude Code / Cursor / Codex)

Welcome to **BLP Inventory 2.0**!

A comprehensive, detailed architectural blueprint and technical guide has been prepared for you in [`ARCHITECTURE.md`](./ARCHITECTURE.md).

## Quick Reference Summary

- **App Purpose**: Real-time film lighting & grip gear inventory management system.
- **Tech Stack**: React 18, Vite 5, Tailwind CSS, Lucide Icons, Google Cloud Firestore, Firebase Auth.
- **Deployment**: Hosted on **Vercel** (Auto-deploys from GitHub `PetMatejda/blp-inventory-2`, branch `main`).
- **Android Support**: PWA / WebAPK container with custom studio film icons (`public/icon-192.png`, `public/icon-512.png`). Web and Android app share 100% identical codebase and cloud database.
- **Cloud Database**: Firestore collections, one document per record: `jobs`, `jobItems`, `catalog`, `consumables`, `auditLogs` (append-only), `photos` (photos as JPEG data URLs — no Cloud Storage on the free plan). The legacy single document `/inventory_store/blp_main_store` is a read-only backup migrated once by `src/services/migration.js`.
- **Navigation**: bottom bar Přehled (home: today/tomorrow agenda + attendance nudge + my open tasks, `src/domain/today.js`, then alerts and jobs) · Balení · Sklad · Úkoly · Osobní; the profile button opens the side menu (`SideMenu.jsx`: Auta, Kalendář, Hry, Historie, Nastavení, Návod).
- **Adding things**: always the floating „Přidat“ bottom right (`src/components/common/AddButton.jsx`; Přehled and Úkoly open `AddMenu`, Balení a sheet, Nákup a sheet that stays open, Auta the vehicle form, Osobní › Moje today's attendance entry). No add buttons in headers or inline forms.
- **News & guide**: „Co je nového“ window once per user (`src/data/whatsNew.js` – add a release on top of `RELEASES`; everybody sees all releases newer than their `users/{uid}.newsSeen`). Guide `public/navod.html` (switchable chapters, short and visual) – update both with every visible change.
- **Úkoly** (task board): `tasks` (rules `src/domain/tasks.js`, actions `src/services/taskActions.js`, UI `src/components/tasks/`); swipe right = next column, left = back, drag between columns on a computer; grip up / down = priority (`order`, no priority field); what burns (`isUrgent`: after the deadline, due today / tomorrow) stays on top by deadline and cannot be moved by hand; STK / vignette cards appear automatically (`vehicleTasks`, real task only when taken); optional deadline `dueDate` (overdue → Upozornění), „nové od …“ for tasks given to me, only open tasks + finished in the last 31 days are loaded. Team for assigning = `users` on the approved list.
- **Nákup** (shared shopping list): `shopping` (rules `src/domain/shopping.js`, actions `src/services/shoppingActions.js`, UI `src/components/shopping/`); shown as one card in Úkoly while something waits (`shoppingTasks`), reached also from Přidat › Koupit and the side menu; not on Přehled.
- **Vehicles**: `vehicles` (STK `stkDue` as `YYYY-MM` or date, vignette `vignetteDue`); bottom bar › Auta, warnings in the job forms (`src/domain/vehicles.js`). Alerts from all areas: `src/domain/alerts.js`, bell in the top bar. One thing = one place: an STK / vignette coming up is only a card in Úkoly, the bell and Přehled join in the last 7 days and go quiet once somebody took the task; `home: false` alerts (attendance, my overdue tasks) are not repeated in Přehled's Upozornění.
- **Osobní** (bottom bar): attendance in `attendance` (everyone reads all, writes only own records; rules and numbers in `src/domain/attendance.js`, voluntary until 31 Dec 2026; from `MANDATORY_FROM` missed days are reminded to everybody), calendar of jobs from `meta/productionCalendar` (written by the MCP tool `set_production_calendar`, `src/domain/productionCalendar.js`), shared links in `meta/personalLinks`. Change history moved to Nastavení. MCP: `get_attendance`, `get_production_calendar`.
- **Games** (Osobní › Moje, bottom): „Udrž balón“ (`src/domain/balloonGame.js`), „Silikonová lázeň“ (`src/domain/flatLightGame.js`) and „Filmový kvíz“ (`src/domain/quiz.js`, questions in `src/data/quizQuestions.js`), weekly leaderboards in `gameScores` / `flatScores` / `quizScores` (own records only), attendance filled in = extra life / spare light / 50:50 joker. See ARCHITECTURE.md › Games.
- **Warehouse**: `stockLevels`, `stockUnits`, `movements` (append-only), `stocktakes`, `stocktakeLines`; job phases `LOADING → DERIGGING → RESTOCK` issue and return stock (see ARCHITECTURE.md › Warehouse).
- **Realtime & Offline**: Firestore persistent cache (IndexedDB) + `onSnapshot` per collection. Writes apply locally immediately and are queued offline by the SDK — no custom sync/merge layer.
- **Access**: `firestore.rules` — only verified e-mails on the approved list.
- **Tests**: `npm test` (unit), `npm run test:rules:emulator` (rules, needs Java). CI runs both.

## Key Files to Understand

1. [`src/context/InventoryContext.jsx`](./src/context/InventoryContext.jsx) - Central state from live Firestore data, auth listener, action API used by all screens.
2. [`src/services/inventoryActions.js`](./src/services/inventoryActions.js) - Every user action (writes + audit) against the repo interface.
3. [`src/domain/items.js`](./src/domain/items.js) - Item state machine (pure functions, spec section 4).
3b. [`src/services/inventoryRepo.js`](./src/services/inventoryRepo.js) - Firestore listeners and batched writes.
4. [`src/components/packing/ItemSwipeCard.jsx`](./src/components/packing/ItemSwipeCard.jsx) - Item card with 72px swipe threshold (buzz when crossed, "Vrátit" undo toast), explicit 12px status accent stripes (`#10b981` LOADED, `#06b6d4` PACKED, `#ef4444` DAMAGED, `#475569` PENDING).
5. [`src/components/dashboard/JobDashboard.jsx`](./src/components/dashboard/JobDashboard.jsx) - Project dashboard with mode-aware progress bars (Emerald Green for LOADING vs Cyan Blue for DERIGGING).
6. [`src/components/common/ItemThumbnail.jsx`](./src/components/common/ItemThumbnail.jsx) - Thumbnail image preview component with automatic Category Icon fallback.

Please consult [`ARCHITECTURE.md`](./ARCHITECTURE.md) for complete details on database schemas, mode rules, role authorization, and code patterns.
