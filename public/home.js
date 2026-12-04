// Home page: next matches + latest results, and a call to action that depends on login.

async function load_home() {
  try {
    const [upcoming, results] = await Promise.all([
      api('/api/matches?when=upcoming&limit=6'),
      api('/api/matches?when=results&limit=5'),
    ]);
    render_match_list(document.querySelector('#upcoming'), upcoming, false);
    render_match_list(document.querySelector('#results'), results, false);
  } catch (err) {
    document.querySelector('#upcoming').replaceChildren(el('p', { class: 'empty-state' }, err.message));
  }

  try {
    const me = await api('/api/me');
    if (me.loggedIn) {
      document.querySelector('#hero-buttons').append(el('a', { class: 'btn', href: '/favorites' }, 'My Favorites'));
      document.querySelector('#sidebar-cta').replaceChildren(
        el('h3', {}, 'Welcome back, ' + me.name),
        el('p', {}, 'Manage who you follow on your favorites page.')
      );
    } else {
      document.querySelector('#hero-buttons').append(el('a', { class: 'btn', href: '/signup.html' }, 'Create an account'));
    }
  } catch (err) { /* leave the default buttons */ }
}

load_home();
