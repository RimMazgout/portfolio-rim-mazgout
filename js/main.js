import { profile, education, experience, hackathon, projects, skills, languages } from './content.js';
import { projectArtURL, drawProjectArt } from './art.js';
import { Sound } from './sound.js';

window.__errors = [];
window.addEventListener('error', (e) => { window.__errors.push(String(e.message)); document.documentElement.dataset.errors = window.__errors.join(' | '); });
window.addEventListener('unhandledrejection', (e) => { window.__errors.push(String(e.reason?.stack || e.reason)); document.documentElement.dataset.errors = window.__errors.join(' | '); });

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const isMobile = coarse || Math.min(innerWidth, innerHeight) < 560;
const params = new URLSearchParams(location.search);
if (reducedMotion) document.body.classList.add('reduced-motion');
if (coarse) document.body.classList.add('touch');

const state = { stage: 'loading', mode: '3d', world: null, webgl: true, drawer: null, exploring: false, lastFocus: null };
const sound = new Sound();

// --------------------------------------------------------------- content
function chips(list, cls = 'chip') { return `<ul class="chips">${list.map((i) => `<li class="${cls}">${esc(i)}</li>`).join('')}</ul>`; }

function renderContent() {
  $$('[data-bind="intro"]').forEach((e) => (e.textContent = profile.intro));
  $$('[data-bind="availability"]').forEach((e) => (e.textContent = profile.availability));
  $$('[data-bind="headline"]').forEach((e) => (e.textContent = profile.headline));
  $$('[data-bind="year"]').forEach((e) => (e.textContent = new Date().getFullYear()));
  $$('[data-bind-href="cv"]').forEach((e) => { e.href = profile.cvFile; e.download = profile.cvDownloadName; });

  $('#about').innerHTML = `
    <header class="panel-head">
      <p class="eyebrow">About</p>
      <h2 id="about-title" tabindex="-1">Engineering student in Digital Transformation &amp; AI</h2>
      <p class="badge"><span class="dot" aria-hidden="true"></span>${esc(profile.availability)}</p>
    </header>
    <div class="about-top">
      <img class="about-photo" src="${profile.aboutPhoto}" alt="Portrait photo of Rim Mazgout" width="284" height="214" loading="lazy">
      <div>
        <p class="lead">${esc(profile.summary)}</p>
        <p class="muted">Based in ${esc(profile.location)}.</p>
        ${chips(profile.strengths, 'chip soft')}
      </div>
    </div>

    <h3>Education</h3>
    <ol class="timeline">
      ${education.map((e) => `<li><p class="when">${esc(e.dates)}</p><p class="what">${esc(e.title)}</p><p class="where">${esc(e.place)}</p></li>`).join('')}
    </ol>

    <h3>Experience</h3>
    ${experience.map((x) => `
      <article class="card xp">
        <header><h4>${esc(x.role)} · ${esc(x.org)}</h4><p class="when">${esc(x.dates)} · ${esc(x.place)}</p></header>
        ${x.project ? `<p class="muted"><strong>Project:</strong> ${esc(x.project)}</p>` : ''}
        <ul class="bullets">${x.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
      </article>`).join('')}

    <h3>Hackathon</h3>
    <article class="card xp">
      <header><h4>${esc(hackathon.event)} · “${esc(hackathon.project)}”</h4><p class="when">${esc(hackathon.dates)} · ${esc(hackathon.place)}</p></header>
      <p class="muted">${esc(hackathon.challenge)}</p>
      <ul class="bullets">${hackathon.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
    </article>

    <h3>Skills</h3>
    <div class="skills">
      ${skills.map((g) => `<div class="skill-group"><h4>${esc(g.group)}</h4>${chips(g.items)}</div>`).join('')}
    </div>

    <h3>Languages</h3>
    <ul class="langs">${languages.map((l) => `<li><strong>${esc(l.name)}</strong><span>${esc(l.level)}</span></li>`).join('')}</ul>
    <p class="panel-cta"><a class="btn primary" href="${profile.cvFile}" download="${profile.cvDownloadName}">Download CV (PDF)</a> <a class="btn ghost" href="#contact" data-open="contact">Contact me</a></p>
  `;

  $('#projects').innerHTML = `
    <header class="panel-head">
      <p class="eyebrow">Selected academic projects</p>
      <h2 id="projects-title" tabindex="-1">Projects</h2>
      <p class="lead">Seven projects across AI, data, DevOps and software engineering. Select one for details.</p>
      <p class="only-3d"><button type="button" class="btn ghost small" id="btn-museum">Visit the 3D museum</button></p>
    </header>
    <ul class="project-grid">
      ${projects.map((p) => `
        <li>
          <button type="button" class="project-card" data-project="${esc(p.id)}" style="--accent:${esc(p.accent)}">
            <img src="${projectArtURL(p, 560, 340)}" alt="" width="560" height="340">
            <span class="pc-body">
              <span class="pc-cat">${esc(p.category)}</span>
              <span class="pc-title">${esc(p.title)}</span>
              <span class="pc-sub">${esc(p.subtitle)}</span>
              <span class="pc-stack">${p.stack.slice(0, 4).map(esc).join(' · ')}${p.stack.length > 4 ? ` · +${p.stack.length - 4}` : ''}</span>
            </span>
          </button>
        </li>`).join('')}
    </ul>
  `;

  const li = profile.linkedin.url
    ? `<a href="${esc(profile.linkedin.url)}" target="_blank" rel="noopener noreferrer">${esc(profile.linkedin.label)}</a>`
    : `<span>${esc(profile.linkedin.label)}</span>`;
  $('#contact').innerHTML = `
    <header class="panel-head">
      <p class="eyebrow">Contact</p>
      <h2 id="contact-title" tabindex="-1">Let’s talk about a PFE internship</h2>
      <p class="lead">I’m looking for a final-year project internship where I can apply AI, data and software engineering to real industrial challenges.</p>
    </header>
    <ul class="contact-list">
      <li><span class="k">Email</span><a href="mailto:${esc(profile.email)}">${esc(profile.email)}</a> <button type="button" class="link-btn" id="copy-email">Copy</button></li>
      <li><span class="k">Phone</span><a href="tel:${esc(profile.phoneHref)}">${esc(profile.phone)}</a></li>
      <li><span class="k">Location</span><span>${esc(profile.location)}</span></li>
      <li><span class="k">LinkedIn</span>${li}</li>
      ${profile.github?.url ? `<li><span class="k">GitHub</span><a href="${esc(profile.github.url)}" target="_blank" rel="noopener noreferrer">${esc(profile.github.label)}</a></li>` : ''}
      ${profile.portfolioUrl ? `<li><span class="k">Portfolio</span><a href="${esc(profile.portfolioUrl)}">${esc(profile.portfolioUrl)}</a></li>` : ''}
    </ul>
    <p class="panel-cta">
      <a class="btn primary" href="mailto:${esc(profile.email)}?subject=${encodeURIComponent('PFE internship opportunity')}">Write an email</a>
      <a class="btn ghost" href="${profile.cvFile}" download="${profile.cvDownloadName}">Download CV (PDF)</a>
    </p>
  `;

}


// --------------------------------------------------------------- project dialog
const pd = $('#project-dialog');
let pdIndex = 0;
function openProject(id) {
  const i = projects.findIndex((p) => p.id === id);
  if (i < 0) return;
  pdIndex = i;
  const p = projects[i];
  const inner = $('.pd-inner', pd);
  inner.style.setProperty('--accent', p.accent);
  inner.innerHTML = `
    <div class="pd-art"><canvas width="1120" height="560" aria-hidden="true"></canvas>
      <button type="button" class="drawer-close static on-art" data-close aria-label="Close project">✕</button></div>
    <div class="pd-body">
      <p class="eyebrow">${esc(p.category)} · Project ${i + 1} of ${projects.length}</p>
      <h2 id="pd-title">${esc(p.title)}</h2>
      <p class="pd-sub">${esc(p.subtitle)}</p>
      <p class="lead">${esc(p.summary)}</p>
      <h3>What I did</h3>
      <ul class="bullets">${p.contributions.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
      <h3>Tech stack</h3>
      ${chips(p.stack)}
      ${p.url ? `<p><a class="btn primary" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">View project</a></p>` : ''}
      <div class="pd-nav">
        <button type="button" class="btn ghost small" data-step="-1">← Previous</button>
        <button type="button" class="btn ghost small" data-step="1">Next →</button>
      </div>
    </div>`;
  drawProjectArt($('canvas', inner).getContext('2d'), 1120, 560, p);
  if (!pd.open) { state.lastFocus = document.activeElement; pd.showModal(); }
  $('#pd-title', pd).focus?.();
  sound.chime();
  state.world?.setPaused(true);
}
pd.addEventListener('click', (e) => {
  if (e.target === pd || e.target.closest('[data-close]')) pd.close();
  const s = e.target.closest('[data-step]');
  if (s) openProject(projects[(pdIndex + Number(s.dataset.step) + projects.length) % projects.length].id);
});

// --------------------------------------------------------------- generic dialog behaviour
for (const d of $$('dialog')) {
  d.addEventListener('close', () => {
    if (!anyOverlay()) state.world?.setPaused(false);
    const f = state.lastFocus; state.lastFocus = null;
    if (f && document.contains(f) && f.offsetParent !== null) f.focus(); else if (state.exploring) $('#scene').focus();
  });
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); d.close(); } });
}
const anyDialog = () => $$('dialog').some((d) => d.open);
const anyOverlay = () => anyDialog() || !!state.drawer;

// --------------------------------------------------------------- drawer (3D mode)
const drawer = $('#drawer');
function openSection(id) {
  if (state.mode === '2d' || state.stage !== 'world') {
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    $(`#${id}-title`)?.focus({ preventScroll: true });
    return;
  }
  if (!state.drawer) state.lastFocus = document.activeElement;
  state.drawer = id;
  $$('.panel').forEach((p) => p.classList.toggle('is-active', p.id === id));
  drawer.classList.add('is-open');
  drawer.setAttribute('role', 'dialog');
  drawer.setAttribute('aria-modal', 'true');
  drawer.setAttribute('aria-labelledby', `${id}-title`);
  $('#drawer-backdrop').hidden = false;
  $('#content').scrollTop = 0;
  drawer.scrollTop = 0;
  $$('[data-open]').forEach((a) => a.toggleAttribute('aria-current', a.dataset.open === id));
  state.world?.setPaused(true);
  setTimeout(() => $(`#${id}-title`)?.focus({ preventScroll: true }), 30);
  sound.chime();
}
function closeSection() {
  if (!state.drawer) return;
  state.drawer = null;
  drawer.classList.remove('is-open');
  $('#drawer-backdrop').hidden = true;
  $$('[data-open]').forEach((a) => a.removeAttribute('aria-current'));
  if (!anyDialog()) state.world?.setPaused(false);
  const f = state.lastFocus; state.lastFocus = null;
  if (f && document.contains(f) && f.offsetParent !== null) f.focus(); else $('#scene').focus();
}
$('#drawer-close').addEventListener('click', closeSection);
$('#drawer-backdrop').addEventListener('click', closeSection);
drawer.addEventListener('keydown', (e) => {
  if (!state.drawer) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSection(); }
  if (e.key === 'Tab') { // focus trap
    const f = $$('a[href],button:not([disabled]),[tabindex="0"]', drawer).filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});

// --------------------------------------------------------------- global clicks
document.addEventListener('click', (e) => {
  const open = e.target.closest('[data-open]');
  if (open) { e.preventDefault(); if (pd.open) pd.close(); openSection(open.dataset.open); return; }
  const card = e.target.closest('[data-project]');
  if (card) { openProject(card.dataset.project); return; }
  const act = e.target.closest('[data-action]');
  if (act) {
    const a = act.dataset.action;
    if (a === 'mode-2d') { e.preventDefault(); $$('dialog').forEach((d) => d.open && d.close()); goToApp('2d'); }
    if (a === 'toggle-mode') setMode(state.mode === '3d' ? '2d' : '3d');
    if (a === 'home') { e.preventDefault(); closeSection(); if (state.mode === '2d') window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' }); }
  }
  if (e.target.id === 'btn-museum') { closeSection(); travel('projects'); }
  if (e.target.id === 'copy-email') {
    navigator.clipboard?.writeText(profile.email).then(() => toast('Email copied'), () => toast(profile.email));
  }
});

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

// --------------------------------------------------------------- stages
function show(el) { el.hidden = false; requestAnimationFrame(() => el.classList.add('is-in')); }
function hide(el) { el.classList.remove('is-in'); el.classList.add('is-out'); setTimeout(() => { el.hidden = true; el.classList.remove('is-out'); }, reducedMotion ? 0 : 600); }

function setStage(s) {
  document.body.classList.remove(`stage-${state.stage}`);
  state.stage = s;
  document.body.classList.add(`stage-${s}`);
}

function goIntro() {
  setStage('intro');
  hide($('#loader'));
  show($('#intro'));
  setTimeout(() => $('#intro-title').focus({ preventScroll: true }), 50);
}
function goReveal() {
  setStage('reveal');
  const intro = $('#intro');
  $('.step-hello', intro).hidden = true;
  $('.step-reveal', intro).hidden = false;
  intro.classList.add('is-reveal');
  state.world?.showBoard(true);
  setTimeout(() => $('#reveal-title').focus({ preventScroll: true }), 50);
  sound.chime();
}
function goToApp(mode = '3d', { animate = true } = {}) {
  if (!$('#loader').hidden) hide($('#loader'));
  const intro = $('#intro');
  setStage('world');
  setMode(state.webgl ? mode : '2d', { initial: true });
  if (state.mode === '3d') {
    state.world.setHero();
    // the illustration hands over to the 3D figure standing at exactly the same spot
    intro.classList.add('is-handover');
    setTimeout(() => { intro.hidden = true; intro.classList.remove('is-in', 'is-handover', 'is-reveal'); }, animate && !reducedMotion ? 700 : 0);
    document.body.classList.toggle('enter-anim', animate && !reducedMotion);
    if (animate) state.world.wave();
    setTimeout(() => $('#btn-explore').focus({ preventScroll: true }), 60);
  } else {
    intro.hidden = true;
    setTimeout(() => $('#hero-title').focus({ preventScroll: true }), 60);
  }
}
function setMode(mode, { initial = false } = {}) {
  if (mode === '3d' && !state.webgl) { toast('3D is not available on this device. Showing the 2D portfolio.'); mode = '2d'; }
  if (state.mode === mode && !initial) return;
  closeSection();
  state.mode = mode;
  document.body.classList.toggle('mode-3d', mode === '3d');
  document.body.classList.toggle('mode-2d', mode === '2d');
  $('#btn-mode .lbl').textContent = mode === '3d' ? '2D view' : '3D world';
  $('#btn-mode').setAttribute('aria-label', mode === '3d' ? 'Switch to the 2D accessible view' : 'Switch to the 3D world');
  $('#btn-explore').hidden = !state.webgl;
  if (mode === '3d') {
    drawer.setAttribute('role', 'dialog');
    document.body.classList.add('world-live');
    state.world.start();
    state.world.resize();
    window.scrollTo(0, 0);
  } else {
    drawer.removeAttribute('role'); drawer.removeAttribute('aria-modal'); drawer.removeAttribute('aria-labelledby');
    state.world?.stop();
    $$('.panel').forEach((p) => p.classList.add('is-active'));
    $('#intro').hidden = true;
  }
}

function startExplore() {
  if (state.mode !== '3d') { setMode('3d'); }
  if (state.exploring) return;
  state.exploring = true;
  document.body.classList.add('exploring');
  state.world.explore();
  $('#scene').focus({ preventScroll: true });
  sound.whoosh();
}

function travel(id) {
  if (state.mode !== '3d') setMode('3d');
  if (!state.exploring) { state.exploring = true; document.body.classList.add('exploring'); }
  state.world.travel(id);
  $('#scene').focus({ preventScroll: true });
}

$('#btn-meet').addEventListener('click', goReveal);
$('#btn-enter').addEventListener('click', () => goToApp('3d', { animate: true }));
$('#btn-skip').addEventListener('click', () => goToApp('3d', { animate: false }));
$('#btn-explore').addEventListener('click', startExplore);

// --------------------------------------------------------------- top bar tools
$('#btn-sound').addEventListener('click', async () => {
  const on = await sound.toggle();
  $('#btn-sound').setAttribute('aria-pressed', String(on));
  $('#btn-sound .lbl').textContent = on ? 'Sound on' : 'Sound off';
});
const TIME_MODES = ['auto', 'day', 'night'];
function syncTimeBtn() {
  const m = state.world?.getTimeMode() || 'day';
  $('#btn-time .lbl').textContent = `Cycle: ${m}`;
  $('#btn-time .ico').textContent = m === 'night' ? '☾' : m === 'day' ? '☀' : '◐';
  $('#btn-time').setAttribute('aria-label', `Day and night: ${m}. Activate to change.`);
}
$('#btn-time').addEventListener('click', () => {
  if (!state.world) return;
  const next = TIME_MODES[(TIME_MODES.indexOf(state.world.getTimeMode()) + 1) % 3];
  state.world.setTimeMode(next); syncTimeBtn();
});

// --------------------------------------------------------------- map
const mapDialog = $('#map-dialog');
function drawMap(canvas, { full = false } = {}) {
  if (!state.world) return;
  const m = state.world.getMap();
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, s = (W / 2 - 6) / (m.radius + 6);
  const X = (x) => W / 2 + x * s, Y = (z) => H / 2 + z * s;
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath(); ctx.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#dcebf8'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#9fc07c'; ctx.beginPath(); ctx.arc(W / 2, H / 2, m.radius * s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f3e6cf'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const p of m.paths) { ctx.lineWidth = p.w * s; ctx.beginPath(); p.pts.forEach(([x, z], i) => (i ? ctx.lineTo(X(x), Y(z)) : ctx.moveTo(X(x), Y(z)))); ctx.stroke(); }
  for (const h of m.houses) {
    ctx.save(); ctx.translate(X(h.x), Y(h.z)); ctx.rotate(-h.rot);
    ctx.fillStyle = h.special ? '#c8553d' : '#e9d9c4'; ctx.fillRect(-h.w * s / 2, -h.d * s / 2, h.w * s, h.d * s); ctx.restore();
  }
  ctx.fillStyle = '#f2e4cf'; ctx.strokeStyle = '#b48a55'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(X(m.museum.x), Y(m.museum.z), m.museum.r * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (full) {
    ctx.fillStyle = '#2a1e2c'; ctx.font = `600 ${Math.round(W / 30)}px Inter, sans-serif`; ctx.textAlign = 'center';
    for (const d of Object.values(m.destinations)) ctx.fillText(d.label, X(d.x), Y(d.z) - (d.label === 'Projects' ? 0 : 14));
  }
  // player
  const p = m.player;
  ctx.translate(X(p.x), Y(p.z)); ctx.rotate(Math.PI - p.heading);
  ctx.fillStyle = '#1f8fc2'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  const k = full ? 1.6 : 1;
  ctx.beginPath(); ctx.moveTo(0, -9 * k); ctx.lineTo(6 * k, 7 * k); ctx.lineTo(0, 3 * k); ctx.lineTo(-6 * k, 7 * k); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}
function openMap() {
  if (!state.world || state.mode !== '3d') return;
  if (mapDialog.open) { mapDialog.close(); return; }
  state.lastFocus = document.activeElement;
  const list = $('#map-list');
  const dests = [['start', 'Starting plaza'], ['about', 'About · villa'], ['projects', 'Projects · museum entrance'], ['contact', 'Contact · post office']];
  list.innerHTML = `<h3>Fast travel</h3><ul>${dests.map(([id, l]) => `<li><button type="button" class="btn ghost small" data-travel="${id}">${l}</button></li>`).join('')}</ul>
    <h3>Museum exhibits</h3><ul>${projects.map((p) => `<li><button type="button" class="btn ghost small" data-travel="${p.id}">${esc(p.title)}</button></li>`).join('')}</ul>`;
  drawMap($('#map-canvas'), { full: true });
  mapDialog.showModal();
  state.world.setPaused(true);
}
mapDialog.addEventListener('click', (e) => {
  const t = e.target.closest('[data-travel]');
  if (t) { mapDialog.close(); travel(t.dataset.travel); }
});
$('#minimap-btn').addEventListener('click', openMap);

// --------------------------------------------------------------- pause
const pauseDialog = $('#pause-dialog');
function openPause() { state.lastFocus = $('#scene'); pauseDialog.showModal(); state.world.setPaused(true); }
$('#pause-reset').addEventListener('click', () => { pauseDialog.close(); state.world.reset(); });
$('#pause-map').addEventListener('click', () => { pauseDialog.close(); openMap(); });

// --------------------------------------------------------------- keyboard
const keys = new Set();
function syncInput() {
  if (!state.world) return;
  const i = state.world.input;
  const k = (...c) => c.some((x) => keys.has(x));
  if (!touchState.active) {
    i.f = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0);
    i.t = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0);
  }
  i.boost = k('ShiftLeft', 'ShiftRight') || touchState.boost;
}
const MOVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
window.addEventListener('keydown', (e) => {
  if (state.stage !== 'world' || state.mode !== '3d' || !state.world) return;
  if (anyDialog() || state.drawer) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const onControl = e.target !== $('#scene') && e.target.closest?.('a,button,input,textarea,select');
  const code = e.code;
  if (MOVE.includes(code)) {
    if (onControl && code.startsWith('Arrow')) return;
    e.preventDefault();
    if (!state.exploring) startExplore();
    keys.add(code); syncInput(); return;
  }
  if (code === 'ShiftLeft' || code === 'ShiftRight') { keys.add(code); syncInput(); return; }
  if (code === 'Space') { if (onControl) return; e.preventDefault(); if (!state.exploring) return startExplore(); state.world.input.jump = true; return; }
  if (code === 'KeyE') { state.world.input.interact = true; return; }
  if (code === 'KeyM') { if (state.exploring) openMap(); return; }
  if (code === 'KeyR') { if (state.exploring) { state.world.reset(); toast('Back to the start'); } return; }
  if (code === 'Escape') { if (state.exploring) { e.preventDefault(); openPause(); } }
});
window.addEventListener('keyup', (e) => { keys.delete(e.code); syncInput(); });
window.addEventListener('blur', () => { keys.clear(); syncInput(); });

// --------------------------------------------------------------- touch controls
const touchState = { active: false, boost: false, id: null, cx: 0, cy: 0 };
{
  const joy = $('#joy'), knob = $('.knob', joy);
  joy.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!state.exploring) startExplore();
    const r = joy.getBoundingClientRect();
    touchState.active = true; touchState.id = e.pointerId; touchState.cx = r.left + r.width / 2; touchState.cy = r.top + r.height / 2;
    joy.setPointerCapture(e.pointerId); move(e);
  });
  const move = (e) => {
    if (!touchState.active || e.pointerId !== touchState.id) return;
    let dx = e.clientX - touchState.cx, dy = e.clientY - touchState.cy;
    const max = 46, l = Math.hypot(dx, dy);
    if (l > max) { dx *= max / l; dy *= max / l; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const i = state.world.input; i.f = -dy / max; i.t = dx / max;
    if (Math.abs(i.f) < 0.15) i.f = 0; if (Math.abs(i.t) < 0.15) i.t = 0;
  };
  const end = (e) => {
    if (e.pointerId !== touchState.id) return;
    touchState.active = false; knob.style.transform = '';
    if (state.world) { state.world.input.f = 0; state.world.input.t = 0; }
  };
  joy.addEventListener('pointermove', move);
  joy.addEventListener('pointerup', end);
  joy.addEventListener('pointercancel', end);
  const boost = $('#t-boost');
  boost.addEventListener('pointerdown', (e) => { e.preventDefault(); touchState.boost = true; syncInput(); boost.classList.add('on'); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) boost.addEventListener(ev, () => { touchState.boost = false; syncInput(); boost.classList.remove('on'); });
  boost.addEventListener('click', (e) => e.preventDefault());
  $('#t-jump').addEventListener('click', () => { if (state.world) state.world.input.jump = true; });
  $('#t-act').addEventListener('click', () => { if (state.world) state.world.input.interact = true; });
  $('#t-map').addEventListener('click', openMap);
}

// --------------------------------------------------------------- prompt
const prompt = $('#prompt');
let promptZone = null;
prompt.addEventListener('click', () => { if (promptZone) handleInteract(promptZone); });
function handleInteract(zone) {
  if (zone.kind === 'section') openSection(zone.id);
  else if (zone.kind === 'project') openProject(zone.id);
}

// --------------------------------------------------------------- cursor light / parallax
window.addEventListener('pointermove', (e) => {
  document.documentElement.style.setProperty('--mx', `${e.clientX}px`);
  document.documentElement.style.setProperty('--my', `${e.clientY}px`);
  if (reducedMotion) return;
  const nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5;
  if (state.mode === '2d') document.documentElement.style.setProperty('--par', `${nx * 16}px`);
});

// --------------------------------------------------------------- loader + boot
function setProgress(p, label) {
  const pct = Math.round(p * 100);
  $('#loader-fill').style.width = `${pct}%`;
  $('#loader-pct').textContent = `${pct}%`;
  if (label) $('#loader-text').textContent = label;
}

function hasWebGL() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch { return false; }
}

let minimapT = 0;
// Keep the HTML illustration exactly over the spot where the 3D figure stands.
function placeFigure(r) {
  const f = $('#intro-figure');
  f.style.left = `${r.left}px`; f.style.top = `${r.top}px`; f.style.width = `${r.width}px`; f.style.height = `${r.height}px`;
}
function startIntroWorld() {
  if (!state.world) return;
  document.body.classList.add('world-live');
  state.world.showBoard(false);
  state.world.start();
  placeFigure(state.world.riderRect());
}
async function boot() {
  renderContent();
  setProgress(0.05, 'Loading fonts');
  try { await Promise.race([Promise.all([document.fonts.load('500 64px "Playfair Display"'), document.fonts.load('400 16px Inter'), document.fonts.load('italic 600 64px "Playfair Display"')]), wait(3000)]); } catch {}
  setProgress(0.15, 'Loading Rim');
  try { await $('#character').decode(); } catch {}
  setProgress(0.25, 'Preparing the world');

  state.webgl = hasWebGL() && params.get('mode') !== '2d-only';
  if (state.webgl) {
    try {
      const { createWorld } = await import('./world.js');
      setProgress(0.4, 'Building the world');
      state.world = await createWorld({
        canvas: $('#scene'), labelsEl: $('#labels'), isMobile, reducedMotion, lockQuality: params.get('quality') === 'high',
        onProgress: (p, l) => setProgress(0.4 + p * 0.6, l),
        callbacks: {
          onDestination: (id) => travel(id),
          onInteract: (z) => handleInteract(z),
          onZone: (z) => {
            promptZone = z;
            prompt.hidden = !z;
            if (z) prompt.innerHTML = `<kbd>${coarse ? 'Tap' : 'E'}</kbd> ${z.kind === 'project' ? 'View project · ' : 'Open · '}${esc(z.text)}`;
            $('#t-act').classList.toggle('ready', !!z);
          },
          onJump: () => sound.jump(),
          onExploreReady: () => document.body.classList.add('explore-ready'),
          onFrame: ({ speed, rect }) => {
            sound.setSpeed(speed);
            if (rect && !$('#intro').hidden) placeFigure(rect);
            const now = performance.now();
            if (now - minimapT > 120 && state.exploring) { minimapT = now; drawMap($('#minimap')); }
          },
        },
      });
      const t = params.get('time'); if (t) state.world.setTimeMode(t, true);
      syncTimeBtn();
    } catch (err) {
      console.error(err);
      window.__errors.push('world: ' + (err?.stack || err));
      document.documentElement.dataset.errors = window.__errors.join(' | ');
      state.webgl = false;
      state.world = null;
    }
  }
  if (!state.webgl) document.body.classList.add('no-webgl');
  setProgress(1, 'Ready');
  await wait(250);

  // optional deep links for testing: ?stage=reveal|world|explore, ?mode=2d, ?open=about, ?project=cloud
  const stage = params.get('stage');
  if (params.get('mode') === '2d') goToApp('2d');
  else if (stage === 'reveal') { startIntroWorld(); goIntro(); goReveal(); }
  else if (stage === 'world') goToApp('3d', { animate: false });
  else if (stage === 'explore') { goToApp('3d', { animate: false }); startExplore(); if (params.get('at')) travel(params.get('at')); }
  else { startIntroWorld(); goIntro(); }
  if (params.get('open')) openSection(params.get('open'));
  if (params.get('project')) openProject(params.get('project'));
}
boot();
