// The settings page's cards for this fork's widgets: Game performance (PresentMon) and Twitch. A plain script loaded by
// settings.html after the translations; it adds the two cards after the Jellyfin card, before the page's own script
// translates and indexes the cards (data-i18n, data-area). They save through their own endpoints at once
// (ExtraWidgets.cs), not through the page's Save, so nothing here is in config.json, and the Twitch tokens never reach
// this page. Text: extras-i18n.js.
(() => {
const after = document.getElementById('jellyfinCard');
if (!after) return;
const t = (k, v) => (window.PhoneBoxI18n ? window.PhoneBoxI18n.t(k, v) : k);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v != null && v !== false) e.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null) e.append(kid);
  return e;
};
const i18n = (tag, key, attrs = {}) => el(tag, { ...attrs, 'data-i18n': key }, t(key));
async function call(method, url, body) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
  return j;
}
// the agent's English reasons, shown in the page's language
const ERRORS = {
  "Choose PresentMon's .exe file (its name starts with PresentMon)": 's.xgp.err.exe',
  'A Twitch client ID has only lower-case letters and digits': 's.xtw.err.clientId',
  "Save your Twitch application's client ID first": 's.xtw.err.saveFirst',
  "Twitch refused the client ID: check that the application's client type is Public": 's.xtw.err.refused',
  'Twitch could not be reached': 's.xtw.err.network',
};
const reason = (e) => t(ERRORS[e?.message] || 's.xtw.err.network');

// ---------------------------------------------------------------- Game performance
const gpOn = el('input', { type: 'checkbox', id: 'xgpEnabled', 'aria-labelledby': 'xgpEnabledLabel' });
const gpPath = el('input', { id: 'xgpPath', type: 'text', maxlength: '1024', spellcheck: 'false', autocomplete: 'off', placeholder: 'PresentMon-2.3.0-x64.exe' });
// a found path or an address can be one long word: it breaks anywhere rather than widening the page on a phone
const gpState = el('span', { class: 'hint', id: 'xgpState', role: 'status', style: 'overflow-wrap:anywhere;min-width:0' });
const gpSave = i18n('button', 's.xtw.save', { class: 'btn sm', id: 'xgpSave' });
const gpCard = el('div', { class: 'card', 'data-area': 'connections', id: 'xgpCard' },
  i18n('h3', 's.xgp.title'),
  el('div', { class: 'row', style: 'margin-bottom:8px' }, el('label', { class: 'switch' }, gpOn, el('span')), ' ', i18n('span', 's.xgp.enable', { id: 'xgpEnabledLabel' })),
  i18n('p', 's.xgp.hint', { class: 'hint', style: 'margin:0 0 12px' }),
  el('div', { class: 'field' }, i18n('label', 's.xgp.path', { for: 'xgpPath' }), gpPath),
  el('div', { class: 'row' }, gpSave, gpState));
let gpLast = null, twLast = null;
const gpShow = (j) => {
  gpLast = j;
  gpState.textContent = !j.windows ? t('s.xgp.windows') : j.found ? t('s.xgp.found', { path: j.found }) : t('s.xgp.notFound');
};
const gpLoad = async () => {
  try { const j = await call('GET', '/api/extras/presentmon'); gpOn.checked = !!j.enabled; gpPath.value = j.path || ''; gpShow(j); }
  catch (_) { gpState.textContent = t('s.xgp.err.network'); }
};
const gpStore = async () => {
  try { const j = await call('POST', '/api/extras/presentmon', { enabled: gpOn.checked, path: gpPath.value }); gpShow({ ...j, windows: true }); await gpLoad(); }
  catch (e) { gpState.textContent = reason(e); }
};
gpOn.addEventListener('change', gpStore);
gpSave.addEventListener('click', gpStore);

// ---------------------------------------------------------------- Twitch
const twClient = el('input', { id: 'xtwClient', type: 'text', maxlength: '64', spellcheck: 'false', autocomplete: 'off' });
const twState = el('p', { class: 'hint', id: 'xtwState', role: 'status', style: 'margin:8px 0 0;overflow-wrap:anywhere' });
const twSave = i18n('button', 's.xtw.save', { class: 'btn sm', id: 'xtwSave' });
const twConnect = i18n('button', 's.xtw.connect', { class: 'btn sm', id: 'xtwConnect' });
const twDisconnect = i18n('button', 's.xtw.disconnect', { class: 'btn sm', id: 'xtwDisconnect' });
const twCard = el('div', { class: 'card', 'data-area': 'connections', id: 'xtwCard' },
  i18n('h3', 's.xtw.title'),
  i18n('p', 's.xtw.hint', { class: 'hint', style: 'margin:0 0 12px' }),
  el('div', { class: 'field', style: 'max-width:420px' }, i18n('label', 's.xtw.client', { for: 'xtwClient' }), twClient),
  el('div', { class: 'row' }, twSave, twConnect, twDisconnect),
  twState);
let twTimer = 0;
const twShow = (j) => {
  twLast = j;
  if (document.activeElement !== twClient) twClient.value = j.clientId || '';
  twDisconnect.hidden = !j.connected;
  twConnect.textContent = t(j.connected ? 's.xtw.reconnect' : 's.xtw.connect');
  twConnect.disabled = !j.clientId || !!j.pending;
  twState.replaceChildren();
  if (j.pending) {
    // the address comes from Twitch (checked to be https by the agent); shown as a link to open in this browser
    const link = el('a', { href: j.pending.uri, target: '_blank', rel: 'noopener noreferrer' }, j.pending.uri);
    const [before, after] = t('s.xtw.code', { uri: '\u0000', code: j.pending.userCode }).split('\u0000');
    twState.append(before ?? '', link, after ?? '');
  } else if (j.error) twState.textContent = t('s.xtw.err.' + (['denied', 'expired'].includes(j.error) ? j.error : 'failed'));
  else twState.textContent = j.connected ? t('s.xtw.connected', { name: j.displayName || j.login || '' }) : t('s.xtw.notConnected');
  clearTimeout(twTimer);
  if (j.pending) twTimer = setTimeout(twLoad, 3000); // until the user has entered the code on Twitch
};
async function twLoad() {
  try { twShow(await call('GET', '/api/twitch/status')); }
  catch (_) { twState.textContent = t('s.xtw.err.network'); }
}
twSave.addEventListener('click', async () => {
  try { await call('POST', '/api/twitch/client', { clientId: twClient.value }); twClient.blur(); await twLoad(); }
  catch (e) { twState.textContent = reason(e); }
});
twConnect.addEventListener('click', async () => {
  twConnect.disabled = true;
  try { twShow(await call('POST', '/api/twitch/connect')); }
  catch (e) { twState.textContent = reason(e); twConnect.disabled = false; }
});
twDisconnect.addEventListener('click', async () => {
  try { twShow(await call('POST', '/api/twitch/disconnect')); }
  catch (e) { twState.textContent = reason(e); }
});

after.after(gpCard, twCard);
// The page switches its language (when its settings load, or from the language list) without an event; i18n.js marks
// the switch on <html lang>. The cards' own lines, drawn from the agent's last answers, are drawn again then.
new MutationObserver(() => { if (gpLast) gpShow(gpLast); if (twLast) twShow(twLast); })
  .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
// read once the page has loaded: scripts after this one (the web demo's stand-in agent) must be in place first
const first = () => { gpLoad(); twLoad(); };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', first, { once: true }); else first();
})();

// The Sonar Mixer's opt-in (controls.sonar, SonarMixer.cs): a checkbox at the end of Control Deck › Audio integration,
// added here so settings.html's line that draws that section stays as upstream has it. The page draws the section again
// on every render (root.replaceChildren), so the box is put back whenever it is missing. It edits the page's own copy
// of the settings (cfg, from the page's script) and marks them changed, so the page's Save stores it.
(() => {
const root = document.getElementById('controlSettings');
if (!root) return;
const t = (k, v) => (window.PhoneBoxI18n ? window.PhoneBoxI18n.t(k, v) : k);
const add = () => {
  // eslint-disable-next-line no-undef
  const c = typeof cfg !== 'undefined' && cfg ? cfg.controls : null;
  if (!c || root.querySelector('#xSonarOptIn')) return;
  const integration = [...root.querySelectorAll(':scope > details')].find((d) => d.querySelector('summary')?.textContent === t('s.cd.audioInt'));
  if (!integration) return;
  const label = t('s.cd.sonar');
  const input = document.createElement('input');
  Object.assign(input, { type: 'checkbox', id: 'xSonarOptIn', checked: !!c.sonar });
  input.setAttribute('aria-label', label);
  // eslint-disable-next-line no-undef
  input.oninput = input.onchange = () => { c.sonar = input.checked; changed(); };
  const field = document.createElement('div'); field.className = 'field';
  const l = document.createElement('label'); l.textContent = label;
  field.append(l, input);
  const hint = document.createElement('p'); hint.className = 'hint'; hint.textContent = t('s.cd.sonarHint');
  integration.append(field, hint);
};
new MutationObserver(add).observe(root, { childList: true });
})();
