// Two interchangeable backends with the same functions:
//   liveApi  - Supabase (accounts, database, image storage, live updates)
//   demoApi  - everything in this browser tab, for trying the board without an account

const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm';
const BUCKET = 'campaign-files';

// Shrink an image before upload so maps and portraits stay small.
export async function shrinkImage(file, max, type) {
  if (!/^image\//.test(file.type)) throw new Error('Please choose an image file.');
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  bmp.close && bmp.close();
  const blob = await new Promise(r => cv.toBlob(r, type, 0.86));
  if (!blob) throw new Error('Could not read that image.');
  return blob;
}
const MAP_MAX = 2560, TOKEN_MAX = 320;

// ------------------------------------------------------------------ live
export async function liveApi(url, key) {
  const { createClient } = await import(SUPABASE_JS);
  const sb = createClient(url, key, { auth: { flowType: 'implicit', detectSessionInUrl: true, persistSession: true } });
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  let me = null;

  async function upload(cid, file, max, type) {
    const blob = await shrinkImage(file, max, type);
    const path = `${cid}/${crypto.randomUUID()}.${type === 'image/png' ? 'png' : 'jpg'}`;
    ok(await sb.storage.from(BUCKET).upload(path, blob, { contentType: type, cacheControl: '31536000' }));
    return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  return {
    mode: 'live',
    async user() { const { data } = await sb.auth.getSession(); me = data.session ? data.session.user : null; return me; },
    onAuth(cb) { sb.auth.onAuthStateChange((_e, s) => { me = s ? s.user : null; cb(me); }); },
    async signIn(email) {
      ok(await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } }));
    },
    async signOut() { await sb.auth.signOut(); },
    async profile() { return ok(await sb.from('profiles').select('id, display_name').eq('id', me.id).single()); },
    async setName(name) { return ok(await sb.from('profiles').update({ display_name: name }).eq('id', me.id).select().single()); },

    async myCampaigns() {
      const rows = ok(await sb.from('campaign_members').select('role, campaigns(*)').eq('user_id', me.id));
      return rows.filter(r => r.campaigns).map(r => ({ ...r.campaigns, role: r.role }))
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    },
    async createCampaign(name, description) { return ok(await sb.from('campaigns').insert({ name, description }).select().single()); },
    async join(code) { return ok(await sb.rpc('join_campaign', { code })); },
    async campaign(id) { return ok(await sb.from('campaigns').select('*').eq('id', id).maybeSingle()); },
    async setMap(cid, file) {
      const map_url = file ? await upload(cid, file, MAP_MAX, 'image/jpeg') : null;
      return ok(await sb.from('campaigns').update({ map_url }).eq('id', cid).select().single());
    },
    async leave(cid) { ok(await sb.from('campaign_members').delete().eq('campaign_id', cid).eq('user_id', me.id)); },
    async kick(cid, uid) { ok(await sb.from('campaign_members').delete().eq('campaign_id', cid).eq('user_id', uid)); },
    async deleteCampaign(cid) { ok(await sb.from('campaigns').delete().eq('id', cid)); },
    async members(cid) {
      const rows = ok(await sb.from('campaign_members').select('user_id, role, profiles(display_name)').eq('campaign_id', cid));
      return rows.map(r => ({ user_id: r.user_id, role: r.role, name: r.profiles ? r.profiles.display_name : 'Unknown' }));
    },

    async tokens(cid) { return ok(await sb.from('tokens').select('*').eq('campaign_id', cid)); },
    async addToken(cid, { name, kind, file, x, y }) {
      const image_url = file ? await upload(cid, file, TOKEN_MAX, 'image/png') : null;
      return ok(await sb.from('tokens').insert({ campaign_id: cid, name, kind, image_url, x, y }).select().single());
    },
    async moveToken(id, x, y) { return ok(await sb.from('tokens').update({ x, y, updated_at: new Date().toISOString() }).eq('id', id).select().single()); },
    async removeToken(id) { ok(await sb.from('tokens').delete().eq('id', id)); },

    async messages(cid) {
      const rows = ok(await sb.from('messages').select('*').eq('campaign_id', cid).order('created_at', { ascending: false }).limit(200));
      return rows.reverse();
    },
    async send(cid, body, to) { return ok(await sb.from('messages').insert({ campaign_id: cid, body, recipient_id: to || null }).select().single()); },

    subscribe(cid, h) {
      const f = `campaign_id=eq.${cid}`;
      const ch = sb.channel('campaign-' + cid)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'tokens', filter: f }, p => h.token(p.new))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tokens', filter: f }, p => h.token(p.new))
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'tokens' }, p => p.old && h.tokenGone(p.old.id))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: f }, p => h.message(p.new))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'campaigns', filter: `id=eq.${cid}` }, p => h.campaign(p.new))
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'campaigns' }, p => p.old && p.old.id === cid && h.campaignGone())
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'campaign_members', filter: f }, () => h.members())
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'campaign_members' }, () => h.members())
        .subscribe(status => h.status && h.status(status));
      return () => sb.removeChannel(ch);
    },
  };
}

// ------------------------------------------------------------------ demo
export function demoApi() {
  const ME = 'demo-gm', P1 = 'demo-mira', P2 = 'demo-orrin';
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
  const now = () => new Date().toISOString();
  const people = { [ME]: 'You', [P1]: 'Mira', [P2]: 'Orrin' };
  const camp = { id: 'demo', name: 'Demo: The Spire Descent', description: 'A sandbox board. Nothing here is saved.', gm_id: ME, join_code: 'DEMO42', map_url: null, created_at: now(), role: 'gm' };
  const art = n => new URL(`../i/${n}.jpg`, location.href).href;
  let tokens = [
    { id: uid(), campaign_id: 'demo', owner_id: P1, kind: 'character', name: 'Mira', image_url: art('001'), x: 22, y: 24, updated_at: now() },
    { id: uid(), campaign_id: 'demo', owner_id: P2, kind: 'character', name: 'Orrin', image_url: art('206'), x: 23, y: 25, updated_at: now() },
    { id: uid(), campaign_id: 'demo', owner_id: ME, kind: 'monster', name: 'Chimera', image_url: art('182'), x: 28, y: 22, updated_at: now() },
    { id: uid(), campaign_id: 'demo', owner_id: ME, kind: 'npc', name: 'The High Ace', image_url: art('075'), x: 25, y: 19, updated_at: now() },
  ];
  let msgs = [
    { id: 1, campaign_id: 'demo', sender_id: P1, recipient_id: null, body: 'Ready when you are. Mira is scouting ahead.', created_at: now() },
    { id: 2, campaign_id: 'demo', sender_id: P2, recipient_id: ME, body: 'Orrin is secretly pocketing the dragon shard.', created_at: now() },
  ];
  let h = null, nextId = 3;
  const user = { id: ME, email: 'demo@example.com' };
  return {
    mode: 'demo',
    async user() { return user; },
    onAuth() {},
    async signIn() {}, async signOut() {},
    async profile() { return { id: ME, display_name: people[ME] }; },
    async setName(n) { people[ME] = n; return { id: ME, display_name: n }; },
    async myCampaigns() { return [camp]; },
    async createCampaign() { throw new Error('Creating campaigns needs an account.'); },
    async join() { throw new Error('Joining campaigns needs an account.'); },
    async campaign(id) { return id === 'demo' ? camp : null; },
    async setMap(_cid, file) { camp.map_url = file ? URL.createObjectURL(await shrinkImage(file, MAP_MAX, 'image/jpeg')) : null; return camp; },
    async leave() {}, async kick() {}, async deleteCampaign() {},
    async members() { return [ME, P1, P2].map(id => ({ user_id: id, role: id === ME ? 'gm' : 'player', name: people[id] })); },
    async tokens() { return tokens.map(t => ({ ...t })); },
    async addToken(cid, { name, kind, file, x, y }) {
      const t = { id: uid(), campaign_id: cid, owner_id: ME, kind, name, x, y, updated_at: now(),
        image_url: file ? URL.createObjectURL(await shrinkImage(file, TOKEN_MAX, 'image/png')) : null };
      tokens.push(t); return { ...t };
    },
    async moveToken(id, x, y) { const t = tokens.find(t => t.id === id); Object.assign(t, { x, y, updated_at: now() }); return { ...t }; },
    async removeToken(id) { tokens = tokens.filter(t => t.id !== id); },
    async messages() { return msgs.slice(); },
    async send(cid, body, to) {
      const m = { id: nextId++, campaign_id: cid, sender_id: ME, recipient_id: to || null, body, created_at: now() };
      msgs.push(m);
      if (!to && /\?\s*$/.test(body)) setTimeout(() => {   // a little life in the demo chat
        const r = { id: nextId++, campaign_id: cid, sender_id: P1, recipient_id: null, body: 'Mira shrugs. "Your call, GM."', created_at: now() };
        msgs.push(r); h && h.message(r);
      }, 1200);
      return m;
    },
    subscribe(_cid, handlers) { h = handlers; handlers.status && handlers.status('SUBSCRIBED'); return () => { h = null; }; },
  };
}
