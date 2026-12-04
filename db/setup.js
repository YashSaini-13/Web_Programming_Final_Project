// One-time database setup:  npm run setup
// - creates the database and tables if they don't exist
// - loads sample teams and players if the teams table is empty
// - regenerates the SAMPLE match schedule around today's date (real API data is kept)
//   (safe to re-run any time: user accounts and favorites are kept)

require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { teams, players } = require('./seed-data');
const ensureApiColumns = require('./ensure-columns');

const DB_NAME = process.env.DB_NAME || 'pitchwire';

// Build a list of sample matches. Uses the "circle method" so every team in a
// league plays one opponent per round. Rounds 0-2 are in the past (with
// scores); rounds 3-6 are upcoming (no scores yet).
function buildMatches(teamIdsByLeague) {
  const rows = [];
  const hours = [12, 14, 15, 17, 19, 20];
  let seed = 7; // tiny deterministic random number generator for scores
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const goalChoices = [0, 0, 1, 1, 1, 2, 2, 3, 4];
  const goals = () => goalChoices[Math.floor(rand() * goalChoices.length)];

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const rounds = 7;

  for (const ids of Object.values(teamIdsByLeague)) {
    let order = ids.slice();
    if (order.length < 2) continue;
    if (order.length % 2 === 1) order.push(null); // a null "team" means a bye
    const n = order.length;
    for (let r = 0; r < rounds; r++) {
      const dayOffset = (r - 3) * 7 + 2; // -19, -12, -5, +2, +9, +16, +23
      for (let i = 0; i < n / 2; i++) {
        let home = order[i];
        let away = order[n - 1 - i];
        if ((r + i) % 2 === 1) [home, away] = [away, home];
        if (r >= 5) [home, away] = [away, home]; // reverse fixtures later in the season
        if (home === null || away === null) continue;

        const kickoff = new Date(today);
        kickoff.setUTCDate(kickoff.getUTCDate() + dayOffset + (i % 3));
        kickoff.setUTCHours(hours[(i + r) % hours.length], 0, 0, 0);

        const played = dayOffset < 0;
        rows.push([home, away, kickoff, played ? goals() : null, played ? goals() : null]);
      }
      // rotate everything except the first team
      order = [order[0], order[n - 1], ...order.slice(1, n - 1)];
    }
  }
  return rows;
}

(async () => {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || process.env.ROOTPASS || '',
    multipleStatements: true,
    timezone: 'Z',
  });

  try {
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await connection.query(`USE \`${DB_NAME}\``);
    await connection.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
    await ensureApiColumns(connection); // upgrades databases made by an earlier version
    console.log(`Database "${DB_NAME}" and tables are ready.`);

    const [[{ count }]] = await connection.query('SELECT COUNT(*) AS count FROM teams');
    if (count === 0) {
      await connection.query('INSERT INTO teams (name, league, country) VALUES ?', [teams]);
      const [teamRows] = await connection.query('SELECT id, name FROM teams');
      const idByName = Object.fromEntries(teamRows.map((t) => [t.name, t.id]));
      const playerRows = players.map(([name, team, pos, nat, apps, g, a]) => [
        name, idByName[team], pos, nat, apps, g, a,
      ]);
      await connection.query(
        'INSERT INTO players (name, team_id, position, nationality, appearances, goals, assists) VALUES ?',
        [playerRows]
      );
      console.log(`Loaded ${teams.length} teams and ${players.length} players.`);
    } else {
      console.log('Teams already loaded, skipping team and player seed.');
    }

    // Refresh the SAMPLE fixtures so they are centered on today. Real data from
    // "npm run sync" (rows with an api_id) is never touched here.
    const [teamRows] = await connection.query('SELECT id, league FROM teams WHERE api_id IS NULL ORDER BY id');
    const byLeague = {};
    for (const t of teamRows) (byLeague[t.league] = byLeague[t.league] || []).push(t.id);
    const matchRows = buildMatches(byLeague);
    await connection.query('DELETE FROM matches WHERE api_id IS NULL');
    if (matchRows.length) {
      await connection.query(
        'INSERT INTO matches (home_team_id, away_team_id, kickoff, home_score, away_score) VALUES ?',
        [matchRows]
      );
    }
    console.log(`Created ${matchRows.length} sample matches around today's date.`);
    console.log('Setup complete. Start the site with: npm start');
  } catch (err) {
    console.error('Setup failed:', err.message);
    process.exitCode = 1;
  } finally {
    await connection.end();
  }
})();
