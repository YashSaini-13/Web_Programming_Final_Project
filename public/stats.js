// Stats page: team form from saved fixtures, live league tables and player profiles.
const stats_box = document.querySelector('#stats-content');
function th(text, numeric) { return el('th', { class: numeric ? 'num' : false }, text); }
function td(text, numeric) { return el('td', { class: numeric ? 'num' : false }, text); }

function render_team_table(teams) {
  const rows = teams.map((t) => {
    let next = '-';
    if (t.next_match) {
      const when = new Date(t.next_match.kickoff).toLocaleString(undefined, {
        weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
      });
      next = el('span', {}, `${t.next_match.home_team} vs ${t.next_match.away_team}`, el('span', { class: 'sub' }, when));
    }
    return el('tr', {}, el('td', {}, t.name, el('span', { class: 'sub' }, t.league)),
      td(t.played, true), td(t.wins, true), td(t.draws, true), td(t.losses, true),
      td(t.goals_for, true), td(t.goals_against, true), td(t.points, true), el('td', {}, next));
  });
  return el('div', { class: 'table-wrap' },
    el('table', { class: 'data' },
      el('thead', {}, el('tr', {}, th('Team'), th('P', true), th('W', true), th('D', true),
        th('L', true), th('GF', true), th('GA', true), th('Pts', true), th('Next match'))),
      el('tbody', {}, rows)),
    el('p', { class: 'sample-note' }, 'Your followed teams’ records, calculated from the fixtures stored in PitchWire.'));
}

function render_player_table(players) {
  const rows = players.map((p) => el('tr', {},
    el('td', {}, p.name, el('span', { class: 'sub' }, p.team)),
    td(p.position || '—'), td(p.nationality || '—'), td(p.jersey_number || '—', true),
    td(p.roster_status || '—')));
  return el('div', { class: 'table-wrap' },
    el('table', { class: 'data' },
      el('thead', {}, el('tr', {}, th('Player'), th('Position'), th('Nationality'), th('#', true), th('Roster status'))),
      el('tbody', {}, rows)),
    el('p', { class: 'sample-note' }, 'API Ninjas provides squad and profile details, not season goals or assists.'));
}

function render_standings(rows, league) {
  const body = rows.map((r) => el('tr', {},
    td(r.league_rank ?? r.conference_rank ?? '—', true), el('td', {}, r.team?.name || '—'),
    td(r.games_played ?? '—', true), td(r.wins ?? '—', true), td(r.draws ?? '—', true),
    td(r.losses ?? '—', true), td(r.goals_for ?? '—', true), td(r.goals_against ?? '—', true),
    td(r.points ?? '—', true)));
  return el('section', { class: 'standings-section' },
    el('h3', {}, `${league.toUpperCase()} standings`),
    el('div', { class: 'table-wrap' }, el('table', { class: 'data standings-table' },
      el('thead', {}, el('tr', {}, th('#', true), th('Club'), th('P', true), th('W', true),
        th('D', true), th('L', true), th('GF', true), th('GA', true), th('Pts', true))),
      el('tbody', {}, body))));
}

(async function () {
  try {
    const data = await api('/api/stats');
    stats_box.replaceChildren();
    if (!data.teams.length && !data.players.length) {
      stats_box.append(el('p', { class: 'empty-state' }, 'You are not following anyone yet. ',
        el('a', { href: '/favorites' }, 'Add a team or player'), ' to see their information here.'));
      return;
    }
    if (data.teams.length) {
      stats_box.append(el('h2', {}, 'Your team records'), render_team_table(data.teams));
      const slugByLeague = {
        'Premier League': 'epl', 'La Liga': 'laliga', Bundesliga: 'bundesliga',
        'Serie A': 'seriea', 'Ligue 1': 'ligue1', MLS: 'mls',
      };
      const leagues = [...new Set(data.teams.map((t) => slugByLeague[t.league]).filter(Boolean))];
      if (leagues.length) {
        stats_box.append(el('h2', {}, 'Live league tables'));
        for (const league of leagues) {
          try {
            const rows = await api('/api/standings?league=' + league);
            if (rows.length) stats_box.append(render_standings(rows, league));
          } catch (err) {
            stats_box.append(el('p', { class: 'sample-note' }, `${league.toUpperCase()} standings unavailable: ${err.message}`));
          }
        }
      }
    }
    if (data.players.length) stats_box.append(el('h2', {}, 'Player profiles'), render_player_table(data.players));
  } catch (err) {
    showFlash(err.message, 'error');
    stats_box.replaceChildren();
  }
})();
