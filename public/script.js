/*
  PitchWire — shared script (loaded on every page)

  1. Dark theme switcher
     styles.css defines every color as a CSS variable. The ".dark_mode" class on
     <body> swaps in the dark set, this script toggles that class when the button
     is clicked, and the choice is saved in localStorage so it survives reloads.
  2. Login-aware navigation: asks the server who is logged in and shows
     "Welcome, <name>" + Logout, or Login + Sign Up.
  3. Small helpers used by the other page scripts (api, el, showFlash, match list).
*/

/* ------------------------------------------------------------------ */
/* 1. Theme switcher                                                   */
/* ------------------------------------------------------------------ */

// Find the toggle button in the page using its id.
let theme_toggler = document.querySelector('#theme_toggler');

/*
  Update the button label (and its aria-pressed state for screen readers)
  so it always describes what the button will do.
*/
function update_button() {
  if (!theme_toggler) return;
  let is_dark = document.body.classList.contains('dark_mode');
  theme_toggler.textContent = is_dark ? 'Light mode' : 'Dark mode';
  theme_toggler.setAttribute('aria-pressed', is_dark);
}

/*
  Read the saved theme from localStorage and apply it to the page.
  localStorage.getItem returns null if nothing has been saved yet,
  in which case the default (light) theme stays in place.
*/
function retrieve_theme() {
  let theme = localStorage.getItem('website_theme');

  if (theme != null) {
    // Remove both classes first so only the saved one is applied.
    document.body.classList.remove('default', 'dark_mode');
    document.body.classList.add(theme);
  }

  update_button();
}

/*
  Click handler: switch the theme and save the new choice.
  classList.toggle adds "dark_mode" if it is missing and removes it if present.
*/
if (theme_toggler) {
  theme_toggler.addEventListener('click', function () {
    document.body.classList.toggle('dark_mode');

    // Save which theme is active so it can be restored on the next page load.
    if (document.body.classList.contains('dark_mode')) {
      localStorage.setItem('website_theme', 'dark_mode');
    } else {
      localStorage.setItem('website_theme', 'default');
    }

    update_button();
  });
}

/*
  The "storage" event fires in other open tabs of this site when localStorage
  changes, so every tab switches theme together.
*/
window.addEventListener('storage', function () {
  retrieve_theme();
}, false);

// Apply the saved theme as soon as the page loads.
retrieve_theme();

/* ------------------------------------------------------------------ */
/* 2. Helpers                                                          */
/* ------------------------------------------------------------------ */

/*
  fetch() wrapper for the JSON API. Sends objects as JSON, throws an Error with
  the server's message when something fails, and sends visitors who are not
  logged in to the login page.
*/
async function api(url, options = {}) {
  const opts = { credentials: 'same-origin', headers: {}, ...options };
  if (opts.body && typeof opts.body !== 'string') {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(opts.body);
  }
  const res = await fetch(url, opts);
  let data = null;
  try { data = await res.json(); } catch (e) { /* no JSON body */ }

  if (res.status === 401) {
    window.location.href = '/login.html?msg=login_required';
    throw new Error('Please log in first.');
  }
  if (!res.ok) throw new Error((data && data.error) || 'Request failed.');
  return data;
}

/*
  Build a DOM element safely. Text is added with createTextNode, never as HTML,
  so anything a user typed (like a note) can't inject markup into the page.
  Usage: el('td', { class: 'num' }, 'text', otherElement)
*/
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value === null || value === undefined) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

// Show a message in the #flash box (type: 'success' | 'error' | '').
function showFlash(message, type = '') {
  const box = document.querySelector('#flash');
  if (!box) return;
  box.textContent = message;
  box.className = 'flash ' + type;
  box.hidden = false;
}

// Messages the server asks us to show through "?msg=code" in the URL.
const FLASH_MESSAGES = {
  login_required:   ['Please log in to view that page.', 'error'],
  loggedout:        ['You have been logged out.', 'success'],
  registered:       ['Account created! Log in below.', 'success'],
  bad_login:        ['That username or password is incorrect.', 'error'],
  missing:          ['Please fill in every field.', 'error'],
  name_long:        ['Names can be at most 50 characters.', 'error'],
  username_format:  ['Usernames must be 3-20 characters: letters, numbers or underscores.', 'error'],
  email_format:     ['Please enter a valid email address.', 'error'],
  password_short:   ['Passwords must be at least 8 characters.', 'error'],
  password_mismatch:['The two passwords do not match.', 'error'],
  exists:           ['That username or email is already registered.', 'error'],
  server:           ['Something went wrong on the server. Please try again.', 'error'],
};

function show_url_message() {
  const code = new URLSearchParams(window.location.search).get('msg');
  if (code && FLASH_MESSAGES[code]) showFlash(...FLASH_MESSAGES[code]);
}

/* ------------------------------------------------------------------ */
/* 3. Match list (used by the home page and the schedule page)         */
/* ------------------------------------------------------------------ */

function render_match_list(container, matches, grouped) {
  container.replaceChildren();
  if (matches.length === 0) {
    container.append(el('p', { class: 'empty-state' }, 'No matches found for this filter.'));
    return;
  }

  let lastDay = null;
  for (const m of matches) {
    const kickoff = new Date(m.kickoff); // the server sends UTC; the browser shows local time
    if (grouped) {
      const day = kickoff.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
      if (day !== lastDay) {
        container.append(el('h3', { class: 'match-day' }, day));
        lastDay = day;
      }
    }
    const hasScore = m.home_score !== null && m.away_score !== null;
    const when = grouped
      ? kickoff.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
      : kickoff.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

    container.append(
      el('div', { class: 'match' },
        el('span', { class: 'match-time' }, when),
        el('span', { class: 'match-teams' },
          el('span', { class: 'team home' }, m.home_team),
          el('span', { class: 'score' }, hasScore ? `${m.home_score} - ${m.away_score}` : 'vs'),
          el('span', { class: 'team away' }, m.away_team)
        ),
        el('span', { class: 'badge' }, m.league)
      )
    );
  }
}

/* ------------------------------------------------------------------ */
/* 4. Login-aware navigation                                           */
/* ------------------------------------------------------------------ */

function mark_active_link() {
  const here = window.location.pathname.replace(/index\.html$/, '').replace(/\.html$/, '').replace(/\/$/, '') || '/';
  document.querySelectorAll('.site-nav a').forEach(function (link) {
    const target = new URL(link.getAttribute('href'), window.location.origin).pathname
      .replace(/index\.html$/, '').replace(/\.html$/, '').replace(/\/$/, '') || '/';
    link.classList.toggle('active', target === here);
  });
}

async function build_auth_nav() {
  const slot = document.querySelector('#auth-nav');
  if (slot) {
    let me = { loggedIn: false };
    try { me = await api('/api/me'); } catch (e) { /* treat as logged out */ }

    if (me.loggedIn) {
      slot.append(
        el('a', { href: '/favorites' }, 'My Favorites'),
        el('a', { href: '/stats' }, 'Stats'),
        el('span', { class: 'welcome' }, 'Welcome, ' + me.name),
        el('a', { href: '/logout' }, 'Logout')
      );
    } else {
      slot.append(
        el('a', { href: '/login.html' }, 'Login'),
        el('a', { href: '/signup.html' }, 'Sign Up')
      );
    }
  }
  mark_active_link();
}

// Footer-style note saying whether the data is from API Ninjas or built-in samples.
async function show_data_note() {
  const box = document.querySelector('#data-note');
  if (!box) return;
  try { box.textContent = (await api('/api/meta')).note; } catch (e) { /* leave empty */ }
}

build_auth_nav();
show_url_message();
show_data_note();

/* ------------------------------------------------------------------ */
/* 5. Sign-up form: check the passwords match before sending           */
/* ------------------------------------------------------------------ */

const signup_form = document.querySelector('#signup-form');
if (signup_form) {
  signup_form.addEventListener('submit', function (event) {
    if (signup_form.password.value !== signup_form.confirmPassword.value) {
      event.preventDefault();
      showFlash(...FLASH_MESSAGES.password_mismatch);
      signup_form.confirmPassword.focus();
    }
  });
}
