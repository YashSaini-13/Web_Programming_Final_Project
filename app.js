// PitchWire server: Express + MySQL + sessions.
require('dotenv').config({ quiet: true });
const express = require('express');
const session = require('express-session');
const crypto = require('crypto');
const path = require('path');
const util = require('util');
const mysql = require('mysql2/promise');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// ---------------------------------------------------------------------------
// Database connection pool (settings come from the .env file)
// ---------------------------------------------------------------------------
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || process.env.ROOTPASS || '',
  database: process.env.DB_NAME || 'pitchwire',
  timezone: 'Z',          // dates are stored and sent as UTC
  decimalNumbers: true,   // SUM() etc. come back as numbers, not strings
  waitForConnections: true,
  connectionLimit: 10,
});

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------
app.use(express.urlencoded({ extended: true })); // HTML form posts
app.use(express.json());                         // fetch() calls with JSON bodies

// No "maxAge" on the cookie makes it a browser-session cookie: the user stays
// logged in until the browser is closed or they click Logout.
app.use(session({
  secret: process.env.SESSION_SECRET || 'dev-only-secret-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: false }, // secure:false because localhost is http
}));

// Public files (home, about, schedule, login, signup, css, js). The pages that
// require login live in /private and are NOT served from here.
app.use(express.static(path.join(__dirname, 'public')));

// API Ninjas server-side integration. The key is never sent to browser code.
const NINJAS_BASE = 'https://api.api-ninjas.com/v1/';
const LEAGUE_SLUGS = {
  'Premier League': 'epl', 'La Liga': 'laliga', 'Bundesliga': 'bundesliga',
  'Serie A': 'seriea', 'Ligue 1': 'ligue1', 'MLS': 'mls',
  epl: 'epl', laliga: 'laliga', bundesliga: 'bundesliga', seriea: 'seriea',
  ligue1: 'ligue1', mls: 'mls',
};
const ninjasCache = new Map();
async function ninjasGet(endpoint, params) {
  if (!process.env.API_NINJAS_KEY) {
    const error = new Error('API_NINJAS_KEY is missing. Add your API Ninjas key to the .env file.');
    error.status = 503;
    throw error;
  }
  const url = new URL(endpoint, NINJAS_BASE);
  for (const [key, value] of Object.entries(params || {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  }
  const response = await fetch(url, { headers: { 'X-Api-Key': process.env.API_NINJAS_KEY } });
  if (!response.ok) {
    const detail = await response.text();
    const error = new Error(`API Ninjas request failed (${response.status}). ${detail.slice(0, 180)}`);
    error.status = response.status === 401 || response.status === 403 ? 502 : response.status;
    throw error;
  }
  return response.json();
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const pbkdf2 = util.promisify(crypto.pbkdf2);
const HASH_ITERATIONS = 100000;
const HASH_LENGTH = 64;
const HASH_DIGEST = 'sha512';

async function hashPassword(plain, salt) {
  const key = await pbkdf2(plain, salt, HASH_ITERATIONS, HASH_LENGTH, HASH_DIGEST);
  return key.toString('hex');
}

// Wrap async route handlers so a thrown error reaches the error handler below.
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// Blocks API calls from visitors who are not logged in.
function requireLoginApi(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: 'You must be logged in.' });
  next();
}

// Blocks pages from visitors who are not logged in (redirects to the login page).
function requireLoginPage(req, res, next) {
  if (!req.session.user) return res.redirect('/login.html?msg=login_required');
  res.set('Cache-Control', 'no-store'); // so the Back button can't show it after logout
  next();
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => req.session.regenerate((err) => (err ? reject(err) : resolve())));
}
function destroySession(req) {
  return new Promise((resolve, reject) => req.session.destroy((err) => (err ? reject(err) : resolve())));
}

// ---------------------------------------------------------------------------
// Accounts: sign up, log in, log out
// ---------------------------------------------------------------------------
app.post('/signup', wrap(async (req, res) => {
  const fname = String(req.body.fname || '').trim();
  const lname = String(req.body.lname || '').trim();
  const username = String(req.body.userName || '').trim();
  const email = String(req.body.email || '').trim();
  const password = String(req.body.password || '');
  const confirm = String(req.body.confirmPassword || '');

  const fail = (code) => res.redirect('/signup.html?msg=' + code);
  if (!fname || !lname || !username || !email || !password) return fail('missing');
  if (fname.length > 50 || lname.length > 50) return fail('name_long');
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return fail('username_format');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 100) return fail('email_format');
  if (password.length < 8) return fail('password_short');
  if (password !== confirm) return fail('password_mismatch');

  const salt = crypto.randomBytes(16).toString('hex'); // a different random salt for every user
  const hash = await hashPassword(password, salt);

  try {
    await pool.query(
      'INSERT INTO users (first_name, last_name, username, email, password_hash, salt) VALUES (?, ?, ?, ?, ?, ?)',
      [fname, lname, username, email, hash, salt]
    );
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return fail('exists');
    throw err;
  }
  res.redirect('/login.html?msg=registered');
}));

app.post('/login', wrap(async (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');

  const [rows] = await pool.query('SELECT * FROM users WHERE username = ?', [username]);
  const user = rows[0];

  // Always hash, even for unknown usernames, so response time doesn't reveal which usernames exist.
  const hash = await hashPassword(password, user ? user.salt : 'x'.repeat(32));
  const ok = user && crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.password_hash, 'hex'));
  if (!ok) return res.redirect('/login.html?msg=bad_login');

  await regenerateSession(req); // new session id on login
  req.session.user = { id: user.id, username: user.username, firstName: user.first_name };
  res.redirect('/favorites');
}));

app.get('/logout', wrap(async (req, res) => {
  await destroySession(req);
  res.clearCookie('connect.sid');
  res.redirect('/login.html?msg=loggedout');
}));

// Used by script.js on every page to show "Welcome, <name>" and the right nav links.
app.get('/api/me', (req, res) => {
  const u = req.session.user;
  res.set('Cache-Control', 'no-store');
  res.json(u ? { loggedIn: true, name: u.firstName, username: u.username } : { loggedIn: false });
});

// ---------------------------------------------------------------------------
// Protected pages (login required)
// ---------------------------------------------------------------------------
app.get('/favorites', requireLoginPage, (req, res) => {
  res.sendFile(path.join(__dirname, 'private', 'favorites.html'));
});
app.get('/stats', requireLoginPage, (req, res) => {
  res.sendFile(path.join(__dirname, 'private', 'stats.html'));
});

// ---------------------------------------------------------------------------
// Public data: teams and match schedule (READ only)
// ---------------------------------------------------------------------------

// Tells the pages where the data came from (API Ninjas or built-in sample data).
app.get('/api/meta', wrap(async (req, res) => {
  let live = [];
  let sample = 0;
  try {
    [live] = await pool.query('SELECT DISTINCT league FROM teams WHERE api_id IS NOT NULL ORDER BY league');
    [[{ sample }]] = await pool.query('SELECT COUNT(*) AS sample FROM teams WHERE api_id IS NULL');
  } catch (err) { /* older database without api_id: treat everything as sample data */ }

  const names = live.map((row) => row.league);
  let note = 'Fixtures and results are sample data until you run npm run sync with an API Ninjas key.';
  if (names.length) {
    const list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
    note = `Match data for ${list} comes from API Ninjas.` + (sample > 0 ? ' Everything else is sample data.' : '');
  }
  res.json({ note });
}));

app.get('/api/teams', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT id, name, league, country, (api_id IS NOT NULL) AS live FROM teams ORDER BY league, name');
  res.json(rows);
}));

app.get('/api/matches', wrap(async (req, res) => {
  const { league, when } = req.query;
  const where = [];
  const params = [];
  if (league && league !== 'all') { where.push('h.league = ?'); params.push(String(league)); }

  let order = 'm.kickoff ASC';
  if (when === 'upcoming') where.push('m.kickoff >= UTC_TIMESTAMP()');
  if (when === 'results') { where.push('m.kickoff < UTC_TIMESTAMP()'); order = 'm.kickoff DESC'; }

  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 200);
  const [rows] = await pool.query(
    `SELECT m.id, m.kickoff, m.home_score, m.away_score, h.league,
            h.id AS home_id, h.name AS home_team, a.id AS away_id, a.name AS away_team
       FROM matches m
       JOIN teams h ON h.id = m.home_team_id
       JOIN teams a ON a.id = m.away_team_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY ${order}
      LIMIT ${limit}`,
    params
  );
  res.json(rows);
}));

// ---------------------------------------------------------------------------
// Logged-in data: players, favorites (full CRUD) and stats
// ---------------------------------------------------------------------------
// Player squads are fetched only when a user chooses a team, avoiding one API
// request for every club on every page load. API Ninjas refreshes rosters daily.
app.get('/api/players', requireLoginApi, wrap(async (req, res) => {
  const teamId = Number(req.query.team_id);
  if (!Number.isInteger(teamId) || teamId < 1) return res.status(400).json({ error: 'Choose a team first to load its squad.' });
  const [teams] = await pool.query('SELECT id, api_id, league FROM teams WHERE id = ?', [teamId]);
  const team = teams[0];
  if (!team) return res.status(404).json({ error: 'Team not found.' });
  if (!team.api_id) return res.status(400).json({ error: 'This sample team does not have a live API Ninjas squad. Sync live data first.' });
  const league = LEAGUE_SLUGS[team.league];
  if (!league) return res.status(400).json({ error: 'Squad lookup is not configured for this league.' });

  const squadKey = `squad:${team.api_id}`;
  let squad;
  const cachedSquad = ninjasCache.get(squadKey);
  if (cachedSquad && cachedSquad.expires > Date.now()) {
    squad = cachedSquad.data;
  } else {
    squad = await ninjasGet('soccerplayers', { league, team: team.api_id });
    ninjasCache.set(squadKey, { data: squad, expires: Date.now() + 12 * 60 * 60 * 1000 });
  }
  for (const player of squad) {
    if (!player.player_id || !player.name || !player.team) continue;
    await pool.query(
      `INSERT INTO players (api_id, name, team_id, position, nationality, jersey_number, roster_status)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), team_id = VALUES(team_id),
         position = VALUES(position), nationality = VALUES(nationality),
         jersey_number = VALUES(jersey_number), roster_status = VALUES(roster_status)`,
      [player.player_id, player.name, teamId, player.position || 'Unknown',
        player.nationality || 'Unknown', player.jersey_number || null, player.roster_status || 'active']
    );
  }
  const [rows] = await pool.query(
    'SELECT p.id, p.name, p.position, p.nationality, p.jersey_number, p.roster_status, t.name AS team FROM players p JOIN teams t ON t.id = p.team_id WHERE p.team_id = ? AND p.api_id IS NOT NULL ORDER BY p.name',
    [teamId]
  );
  res.json(rows);
}));

// Current league table from API Ninjas, cached briefly to protect the daily quota.
app.get('/api/standings', requireLoginApi, wrap(async (req, res) => {
  const league = String(req.query.league || '').toLowerCase();
  if (!Object.values(LEAGUE_SLUGS).includes(league)) return res.status(400).json({ error: 'Unsupported league.' });
  const key = `standings:${league}`;
  const cached = ninjasCache.get(key);
  if (cached && cached.expires > Date.now()) return res.json(cached.data);
  const data = await ninjasGet('soccerstandings', { league });
  ninjasCache.set(key, { data, expires: Date.now() + 10 * 60 * 1000 });
  res.json(data);
}));

// READ: this user's favorites
app.get('/api/favorites', requireLoginApi, wrap(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT f.id, f.note, f.priority, f.created_at,
            IF(f.team_id IS NOT NULL, 'team', 'player') AS type,
            COALESCE(t.name, p.name) AS name,
            COALESCE(t.league, pt.league) AS league,
            pt.name AS player_team,
            p.position
       FROM favorites f
       LEFT JOIN teams   t  ON t.id  = f.team_id
       LEFT JOIN players p  ON p.id  = f.player_id
       LEFT JOIN teams   pt ON pt.id = p.team_id
      WHERE f.user_id = ?
      ORDER BY f.priority, f.created_at DESC`,
    [req.session.user.id]
  );
  res.json(rows);
}));

// Shared validation for create + update.
function readFavoriteFields(body) {
  const note = String(body.note || '').trim();
  const priority = body.priority === undefined ? 2 : parseInt(body.priority, 10);
  if (note.length > 255) return { error: 'Notes can be at most 255 characters.' };
  if (![1, 2, 3].includes(priority)) return { error: 'Priority must be High, Medium or Low.' };
  return { note, priority };
}

// CREATE: follow a team or a player
app.post('/api/favorites', requireLoginApi, wrap(async (req, res) => {
  const type = req.body.type;
  const itemId = parseInt(req.body.id, 10);
  if (!['team', 'player'].includes(type) || !Number.isInteger(itemId)) {
    return res.status(400).json({ error: 'Choose a team or a player to follow.' });
  }
  const fields = readFavoriteFields(req.body);
  if (fields.error) return res.status(400).json({ error: fields.error });

  try {
    const [result] = await pool.query(
      'INSERT INTO favorites (user_id, team_id, player_id, note, priority) VALUES (?, ?, ?, ?, ?)',
      [req.session.user.id, type === 'team' ? itemId : null, type === 'player' ? itemId : null, fields.note, fields.priority]
    );
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'You already follow that one.' });
    if (err.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ error: 'That team or player does not exist.' });
    throw err;
  }
}));

// UPDATE: change the note and priority (only on your own rows)
app.put('/api/favorites/:id', requireLoginApi, wrap(async (req, res) => {
  const fields = readFavoriteFields(req.body);
  if (fields.error) return res.status(400).json({ error: fields.error });

  const [result] = await pool.query(
    'UPDATE favorites SET note = ?, priority = ? WHERE id = ? AND user_id = ?',
    [fields.note, fields.priority, req.params.id, req.session.user.id]
  );
  if (result.affectedRows === 0) return res.status(404).json({ error: 'Favorite not found.' });
  res.json({ ok: true });
}));

// DELETE: stop following (only your own rows)
app.delete('/api/favorites/:id', requireLoginApi, wrap(async (req, res) => {
  const [result] = await pool.query(
    'DELETE FROM favorites WHERE id = ? AND user_id = ?',
    [req.params.id, req.session.user.id]
  );
  if (result.affectedRows === 0) return res.status(404).json({ error: 'Favorite not found.' });
  res.json({ ok: true });
}));

// Stats for everything this user follows.
app.get('/api/stats', requireLoginApi, wrap(async (req, res) => {
  const uid = req.session.user.id;

  // Team record, worked out from finished matches (matches that have scores).
  const [teams] = await pool.query(
    `SELECT t.id, t.name, t.league,
            COUNT(m.id) AS played,
            COALESCE(SUM(CASE WHEN (m.home_team_id = t.id AND m.home_score > m.away_score)
                               OR (m.away_team_id = t.id AND m.away_score > m.home_score) THEN 1 ELSE 0 END), 0) AS wins,
            COALESCE(SUM(CASE WHEN m.home_score = m.away_score THEN 1 ELSE 0 END), 0) AS draws,
            COALESCE(SUM(CASE WHEN (m.home_team_id = t.id AND m.home_score < m.away_score)
                               OR (m.away_team_id = t.id AND m.away_score < m.home_score) THEN 1 ELSE 0 END), 0) AS losses,
            COALESCE(SUM(CASE WHEN m.home_team_id = t.id THEN m.home_score ELSE m.away_score END), 0) AS goals_for,
            COALESCE(SUM(CASE WHEN m.home_team_id = t.id THEN m.away_score ELSE m.home_score END), 0) AS goals_against
       FROM favorites f
       JOIN teams t ON t.id = f.team_id
       LEFT JOIN matches m ON (m.home_team_id = t.id OR m.away_team_id = t.id)
                          AND m.home_score IS NOT NULL AND m.away_score IS NOT NULL
      WHERE f.user_id = ?
      GROUP BY t.id, t.name, t.league
      ORDER BY t.name`,
    [uid]
  );

  for (const team of teams) {
    team.points = team.wins * 3 + team.draws;
    const [next] = await pool.query(
      `SELECT m.kickoff, h.name AS home_team, a.name AS away_team
         FROM matches m
         JOIN teams h ON h.id = m.home_team_id
         JOIN teams a ON a.id = m.away_team_id
        WHERE (m.home_team_id = ? OR m.away_team_id = ?) AND m.kickoff >= UTC_TIMESTAMP()
        ORDER BY m.kickoff LIMIT 1`,
      [team.id, team.id]
    );
    team.next_match = next[0] || null;
  }

  const [players] = await pool.query(
    `SELECT p.id, p.name, p.position, p.nationality, p.jersey_number, p.roster_status, t.name AS team
       FROM favorites f
       JOIN players p ON p.id = f.player_id
       JOIN teams t ON t.id = p.team_id
      WHERE f.user_id = ?
      ORDER BY p.name`,
    [uid]
  );

  res.json({ teams, players });
}));

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------
app.use((err, req, res, next) => {
  console.error(err);
  if (req.path.startsWith('/api/')) return res.status(err.status || 500).json({ error: err.message || 'Something went wrong on the server.' });
  if (req.method === 'POST' && req.path === '/signup') return res.redirect('/signup.html?msg=server');
  if (req.method === 'POST' && req.path === '/login') return res.redirect('/login.html?msg=server');
  res.status(500).send('Something went wrong on the server.');
});

app.listen(PORT, () => {
  console.log(`PitchWire is running at http://localhost:${PORT}`);
});
