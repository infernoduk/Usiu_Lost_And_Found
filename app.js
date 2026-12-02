const express = require('express');
const session = require('express-session');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const multer = require('multer');
const QRCode = require('qrcode');
const { calculateSimilarity, findMatches } = require('./utils/matcher');
const {
  findUserByEmail,
  findUserById,
  createUser,
  verifyPassword
} = require('./utils/auth');
const { renderIcon } = require('./utils/icons');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data', 'items.json');
const UPLOADS_DIR = path.join(__dirname, 'public', 'uploads');

// ── Ensure uploads directory exists ───────────────────────────────────────────
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// ── Multer configuration (image uploads) ──────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, uuidv4() + ext);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp/;
    const ok = allowed.test(path.extname(file.originalname).toLowerCase()) &&
               allowed.test(file.mimetype);
    cb(ok ? null : new Error('Only image files are allowed'), ok);
  }
});

// ── View Engine ───────────────────────────────────────────────────────────────
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'usiu-campusfind-session-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  }
}));

// Expose safe currentUser object and SVG icon helper to all views
app.use((req, res, next) => {
  res.locals.icon = renderIcon;
  res.locals.currentUser = null;
  res.locals.isAdmin = false;
  if (req.session && req.session.userId) {
    const user = findUserById(req.session.userId);
    if (user) {
      const { salt, passwordHash, ...safeUser } = user;
      res.locals.currentUser = safeUser;
      res.locals.isAdmin = isAdminUser(safeUser);
    } else {
      delete req.session.userId;
    }
  }
  next();
});

function getSafeRedirect(target, fallback = '/my-reports') {
  if (typeof target === 'string' && target.startsWith('/') && !target.startsWith('//') && !target.startsWith('/\\')) {
    return target;
  }
  return fallback;
}

function requireAuth(req, res, next) {
  if (res.locals.currentUser) return next();
  const nextUrl = req.method === 'GET' ? req.originalUrl : '/items';
  return res.redirect(`/login?next=${encodeURIComponent(nextUrl)}&info=auth_required`);
}

function isAdminUser(user) {
  if (!user) return false;
  return user.role === 'Staff' || user.role === 'Admin' || (user.email && user.email.toLowerCase() === 'security@usiu.ac.ke');
}

function requireAdmin(req, res, next) {
  if (!res.locals.currentUser) {
    return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}&info=auth_required`);
  }
  if (!isAdminUser(res.locals.currentUser)) {
    return res.status(403).render('404', { message: 'Access restricted to Campus Security Administrators.' });
  }
  return next();
}

function canManageItem(user, item) {
  if (!user || !item) return false;
  if (isAdminUser(user)) return true;
  if (item.userId && item.userId === user.id) return true;
  return Boolean(item.contactEmail && item.contactEmail.toLowerCase() === user.email.toLowerCase());
}

function generatePickupCode() {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `CF-${num}`;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function readData() {
  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  return JSON.parse(raw);
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function getItems() {
  return readData().items || [];
}

function saveItems(items) {
  writeData({ items });
}

const CAMPUS_ZONES = [
  { id: 'chandaria', name: 'Chandaria School of Business', icon: 'briefcase', match: ['chandaria'] },
  { id: 'lillian-beam', name: 'Lillian K. Beam Building', icon: 'building', match: ['lillian', 'beam'] },
  { id: 'science-centre', name: 'Science Centre', icon: 'flask', match: ['science centre', 'science lab'] },
  { id: 'shss', name: 'School of Humanities and Social Sciences (SHSS)', icon: 'globe', match: ['humanities', 'shss'] },
  { id: 'wooden-blocks', name: 'Wooden Blocks', icon: 'building', match: ['wooden'] },
  { id: 'freida-brown', name: 'Freida Brown Student Center', icon: 'coffee', match: ['freida brown', 'student center', 'student centre', 'cafeteria'] },
  { id: 'library', name: 'Library and Information Center', icon: 'book', match: ['library'] },
  { id: 'administration', name: 'Administration Building', icon: 'shield', match: ['administration', 'admin block'] },
  { id: 'auditorium', name: 'Auditorium', icon: 'mic', match: ['auditorium'] },
  { id: 'old-lab', name: 'Old Lab Building', icon: 'laptop', match: ['old lab', 'computer lab'] },
  { id: 'rstu', name: 'RSTU Classroom Block', icon: 'file', match: ['rstu', 'lecture hall'] },
  { id: 'residence-1', name: 'Student Residence Hall 1', icon: 'home', match: ['residence hall 1'] },
  { id: 'residence-2', name: 'Student Residence Hall 2', icon: 'home', match: ['residence hall 2'] }
];

function itemMatchesZone(item, zoneDef) {
  const loc = (item.location || '').toLowerCase();
  return zoneDef.match.some(m => loc.includes(m));
}

// Group campus locations into major USIU building zones
function getCampusZones(items) {
  return CAMPUS_ZONES.map(zone => {
    const zoneItems = items.filter(i => itemMatchesZone(i, zone));
    const lostCount = zoneItems.filter(i => i.type === 'lost' && i.status === 'open').length;
    const foundCount = zoneItems.filter(i => i.type === 'found' && i.status === 'open').length;
    const claimedCount = zoneItems.filter(i => i.status === 'claimed').length;
    return {
      ...zone,
      total: zoneItems.length,
      lostCount,
      foundCount,
      claimedCount
    };
  });
}

const CATEGORIES = [
  'Electronics', 'Clothing', 'Accessories', 'Documents',
  'Keys', 'Stationery', 'Bags', 'Jewelry', 'Books', 'Other'
];

const LOCATIONS = [
  ...CAMPUS_ZONES.map(z => z.name),
  'Other'
];

// ── AUTH ROUTES ───────────────────────────────────────────────────────────────

// Sign In Form (GET)
app.get('/login', (req, res) => {
  if (res.locals.currentUser) {
    return res.redirect(getSafeRedirect(req.query.next, '/my-reports'));
  }

  let success = null;
  if (req.query.success === 'logged_out') {
    success = 'You have been signed out.';
  }

  let error = null;
  if (req.query.info === 'auth_required') {
    error = 'Please sign in to access that page or perform that action.';
  }

  res.render('login', {
    error,
    success,
    email: '',
    next: getSafeRedirect(req.query.next, '')
  });
});

// Sign In Submit (POST)
app.post('/login', (req, res) => {
  const { email, password, next } = req.body;
  const safeNext = getSafeRedirect(next, '/my-reports');

  if (!email || !password) {
    return res.render('login', {
      error: 'Please enter both your email address and password.',
      success: null,
      email: email || '',
      next: getSafeRedirect(next, '')
    });
  }

  const user = findUserByEmail(email);
  if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
    return res.render('login', {
      error: 'Invalid email address or password.',
      success: null,
      email: email || '',
      next: getSafeRedirect(next, '')
    });
  }

  req.session.userId = user.id;
  return res.redirect(safeNext);
});

// Sign Up Form (GET)
app.get('/signup', (req, res) => {
  if (res.locals.currentUser) {
    return res.redirect('/my-reports');
  }
  res.render('signup', {
    error: null,
    formData: {},
    next: getSafeRedirect(req.query.next, '')
  });
});

// Sign Up Submit (POST)
app.post('/signup', (req, res) => {
  const { name, email, studentId, role, password, confirmPassword, next } = req.body;
  const allowedRoles = ['Student', 'Faculty', 'Staff', 'Visitor'];
  let error = null;

  if (!name || name.trim().length < 2) {
    error = 'Full name must be at least 2 characters.';
  } else if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    error = 'Please provide a valid email address.';
  } else if (!studentId || studentId.trim().length < 2) {
    error = 'Student or Staff ID is required.';
  } else if (!allowedRoles.includes(role)) {
    error = 'Please select a valid campus role.';
  } else if (!password || password.length < 6) {
    error = 'Password must be at least 6 characters long.';
  } else if (password !== confirmPassword) {
    error = 'Passwords do not match.';
  } else if (findUserByEmail(email)) {
    error = 'An account with this email address already exists.';
  }

  if (error) {
    return res.render('signup', {
      error,
      formData: req.body,
      next: getSafeRedirect(next, '')
    });
  }

  const newUser = createUser({ name, email, studentId, role, password });
  req.session.userId = newUser.id;
  return res.redirect(getSafeRedirect(next, '/my-reports'));
});

// Sign Out (POST & GET)
function handleLogout(req, res) {
  req.session.destroy(() => {
    res.clearCookie('connect.sid');
    res.redirect('/login?success=logged_out');
  });
}
app.post('/logout', handleLogout);
app.get('/logout', handleLogout);

// User Dashboard / My Reports (GET)
app.get('/my-reports', requireAuth, (req, res) => {
  const user = res.locals.currentUser;
  const items = getItems();
  const myItems = items
    .filter(item =>
      (item.userId && item.userId === user.id) ||
      (item.contactEmail && item.contactEmail.toLowerCase() === user.email.toLowerCase())
    )
    .sort((a, b) => new Date(b.reportedAt) - new Date(a.reportedAt));

  res.render('my-reports', { myItems });
});

// ── ROUTES ────────────────────────────────────────────────────────────────────

function getHeroSlides() {
  try {
    if (!fs.existsSync(UPLOADS_DIR)) return [];
    const files = fs.readdirSync(UPLOADS_DIR)
      .filter(file => /\.(jpe?g|png|webp|gif)$/i.test(file))
      .sort((a, b) => a.localeCompare(b));

    const presets = {
      library: {
        kicker: 'USIU-Africa Main Library & Study Zones',
        title: "Lost something?\nLet's find it.",
        description: 'CampusFind connects lost belongings with their owners—powered by smart algorithmic matching, campus security custody tracking, and instant notice generation.'
      },
      'student 2': {
        kicker: 'Verified Campus Custody & Claims',
        title: 'Safe, verified\nitem returns.',
        description: 'Items turned in to the USIU-Africa Security Desk are logged with custody tracking and secret-proof ownership verification so belongings reach their rightful owner.'
      },
      students: {
        kicker: 'Built for the USIU-Africa Community',
        title: 'Report, match,\nand reunite fast.',
        description: 'Search live campus records by building zone, generate printable A4 QR noticeboard flyers, and get instant smart match alerts.'
      }
    };

    return files.map(file => {
      const baseName = path.basename(file, path.extname(file))
        .replace(/[_-]+/g, ' ')
        .trim();
      const key = baseName.toLowerCase();
      const preset = presets[key];
      const fallbackLabel = baseName
        ? baseName.replace(/\b\w/g, ch => ch.toUpperCase())
        : 'USIU-Africa Campus';

      return {
        src: `/uploads/${encodeURIComponent(file)}`,
        kicker: preset ? preset.kicker : `${fallbackLabel} • USIU-Africa`,
        title: preset ? preset.title : `Lost something?\nLet's find it.`,
        description: preset ? preset.description : 'CampusFind connects lost belongings with their owners across USIU-Africa—powered by smart matching and campus security custody.'
      };
    });
  } catch (err) {
    return [];
  }
}

// Home / Dashboard
app.get('/', (req, res) => {
  const items = getItems();
  const lostCount = items.filter(i => i.type === 'lost' && i.status === 'open').length;
  const foundCount = items.filter(i => i.type === 'found' && i.status === 'open').length;
  const claimedCount = items.filter(i => i.status === 'claimed').length;
  const inCustodyCount = items.filter(i => i.securityCustody && i.securityCustody.isDeposited).length;
  const recent = [...items]
    .sort((a, b) => new Date(b.reportedAt) - new Date(a.reportedAt))
    .slice(0, 6);
  const campusZones = getCampusZones(items);
  const heroSlides = getHeroSlides();

  res.render('index', {
    lostCount,
    foundCount,
    claimedCount,
    inCustodyCount,
    recent,
    totalItems: items.length,
    campusZones,
    heroSlides
  });
});

// Browse All Items (with zone, category, type, and keyword filtering)
app.get('/items', (req, res) => {
  let items = getItems();
  const { type, category, status, zone, q, filter } = req.query;

  if (type && type !== 'all') {
    items = items.filter(i => i.type === type);
  }
  if (category && category !== 'all') {
    items = items.filter(i => i.category.toLowerCase() === category.toLowerCase());
  }
  if (status && status !== 'all') {
    items = items.filter(i => i.status === status);
  }
  if (filter === 'custody') {
    items = items.filter(i => i.securityCustody && i.securityCustody.isDeposited);
  }
  if (zone && zone !== 'all') {
    const matchedZone = CAMPUS_ZONES.find(z => z.id === zone);
    if (matchedZone) {
      items = items.filter(i => itemMatchesZone(i, matchedZone));
    } else {
      const kw = zone.toLowerCase();
      items = items.filter(i => (i.location || '').toLowerCase().includes(kw));
    }
  }
  if (q && q.trim()) {
    const kw = q.trim().toLowerCase();
    items = items.filter(i =>
      i.title.toLowerCase().includes(kw) ||
      i.description.toLowerCase().includes(kw) ||
      i.location.toLowerCase().includes(kw) ||
      i.category.toLowerCase().includes(kw)
    );
  }

  items.sort((a, b) => new Date(b.reportedAt) - new Date(a.reportedAt));
  const campusZones = getCampusZones(getItems());

  res.render('items', {
    items,
    categories: CATEGORIES,
    campusZones,
    filters: { type, category, status, zone, q, filter }
  });
});

// Item Detail View with Smart Matcher (Privacy-Protected)
app.get('/items/:id', async (req, res) => {
  const items = getItems();
  const item = items.find(i => i.id === req.params.id);
  if (!item) return res.status(404).render('404', { message: 'Item report not found.' });

  // Compute smart matching suggestions
  const potentialMatches = findMatches(item, items);
  const canManage = canManageItem(res.locals.currentUser, item);
  const user = res.locals.currentUser;

  // Only expose the logged-in user's own claim & digital collection pass
  let myClaim = null;
  let collectionQr = null;
  if (user && Array.isArray(item.claims)) {
    myClaim = item.claims.find(c =>
      (c.userId && c.userId === user.id) ||
      (c.claimantEmail && c.claimantEmail.toLowerCase() === user.email.toLowerCase())
    ) || null;

    if (myClaim && myClaim.pickupCode) {
      try {
        const passPayload = `USIU-CAMPUSFIND|ITEM:${item.id}|CODE:${myClaim.pickupCode}|DESK:${myClaim.pickupStation || 'Security Desk'}`;
        collectionQr = await QRCode.toDataURL(passPayload, {
          width: 180,
          margin: 1,
          color: { dark: '#003366', light: '#FFFFFF' }
        });
      } catch (e) {
        collectionQr = null;
      }
    }
  }

  res.render('item-detail', {
    item,
    potentialMatches,
    canManage,
    myClaim,
    collectionQr
  });
});

// Printable Noticeboard Poster Generator with Live QR Code
app.get('/items/:id/poster', async (req, res) => {
  const items = getItems();
  const item = items.find(i => i.id === req.params.id);
  if (!item) return res.status(404).render('404', { message: 'Item not found.' });

  try {
    const fullUrl = `${req.protocol}://${req.get('host')}/items/${item.id}`;
    const qrDataUrl = await QRCode.toDataURL(fullUrl, {
      width: 260,
      margin: 1,
      color: { dark: '#0D2B45', light: '#FFFFFF' }
    });

    res.render('poster', {
      item,
      qrDataUrl,
      itemUrl: fullUrl
    });
  } catch (err) {
    console.error('QR generation error:', err);
    res.status(500).send('Error generating notice poster.');
  }
});

// Report Form (GET)
app.get('/report', requireAuth, (req, res) => {
  const user = res.locals.currentUser;
  res.render('report', {
    categories: CATEGORIES,
    locations: LOCATIONS,
    errors: [],
    formData: {
      type: req.query.type || 'lost',
      contactName: user.name,
      contactEmail: user.email
    }
  });
});

// Report Form (POST)
app.post('/report', requireAuth, upload.single('image'), (req, res) => {
  const { type, category, title, description, location, date, contactName, contactEmail, contactPhone, imageUrl } = req.body;
  const errors = [];

  if (!type || !['lost', 'found'].includes(type)) errors.push('Please select Lost or Found.');
  if (!category) errors.push('Category is required.');
  if (!title || title.trim().length < 3) errors.push('Item name must be at least 3 characters.');
  if (!description || description.trim().length < 10) errors.push('Description must be at least 10 characters.');
  if (!location) errors.push('Location is required.');
  if (!date) errors.push('Date is required.');
  if (!contactName || contactName.trim().length < 2) errors.push('Your full name is required.');
  if (!contactEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) errors.push('A valid email address is required.');

  const trimmedImageUrl = imageUrl ? imageUrl.trim() : '';
  if (trimmedImageUrl && !/^https?:\/\/.+/i.test(trimmedImageUrl)) {
    errors.push('Image link must be a valid http:// or https:// URL.');
  }

  if (errors.length > 0) {
    if (req.file) fs.unlinkSync(req.file.path);
    return res.render('report', {
      categories: CATEGORIES,
      locations: LOCATIONS,
      errors,
      formData: req.body
    });
  }

  const imagePath = req.file ? '/uploads/' + req.file.filename : trimmedImageUrl;
  const newItem = {
    id: uuidv4(),
    userId: res.locals.currentUser.id,
    type,
    category,
    title: title.trim(),
    description: description.trim(),
    location,
    date,
    contactName: contactName.trim(),
    contactEmail: contactEmail.trim().toLowerCase(),
    contactPhone: contactPhone ? contactPhone.trim() : '',
    status: 'open',
    image: imagePath,
    claims: [],
    securityCustody: { isDeposited: false },
    reportedAt: new Date().toISOString()
  };

  const items = getItems();
  items.push(newItem);
  saveItems(items);

  res.redirect('/items/' + newItem.id + '?success=reported');
});

// ── Verification Claim Submission (POST) ──────────────────────────────────────
app.post('/items/:id/claim-request', requireAuth, (req, res) => {
  const items = getItems();
  const idx = items.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Item not found' });

  const user = res.locals.currentUser;
  const { secretProof, pickupStation, pickupWindow, claimantPhone } = req.body;
  if (!secretProof || !secretProof.trim()) {
    return res.redirect(`/items/${req.params.id}?error=missing_claim_fields`);
  }

  const claim = {
    claimId: 'clm-' + Date.now().toString().slice(-6),
    userId: user.id,
    claimantName: user.name,
    claimantId: user.studentId || 'USIU Member',
    claimantEmail: user.email,
    claimantPhone: claimantPhone ? claimantPhone.trim() : '',
    secretProof: secretProof.trim(),
    pickupStation: pickupStation || (items[idx].securityCustody && items[idx].securityCustody.station) || 'Administration Building – Main Security Control Room',
    pickupWindow: pickupWindow || 'Morning (8:00 AM – 12:00 PM)',
    pickupCode: generatePickupCode(),
    status: 'pending',
    submittedAt: new Date().toISOString()
  };

  if (!items[idx].claims) items[idx].claims = [];
  items[idx].claims.push(claim);
  saveItems(items);

  res.redirect(`/items/${req.params.id}?success=claim_submitted`);
});

// ── Review Claim Verification (Admin Release / Decline) ───────────────────────
app.post('/items/:id/claim-review', requireAdmin, (req, res) => {
  const items = getItems();
  const itemIdx = items.findIndex(i => i.id === req.params.id);
  if (itemIdx === -1) return res.status(404).json({ error: 'Item not found' });

  const item = items[itemIdx];
  const { claimId, action, notes, redirectTo } = req.body;

  if (!item.claims) item.claims = [];
  const claimIdx = item.claims.findIndex(c => c.claimId === claimId);

  if (claimIdx !== -1) {
    if (action === 'approve') {
      if (!item.claims[claimIdx].pickupCode) {
        item.claims[claimIdx].pickupCode = generatePickupCode();
      }
      item.claims[claimIdx].status = 'approved';
      item.claims[claimIdx].decisionNotes = notes || 'Verified by Campus Security Admin. Ready for collection with USIU ID and passcode.';
      item.claims[claimIdx].approvedAt = new Date().toISOString();
      item.claims[claimIdx].approvedBy = res.locals.currentUser.name;
      item.status = 'claimed';
      item.claimedAt = new Date().toISOString();
      item.releasedBy = res.locals.currentUser.name;
      item.verifiedOwner = item.claims[claimIdx].claimantName;
    } else {
      item.claims[claimIdx].status = 'declined';
      item.claims[claimIdx].decisionNotes = notes || 'Details did not match item specifications.';
    }
    saveItems(items);
  }

  const dest = getSafeRedirect(redirectTo, `/items/${req.params.id}?success=claim_reviewed`);
  res.redirect(dest);
});

// ── Admin Security Desk Dashboard ─────────────────────────────────────────────
app.get('/admin', requireAdmin, (req, res) => {
  const items = getItems();
  const sortedItems = [...items].sort((a, b) => new Date(b.reportedAt) - new Date(a.reportedAt));

  const pendingClaims = [];
  sortedItems.forEach(item => {
    if (Array.isArray(item.claims)) {
      item.claims.forEach(claim => {
        if (claim.status === 'pending') {
          pendingClaims.push({ item, claim });
        }
      });
    }
  });

  const stats = {
    totalReported: items.length,
    openLost: items.filter(i => i.type === 'lost' && i.status === 'open').length,
    openFound: items.filter(i => i.type === 'found' && i.status === 'open').length,
    pendingClaims: pendingClaims.length,
    inCustody: items.filter(i => i.securityCustody && i.securityCustody.isDeposited && i.status === 'open').length,
    released: items.filter(i => i.status === 'claimed').length
  };

  res.render('admin', {
    items: sortedItems,
    pendingClaims,
    stats,
    success: req.query.success || null
  });
});

// Admin Direct Release (for items handed over at desk without online claim)
app.post('/admin/items/:id/release', requireAdmin, (req, res) => {
  const items = getItems();
  const idx = items.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).render('404', { message: 'Item not found.' });

  const { recipientName, recipientId, notes } = req.body;
  items[idx].status = 'claimed';
  items[idx].claimedAt = new Date().toISOString();
  items[idx].releasedBy = res.locals.currentUser.name;
  items[idx].verifiedOwner = recipientName ? `${recipientName.trim()} (${recipientId ? recipientId.trim() : 'ID Verified'})` : 'Verified at Security Desk';
  items[idx].releaseNotes = notes ? notes.trim() : 'Released directly at Campus Security Desk after ID verification.';
  saveItems(items);

  res.redirect('/admin?success=released');
});

// ── Official Campus Security Handover (POST) ──────────────────────────────────
app.post('/items/:id/security-handover', requireAuth, (req, res) => {
  const items = getItems();
  const idx = items.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Item not found' });

  const { station, officer } = req.body;
  items[idx].securityCustody = {
    isDeposited: true,
    station: station || 'Administration Building – Main Security Control Room',
    officer: officer || 'On-Duty Security Officer',
    timestamp: new Date().toISOString()
  };
  saveItems(items);

  res.redirect(`/items/${req.params.id}?success=security_handover`);
});

// Reopen Item (POST)
app.post('/items/:id/reopen', requireAuth, (req, res) => {
  const items = getItems();
  const idx = items.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });

  if (!canManageItem(res.locals.currentUser, items[idx])) {
    return res.status(403).render('404', { message: 'Only the item reporter or Campus Security Staff can reopen this report.' });
  }

  items[idx].status = 'open';
  delete items[idx].claimedAt;
  delete items[idx].verifiedOwner;
  saveItems(items);

  res.redirect('/items/' + req.params.id);
});

// Delete Item (POST)
app.post('/items/:id/delete', requireAuth, (req, res) => {
  let items = getItems();
  const item = items.find(i => i.id === req.params.id);
  if (!item) return res.status(404).render('404', { message: 'Item not found.' });

  if (!canManageItem(res.locals.currentUser, item)) {
    return res.status(403).render('404', { message: 'Only the item reporter or Campus Security Staff can delete this listing.' });
  }

  if (item.image && item.image.startsWith('/uploads/')) {
    const imgPath = path.join(__dirname, 'public', item.image);
    if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
  }
  items = items.filter(i => i.id !== req.params.id);
  saveItems(items);

  res.redirect('/items?success=deleted');
});

// Live Duplicate & Smart Match API (for /report dynamic prompt)
app.get('/api/check-duplicates', (req, res) => {
  const { title, category, type } = req.query;
  if (!title || title.length < 3) return res.json({ matches: [] });

  const items = getItems();
  const dummyItem = {
    id: 'probe',
    type: type || 'lost',
    category: category || 'Other',
    title: title,
    description: '',
    location: ''
  };

  const matches = findMatches(dummyItem, items).slice(0, 3);
  res.json({ matches });
});

// 404 Fallback
app.use((req, res) => {
  res.status(404).render('404', { message: 'Page not found.' });
});

// ── Server Start ──────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`USIU CampusFind running at http://localhost:${PORT}`);
});
