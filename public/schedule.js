// Schedule page (public): filter matches by league and by upcoming / results.

const league_select = document.querySelector('#league');
const when_select = document.querySelector('#when');
const match_list = document.querySelector('#match-list');

async function load_leagues() {
  const teams = await api('/api/teams');
  const leagues = [...new Set(teams.map((t) => t.league))];
  for (const league of leagues) {
    league_select.append(el('option', { value: league }, league));
  }
}

async function load_matches() {
  const query = new URLSearchParams({ league: league_select.value, when: when_select.value });
  try {
    const matches = await api('/api/matches?' + query);
    render_match_list(match_list, matches, true);
  } catch (err) {
    match_list.replaceChildren(el('p', { class: 'empty-state' }, err.message));
  }
}

league_select.addEventListener('change', load_matches);
when_select.addEventListener('change', load_matches);

load_leagues().then(load_matches).catch(function (err) {
  match_list.replaceChildren(el('p', { class: 'empty-state' }, err.message));
});
