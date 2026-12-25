// "New spots near you" email signup (Dec 18, 2026; owner-approved wording).
// Sends the email and town to the database function signup_new_spots(). Nobody but the database owner can read the list.
// Works on the server pages (place, town, town + type) and inside the app (index.html builds the same form with LASignup.form).
(function () {
  var URL = 'https://ycdlxdijrlfsxvxksyrq.supabase.co/rest/v1/rpc/signup_new_spots';
  var KEY = 'sb_publishable_2ExdXbNtW9HpuOGAq1Oa7g_gPdONH_s'; // public key, same one the app uses
  // Must match TOWNS in api/_site.js and the list in signup_new_spots() (supabase/sql/2026-12-25-nixa-ozark-marshfield.sql)
  var TOWNS = ['Willow Springs', 'Cabool', 'Mountain Grove', 'Winona', 'Eminence', 'West Plains', 'Gainesville', 'Ava',
    'Mountain View', 'Mansfield', 'Hartville', 'Lebanon', 'Forsyth', 'Licking', 'Houston',
    'Springfield', 'Fordland', 'Nixa', 'Ozark', 'Marshfield'];
  var HINT = 'One email per new spot. Unsubscribe anytime.';
  var esc = function (x) { return String(x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  function form(town) {
    var opts = '<option value="">Pick your town</option>' + TOWNS.map(function (t) {
      return '<option' + (t === town ? ' selected' : '') + '>' + esc(t) + '</option>';
    }).join('');
    return '' +
      '<section class="mt-10 rounded-card bg-inset p-5 ring-1 ring-inset ring-white/5" aria-label="New spots near you" data-testid="signup">' +
      '<h2 class="font-display text-xl font-semibold tracking-[-0.01em] text-primary">New spots near you</h2>' +
      '<p class="mt-2 t-sm text-secondary">Get an email when a new spot is added near your town.</p>' +
      '<form data-signup class="mt-4 space-y-3" novalidate>' +
      '<input name="email" type="email" inputmode="email" autocomplete="email" required placeholder="Your email" aria-label="Your email" class="w-full rounded-xl bg-[#0C140F] px-4 py-3 t-base text-primary ring-1 ring-inset ring-white/15 placeholder:text-tertiary focus:outline-none focus:ring-[#D9C397]">' +
      '<select name="town" required aria-label="Pick your town" class="w-full rounded-xl bg-[#0C140F] px-4 py-3 t-base text-primary ring-1 ring-inset ring-white/15 focus:outline-none focus:ring-[#D9C397]">' + opts + '</select>' +
      '<button type="submit" class="press inline-flex w-full items-center justify-center rounded-full bg-[#2F6B3A] px-5 py-3 text-base font-semibold text-white">Email me</button>' +
      '<p data-signup-msg class="t-sm text-secondary" role="status">' + HINT + '</p>' +
      '</form></section>';
  }

  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || !f.hasAttribute || !f.hasAttribute('data-signup')) return;
    e.preventDefault();
    var msg = f.querySelector('[data-signup-msg]');
    var btn = f.querySelector('button[type="submit"]');
    var say = function (t, bad) { msg.textContent = t; msg.className = 't-sm ' + (bad ? 'text-errink' : 'text-primary'); };
    var email = (f.email.value || '').trim(), town = f.town.value;
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return say('Please enter a valid email.', true);
    if (!town) return say('Please pick your town.', true);
    btn.disabled = true;
    fetch(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + KEY },
      body: JSON.stringify({ p_email: email, p_town: town })
    }).then(function (r) { return r.ok ? r.json() : 'error'; }).then(function (res) {
      if (res === 'ok') { say('You\u2019re signed up.'); f.email.value = ''; }
      else if (res === 'bad_email') say('Please enter a valid email.', true);
      else say('Something went wrong. Please try again later.', true);
    }).catch(function () { say('Something went wrong. Please try again later.', true); })
      .then(function () { btn.disabled = false; });
  });

  window.LASignup = { form: form };
})();
