// utils/auth.js – Authentication and user management helpers
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');

const USERS_FILE = path.join(__dirname, '..', 'data', 'users.json');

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

function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
}

function verifyPassword(password, salt, hash) {
  if (!password || !salt || !hash) return false;
  const computed = hashPassword(password, salt);
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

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
