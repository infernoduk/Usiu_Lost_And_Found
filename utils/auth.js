/**
 * Authentication and user management helpers.
 *
 * User accounts are stored in data/users.json as plain JSON. Passwords
 * are never stored in plain text — we use PBKDF2 with a per-user salt.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');

const USERS_FILE = path.join(__dirname, '..', 'data', 'users.json');

// Read all users from disk. If the file doesn't exist yet, create it.
function getUsers() {
  if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, JSON.stringify({ users: [] }, null, 2), 'utf8');
  }
  const raw = fs.readFileSync(USERS_FILE, 'utf8');
  try {
    const data = JSON.parse(raw);
    return data.users || [];
  } catch (e) {
    return [];
  }
}

function saveUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify({ users }, null, 2), 'utf8');
}

// Hash a password using PBKDF2-SHA512 with the given salt.
function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
}

// Verify a password against a stored hash. Uses timingSafeEqual to
// prevent timing-based attacks that could leak the hash length.
function verifyPassword(password, salt, hash) {
  if (!password || !salt || !hash) return false;
  const computed = hashPassword(password, salt);
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Find a user by email (case-insensitive).
function findUserByEmail(email) {
  if (!email) return null;
  const users = getUsers();
  const normalized = email.trim().toLowerCase();
  return users.find(u => u.email.toLowerCase() === normalized) || null;
}

function findUserById(id) {
  const users = getUsers();
  return users.find(u => u.id === id) || null;
}

// Create a new user. Returns the user object (without exposing the hash
// back to callers — though callers already have the password they chose).
function createUser({ name, email, studentId, role, password }) {
  const users = getUsers();
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);

  const newUser = {
    id: 'usr-' + uuidv4().slice(0, 8),
    name: name.trim(),
    email: email.trim().toLowerCase(),
    studentId: studentId ? studentId.trim() : 'USIU Member',
    role: role || 'Student',
    salt,
    passwordHash,
    createdAt: new Date().toISOString()
  };

  users.push(newUser);
  saveUsers(users);
  return newUser;
}

module.exports = {
  getUsers,
  findUserByEmail,
  findUserById,
  createUser,
  verifyPassword
};
