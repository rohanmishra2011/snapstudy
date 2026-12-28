window.Account = (() => {
  const KEY = 'snapstudy-account', GSI = 'https://accounts.google.com/gsi/client';
  const { googleClientId = '', signInSites = [] } = window.SNAPSTUDY || {};
  const on = !!googleClientId && signInSites.includes(location.origin);
  let user = null;
  try { const u = JSON.parse(localStorage.getItem(KEY)); if (on && u?.id && u.name) user = { id: String(u.id), name: String(u.name) }; } catch { }

  function read(token) {
    const part = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const got = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
    if (got.aud !== googleClientId || !got.sub) throw new Error('This sign-in was not meant for SnapStudy.');
    return { id: String(got.sub), name: String(got.name || got.given_name || 'Signed in') };
  }
  function start(u) {
    localStorage.setItem(KEY, JSON.stringify(u));
    location.reload();
  }
  function signOut() {
    try { localStorage.removeItem(KEY); } catch { }
    window.google?.accounts?.id?.disableAutoSelect();
    location.reload();
  }

  let loading;
  const load = () => (loading ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GSI; s.async = true; s.onload = resolve;
    s.onerror = () => { loading = null; s.remove(); reject(new Error('Google did not load')); };
    document.head.append(s);
  }));

  function show() {
    const box = document.getElementById('account'), dialog = document.getElementById('signin');
    if (!box || !on) return;
    const say = box.querySelector('strong'), b = document.createElement('button');
    b.type = 'button'; b.className = 'text-btn'; b.id = 'account-btn';
    b.textContent = user ? 'Sign out' : 'Sign in with Google';
    say.textContent = user ? user.name : 'No account needed';
    box.append(b);
    if (user) { b.addEventListener('click', signOut); return; }
    const place = document.getElementById('google-button'), message = document.getElementById('signin-message');
    b.addEventListener('click', async () => {
      dialog.showModal(); message.textContent = 'Loading Google’s button…';
      try {
        await load();
        google.accounts.id.initialize({ client_id: googleClientId, auto_select: false, callback: (r) => {
          try { start(read(r.credential)); } catch { message.textContent = 'That didn’t work. You can carry on without signing in.'; }
        } });
        place.replaceChildren();
        google.accounts.id.renderButton(place, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill' });
        message.textContent = '';
      } catch { message.textContent = 'Google’s button couldn’t load. You can carry on without signing in.'; }
    });
    document.getElementById('signin-close').addEventListener('click', () => dialog.close());
    if (new URLSearchParams(location.search).has('signin')) { history.replaceState(null, '', location.pathname + location.hash); b.click(); }
  }
  show();
  return { get id() { return user?.id || ''; }, get name() { return user?.name || ''; }, read, on };
})();
