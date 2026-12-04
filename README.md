# PitchWire

PitchWire is a soccer schedules, results and favorites website built with Node.js, Express and MySQL. It uses the **API Ninjas Football (Soccer) API** for live clubs, fixtures, standings and player profiles.

## Setup (Windows)

1. Install Node.js (18 or newer) and MySQL.
2. In this folder, copy the example environment file:

   ```powershell
   copy .env.example .env
   ```

3. Open `.env` and set:
   - `DB_PASSWORD` to your MySQL password
   - `SESSION_SECRET` to a long random value
   - `API_NINJAS_KEY` to your key from [API Ninjas](https://api-ninjas.com/register)

   Keep `.env` private. The API key is used only by the Express server and is never placed in browser JavaScript or committed to Git.
4. Install packages:

   ```powershell
   npm install
   ```

5. Create the database and tables:

   ```powershell
   npm run setup
   ```

6. Import live clubs and match fixtures/results:

   ```powershell
   npm run sync
   ```

7. Start the website:

   ```powershell
   npm start
   ```

8. Visit http://localhost:3000.

If you already have a PitchWire database from the earlier version, run `npm run setup` once after updating. The setup script adds the API Ninjas ID and player-profile columns without deleting users or favorites. Then run `npm run sync`.

## API Ninjas integration

PitchWire uses the four soccer endpoints documented at [API Ninjas Football API](https://api-ninjas.com/api/football):

| API Ninjas endpoint | How PitchWire uses it |
| --- | --- |
| `/v1/soccerclubs` | `npm run sync` imports clubs and teams |
| `/v1/soccermatches` | `npm run sync` imports fixtures and final scores |
| `/v1/soccerstandings` | The Stats page retrieves the current league table |
| `/v1/soccerplayers` | The Favorites page loads a team's current squad when you select a team |

The default sync covers the Premier League (`epl`), La Liga (`laliga`), Bundesliga (`bundesliga`), Serie A (`seriea`), Ligue 1 (`ligue1`) and MLS (`mls`). Edit `API_NINJAS_LEAGUES` in `.env` to change the leagues synced by the import script. `API_NINJAS_SEASON=2026` selects the season that starts in 2026.

**API usage:** the sync script imports clubs and match data into MySQL so ordinary page visits do not repeatedly request those endpoints. Match results are paginated in batches of 50, with a safety limit of eight pages per league per sync. League standings are cached by the server for ten minutes. Player squads are requested only when a logged-in user selects a team on the Favorites page.

**Data limitations:** API Ninjas' soccer player endpoint supplies player profiles and squad information (such as position, nationality and jersey number); it does not provide the goals/assists/appearances fields used by the old API-Football version. PitchWire therefore displays player profiles instead of inventing player statistics. The free API plan covers the current season; live in-match scores and match-clock details may require a paid plan. Check the [official API documentation](https://api-ninjas.com/api/football) for current plan limits and field availability.

## Pages

| Page | URL | Access |
| --- | --- | --- |
| Home | `/` | Public |
| About | `/about.html` | Public |
| Schedule | `/schedule.html` | Public |
| Log in / Sign up | `/login.html`, `/signup.html` | Public |
| My Favorites | `/favorites` | Logged-in users |
| Stats | `/stats` | Logged-in users |

## Project features

- User registration and login; passwords are salted and hashed with PBKDF2.
- Session-based authentication and logout.
- Team and player favorites with full Create, Read, Update and Delete operations.
- Personal notes and priority levels for favorites.
- Match schedule filters for league and upcoming/results.
- Team records calculated from stored match results.
- Current league standings and current squad profiles from API Ninjas.
- Responsive layout, dark mode, match-day photography and mobile-friendly navigation.
- MySQL tables for users, teams, players, matches and favorites.

## Folder layout

```text
app.js                 Express server, login/session logic and API routes
db/schema.sql          MySQL tables
db/seed-data.js        Sample data for fallback/demo use
db/setup.js            Database setup and sample fixture generation
db/sync-ninjas.js      API Ninjas clubs and fixtures import
public/                Public pages, JavaScript and CSS
private/               Favorites and Stats pages (login required)
.env.example           Environment variable template
```

## Troubleshooting

- **API key missing:** confirm `.env` contains `API_NINJAS_KEY=...`, then restart the server.
- **401/403 from API Ninjas:** verify the key in your API Ninjas account and check that your plan includes the endpoint.
- **No live player squad:** run `npm run sync`, then choose a live team on My Favorites. Sample-only teams do not have an API Ninjas squad.
- **No live match data:** run `npm run sync` and check the terminal output for API errors.
- **MySQL connection refused:** start the MySQL service and check `DB_HOST`, `DB_PORT`, `DB_USER` and `DB_PASSWORD`.
- **Port already in use:** change `PORT` in `.env`.
