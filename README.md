# USIU-Africa CampusFind — Lost & Found Management System

CampusFind is a web-based lost and found platform built for the USIU-Africa campus community. Students, faculty, staff, and visitors can report lost or found items, browse a public directory, and — through a verified claim process overseen by Campus Security — get belongings returned to their rightful owners.

## What it does

The platform solves the classic campus problem of scattered, word-of-mouth lost and found. Instead of posting on noticeboards or WhatsApp groups, everyone reports into one place. The system then helps match lost reports against found reports automatically, and provides a secure handover workflow so items are only released to verified owners.

## Technology

- **Runtime and server:** Node.js with Express
- **Templating:** EJS (server-side rendered HTML)
- **Data storage:** JSON files (`data/items.json` and `data/users.json`) — no database required
- **File uploads:** Multer for item photos
- **QR codes:** generated locally with the `qrcode` library (no external API)
- **Frontend:** plain HTML, CSS, and JavaScript — no frameworks or build step

## Features

**Reporting and browsing**
- Report a lost or found item with a title, description, category, campus location, and an optional photograph.
- Browse the full directory and filter by type (lost/found), category, status, and campus building zone.
- Search all reports by keyword across the title, description, location, and category.
- View a detailed page for any item, including the reporter's contact details for direct communication.

**Smart matching**
- When you open any item, the system automatically scans opposite-type reports and suggests potential matches. It scores similarity based on category, campus building, and shared keywords in the title and description. Anything above a threshold is shown as a suggested match.
- A live duplicate check warns you before you submit a report if a similar item already exists.

**Verified claims and returns**
- To claim an item, you submit a secret distinguishing detail (only the true owner would know it). You can also choose a pickup desk and time window.
- Once a claim is submitted, the claimant receives a digital collection pass with a unique pickup code and a QR code.
- A Campus Security administrator reviews every claim and either approves or declines it.
- If no online claim is needed, an admin can release an item directly in person (for example, when the owner walks up to the security desk).

**Security custody**
- High-value or important items can be deposited with Campus Security. The system records the station, the officer on duty, and the time of handover.
- Items in custody are flagged with an "In Custody" badge and can be filtered from the directory.
- Once an item is released, its status changes to claimed and the handover record is preserved.

**Admin dashboard**
- A dedicated Security Desk dashboard shows live statistics (open lost, open found, pending claims, items in custody, released items).
- Admins can review and decide on pending claims, mark items into custody, release items directly, reopen previously claimed items, and delete reports.

**User accounts**
- Sign up and log in with an email and password. Passwords are hashed with PBKDF2 and a per-user salt, never stored in plain text.
- Roles include Student, Faculty, Staff, Visitor, and Admin. Staff and Admin accounts (or the official campus security email) get access to the admin dashboard.
- Each user has a personal "My Reports" page listing everything they have reported.

**Privacy**
- Reporter contact details are shown publicly so finders and owners can communicate directly, but passwords and account security details are never exposed.

## Getting started

### Prerequisites
- Node.js (version 14 or later recommended)

### Installation

1. Install the dependencies:
   ```bash
   npm install
   ```

2. Start the server:
   ```bash
   node app.js
   ```
   or
   ```bash
   npm start
   ```

3. Open your browser and go to **http://localhost:3000**

> Note: Do not use Nodemon or other auto-restart tools. The application writes data to JSON files on every change, and a file watcher can cause unexpected behavior. Run it directly with `node app.js`.

## Project structure

```
Lost_and_found/
├── app.js                      # Express server, routes, and middleware
├── package.json
├── data/
│   ├── items.json              # All reported items
│   └── users.json              # User accounts (hashed passwords)
├── public/
│   ├── css/
│   │   └── style.css           # All styling
│   ├── js/
│   │   └── main.js             # Client-side interactions
│   └── uploads/                # Uploaded item photos and hero images
├── utils/
│   ├── auth.js                 # User management and password hashing
│   ├── icons.js                # Inline SVG icon renderer
│   └── matcher.js              # Smart matching algorithm
└── views/
    ├── partials/
    │   ├── header.ejs          # Navigation and page header
    │   └── footer.ejs
    ├── index.ejs               # Home page with live stats
    ├── items.ejs               # Browse directory with filters
    ├── item-detail.ejs         # Single item + claim forms
    ├── report.ejs              # Report a lost or found item
    ├── my-reports.ejs          # User's own reports
    ├── admin.ejs               # Security admin dashboard
    ├── login.ejs
    ├── signup.ejs
    └── 404.ejs
```

## How data is stored

All data is kept in two JSON files inside the `data/` folder:
- `items.json` holds every reported item, including its claims list and security custody record.
- `users.json` holds user accounts with hashed passwords and per-user salts.

There is no database server. The application reads and writes these files on every request, which is appropriate for a campus-scale deployment but would need to be swapped for a real database under heavy load.

## Notes and limitations
- Uploaded images are saved to `public/uploads/` and served as static files. The maximum upload size is 5 MB.
- The session secret falls back to a hardcoded value if the `SESSION_SECRET` environment variable is not set. Set it in production.
- The seed accounts in `data/users.json` all share the same password hash for demo purposes. Change them before any real deployment.
- There is no build step — the project runs directly from source.

