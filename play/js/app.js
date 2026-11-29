import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { liveApi, demoApi } from './api.js';
import { HexMap, COLS, ROWS } from './hexmap.js';

const app = document.getElementById('app');
const who = document.getElementById('who');
const configured = !!(SUPABASE_URL && SUPABASE_ANON_KEY);
let api = null, live = null, me = null, profile = null, leaveRoom = null;

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
function toast(msg, bad) {
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.classList.add('out'), 2600); setTimeout(() => t.remove(), 3100);
}
async function busy(btn, fn) {
  const label = btn.textContent; btn.disabled = true; btn.textContent = 'Working…';
  try { return await fn(); } catch (e) { toast(e.message || String(e), true); } finally { btn.disabled = false; btn.textContent = label; }
}

// ------------------------------------------------------------------ theme (shared with the library)
const root = document.documentElement, themeBtn = document.getElementById('themeBtn');
const isDark = () => { const t = root.getAttribute('data-theme'); return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
themeBtn.addEventListener('click', () => { const t = isDark() ? 'light' : 'dark'; root.setAttribute('data-theme', t); try { localStorage.setItem('rot-theme', t); } catch (e) {} });

// ------------------------------------------------------------------ routing: ?c=<campaign id>
function campaignParam() { return new URLSearchParams(location.search).get('c'); }
function nav(cid) {
  const u = new URL(location.href); cid ? u.searchParams.set('c', cid) : u.searchParams.delete('c');
  if (api && api.mode === 'demo') cid ? u.searchParams.set('demo', '1') : u.searchParams.delete('demo');
  history.pushState(null, '', u); route();
}
window.addEventListener('popstate', () => route());

async function route() {
  if (leaveRoom) { leaveRoom(); leaveRoom = null; }
  document.body.classList.remove('in-room');
  if (!api) return signedOut();
  if (!me) return signedOut();
  const cid = campaignParam();
  if (cid) return room(cid);
  return lobby();
}

function renderWho() {
  if (!me) { who.innerHTML = ''; return; }
  who.innerHTML = `<span class="who-name">${esc(profile ? profile.display_name : '')}${api.mode === 'demo' ? ' <em>demo</em>' : ''}</span>
    <button type="button" class="btn small" id="outBtn">${api.mode === 'demo' ? 'Leave demo' : 'Sign out'}</button>`;
  $('#outBtn').onclick = async () => {
    if (api.mode === 'demo') { api = live; me = null; profile = null; const u = new URL(location.href); u.search = ''; history.pushState(null, '', u); renderWho(); return route(); }
    await api.signOut();
  };
}

// ------------------------------------------------------------------ signed out
function signedOut() {
  renderWho();
  app.innerHTML = `<div class="pl-wrap">
    <section class="pl-hero">
      <p class="eyebrow">Ruins of Time</p>
      <h1>Gather your table</h1>
      <p class="lede">Start a campaign in the Tellus Arcane setting, invite your players with a six-letter code, and play on a shared hex map with a group chat. No passwords: we email you a sign-in link.</p>
    </section>
    <div class="grid2">
      <section class="card">
        <h2>Sign in or create an account</h2>
        ${configured ? `<form id="signin">
          <label class="field">Email<input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></label>
          <button class="btn primary" type="submit">Email me a sign-in link</button>
          <p class="hint">New here? The same link creates your account.</p>
        </form><div id="sent" hidden class="sent"><b>Check your email.</b><p>We sent a sign-in link to <span id="sentTo"></span>. Open it on this device to continue.</p><button class="btn small" type="button" id="again">Use a different email</button></div>`
        : `<p class="note">The campaign portal isn't connected to its database yet. You can still try the board in demo mode.</p>`}
      </section>
      <section class="card">
        <h2>Just looking?</h2>
        <p>Try the board as a GM with a couple of sample characters. Nothing is saved and no account is needed.</p>
        <ul class="ticks"><li>50 × 50 hex map with your own background art</li><li>Drag tokens, measure distances</li><li>Group chat with private messages</li></ul>
        <button class="btn" type="button" id="demoBtn">Try the demo board</button>
      </section>
    </div>
  </div>`;
  $('#demoBtn').onclick = () => startDemo(true);
  const f = $('#signin');
  if (f) f.onsubmit = e => {
    e.preventDefault();
    const email = f.email.value.trim(), btn = f.querySelector('button');
    busy(btn, async () => {
      await api.signIn(email);
      f.hidden = true; $('#sent').hidden = false; $('#sentTo').textContent = email;
      $('#again').onclick = () => { f.hidden = false; $('#sent').hidden = true; };
    });
  };
}

async function startDemo(go) {
  api = demoApi(); me = await api.user(); profile = await api.profile(); renderWho();
  if (go) nav('demo'); else route();
}

// ------------------------------------------------------------------ lobby
async function lobby() {
  renderWho();
  app.innerHTML = `<div class="pl-wrap"><p class="meta">Loading your campaigns…</p></div>`;
  let list = [];
  try { list = await api.myCampaigns(); } catch (e) { toast(e.message, true); }
  const name = profile ? profile.display_name : '';
  app.innerHTML = `<div class="pl-wrap">
    <section class="pl-head">
      <h1>Your campaigns</h1>
      <form id="nameForm" class="inline"><label>Your name at the table <input name="n" value="${esc(name)}" maxlength="40" required></label><button class="btn small" type="submit">Save</button></form>
    </section>
    ${list.length ? `<div class="camps">${list.map(c => `<a class="camp" href="?c=${esc(c.id)}" data-c="${esc(c.id)}">
        <span class="role ${c.role}">${c.role === 'gm' ? 'Game master' : 'Player'}</span>
        <b>${esc(c.name)}</b><span>${esc(c.description || '')}</span></a>`).join('')}</div>`
      : `<p class="note">You're not in any campaigns yet. Start one, or ask your GM for a join code.</p>`}
    <div class="grid2" style="margin-top:28px">
      <form class="card" id="newForm">
        <h2>Start a campaign</h2>
        <label class="field">Name<input name="name" maxlength="80" required placeholder="The Fall of Spire"></label>
        <label class="field"><span>Short description <span class="opt">optional</span></span><textarea name="desc" maxlength="500" rows="2"></textarea></label>
        <button class="btn primary" type="submit">Create campaign</button>
      </form>
      <form class="card" id="joinForm">
        <h2>Join a campaign</h2>
        <label class="field">Join code from your GM<input name="code" maxlength="6" required placeholder="ABC123" autocapitalize="characters" class="code"></label>
        <button class="btn primary" type="submit">Join</button>
      </form>
    </div>
  </div>`;
  app.querySelectorAll('a.camp').forEach(a => a.onclick = e => { e.preventDefault(); nav(a.dataset.c); });
  const nf = $('#nameForm');
  nf.onsubmit = e => { e.preventDefault(); busy(nf.querySelector('button'), async () => { profile = await api.setName(nf.n.value.trim()); renderWho(); toast('Name saved'); }); };
  const cf = $('#newForm');
  cf.onsubmit = e => { e.preventDefault(); busy(cf.querySelector('button'), async () => { const c = await api.createCampaign(cf.name.value.trim(), cf.desc.value.trim()); nav(c.id); }); };
  const jf = $('#joinForm');
  jf.onsubmit = e => { e.preventDefault(); busy(jf.querySelector('button'), async () => { const id = await api.join(jf.code.value); nav(id); }); };
}

// ------------------------------------------------------------------ campaign room
async function room(cid) {
  renderWho();
  app.innerHTML = `<div class="pl-wrap"><p class="meta">Opening the campaign…</p></div>`;
  let camp, members, tokens, msgs;
  try {
    camp = await api.campaign(cid);
    if (!camp) { app.innerHTML = `<div class="pl-wrap"><h1>Campaign not found</h1><p class="note">It may have been deleted, or you're no longer a member.</p><p><button class="btn" id="back">Back to your campaigns</button></p></div>`; $('#back').onclick = () => nav(null); return; }
    [members, tokens, msgs] = await Promise.all([api.members(cid), api.tokens(cid), api.messages(cid)]);
  } catch (e) { toast(e.message, true); return; }

  const isGM = camp.gm_id === me.id;
  const nameOf = id => { const m = members.find(m => m.user_id === id); return m ? m.name : 'Someone'; };
  const canMove = t => isGM || t.owner_id === me.id;
  document.body.classList.add('in-room');

  app.innerHTML = `<div class="room">
    <div class="stage">
      <canvas id="board" aria-label="Hex map"></canvas>
      <div class="tools" role="toolbar" aria-label="Map tools">
        <button type="button" class="tool on" data-tool="move" title="Move tokens and pan the map">✥ Move</button>
        <button type="button" class="tool" data-tool="measure" title="Drag from one hex to another">📏 Measure</button>
        <span class="sep"></span>
        <button type="button" class="tool" id="zIn" title="Zoom in" aria-label="Zoom in">+</button>
        <button type="button" class="tool" id="zOut" title="Zoom out" aria-label="Zoom out">−</button>
        <button type="button" class="tool" id="zFit" title="Show the whole map">Fit</button>
      </div>
      <div class="readout" id="readout" hidden></div>
      <div class="selbox" id="selbox" hidden></div>
    </div>
    <aside class="side">
      <div class="side-head">
        <button type="button" class="btn small" id="backBtn">← Campaigns</button>
        <div><b>${esc(camp.name)}</b><span>${isGM ? 'You are the game master' : 'GM: ' + esc(nameOf(camp.gm_id))}</span></div>
      </div>
      <div class="tabs" role="tablist">
        <button role="tab" class="on" data-tab="chat">Chat <i id="unread" hidden></i></button>
        <button role="tab" data-tab="board">Board</button>
        <button role="tab" data-tab="party">Party</button>
      </div>
      <section class="pane chat" data-pane="chat">
        <div class="msgs" id="msgs" aria-live="polite"></div>
        <form id="chatForm" class="chatform">
          <select name="to" aria-label="Send to"></select>
          <div class="row"><textarea name="body" rows="2" maxlength="2000" placeholder="Message the table…" required></textarea><button class="btn primary" type="submit">Send</button></div>
        </form>
      </section>
      <section class="pane" data-pane="board" hidden>
        <div id="gmMap"></div>
        <h3>Add a token</h3>
        <form id="tokForm" class="stack">
          <label class="field">Name<input name="name" maxlength="40" required placeholder="${isGM ? 'Sky Serpent' : 'Your character'}"></label>
          ${isGM ? `<label class="field">Type<select name="kind"><option value="monster">Monster</option><option value="npc">NPC</option><option value="character">Character</option></select></label>` : ''}
          <label class="field"><span>Picture <span class="opt">optional</span></span><input type="file" name="file" accept="image/*"></label>
          <button class="btn primary" type="submit">Place on the map</button>
          <p class="hint">It appears in the middle of your current view. ${isGM ? 'You can move every token.' : 'You can move your own tokens.'}</p>
        </form>
        <h3>On the board</h3>
        <ul class="toklist" id="toklist"></ul>
      </section>
      <section class="pane" data-pane="party" hidden>
        ${isGM ? `<div class="joincode"><span>Join code</span><b>${esc(camp.join_code)}</b><button type="button" class="btn small" id="copyCode">Copy invite</button></div>
          <p class="hint">Players sign in at this page and enter the code under “Join a campaign”.</p>` : ''}
        <h3>At the table</h3>
        <ul class="people" id="people"></ul>
        <div class="danger-zone">${isGM ? `<button type="button" class="btn danger" id="delCamp">Delete campaign</button>` : `<button type="button" class="btn danger" id="leaveCamp">Leave campaign</button>`}</div>
      </section>
    </aside>
  </div>`;

  // ---- map
  const readout = $('#readout'), selbox = $('#selbox');
  const map = new HexMap($('#board'), {
    canMove,
    onMove: async (t, x, y) => {
      try { const saved = await api.moveToken(t.id, x, y); map.upsertToken(saved); tokById.set(saved.id, saved); }
      catch (e) { toast(e.message, true); const old = tokById.get(t.id); if (old) map.upsertToken(old); }
    },
    onSelect: t => showSel(t),
    onMeasure: text => { readout.hidden = !text; readout.textContent = text || ''; },
  });
  const tokById = new Map(tokens.map(t => [t.id, t]));
  map.setTokens(tokens);
  map.setBackground(camp.map_url);

  function showSel(t) {
    if (!t) { selbox.hidden = true; return; }
    t = tokById.get(t.id) || t;
    selbox.hidden = false;
    selbox.innerHTML = `<b>${esc(t.name || 'Unnamed')}</b><span>${t.kind === 'character' ? 'Character' : t.kind === 'npc' ? 'NPC' : 'Monster'} · ${esc(nameOf(t.owner_id))}</span>
      ${canMove(t) ? `<button type="button" class="btn small danger" id="rmTok">Remove</button>` : ''}`;
    const rm = $('#rmTok');
    if (rm) rm.onclick = () => busy(rm, async () => { await api.removeToken(t.id); gone(t.id); });
  }
  function gone(id) { tokById.delete(id); map.removeToken(id); renderTokList(); }

  app.querySelectorAll('.tool[data-tool]').forEach(b => b.onclick = () => {
    app.querySelectorAll('.tool[data-tool]').forEach(x => x.classList.toggle('on', x === b));
    map.setTool(b.dataset.tool);
  });
  $('#zIn').onclick = () => map.zoomBy(1.3);
  $('#zOut').onclick = () => map.zoomBy(1 / 1.3);
  $('#zFit').onclick = () => map.fit();

  // ---- tabs
  let tab = 'chat';
  app.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
    tab = b.dataset.tab;
    app.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
    app.querySelectorAll('.pane').forEach(p => p.hidden = p.dataset.pane !== tab);
    if (tab === 'chat') { $('#unread').hidden = true; scrollChat(); }
  });

  // ---- board tab
  function renderGmMap() {
    if (!isGM) { $('#gmMap').innerHTML = ''; return; }
    $('#gmMap').innerHTML = `<h3>Map background</h3><form id="mapForm" class="stack">
      <label class="field">Image for the ${COLS} × ${ROWS} hex grid<input type="file" name="file" accept="image/*" required></label>
      <div class="row-btns"><button class="btn primary" type="submit">Upload map</button>${camp.map_url ? '<button class="btn" type="button" id="clearMap">Remove map</button>' : ''}</div>
      <p class="hint">The image is stretched to the grid's width and placed at the top. Square-ish images line up best.</p></form>`;
    const mf = $('#mapForm');
    mf.onsubmit = e => { e.preventDefault(); busy(mf.querySelector('button'), async () => { camp = { ...camp, ...(await api.setMap(cid, mf.file.files[0])) }; map.setBackground(camp.map_url); renderGmMap(); toast('Map updated'); }); };
    const cm = $('#clearMap');
    if (cm) cm.onclick = () => busy(cm, async () => { camp = { ...camp, ...(await api.setMap(cid, null)) }; map.setBackground(null); renderGmMap(); });
  }
  renderGmMap();
  const tf = $('#tokForm');
  tf.onsubmit = e => {
    e.preventDefault();
    busy(tf.querySelector('button'), async () => {
      const h = map.viewCenterHex();
      const t = await api.addToken(cid, { name: tf.name.value.trim(), kind: isGM ? tf.kind.value : 'character', file: tf.file.files[0] || null, x: h.x, y: h.y });
      tokById.set(t.id, t); map.upsertToken(t); renderTokList(); tf.reset(); toast('Token placed');
    });
  };
  function renderTokList() {
    const list = [...tokById.values()].sort((a, b) => a.kind.localeCompare(b.kind) || (a.name || '').localeCompare(b.name || ''));
    $('#toklist').innerHTML = list.length ? list.map(t => `<li><button type="button" data-id="${esc(t.id)}">
        <span class="dot ${t.kind}"></span><b>${esc(t.name || 'Unnamed')}</b><i>${t.kind} · hex ${t.x + 1}, ${t.y + 1}</i></button></li>`).join('')
      : '<li class="empty">Nothing on the board yet.</li>';
    $('#toklist').querySelectorAll('button').forEach(b => b.onclick = () => { const t = tokById.get(b.dataset.id); if (t) { map.centerOn(t.x, t.y); map.select(t); } });
  }
  renderTokList();

  // ---- party tab
  function renderPeople() {
    $('#people').innerHTML = members.sort((a, b) => (a.role === 'gm' ? -1 : b.role === 'gm' ? 1 : a.name.localeCompare(b.name))).map(m =>
      `<li><b>${esc(m.name)}</b>${m.user_id === me.id ? ' <em>(you)</em>' : ''}<span class="role ${m.role}">${m.role === 'gm' ? 'GM' : 'Player'}</span>
       ${isGM && m.role !== 'gm' ? `<button type="button" class="btn small" data-kick="${esc(m.user_id)}">Remove</button>` : ''}</li>`).join('');
    $('#people').querySelectorAll('[data-kick]').forEach(b => b.onclick = () => {
      if (!confirm('Remove ' + nameOf(b.dataset.kick) + ' from this campaign?')) return;
      busy(b, async () => { await api.kick(cid, b.dataset.kick); await refreshMembers(); });
    });
    const sel = $('#chatForm').to, cur = sel.value;
    sel.innerHTML = '<option value="">To: everyone</option>' + members.filter(m => m.user_id !== me.id).map(m => `<option value="${esc(m.user_id)}">Private to ${esc(m.name)}</option>`).join('');
    sel.value = [...sel.options].some(o => o.value === cur) ? cur : '';
  }
  async function refreshMembers() { try { members = await api.members(cid); renderPeople(); renderMsgs(); } catch (e) { /* removed from campaign */ } }
  renderPeople();
  const cc = $('#copyCode');
  if (cc) cc.onclick = async () => {
    const text = `Join my Ruins of Time campaign "${camp.name}": sign in at ${location.origin}${location.pathname} and enter code ${camp.join_code}`;
    try { await navigator.clipboard.writeText(text); toast('Invite copied'); } catch (e) { prompt('Copy this invite:', text); }
  };
  const del = $('#delCamp');
  if (del) del.onclick = () => { if (confirm(`Delete “${camp.name}” for everyone? The map, tokens and chat are removed and this can't be undone.`)) busy(del, async () => { await api.deleteCampaign(cid); nav(null); }); };
  const lv = $('#leaveCamp');
  if (lv) lv.onclick = () => { if (confirm('Leave this campaign? You can rejoin with the code.')) busy(lv, async () => { await api.leave(cid); nav(null); }); };
  $('#backBtn').onclick = () => nav(null);

  // ---- chat
  const seen = new Set(msgs.map(m => m.id));
  const msgBox = $('#msgs');
  function scrollChat() { msgBox.scrollTop = msgBox.scrollHeight; }
  function msgHtml(m) {
    const mine = m.sender_id === me.id, priv = !!m.recipient_id;
    const t = new Date(m.created_at);
    const when = t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const tag = priv ? (mine ? `private to ${esc(nameOf(m.recipient_id))}` : 'private to you') : '';
    return `<div class="msg${mine ? ' mine' : ''}${priv ? ' priv' : ''}"><div class="mh"><b>${esc(mine ? 'You' : nameOf(m.sender_id))}</b>${tag ? `<span class="pv">${tag}</span>` : ''}<time>${when}</time></div><p>${esc(m.body)}</p></div>`;
  }
  function renderMsgs() { msgBox.innerHTML = msgs.length ? msgs.map(msgHtml).join('') : '<p class="empty">No messages yet. Say hello to the table.</p>'; scrollChat(); }
  function addMsg(m) {
    if (seen.has(m.id)) return; seen.add(m.id); msgs.push(m);
    const near = msgBox.scrollHeight - msgBox.scrollTop - msgBox.clientHeight < 80;
    if (msgs.length === 1) msgBox.innerHTML = '';
    msgBox.insertAdjacentHTML('beforeend', msgHtml(m));
    if (near || m.sender_id === me.id) scrollChat();
    if (tab !== 'chat' && m.sender_id !== me.id) $('#unread').hidden = false;
  }
  renderMsgs();
  const chat = $('#chatForm');
  chat.body.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); chat.requestSubmit(); } });
  chat.onsubmit = e => {
    e.preventDefault();
    const body = chat.body.value.trim(); if (!body) return;
    busy(chat.querySelector('button'), async () => { const m = await api.send(cid, body, chat.to.value || null); chat.body.value = ''; addMsg(m); });
  };

  // ---- live updates
  const unsub = api.subscribe(cid, {
    token: t => { tokById.set(t.id, t); map.upsertToken(t); renderTokList(); if (map.sel && map.sel.id === t.id) showSel(t); },
    tokenGone: id => { if (tokById.has(id)) gone(id); },
    message: m => addMsg(m),
    campaign: c => { camp = { ...camp, ...c }; map.setBackground(camp.map_url); if (isGM) renderGmMap(); },
    campaignGone: () => { toast('This campaign was deleted.', true); nav(null); },
    members: async () => {
      const before = members.length; await refreshMembers();
      if (!members.some(m => m.user_id === me.id) && before) { toast('You are no longer in this campaign.', true); nav(null); }
    },
  });
  leaveRoom = () => { unsub(); };
}

// ------------------------------------------------------------------ start
async function start() {
  const wantDemo = new URLSearchParams(location.search).get('demo') === '1';
  if (configured) {
    try {
      live = await liveApi(SUPABASE_URL, SUPABASE_ANON_KEY);
      api = live;
      me = await api.user();
      if (me) profile = await api.profile().catch(() => null);
      api.onAuth(async u => {
        if (api !== live) return;
        const changed = (u && u.id) !== (me && me.id);
        me = u; profile = u ? await api.profile().catch(() => null) : null;
        if (changed) route();
      });
    } catch (e) { toast('Could not reach the campaign server: ' + e.message, true); }
  }
  if (wantDemo || (!me && campaignParam() === 'demo')) return startDemo(false);
  route();
}
start();
