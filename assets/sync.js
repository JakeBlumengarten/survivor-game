/* ============================================================
   Shark Mindset — cloud sync
   ============================================================
   Owns accounts and the server. index.html owns the data itself
   and saving it in this browser.

   The hard part of syncing one document between two devices is not
   sending it — it is never losing a teacher's scores. The rules:

   - Local first. The browser copy is written immediately, always.
     Lose Wi-Fi mid-lesson and scoring carries on.
   - Nothing is pushed until a pull has succeeded. A device that has
     not heard from the server does not get to overwrite it.
   - Every row carries a version number (`rev`). A push only lands if
     the server is still on the version this device last saw. If it
     is not, the other device wrote first: we keep a rescue copy of
     this device's version and take the server's, rather than
     silently flattening one of them.
   - The local copy is stamped with the account it belongs to, so one
     teacher's scores can never be uploaded into another's account on
     a shared school laptop.
   ============================================================ */

window.SharkSync = (function () {
  'use strict';

  const TABLE = 'tracker_state';
  const META_KEY = 'shark_sync_meta';
  const CLIENT_KEY = 'shark_client_id';
  const PUSH_DEBOUNCE_MS = 700;
  const RETRY_MS = 5000;

  const cfg = window.SUPABASE_CONFIG || {};

  // Refuse to run with an admin key. The secret / service_role key bypasses
  // row-level security, so shipping it in a web page would expose every
  // teacher's data to anyone who viewed source. Fail loudly, stay offline.
  const key = String(cfg.anonKey || '');
  const isSecretKey = key.indexOf('sb_secret_') === 0 || key.indexOf('service_role') !== -1;
  if (isSecretKey) {
    console.error(
      'Shark Mindset: assets/supabase-config.js has a SECRET key in it. ' +
      'Sync is turned off. Replace it with the publishable key (sb_publishable_...) ' +
      'and rotate the secret key in Supabase: Project Settings -> API Keys.'
    );
  }

  const configured = !!(cfg.url && key) && !isSecretKey;

  let client = null;
  let user = null;
  let hooks = {};
  let ready = false;          // a pull has succeeded for this user
  let pushTimer = null;
  let retryTimer = null;
  let pullTimer = null;
  let busy = false;
  let localSeq = 0;           // bumped on every local edit
  let dataChannel = null;
  let eventChannel = null;

  /* ---------- identity of this browser ---------- */

  const clientId = (function () {
    try {
      let v = localStorage.getItem(CLIENT_KEY);
      if (!v) {
        v = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
        localStorage.setItem(CLIENT_KEY, v);
      }
      return v;
    } catch (e) {
      return 'anon-' + Math.random().toString(36).slice(2, 10);
    }
  })();

  /* ---------- sync bookkeeping ----------
     Always read fresh from localStorage: two tabs of the app share it. */

  function readMeta() {
    try {
      const raw = localStorage.getItem(META_KEY);
      if (raw) {
        const m = JSON.parse(raw);
        return {
          ownerId: m.ownerId || null,
          baseRev: Number.isFinite(m.baseRev) ? m.baseRev : 0,
          dirty: !!m.dirty
        };
      }
    } catch (e) {}
    return { ownerId: null, baseRev: 0, dirty: false };
  }

  function writeMeta(m) {
    try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch (e) {}
  }

  function patchMeta(fields) {
    const m = readMeta();
    Object.keys(fields).forEach(k => { m[k] = fields[k]; });
    writeMeta(m);
    return m;
  }

  function report(kind, detail) {
    if (hooks.onStatus) hooks.onStatus(kind, detail || '');
  }

  function available() { return configured && !!window.supabase; }

  /* ---------- start up ---------- */

  async function init(h) {
    hooks = h || {};

    if (!configured) { report('off'); return { enabled: false, reason: 'not-configured' }; }
    if (!window.supabase) { report('unavailable'); return { enabled: false, reason: 'library-missing' }; }

    try {
      client = window.supabase.createClient(cfg.url, key, {
        auth: { persistSession: true, autoRefreshToken: true }
      });
    } catch (e) {
      report('unavailable');
      return { enabled: false, reason: 'bad-config' };
    }

    let session = null;
    try {
      const res = await client.auth.getSession();
      session = res.data ? res.data.session : null;
    } catch (e) {}

    client.auth.onAuthStateChange(function (event, s) {
      if (event === 'TOKEN_REFRESHED') return;
      applyUser(s ? s.user : null);
    });

    await applyUser(session ? session.user : null);

    window.addEventListener('online', function () { schedulePull(); });

    // A sleeping iPad misses every change made meanwhile. Re-read on waking,
    // before anything it does can be pushed over newer work.
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        schedulePull();
      } else if (readMeta().dirty && ready) {
        doPush();
      }
    });

    return { enabled: true, signedIn: !!user };
  }

  async function applyUser(u) {
    const previous = user && user.id;
    const next = u && u.id;
    if (previous === next) { user = u; return; }

    user = u;
    ready = false;
    unsubscribe();
    if (hooks.onUser) hooks.onUser(u);

    if (!u) { report('signed-out'); return; }

    await firstSync();
    subscribe();
  }

  /* ---------- signing in ---------- */

  async function firstSync() {
    report('syncing');

    const meta = readMeta();
    let row;
    try {
      row = await fetchRow();
    } catch (e) {
      // Never push on a failed read — this device has no idea what the server holds.
      report('error', describe(e));
      scheduleRetry(firstSync);
      return;
    }

    const remoteHasData = !!(row && row.data && Array.isArray(row.data.periods) && row.data.periods.length);

    // Local copy belongs to a different teacher: it is not ours to upload.
    if (meta.ownerId && meta.ownerId !== user.id) {
      if (remoteHasData) {
        adopt(row, 'signed-in');
      } else {
        resetForNewOwner();
        await pushFresh();
      }
      return;
    }

    if (!remoteHasData) {
      // First device for this account: its work becomes the account's starting point.
      patchMeta({ ownerId: user.id, baseRev: row ? row.rev : 0, dirty: true });
      ready = true;
      await doPush();
      return;
    }

    if (!meta.dirty) { adopt(row, 'signed-in'); return; }

    if (meta.ownerId === user.id && meta.baseRev === row.rev) {
      // Our unsent edits are built on exactly what the server still has.
      ready = true;
      await doPush();
      return;
    }

    // Both sides moved. Keep a rescue copy before taking the server's.
    rescue(row.rev);
    adopt(row, 'conflict');
  }

  function adopt(row, reason) {
    patchMeta({ ownerId: user.id, baseRev: row ? row.rev : 0, dirty: false });
    ready = true;
    if (row && row.data) hooks.onRemoteState && hooks.onRemoteState(row.data, { reason: reason });
    report(reason === 'conflict' ? 'conflict' : 'synced');
  }

  function resetForNewOwner() {
    writeMeta({ ownerId: user.id, baseRev: 0, dirty: true });
    ready = true;
    hooks.onResetState && hooks.onResetState();
  }

  async function pushFresh() {
    patchMeta({ dirty: true });
    await doPush();
  }

  // Stash this device's version where it can still be recovered, rather than
  // letting a conflict quietly destroy a period's worth of scoring.
  function rescue(serverRev) {
    try {
      const payload = hooks.getState ? hooks.getState() : null;
      if (!payload) return;
      const key = 'shark_mindset_conflict_' + Date.now();
      localStorage.setItem(key, JSON.stringify({
        savedAt: new Date().toISOString(),
        serverRev: serverRev,
        data: payload
      }));
      if (hooks.onConflict) hooks.onConflict(key);
    } catch (e) {}
  }

  /* ---------- reading ---------- */

  async function fetchRow() {
    const res = await client.from(TABLE)
      .select('data, rev, client_id, updated_at')
      .eq('user_id', user.id)
      .maybeSingle();
    if (res.error) throw res.error;
    return res.data;  // null when the teacher has no row yet
  }

  function schedulePull() {
    if (!user || !client) return;
    if (pullTimer) return;
    pullTimer = setTimeout(function () { pullTimer = null; doPull(); }, 250);
  }

  async function doPull() {
    if (!user || !client || busy) return;
    busy = true;
    let row;
    try {
      row = await fetchRow();
    } catch (e) {
      busy = false;
      report('error', describe(e));
      scheduleRetry(doPull);
      return;
    }
    busy = false;
    clearRetry();

    const meta = readMeta();
    if (!row) { ready = true; return; }
    if (row.rev === meta.baseRev) { ready = true; if (!meta.dirty) report('synced'); return; }

    if (meta.dirty) { rescue(row.rev); adopt(row, 'conflict'); return; }
    adopt(row, 'remote-change');
  }

  /* ---------- writing ---------- */

  function push(immediate) {
    localSeq++;
    patchMeta({ dirty: true });

    if (!user || !client) { report(configured ? 'signed-out' : 'off'); return Promise.resolve(false); }
    if (!ready) { report('syncing'); return Promise.resolve(false); }

    if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
    if (immediate) return doPush();
    report('pending');
    pushTimer = setTimeout(function () { pushTimer = null; doPush(); }, PUSH_DEBOUNCE_MS);
    return Promise.resolve(true);
  }

  async function doPush() {
    if (!user || !client || !ready) return false;
    if (busy) { patchMeta({ dirty: true }); return false; }

    const payload = hooks.getState ? hooks.getState() : null;
    if (!payload) return false;

    const meta = readMeta();
    const seqAtStart = localSeq;
    const nextRev = meta.baseRev + 1;
    busy = true;

    try {
      let landed = null;

      if (meta.baseRev === 0) {
        // No row yet. Insert; a duplicate key means another device got there first.
        const res = await client.from(TABLE)
          .insert({ user_id: user.id, data: payload, rev: 1, client_id: clientId, updated_at: new Date().toISOString() })
          .select('rev')
          .maybeSingle();
        if (res.error) {
          if (isDuplicate(res.error)) { busy = false; return await resolveConflict(); }
          throw res.error;
        }
        landed = res.data;
      } else {
        // Compare-and-set: only overwrite the version we last saw.
        const res = await client.from(TABLE)
          .update({ data: payload, rev: nextRev, client_id: clientId, updated_at: new Date().toISOString() })
          .eq('user_id', user.id)
          .eq('rev', meta.baseRev)
          .select('rev');
        if (res.error) throw res.error;
        if (!res.data || !res.data.length) { busy = false; return await resolveConflict(); }
        landed = res.data[0];
      }

      busy = false;
      clearRetry();
      // Only call it clean if nothing was edited while the push was in flight.
      const stillClean = (localSeq === seqAtStart);
      patchMeta({ ownerId: user.id, baseRev: landed ? landed.rev : nextRev, dirty: !stillClean });
      if (stillClean) { report('synced'); } else { report('pending'); doPush(); }
      return true;
    } catch (e) {
      busy = false;
      report('error', describe(e));
      scheduleRetry(doPush);
      return false;
    }
  }

  async function resolveConflict() {
    let row;
    try { row = await fetchRow(); }
    catch (e) { report('error', describe(e)); scheduleRetry(doPush); return false; }
    if (!row) { patchMeta({ baseRev: 0 }); return await doPush(); }
    rescue(row.rev);
    adopt(row, 'conflict');
    return false;
  }

  function isDuplicate(e) {
    return e && (e.code === '23505' || /duplicate key/i.test(e.message || ''));
  }

  function scheduleRetry(fn) {
    if (retryTimer || !user) return;
    retryTimer = setTimeout(function () { retryTimer = null; fn(); }, RETRY_MS);
  }

  function clearRetry() {
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
  }

  /* ---------- live updates between her devices ---------- */

  function subscribe() {
    unsubscribe();
    if (!client || !user) return;

    // Row changes are a nudge to re-read, not the data itself: an uploaded logo
    // can make the payload too large to arrive intact.
    dataChannel = client
      .channel('tracker-' + user.id)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: TABLE, filter: 'user_id=eq.' + user.id },
        function (payload) {
          if (payload.new && payload.new.client_id === clientId) return;
          schedulePull();
        })
      .subscribe(function (status) {
        // Anything missed while the socket was down is caught by this pull.
        if (status === 'SUBSCRIBED') schedulePull();
      });

    // TV event animations fired on the iPad have to reach the screen on the TV.
    eventChannel = client
      .channel('events-' + user.id, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'tv' }, function (msg) {
        const body = msg.payload || {};
        if (body.from === clientId) return;
        if (body.kind === 'dismiss') hooks.onRemoteDismiss && hooks.onRemoteDismiss();
        else hooks.onRemoteEvent && hooks.onRemoteEvent(body.payload);
      })
      .subscribe();
  }

  function unsubscribe() {
    [dataChannel, eventChannel].forEach(function (ch) {
      if (ch && client) { try { client.removeChannel(ch); } catch (e) {} }
    });
    dataChannel = null;
    eventChannel = null;
  }

  function sendEvent(payload) {
    if (!eventChannel) return;
    try { eventChannel.send({ type: 'broadcast', event: 'tv', payload: { from: clientId, kind: 'event', payload: payload } }); } catch (e) {}
  }

  function sendDismiss() {
    if (!eventChannel) return;
    try { eventChannel.send({ type: 'broadcast', event: 'tv', payload: { from: clientId, kind: 'dismiss' } }); } catch (e) {}
  }

  /* ---------- accounts ---------- */

  async function signIn(email, password) {
    if (!available()) return { ok: false, message: 'Cloud sync is not set up yet.' };
    try {
      const res = await client.auth.signInWithPassword({ email: email, password: password });
      if (res.error) throw res.error;
      return { ok: true };
    } catch (e) {
      return { ok: false, message: describe(e) };
    }
  }

  async function signUp(email, password) {
    if (!available()) return { ok: false, message: 'Cloud sync is not set up yet.' };
    try {
      const redirect = window.location.origin + window.location.pathname;
      const res = await client.auth.signUp({
        email: email,
        password: password,
        options: { emailRedirectTo: redirect }
      });
      if (res.error) throw res.error;
      if (res.data && res.data.user && !res.data.session) return { ok: true, needsConfirmation: true };
      return { ok: true };
    } catch (e) {
      return { ok: false, message: describe(e) };
    }
  }

  // Get her work safely onto the server BEFORE the local copy goes away, and
  // say so plainly if that is not possible, rather than discarding it quietly.
  async function signOut() {
    if (!client) return { ok: true };

    const meta = readMeta();
    if (user && meta.dirty && ready) {
      const pushed = await doPush();
      if (!pushed) {
        return { ok: false, message: 'Your latest scores have not reached your account yet. ' +
          'Download a backup from Logos & Media first, or try again once you are back online.' };
      }
    }

    try { await client.auth.signOut(); } catch (e) {}
    unsubscribe();
    user = null;
    ready = false;
    writeMeta({ ownerId: null, baseRev: 0, dirty: false });
    hooks.onResetState && hooks.onResetState();
    if (hooks.onUser) hooks.onUser(null);
    report('signed-out');
    return { ok: true };
  }

  function describe(e) {
    if (!e) return 'Something went wrong.';
    const m = e.message || String(e);
    if (/Invalid login credentials/i.test(m)) return 'That email and password do not match an account.';
    if (/Email not confirmed/i.test(m)) return 'Check your email and click the confirmation link first.';
    if (/User already registered/i.test(m)) return 'That email already has an account — sign in instead.';
    if (/Password should be/i.test(m)) return 'Password must be at least 6 characters.';
    if (/relation .* does not exist|Could not find the table/i.test(m)) {
      return 'The database table is missing — run supabase-setup.sql in Supabase.';
    }
    if (/permission denied for table/i.test(m)) {
      return 'The database is not granting access — re-run supabase-setup.sql in Supabase.';
    }
    if (/column .* does not exist|rev/i.test(m) && /column/i.test(m)) {
      return 'The database is missing the rev column — re-run the SQL in SUPABASE_SETUP.md.';
    }
    if (/Failed to fetch|NetworkError|fetch failed/i.test(m)) {
      return 'Could not reach the server — check your internet, or the url in assets/supabase-config.js.';
    }
    return m;
  }

  return {
    init: init,
    push: push,
    flush: function () { return doPush(); },
    pull: schedulePull,
    sendEvent: sendEvent,
    sendDismiss: sendDismiss,
    signIn: signIn,
    signUp: signUp,
    signOut: signOut,
    isConfigured: function () { return configured; },
    isAvailable: available,
    isSignedIn: function () { return !!user; },
    currentUser: function () { return user; },
    rescuedKeys: function () {
      const out = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.indexOf('shark_mindset_conflict_') === 0) out.push(k);
        }
      } catch (e) {}
      return out.sort();
    }
  };
})();
