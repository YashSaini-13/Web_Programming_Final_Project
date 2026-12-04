// Import clubs and fixtures/results from API Ninjas into MySQL.
// API key stays in .env. Run with: npm run sync
require('dotenv').config({ quiet: true });
const mysql = require('mysql2/promise');
const ensureApiColumns = require('./ensure-columns');

const API_KEY = process.env.API_NINJAS_KEY;
const LEAGUES = (process.env.API_NINJAS_LEAGUES || 'epl,laliga,bundesliga,seriea,ligue1,mls')
  .split(',').map((v) => v.trim().toLowerCase()).filter(Boolean);
const LEAGUE_NAMES = {
  epl: 'Premier League', laliga: 'La Liga', bundesliga: 'Bundesliga',
  seriea: 'Serie A', ligue1: 'Ligue 1', mls: 'MLS',
};
const BASE_URL = 'https://api.api-ninjas.com/v1/';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function apiGet(endpoint, params) {
  const url = new URL(endpoint, BASE_URL);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  }
  const response = await fetch(url, { headers: { 'X-Api-Key': API_KEY } });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(`API Ninjas ${endpoint} returned HTTP ${response.status}: ${message.slice(0, 250)}`);
  }
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error(`Unexpected response from ${endpoint}. Check your API key and plan.`);
  return data;
}

async function upsertTeam(conn, team, league) {
  if (!team || !team.team_id || !team.name) return null;
  const [existing] = await conn.query('SELECT id FROM teams WHERE api_id = ? LIMIT 1', [team.team_id]);
  if (existing.length) return existing[0].id;
  const country = team.country || 'Unknown';
  await conn.query(
    `INSERT INTO teams (api_id, name, league, country) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE api_id = VALUES(api_id), league = VALUES(league), country = VALUES(country)`,
    [team.team_id, team.name, league, country]
  );
  const [rows] = await conn.query('SELECT id FROM teams WHERE api_id = ? OR name = ? LIMIT 1', [team.team_id, team.name]);
  return rows[0] ? rows[0].id : null;
}

async function syncLeague(conn, slug) {
  const leagueName = LEAGUE_NAMES[slug] || slug.toUpperCase();
  console.log(`\n${leagueName} (${slug})`);

  // Clubs endpoint
  const clubs = await apiGet('soccerclubs', { league: slug });
  const teamMap = new Map();
  for (const club of clubs) {
    const id = await upsertTeam(conn, club, leagueName);
    if (id) teamMap.set(club.team_id, id);
  }
  console.log(`  clubs: ${clubs.length}`);

  // Fixtures endpoint. The free API returns up to 50 rows per page.
  let offset = 0;
  let savedMatches = 0;
  const maxPages = 8; // avoid unexpectedly exhausting a daily API quota
  for (let page = 0; page < maxPages; page++) {
    const fixtures = await apiGet('soccermatches', { league: slug, season: Number(process.env.API_NINJAS_SEASON) || 2026, offset });
    if (!fixtures.length) break;

    for (const fixture of fixtures) {
      const homeId = await upsertTeam(conn, fixture.home_team, leagueName);
      const awayId = await upsertTeam(conn, fixture.away_team, leagueName);
      if (!homeId || !awayId || !fixture.game_id || !fixture.start_time) continue;
      const finished = fixture.status === 'final' &&
        fixture.home_score !== null && fixture.away_score !== null;
      await conn.query(
        `INSERT INTO matches (api_id, home_team_id, away_team_id, kickoff, home_score, away_score)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE home_team_id = VALUES(home_team_id),
           away_team_id = VALUES(away_team_id), kickoff = VALUES(kickoff),
           home_score = VALUES(home_score), away_score = VALUES(away_score)`,
        [fixture.game_id, homeId, awayId, new Date(fixture.start_time),
          finished ? fixture.home_score : null, finished ? fixture.away_score : null]
      );
      savedMatches++;
    }
    if (fixtures.length < 50) break;
    offset += fixtures.length;
    await sleep(250);
  }
  // Remove generated sample fixtures for clubs now backed by live API records.
  await conn.query(
    `DELETE FROM matches WHERE api_id IS NULL AND (
       home_team_id IN (SELECT id FROM teams WHERE league = ? AND api_id IS NOT NULL)
       OR away_team_id IN (SELECT id FROM teams WHERE league = ? AND api_id IS NOT NULL)
     )`,
    [leagueName, leagueName]
  );
  console.log(`  fixtures/results saved: ${savedMatches}`);
}

(async () => {
  if (!API_KEY) {
    console.error('API_NINJAS_KEY is missing. Copy .env.example to .env and add your API Ninjas key.');
    process.exit(1);
  }
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || process.env.ROOTPASS || '',
    database: process.env.DB_NAME || 'pitchwire',
    timezone: 'Z',
  });
  try {
    await ensureApiColumns(conn);
    for (const league of LEAGUES) {
      try { await syncLeague(conn, league); }
      catch (err) { console.error(`  Could not sync ${league}: ${err.message}`); }
    }
    console.log('\nAPI Ninjas sync finished.');
  } catch (err) {
    console.error('Sync failed:', err.message);
    process.exitCode = 1;
  } finally {
    await conn.end();
  }
})();
