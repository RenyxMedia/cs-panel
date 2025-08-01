require('dotenv').config();
const express = require('express');
const session = require('express-session');
const passport = require('passport');
const DiscordStrategy = require('passport-discord').Strategy;
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const bodyParser = require('body-parser');

const app = express();
const PORT = process.env.PORT || 3000;

// Data files paths
const DATA_DIR = path.resolve(__dirname, 'data');
const BANS_FILE = path.join(DATA_DIR, 'bans.json');
const LOGS_FILE = path.join(DATA_DIR, 'logs.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
if (!fs.existsSync(BANS_FILE)) fs.writeFileSync(BANS_FILE, '[]');
if (!fs.existsSync(LOGS_FILE)) fs.writeFileSync(LOGS_FILE, '[]');
if (!fs.existsSync(SETTINGS_FILE)) fs.writeFileSync(SETTINGS_FILE, '{}');

// Helper to read/write JSON
function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public'));
app.use(session({
  secret: process.env.SESSION_SECRET || 'supersecretkey',
  resave: false,
  saveUninitialized: false,
}));
app.use(passport.initialize());
app.use(passport.session());

// Load settings on server start
let settings = readJson(SETTINGS_FILE);

// Passport OAuth Setup
passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((obj, done) => done(null, obj));

passport.use(new DiscordStrategy({
  clientID: process.env.DISCORD_CLIENT_ID,
  clientSecret: process.env.DISCORD_CLIENT_SECRET,
  callbackURL: settings.discordRedirectUri || process.env.DISCORD_REDIRECT_URI,
  scope: ['identify', 'email', 'guilds']
}, (accessToken, refreshToken, profile, done) => {
  // Log user login
  const logs = readJson(LOGS_FILE);
  logs.unshift({
    id: profile.id,
    username: profile.username + '#' + profile.discriminator,
    email: profile.email || 'N/A',
    loginAt: new Date().toISOString()
  });
  // Limit log length
  if (logs.length > 100) logs.pop();
  writeJson(LOGS_FILE, logs);

  done(null, profile);
}));

// Authentication routes
app.get('/login', passport.authenticate('discord'));

app.get('/callback', passport.authenticate('discord', {
  failureRedirect: '/'
}), (req, res) => {
  res.redirect('/'); // Redirect to admin panel frontend on success
});

// Middleware to protect admin routes
function ensureAuth(req, res, next) {
  if (req.isAuthenticated()) {
    // Check if user has admin role if needed here (optional)
    return next();
  }
  res.status(401).send('Unauthorized');
}

// API Routes

// Get current user info
app.get('/api/user', ensureAuth, (req, res) => {
  res.json({
    id: req.user.id,
    username: req.user.username + '#' + req.user.discriminator,
    email: req.user.email || null
  });
});

// Get bans list
app.get('/api/bans', ensureAuth, (req, res) => {
  res.json(readJson(BANS_FILE));
});

// Add a ban
app.post('/api/ban', ensureAuth, (req, res) => {
  const { discordId } = req.body;
  if (!discordId) return res.status(400).json({ error: 'Missing discordId' });

  const bans = readJson(BANS_FILE);
  if (bans.find(b => b.id === discordId)) {
    return res.status(409).json({ error: 'User already banned' });
  }
  bans.push({ id: discordId, bannedAt: new Date().toISOString() });
  writeJson(BANS_FILE, bans);
  res.json({ success: true, message: `User ${discordId} banned.` });
});

// Get logs (login and announcements)
app.get('/api/logs', ensureAuth, (req, res) => {
  res.json(readJson(LOGS_FILE));
});

// Post announcement
app.post('/api/announcement', ensureAuth, (req, res) => {
  const { message } = req.body;
  if (!message) return res.status(400).json({ error: 'Missing message' });

  // Save announcement in logs
  const logs = readJson(LOGS_FILE);
  logs.unshift({
    announcement: message,
    createdAt: new Date().toISOString()
  });
  if (logs.length > 100) logs.pop();
  writeJson(LOGS_FILE, logs);

  // Optional: send to webhook here

  res.json({ success: true });
});

// Get current settings
app.get('/api/settings', ensureAuth, (req, res) => {
  res.json(settings);
});

// Update settings
app.post('/api/settings', ensureAuth, (req, res) => {
  const newSettings = req.body;
  settings = { ...settings, ...newSettings };
  writeJson(SETTINGS_FILE, settings);
  res.json({ success: true });
});

// Logout
app.get('/logout', (req, res) => {
  req.logout(() => {
    res.redirect('/');
  });
});

// Serve index.html as frontend UI
app.get('/', ensureAuth, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start server
app.listen(PORT, () => {
  console.log(`Civil State Admin Panel running on port ${PORT}`);
});
