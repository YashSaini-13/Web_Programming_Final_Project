// My Favorites page (login required): Create, Read, Update and Delete.

const PRIORITY_LABELS = { 1: 'High', 2: 'Medium', 3: 'Low' };

const add_form = document.querySelector('#add-form');
const type_select = document.querySelector('#type');
const item_select = document.querySelector('#item');
const priority_select = document.querySelector('#priority');
const player_team_wrap = document.querySelector('#player-team-wrap');
const player_team_select = document.querySelector('#player-team');
const note_input = document.querySelector('#note');
const list_box = document.querySelector('#favorites-list');

let teams = [];
let players = [];
let favorites = [];
let editing_id = null; // id of the row currently being edited, if any

/* ---------- the "Choose" dropdown follows the Team / Player choice ---------- */
function fill_item_select() {
  item_select.replaceChildren();
  if (type_select.value === 'team') {
    player_team_wrap.hidden = true;
    for (const t of teams) item_select.append(el('option', { value: t.id }, `${t.name} (${t.league})`));
  } else {
    player_team_wrap.hidden = false;
    item_select.append(el('option', { value: '' }, 'Select a team first'));
    load_team_squad();
  }
}

async function load_team_squad() {
  item_select.replaceChildren(el('option', { value: '' }, 'Loading squad...'));
  if (!player_team_select.value) {
    item_select.replaceChildren(el('option', { value: '' }, 'Select a team first'));
    return;
  }
  try {
    const squad = await api('/api/players?team_id=' + encodeURIComponent(player_team_select.value));
    item_select.replaceChildren();
    if (!squad.length) item_select.append(el('option', { value: '' }, 'No players returned for this team'));
    for (const player of squad) {
      const jersey = player.jersey_number ? ` #${player.jersey_number}` : '';
      item_select.append(el('option', { value: player.id }, `${player.name}${jersey} (${player.position})`));
    }
  } catch (err) {
    item_select.replaceChildren(el('option', { value: '' }, 'Could not load squad'));
    showFlash(err.message, 'error');
  }
}

/* ---------- READ: draw the table ---------- */
function render_favorites() {
  list_box.replaceChildren();

  if (favorites.length === 0) {
    list_box.append(el('p', { class: 'empty-state' }, 'You are not following anyone yet. Pick a team or player above to start your list.'));
    return;
  }

  const rows = favorites.map(function (fav) {
    const details = fav.type === 'team' ? fav.league : `${fav.player_team} - ${fav.position}`;
    const name_cell = el('td', {}, fav.name, el('span', { class: 'sub' }, details));
    const type_cell = el('td', {}, fav.type === 'team' ? 'Team' : 'Player');

    if (fav.id === editing_id) return render_edit_row(fav, name_cell, type_cell);

    return el('tr', {},
      name_cell,
      type_cell,
      el('td', { class: 'priority-' + fav.priority }, PRIORITY_LABELS[fav.priority]),
      el('td', { class: 'note-text' }, fav.note || '-'),
      el('td', { class: 'actions' },
        el('button', { type: 'button', class: 'btn btn-small', onclick: () => start_edit(fav.id) }, 'Edit'),
        ' ',
        el('button', { type: 'button', class: 'btn btn-small btn-danger', onclick: () => delete_favorite(fav) }, 'Delete')
      )
    );
  });

  list_box.append(
    el('table', { class: 'data' },
      el('thead', {}, el('tr', {},
        el('th', {}, 'Name'), el('th', {}, 'Type'), el('th', {}, 'Priority'),
        el('th', {}, 'Note'), el('th', {}, 'Actions'))),
      el('tbody', {}, rows)
    )
  );
}

/* ---------- UPDATE: a row switches to inputs while it is being edited ---------- */
function render_edit_row(fav, name_cell, type_cell) {
  const priority = el('select', { 'aria-label': 'Priority' },
    [1, 2, 3].map((n) => el('option', { value: n, selected: n === fav.priority }, PRIORITY_LABELS[n])));
  const note = el('input', { type: 'text', maxlength: 255, value: fav.note, 'aria-label': 'Note' });

  return el('tr', { class: 'inline-edit' },
    name_cell,
    type_cell,
    el('td', {}, priority),
    el('td', {}, note),
    el('td', { class: 'actions' },
      el('button', { type: 'button', class: 'btn btn-small', onclick: () => save_edit(fav.id, priority.value, note.value) }, 'Save'),
      ' ',
      el('button', { type: 'button', class: 'btn btn-small btn-quiet', onclick: cancel_edit }, 'Cancel')
    )
  );
}

function start_edit(id) { editing_id = id; render_favorites(); }
function cancel_edit() { editing_id = null; render_favorites(); }

async function save_edit(id, priority, note) {
  try {
    await api('/api/favorites/' + id, { method: 'PUT', body: { priority: Number(priority), note } });
    editing_id = null;
    await load_favorites();
    showFlash('Changes saved.', 'success');
  } catch (err) {
    showFlash(err.message, 'error');
  }
}

/* ---------- DELETE ---------- */
async function delete_favorite(fav) {
  if (!confirm(`Remove ${fav.name} from your favorites?`)) return;
  try {
    await api('/api/favorites/' + fav.id, { method: 'DELETE' });
    await load_favorites();
    showFlash(`${fav.name} was removed.`, 'success');
  } catch (err) {
    showFlash(err.message, 'error');
  }
}

/* ---------- CREATE ---------- */
add_form.addEventListener('submit', async function (event) {
  event.preventDefault();
  if (!item_select.value) { showFlash('Choose a team or player first.', 'error'); return; }
  try {
    await api('/api/favorites', {
      method: 'POST',
      body: { type: type_select.value, id: Number(item_select.value), priority: Number(priority_select.value), note: note_input.value },
    });
    const chosen = item_select.options[item_select.selectedIndex].text;
    note_input.value = '';
    await load_favorites();
    showFlash(`Now following ${chosen}.`, 'success');
  } catch (err) {
    showFlash(err.message, 'error');
  }
});

type_select.addEventListener('change', fill_item_select);
player_team_select.addEventListener('change', load_team_squad);

async function load_favorites() {
  favorites = await api('/api/favorites');
  render_favorites();
}

/* ---------- start ---------- */
(async function () {
  try {
    teams = await api('/api/teams');
    player_team_select.replaceChildren(el('option', { value: '' }, 'Choose a team'));
    for (const t of teams.filter((team) => team.live)) player_team_select.append(el('option', { value: t.id }, `${t.name} (${t.league})`));
    fill_item_select();
    await load_favorites();
  } catch (err) {
    showFlash(err.message, 'error');
  }
})();
