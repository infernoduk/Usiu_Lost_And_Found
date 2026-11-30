# USIU-Africa Lost & Found Management System

A web-based Lost and Found Management System for the USIU-Africa campus community.

## Tech Stack
- **Backend**: Node.js + Express
- **Templating**: EJS (Embedded JavaScript)
- **Data Storage**: JSON file (`data/items.json`)
- **Frontend**: Vanilla HTML/CSS/JS (no frameworks)

## Features
- 🔍 **Search & Filter** – keyword search, filter by type, category, and status
- 📝 **Report Items** – submit lost or found item reports with optional photo upload
- 📋 **Browse Items** – paginated card-grid of all reports
- 🎉 **Mark as Claimed** – close the loop once an item is returned
- 🗑️ **Delete Reports** – remove stale entries
- 📊 **Live Stats** – dashboard counters for lost, found, and claimed items

## Setup & Run

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the server:
   ```bash
   npm start
   ```
   or:
   ```bash
   node app.js
   ```

3. Open your browser at **http://localhost:3000**

## Project Structure
```
Lost_and_found/
├── app.js              # Main Express server
├── package.json
├── data/
│   └── items.json      # Dynamic data store
├── public/
│   ├── css/
│   │   └── style.css
│   ├── js/
│   │   └── main.js
│   └── uploads/        # Uploaded item images
└── views/
    ├── partials/
    │   ├── header.ejs
    │   └── footer.ejs
    ├── index.ejs        # Home / Dashboard
    ├── items.ejs        # Browse all items
    ├── item-detail.ejs  # Single item view
    ├── report.ejs       # Report form
    └── 404.ejs
```

## Notes
- Do **not** use Nodemon; run with `node app.js` directly.
- Uploaded images are saved to `public/uploads/`.
- Data is persisted in `data/items.json` (no database needed).
