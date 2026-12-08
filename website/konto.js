/* OptiApp – Anmeldung und Konto auf optiapp.at. Spricht das Backend unter /api/auth/* an.
   Die Sitzung steckt in einem HttpOnly-Cookie; im Browser-Speicher wird nichts abgelegt. */
'use strict';
const $ = (id) => document.getElementById(id);

/** Anfrage ans Backend. Ohne daten → GET, sonst POST mit JSON. Liefert immer ein Objekt mit ok/fehler/status. */
async function api(pfad, daten) {
  const post = daten !== undefined;
  try {
    const r = await fetch('/api' + pfad, {
      method: post ? 'POST' : 'GET',
      headers: post ? { 'Content-Type': 'application/json' } : {},
      body: post ? JSON.stringify(daten) : undefined,
      credentials: 'same-origin',
    });
    let j = {};
    try { j = await r.json(); } catch (e) { /* keine JSON-Antwort */ }
    return Object.assign({}, j, { status: r.status, ok: r.ok && j.ok !== false, fehler: j.fehler || (r.ok ? '' : 'Das hat nicht geklappt. Bitte erneut versuchen.') });
  } catch (e) {
    return { status: 0, ok: false, fehler: 'Keine Verbindung zum Server. Bitte später erneut versuchen.' };
  }
}

/** Zeigt genau einen der Abschnitte (section[data-schritt]) und setzt den Fokus aufs erste Feld. */
function zeige(name) {
  document.querySelectorAll('[data-schritt]').forEach((s) => { s.hidden = s.dataset.schritt !== name; });
  const s = document.querySelector('[data-schritt="' + name + '"]');
  const f = s && s.querySelector('input:not([type=hidden])');
  if (f) setTimeout(() => f.focus(), 0);
}

/** Knopf während einer Anfrage sperren. */
async function beschaeftigt(knopf, f) {
  knopf.disabled = true;
  try { return await f(); } finally { knopf.disabled = false; }
}

/**
 * Zwei-Faktor einrichten: holt ein neues Geheimnis, zeigt QR-Code und Schlüssel, prüft den ersten Code.
 * box: leeres Element; fertig: wird nach erfolgreicher Bestätigung aufgerufen.
 */
async function zweiFaktorEinrichten(box, fertig) {
  box.innerHTML =
    '<ol class="tfa-schritte">' +
    '<li>Installieren Sie eine Authenticator-App am Handy, z. B. <b>Microsoft Authenticator</b> oder <b>Google Authenticator</b>.</li>' +
    '<li>Scannen Sie in der App diesen QR-Code:</li></ol>' +
    '<img class="tfa-qr" alt="QR-Code für die Authenticator-App" width="200" height="200">' +
    '<p class="note">Scannen nicht möglich? Diesen Schlüssel in der App eingeben:<br><code class="tfa-key"></code></p>' +
    '<label for="tfaCode">3. Den 6-stelligen Code aus der App eingeben</label>' +
    '<input id="tfaCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required>' +
    '<p class="err" role="alert"></p>' +
    '<button class="btn btn-solid" type="submit">Bestätigen</button>';
  const err = box.querySelector('.err');
  const e = await api('/auth/2fa/einrichten', {});
  if (!e.ok) { err.textContent = e.fehler; return; }
  box.querySelector('.tfa-qr').src = 'data:image/svg+xml;base64,' + btoa(e.qr);
  box.querySelector('.tfa-key').textContent = e.geheimnis.replace(/(.{4})/g, '$1 ').trim();
  const form = box.closest('form');
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const code = $('tfaCode').value.replace(/\s/g, '');
    if (!/^[0-9]{6}$/.test(code)) { err.textContent = 'Bitte den 6-stelligen Code eingeben.'; return; }
    const r = await beschaeftigt(form.querySelector('button[type=submit]'), () => api('/auth/2fa/bestaetigen', { code }));
    if (r.ok) return fertig();
    err.textContent = r.fehler;
    $('tfaCode').select();
  };
  setTimeout(() => $('tfaCode').focus(), 0);
}
