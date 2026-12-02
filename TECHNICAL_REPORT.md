# Technical Report — USIU-Africa CampusFind (Lost & Found Management System)

> Scope: This report is based entirely on the source files present in the workspace. Where the
> behaviour is unclear, inconsistent, or incomplete, it is explicitly noted.

---

## 1. Project Overview

### 1.1 What the project does
**CampusFind** is a web-based **Lost & Found management system** for the **United States
International University – Africa (USIU-Africa)** campus community. It lets students, faculty,
staff, and visitors:

- Report items that were **lost** or **found** on campus.
- Browse and search a public directory of all reports.
- Get **algorithmic "smart match" suggestions** between opposite-type reports (a lost report vs.
  a found report).
- Submit **privacy-protected ownership claims** using a "secret proof" and receive a
  **collection passcode + QR collection pass**.
- Generate **printable A4 QR noticeboard posters** for physical campus flyers.
- Deposit found items into a modeled **Campus Security custody** workflow.
- Administrators (Campus Security) verify claims and release items.

### 1.2 Main purpose / problem it solves
On a large campus, lost belongings are typically reported through ad-hoc channels (WhatsApp,
notice boards, word of mouth). CampusFind centralises this into a single searchable directory,
adds automated matching between lost and found reports, and inserts a **verified handover step**
(Campus Security) so valuable items are not handed to the wrong person. It also keeps reporter
contact details private from the public while still exposing them to security admins.

### 1.3 Tech stack
| Layer | Technology |
|---|---|
| Runtime | Node.js |
| Web framework | Express `^4.18.2` |
| Templating | EJS `^3.1.9` (server-rendered HTML) |
| Sessions | `express-session` `^1.19.0` (in-memory store) |
| File uploads | `multer` `^1.4.5-lts.1` (disk storage) |
| QR generation | `qrcode` `^1.5.4` (data-URL PNG) |
| IDs | `uuid` `^9.0.0` (v4) |
| Password hashing | Node built-in `crypto` (`pbkdf2Sync`, SHA-512) |
| Data storage | JSON flat files: `data/items.json`, `data/users.json` (no database) |
| Frontend | Vanilla HTML/CSS/JS (no framework) |

**Notable configuration details**
- Server entry point: `app.js`; start via `npm start` → `node app.js`.
- Default port `3000` (overridable with `PORT`).
- `package.json` contains an unusual **self-referential dependency**
  `"usiu-lost-and-found": "file:"` (it depends on itself). This is harmless for `npm start` but is a
  packaging smell and should be removed.
- Session secret falls back to a hard-coded string if `SESSION_SECRET` is not set
  (`app.js`, session setup).
- `README.md` claims a "paginated card-grid", but **no pagination is actually implemented**
  (see §5 notes). This is a documentation/implementation mismatch.

---

## 2. Features Implemented

| # | Feature | Description | Why it exists |
|---|---|---|---|
| F1 | **User accounts (Sign up / Sign in / Sign out)** | Local email+password accounts with salted PBKDF2 hashes and server sessions. | Establish identity so reports and claims can be attributed and moderated. |
| F2 | **Report Lost/Found item** | Form to publish an item with type, category, title, description, campus location, date, contact info, and an optional photo (file upload **or** image URL). | Core data-entry path for the directory. |
| F3 | **Browse / Search / Filter directory** | Public directory with keyword search and filters for type, category, status, campus zone, and "in security custody"; plus client-side instant filtering. | Helps users find their item quickly. |
| F4 | **Smart algorithmic matcher** | Scores opposite-type reports by category, building proximity, and description keywords; surfaces potential matches on the item detail page and live during reporting. | Automates the hardest part of reunification — linking a lost and a found report. |
| F5 | **Campus Zones heatmap** | Groups reports into 13 named USIU building zones with per-zone lost/found/reunited counts; clickable to filter. | Gives a location-centric view of where items go missing. |
| F6 | **Privacy-protected ownership claims** | Logged-in users submit a private "secret proof" to claim an item; personal data is not shown publicly. | Prevents impersonation and protects student/staff privacy. |
| F7 | **Collection passcode + QR collection pass** | On claim submission, a `CF-####` passcode is generated; the claimant sees a digital pass with a QR code. | A verifiable token to present at the security desk. |
| F8 | **Admin Release & Custody Desk** | Admin dashboard listing pending claims (with the secret proof), full item registry with private reporter contacts, approve/decline actions, and direct desk release. | Human-in-the-loop verification (Campus Security). |
| F9 | **Campus Security custody tracking** | Reporters/admins can "log handover" of an item to a security station; custody state is shown on cards and detail pages. | Models the real-world deposit of found items at security. |
| F10 | **Printable A4 QR notice poster** | Server generates a print-ready poster with a live QR code linking to the item page, plus six tear-off contact strips. | Bridges the digital system to physical noticeboards. |
| F11 | **My Reports dashboard** | Per-user list of items they reported, with links to view, manage, and print posters. | Self-service management. |
| F12 | **Detail-view success/error banners** | Query-string driven flash messages on the item detail page (submitted, claimed, claim reviewed, handover, etc.). | Basic user feedback without a flash-message library. |

---

## 3. How the Application Works

### 3.1 High-level architecture
CampusFind is a **classic server-rendered MVC-ish monolith**:

```
Browser (HTML/CSS/vanilla JS)
        │  HTTP (GET/POST form submissions, one fetch() for live matching)
        ▼
Express server (app.js)
   ├── Static middleware        → /public (css, js, images, uploads)
   ├── urlencoded + json parsers→ form bodies
   ├── express-session           → req.session.userId
   ├── "locals" middleware       → res.locals.icon / currentUser / isAdmin
   ├── Route handlers            → business logic
   │     ├── utils/matcher.js    → similarity scoring
   │     ├── utils/auth.js       → users.json CRUD + password hashing
   │     └── utils/icons.js      → inline SVG icon renderer
   └── EJS view engine           → renders views/*.ejs to HTML
        ▲
        └── Data layer: sync fs read/write of data/items.json and data/users.json
```

There is **no separate API layer** for the main features — pages are rendered server-side. The only
JSON endpoint is `GET /api/check-duplicates` (used by the report form's live matcher).

### 3.2 Component responsibilities
- **`app.js`** — the entire backend: configuration, middleware, helpers, campus-zone model,
  constants, and all route handlers. It is the single largest file (~778 lines).
- **`utils/auth.js`** — user persistence and crypto (hashing/verification).
- **`utils/matcher.js`** — pure functions for similarity and match finding.
- **`utils/icons.js`** — `renderIcon(name, size, className)` returns inline SVG strings.
- **`views/partials/header.ejs` / `footer.ejs`** — shared chrome (navbar, mobile drawer, footer,
  script include). Every page includes them (the poster is standalone).
- **`views/*.ejs`** — page templates. Several contain **inline `<script>`** for page-specific JS.
- **`public/js/main.js`** — global vanilla JS: mobile nav, hero slideshow, alert auto-dismiss,
  date defaulting, stat count-up animation.
- **`public/css/style.css`** — full design system (USIU brand tokens, layout, components, responsive
  rules; ~2193 lines).
- **`data/items.json` / `data/users.json`** — the persistence layer.

### 3.3 Request/response lifecycle
**Typical GET page request**
1. Express matches the route (e.g. `GET /items/:id`).
2. Session middleware loads `req.session` (cookie `connect.sid`).
3. The "locals" middleware (`app.js` lines ~67–82) resolves `req.session.userId` → a **safe** user
   object (strips `salt` and `passwordHash`) and sets `res.locals.currentUser`, `res.locals.isAdmin`,
   and `res.locals.icon`.
4. The handler reads `data/items.json` synchronously (`getItems()`), computes derived data
   (stats, matches, permissions), and calls `res.render('<view>', data)`.
5. EJS runs on the server, expanding partials and helpers (`icon(...)`, `currentUser`, etc.) into
   final HTML; the browser receives a fully-rendered page.

**Typical POST form request (e.g. submitting a report)**
1. `express.urlencoded` (or `multer` for multipart report submissions) parses the body.
2. Auth/role guards run (`requireAuth` / `requireAdmin`).
3. The handler validates input, mutates the in-memory array, and calls `saveItems()` which rewrites
   `data/items.json` synchronously.
4. The handler responds with a **redirect** carrying a `?success=` query flag (POST/Redirect/GET),
   avoiding duplicate submissions on refresh.

**Image uploads (report + security flow)**
- `multer.diskStorage` writes to `public/uploads/` with a **UUID filename** preserving the original
  extension; limits are 5 MB and an image extension/mimetype allow-list
  (`jpeg|jpg|png|gif|webp`). Invalid files are rejected at the filter level, and on validation error
  an already-written file is unlinked (`app.js`, POST `/report`).

### 3.4 Authentication & authorization model
- **Session-based**: on successful login the user's `id` is stored in `req.session.userId`; the
  cookie is `httpOnly`, `sameSite: 'lax'`, 7-day expiry.
- **Guards**:
  - `requireAuth` — requires a logged-in user; unauthenticated GETs are redirected to
    `/login?next=<originalUrl>&info=auth_required`, unauthenticated POSTs fall back to `/items`.
  - `requireAdmin` — requires an admin; non-admins receive HTTP **403** rendered as a `404` view
    with a "restricted" message.
  - `isAdminUser` — true if `role` is `Staff`/`Admin` **or** email is `security@usiu.ac.ke`.
  - `canManageItem` — an admin, the original reporter (`item.userId`), or a matching
    `contactEmail` may manage (reopen/delete) an item.
- **Open-redirect protection**: `getSafeRedirect()` only allows targets that start with `/` and not
  `//` or `/\`, otherwise falls back (default `/my-reports`).

---

## 4. Code Explanation by Feature

### F1 — User accounts & authentication
**What it does:** register, sign in, sign out, and keep a persistent session.

**Files:**
- `utils/auth.js` — data + crypto.
- `app.js` — routes `GET/POST /login`, `GET/POST /signup`, `POST|GET /logout`, and the locals
  middleware.

**Key functions / components:**
- `hashPassword(password, salt)` — `crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512')` → hex.
- `verifyPassword(password, salt, hash)` — recomputes and compares using
  `crypto.timingSafeEqual` (constant-time) with a length check.
- `createUser({ name, email, studentId, role, password })` — generates a 16-byte random salt, hashes,
  builds a user object with id `usr-<8 hex>`, normalises email to lowercase, persists to
  `data/users.json`.
- `findUserByEmail` / `findUserById` — lookup helpers.
- Locals middleware in `app.js` (~lines 67–82) — turns `req.session.userId` into
  `res.locals.currentUser` (without `salt`/`passwordHash`) and computes `isAdmin`.

**Step-by-step (sign-in):**
1. `GET /login` — if already signed in, redirect to a safe `next`/`/my-reports`; otherwise render
   `login.ejs` with query-driven `error`/`success`.
2. `POST /login` — validate presence of email+password → `findUserByEmail` →
   `verifyPassword`. On failure, re-render with "Invalid email address or password."; on success set
   `req.session.userId = user.id` and redirect to the safe `next`.
3. `POST /signup` — validates name ≥ 2 chars, email regex, ID ≥ 2 chars, role in
   `['Student','Faculty','Staff','Visitor']`, password ≥ 6, match confirmation, and email uniqueness.
   On success `createUser(...)`, set session, redirect.
4. `logout` — `req.session.destroy()` and clear the `connect.sid` cookie, then redirect to
   `/login?success=logged_out`.

**Important sections:** `utils/auth.js` (all); `app.js` `/login`, `/signup`, `/logout` routes.

> Note: sessions use express-session's default **in-memory MemoryStore**, which is unsuitable for
> production (no persistence, memory leak warning). There is **no CSRF protection** on form POSTs.

---

### F2 — Report a Lost/Found item
**What it does:** publishes a new report (with optional photo) into the directory.

**Files:** `app.js` (`GET /report`, `POST /report`), `views/report.ejs`.

**Key logic:**
- `GET /report` is behind `requireAuth`; it prefills `contactName`/`contactEmail` from the current
  user and sets `type` from `?type=`.
- `POST /report` uses `upload.single('image')` and validates:
  - `type ∈ {lost, found}`, category required, title ≥ 3, description ≥ 10, location required,
    date required, contact name ≥ 2, valid contact email.
  - If an `imageUrl` is provided it must match `^https?://`.
  - On any error, an uploaded file is deleted (`fs.unlinkSync(req.file.path)`) and the form is
    re-rendered with the collected `errors` and previous `formData`.
- On success it builds the item object:
  ```
  { id: uuidv4(), userId, type, category, title, description, location, date,
    contactName, contactEmail(lowercased), contactPhone, status: 'open',
    image: ('/uploads/<uuid.ext>' OR pasted URL OR ''), claims: [],
    securityCustody: { isDeposited: false }, reportedAt: ISO }
  ```
  then `items.push(newItem); saveItems(items)` and redirects to
  `/items/<id>?success=reported`.

**Frontend (`report.ejs` inline script):** local image preview via `FileReader`, URL preview on
input, `?type=` radio pre-selection, and a **debounced (400 ms) live duplicate check** calling
`/api/check-duplicates` (see F4).

---

### F3 — Browse / Search / Filter directory
**What it does:** lists all reports with server-side filters and instant client-side search.

**Files:** `app.js` (`GET /items`), `views/items.ejs`.

**Key logic (`GET /items`):** reads `req.query` `{ type, category, status, zone, q, filter }` and
applies filters sequentially:
- `type` (lost/found), `category` (case-insensitive), `status` (open/claimed).
- `filter=custody` → only items with `securityCustody.isDeposited`.
- `zone` → resolves a `CAMPUS_ZONES` entry and keeps items whose `location` contains any of the
  zone's `match` keywords; unknown zones fall back to a raw substring match on `location`.
- `q` → keyword match across `title`, `description`, `location`, `category`.
- Results sorted by `reportedAt` descending; also passes `campusZones` and `filters` to the view.

**Frontend instant filter (`items.ejs` inline script):** each card carries `data-title`, `data-desc`,
`data-loc`, `data-cat`; typing in `#liveSearchInput` hides non-matching cards and updates
`#visibleCount`. This is purely cosmetic filtering over the already-rendered set (the server is not
re-queried).

> Note: **No pagination** exists despite the README claim — all matching items render at once.

---

### F4 — Smart algorithmic matcher
**What it does:** scores how similar two opposite-type reports are and returns ranked matches.

**Files:** `utils/matcher.js`; used by `app.js` in `GET /items/:id` and `GET /api/check-duplicates`;
surfaced in `views/item-detail.ejs` and `views/report.ejs`.

**Key functions:**
- `calculateSimilarity(itemA, itemB)` → integer 0–100:
  1. **Return 0 if same type** (only lost-vs-found are compared).
  2. **Category exact match** → `+35`.
  3. **Location** → exact equal `+20`; OR both locations contain the same known building keyword
     `+15` (building keywords list is duplicated inside the function).
  4. **Text keywords** → tokenise title+description, drop tokens ≤ 2 chars and a stop-word set,
     compute `intersection / min(|A|, |B|)`, then `+ round(ratio * 45)`.
  5. Clamp to `min(100, score)`.
- `findMatches(targetItem, allItems)` → returns `{ item, score }` for every item with `score >= 35`,
  sorted by score descending.

**Consumers:**
- `GET /items/:id` computes `potentialMatches = findMatches(item, items)` for the detail page banner.
- `GET /api/check-duplicates?title&category&type` builds a "probe" item and returns the top 3
  matches as JSON for the report form's live alert.

> Notes: the building-keyword list is **hard-coded twice** (once in `CAMPUS_ZONES`, once inside the
> matcher) rather than shared. There is no caching; each item-detail view is O(n) over all items.

---

### F5 — Campus Zones (recovery heatmap)
**What it does:** buckets reports into 13 named USIU buildings/facilities and shows per-zone counts.

**Files:** `app.js` (`CAMPUS_ZONES`, `itemMatchesZone`, `getCampusZones`), `views/index.ejs`,
`views/items.ejs`.

**Key logic:**
- `CAMPUS_ZONES` is an array of `{ id, name, icon, match[] }` (e.g. `library` matches `"library"`,
  `freida-brown` matches `"freida brown"`, `"student center"`, `"cafeteria"`).
- `itemMatchesZone(item, zone)` → true if the lowercase `location` includes any match keyword.
- `getCampusZones(items)` → for each zone returns `total`, `lostCount`, `foundCount`, `claimedCount`.
- `LOCATIONS` (used by the report form dropdown) is derived from zone names plus `'Other'`.
- On the home page the zones render as clickable cards linking to `/items?zone=<id>`; the filter
  form also exposes a zone dropdown.

---

### F6 + F7 — Ownership claims, passcode & QR collection pass
**What it does:** lets a signed-in user privately claim an item and receive a passcode + QR pass.

**Files:** `app.js` (`POST /items/:id/claim-request`, `GET /items/:id`), `views/item-detail.ejs`,
`utils` none (uses `qrcode` directly).

**Key logic:**
- `generatePickupCode()` → `CF-` + random 4-digit number.
- `POST /items/:id/claim-request` (`requireAuth`) requires a non-empty `secretProof`; builds a claim:
  ```
  { claimId: 'clm-<last6 of Date.now()>', userId, claimantName, claimantId, claimantEmail,
    claimantPhone, secretProof, pickupStation, pickupWindow, pickupCode: generatePickupCode(),
    status: 'pending', submittedAt }
  ```
  pushes it onto `item.claims` and redirects with `?success=claim_submitted`.
- `GET /items/:id` finds the **current user's own claim** (`myClaim`) and, if it has a `pickupCode`,
  generates a **data-URL QR** (`QRCode.toDataURL`) encoding
  `USIU-CAMPUSFIND|ITEM:<id>|CODE:<code>|DESK:<station>` for `collectionQr`.
- The detail page shows a "Digital Collection Pass" (passcode + QR + desk + window + admin note) only
  to the claiming user, and a "Privacy Protected" notice stating that reporter personal details are
  hidden publicly.

> Note: claims store the secret proof in **plaintext** inside `items.json`, readable by anyone with
> file access (acceptable for a course/demo project, but a real deployment should encrypt/shorten
> retention).

---

### F8 — Admin Release & Custody Desk
**What it does:** the Campus Security dashboard to verify claims and release items.

**Files:** `app.js` (`GET /admin`, `POST /items/:id/claim-review`, `POST /admin/items/:id/release`),
`views/admin.ejs`.

**Key logic:**
- `GET /admin` (`requireAdmin`) builds:
  - `pendingClaims` — every claim with `status === 'pending'`, paired with its item.
  - `stats` — total reported, open lost, open found, pending claims, in-custody (deposited & open),
    released (claimed).
  - Renders the full item registry (with **private reporter contact info**) and a client-side
    table filter (`#adminItemSearch` over a `data-search` attribute).
- `POST /items/:id/claim-review` (`requireAdmin`):
  - `action === 'approve'` → ensures a `pickupCode`, sets claim `status='approved'`, records
    `decisionNotes`, `approvedAt`, `approvedBy`; sets item `status='claimed'`, `claimedAt`,
    `releasedBy`, `verifiedOwner`.
  - otherwise → claim `status='declined'` with notes.
  - Redirects to a safe `redirectTo` (default item page).
- `POST /admin/items/:id/release` — direct desk release without an online claim: captures
  `recipientName` / `recipientId` / `notes`, sets item to `claimed` with a `verifiedOwner` string.

**Admin detection:** role `Staff`/`Admin` OR email `security@usiu.ac.ke`. Admin links appear in the
navbar and on the item detail page.

---

### F9 — Campus Security custody handover
**What it does:** records that a found item has been deposited at a security station.

**Files:** `app.js` (`POST /items/:id/security-handover`), `views/item-detail.ejs`.

**Key logic:** sets `item.securityCustody = { isDeposited: true, station, officer, timestamp }` and
redirects with `?success=security_handover`. Custody state drives:
- the **"IN SECURITY"** badge on cards (`index.ejs`, `items.ejs`, `my-reports.ejs`),
- the **"Held at Campus Security"** pill and a custody info box on the detail page,
- the `filter=custody` directory filter and home stats (`inCustodyCount`).

The "Log Handover to Security Desk" action is shown only to users who `canManageItem` the item.

---

### F10 — Printable A4 QR notice poster
**What it does:** renders a print-optimised poster for noticeboards with a live QR code.

**Files:** `app.js` (`GET /items/:id/poster`), `views/poster.ejs` (standalone document, own inline
CSS, uses the `icon()` helper).

**Key logic:**
- Builds an absolute item URL `"<protocol>://<host>/items/<id>"` and generates a QR data URL via
  `QRCode.toDataURL(fullUrl, { width: 260, color: { dark: '#0D2B45' } })`.
- Renders a poster with a USIU-branded header, a red "LOST" or gold "FOUND" banner, item details,
  the QR box, a security reminder, and **six tear-off contact strips** (vertical writing mode).
- `@media print` hides the on-screen print controls and removes shadows for clean printing.

> Note: the QR encodes the **public item URL**, so scanning it opens the item page where a signed-in
> user can submit a claim — the poster itself does not embed the passcode flow.

---

### F11 — My Reports dashboard
**What it does:** lists the signed-in user's own reports.

**Files:** `app.js` (`GET /my-reports`, `requireAuth`), `views/my-reports.ejs`.

**Key logic:** filters items where `item.userId === user.id` **or**
`item.contactEmail === user.email` (case-insensitive), sorts by `reportedAt` desc, and renders a card
grid with links to the item and to its printable poster. This dual condition lets a user manage items
reported under their email on other devices/accounts.

---

### F12 — Item detail, permissions & flash feedback
**What it does:** the single-item view with matching, permissions, and status messages.

**Files:** `app.js` (`GET /items/:id`), `views/item-detail.ejs`.

**Key logic:**
- 404s if the item id is unknown.
- Computes `potentialMatches`, `canManage`, `myClaim`, and `collectionQr` (see F4/F6/F7).
- Renders badges (type, status/custody, category), a specifications grid, a 3-step "How Safe
  Claim & Collection Works" panel, an action box whose buttons depend on state
  (`open` → claim/handover/sign-in; `claimed` → success note + admin "Re-open"), a delete form for
  managers, and inline claim/handover forms toggled via `onclick`.
- An inline script maps `?success=<key>` to coloured alert banners (reported, claimed,
  claim_submitted, claim_reviewed, security_handover).

**Related management routes:** `POST /items/:id/reopen` (clears claimed state; guarded by
`canManageItem`) and `POST /items/:id/delete` (unlinks the uploaded image if it is a local
`/uploads/...` file, then removes the item; guarded by `canManageItem`).

---

### F13 — Global frontend behaviour (`public/js/main.js`)
**What it does:** shared client-side enhancements loaded on every page.

- **Mobile nav drawer** — toggles `#navDrawer` / `#navToggle`, closes on link click, outside click,
  or `Escape`; updates `aria-expanded` and the "Menu/Close" label.
- **Hero slideshow** (`#heroSlideshow` on the home page) — autoplays every **5000 ms**, with
  prev/next buttons, clickable progress segments, pause-on-hover, arrow-key navigation, and touch
  swipe support. Slide text is read from each slide's `data-kicker/title/desc` attributes and
  HTML-escaped before insertion.
- **Alert auto-dismiss** — `.alert` elements fade out after 7 s.
- **Date default** — sets `#date` (report form) to today if empty.
- **Stat count-up** — `.stat-num` values animate from 0 using an `IntersectionObserver`.

### F14 — Icons (`utils/icons.js`)
`renderIcon(name, size=16, className='')` returns an inline `<svg>` string from an `ICON_PATHS` map
(~35 icons), styled with `stroke="currentColor"`, a `package` fallback, and `flex-shrink:0`. Exposed
to every view as the `icon(...)` locals helper, so templates never use emoji.

### F15 — Data layer & home dashboard
- **Persistence helpers (`app.js`):** `readData()`, `writeData()`, `getItems()`, `saveItems()` —
  synchronous `fs.readFileSync` / `writeFileSync` on `data/items.json`. Every write rewrites the whole
  file.
- **Home dashboard (`GET /`):** computes `lostCount`, `foundCount`, `claimedCount`,
  `inCustodyCount`, the 6 most recent reports, `campusZones`, and `heroSlides`.
- **Hero slides (`getHeroSlides()`):** reads image files from `public/uploads`, sorts them
  alphabetically, and maps known base names (`library`, `student 2`, `students`) to hand-written
  kicker/title/description presets, with a generic fallback for others. Uses `fs.existsSync` /
  `readdirSync` defensively and returns `[]` on error.

> Note: `getHeroSlides()` reads the **same folder that stores user-uploaded item photos**, so any
> uploaded image may appear as a hero slide. Also, if the folder has a single image, the slideshow
> still initialises but the arrows/segments are only rendered when `heroSlides.length > 1`.

---

## 5. Data Model

**Item** (`data/items.json`), key fields:
```
id, userId, type ('lost'|'found'), category, title, description, location, date,
contactName, contactEmail, contactPhone, status ('open'|'claimed'), image,
claims: [ { claimId, userId, claimantName, claimantId, claimantEmail, claimantPhone,
            secretProof, pickupStation, pickupWindow, pickupCode, status
            ('pending'|'approved'|'declined'), decisionNotes?, approvedAt?, approvedBy?,
            submittedAt } ],
securityCustody: { isDeposited, station?, officer?, timestamp? },
reportedAt, claimedAt?, releasedBy?, verifiedOwner?, releaseNotes?
```

**User** (`data/users.json`):
```
id ('usr-xxxxxxxx'), name, email, studentId, role ('Student'|'Faculty'|'Staff'|'Visitor'|'Admin'),
salt, passwordHash, createdAt
```

**Seed data observations (inconsistencies to be aware of):**
- The seeded items **do not all follow the current schema**: early records lack `userId` and
  `securityCustody`, and the claimed example (id `a1b2c3d4-0006`) has a claim with **no `userId` and
  no `pickupCode`** — it predates the current claim flow.
- All three seeded users share the **same salt and the same password hash** (demo password
  `password123`) — fine for a demo, but it means the demo accounts are effectively cloned.
- Some seeded items still reference the old `contactEmail`-based ownership fallback rather than
  `userId`.

---

## 6. Security Posture (summary)

**Implemented**
- Passwords hashed with per-user random salt + PBKDF2-SHA512 and verified in constant time.
- Session cookie is `httpOnly` and `sameSite: 'lax'`.
- Role guards (`requireAuth`, `requireAdmin`) and per-item ownership checks (`canManageItem`).
- Open-redirect protection on all `next`/`redirectTo` targets.
- Upload allow-list (extension + mimetype) and a 5 MB size limit.
- Public pages hide reporter contact info; only admins see it.
- Server-side validation on report and account forms.

**Not implemented / risks (mainly relevant outside a course/demo context)**
- Sessions use the default in-memory store (not production-safe; no persistence/rotation).
- No CSRF tokens on any POST form.
- No rate limiting / brute-force protection on `/login`.
- Secret proofs and passwords are stored in a **plaintext JSON file** on disk.
- Secret session fallback string if `SESSION_SECRET` is unset.
- **XSS caution:** `views/poster.ejs` renders `itemUrl` and item fields via `<%= %>` (escaped); the
  detail page's feedback script uses `textContent` (safe). Item-title injection into the report-form
  live-match list uses template literals with `${m.item.title}` inside `innerHTML` — item data
  originates from user input, so this is a potential stored-XSS vector worth hardening.

---

## 7. Known Gaps / Things That Are Unclear or Incomplete

1. **README vs. reality:** "paginated card-grid" is stated but **no pagination** is implemented;
   `items.ejs` renders every match.
2. **Schema drift:** seed items use older fields (no `userId`/`securityCustody`); the app tolerates
   this via fallbacks, but data is not uniform.
3. **`getHeroSlides`** couples hero imagery to the user-upload folder — uploaded item photos can leak
   into the homepage slideshow.
4. **Self-referential NPM dependency** (`"usiu-lost-and-found": "file:"`) in `package.json`.
5. **Duplicated building-keyword lists** between `CAMPUS_ZONES` and `matcher.js` — a maintenance
   hazard if zones change.
6. **No tests** are present in the repository.
7. **Flash messaging** is ad-hoc (query strings + inline scripts) rather than a shared mechanism.
8. **Admin email rule** (`security@usiu.ac.ke`) is hard-coded; changing the security account email
   would silently drop admin rights for that user.
9. **`utils/icons.js`** contains unused icon keys (e.g. `mail`, `phone`, `message`, `calendar`) that
   are defined but not referenced by templates.

---

## 8. File-by-File Index

| File | Role |
|---|---|
| `app.js` | Express server: config, middleware, helpers, models, and all routes |
| `utils/auth.js` | User persistence + PBKDF2 hashing/verification |
| `utils/matcher.js` | `calculateSimilarity` / `findMatches` similarity engine |
| `utils/icons.js` | `renderIcon` inline-SVG helper |
| `data/items.json` | Item + claims + custody data store |
| `data/users.json` | User accounts data store |
| `views/partials/header.ejs` | Navbar, brand, mobile drawer, `<head>` |
| `views/partials/footer.ejs` | Footer + global script include |
| `views/index.ejs` | Home: hero slideshow, stats, campus zones, recent items, how-it-works |
| `views/items.ejs` | Directory: filters + card grid + client-side live filter |
| `views/item-detail.ejs` | Item detail: matches, pass, claim/handover forms, feedback |
| `views/report.ejs` | Lost/Found report form + file/URL preview + live duplicate check |
| `views/my-reports.ejs` | User's own reports |
| `views/admin.ejs` | Security admin: stats, pending claims, registry, direct release |
| `views/login.ejs` / `views/signup.ejs` | Auth forms (+ demo credentials box) |
| `views/poster.ejs` | Printable A4 QR notice poster (standalone) |
| `views/404.ejs` | Not-found / restricted-access page |
| `public/js/main.js` | Global vanilla JS (nav, slideshow, alerts, animations) |
| `public/css/style.css` | USIU brand design system & responsive layout |
| `public/uploads/` | Uploaded item images + seed hero images |
| `.gitignore` | Ignores `node_modules/`, `public/uploads/`, `*.log` |

---

### How to run
```bash
npm install
npm start        # serves http://localhost:3000
```
Demo accounts (from `views/login.ejs`):
- Student — `amara.osei@usiu.ac.ke` / `password123`
- Security Admin — `security@usiu.ac.ke` / `password123`
