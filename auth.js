// auth.js — Autenticazione condivisa (Supabase Auth)
// Richiede che la pagina includa PRIMA:
//   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
const SUPABASE_URL = 'https://fqnzoxttbzzlgjxefelx.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZxbnpveHR0Ynp6bGdqeGVmZWx4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjczNzE4NTksImV4cCI6MjA4Mjk0Nzg1OX0.PLsZsBkac_Pjd8irfOXSwGlM5mg7B6X-5HRSQOfaFnk';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Nasconde SUBITO (da cache di sessione) i link vietati, per evitare il "lampo" al cambio pagina.
// Gira durante il parsing dell'<head>, prima che il menù venga disegnato.
(function () {
  try {
    const denied = JSON.parse(sessionStorage.getItem('menu_denied') || 'null');
    if (denied && denied.length) {
      const st = document.createElement('style');
      st.id = 'menu-denied-style';
      st.textContent = denied.map(p => `a[href$="${p}"]`).join(',') + '{display:none !important;}';
      (document.head || document.documentElement).appendChild(st);
    }
  } catch (e) {}
})();

// ===== LAYOUT MOBILE (sotto i 768px): menù laterale a scomparsa richiamato dal burger =====
// Tutte le regole sono dentro la media query: su desktop non cambia nulla.
(function () {
  try {
    const st = document.createElement('style');
    st.id = 'gl-mobile-style';
    st.textContent = [
      '#glBurger,#glBackdrop,.gl-mobile-nav,.gl-auto-sidebar{display:none}',
      '@media (max-width:767px){',
      '#glBurger{display:inline-flex}',
      '.sidebar{position:fixed !important;top:64px !important;left:0;bottom:0;height:auto !important;width:min(86vw,340px) !important;min-width:0 !important;transform:translateX(-105%);transition:transform .25s ease;z-index:39;overflow-y:auto !important;-webkit-overflow-scrolling:touch;box-shadow:4px 0 24px rgba(0,0,0,.3)}',
      'body.gl-menu-open .sidebar{transform:translateX(0)}',
      'body.gl-menu-open{overflow:hidden}',
      '#glBackdrop{position:fixed;top:64px;left:0;right:0;bottom:0;background:rgba(15,23,42,.5);z-index:38}',
      'body.gl-menu-open #glBackdrop{display:block}',
      '.gl-auto-sidebar{display:block;background:linear-gradient(#374151,#111827);color:#fff;padding:16px}',
      '.gl-mobile-nav{display:block;background:rgba(0,0,0,.22);border-radius:12px;padding:10px;margin:0 0 14px}',
      '.sidebar.flex>.gl-mobile-nav{margin:12px;flex-shrink:0}',
      '.gl-mobile-nav-title{font-size:11px;letter-spacing:.06em;text-transform:uppercase;opacity:.8;margin:0 0 8px 4px;color:#fff}',
      '.gl-mobile-nav-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}',
      '.gl-mobile-nav a{display:block;padding:10px 12px;border-radius:8px;font-size:14px;font-weight:500;color:#fff;background:rgba(255,255,255,.14);text-decoration:none}',
      '.gl-mobile-nav a.is-active{background:#fff;color:#1f2937;font-weight:700}',
      '.main-content{padding:12px !important}',
      '.main-content .flex.justify-between{flex-wrap:wrap;row-gap:8px}',
      '}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
  } catch (e) {}
})();

let currentProfile = null; // { id, nome, cognome, email, ruolo, attivo, auth_id }

// Barra di navigazione unica e uniforme per tutte le pagine (le voci non concesse le nasconde applyMenuPermissions)
const NAV_PAGES = [
  { href: 'dashboard.html', label: 'Dashboard' },
  { href: 'fatture.html', label: 'Fatture' },
  { href: 'acquisti.html', label: 'Acquisti' },
  { href: 'prodotti.html', label: 'Prodotti' },
  { href: 'vendite.html', label: 'Vendite' },
  { href: 'margini.html', label: 'Margini' },
  { href: 'ricavi.html', label: 'Ricavi' },
  { href: 'fornitori.html', label: 'Fornitori' },
  { href: 'classificazione.html', label: 'Costi' },
  { href: 'turni.html', label: 'Turni' },
  { href: 'utenti.html', label: 'Utenti' },
];

function buildNavbar() {
  const nav = document.querySelector('nav');
  if (!nav) return;
  const current = (location.pathname.split('/').pop() || 'dashboard.html');
  const links = NAV_PAGES.map(p => {
    const active = p.href === current;
    const cls = active
      ? 'px-2 2xl:px-3 py-2 rounded-md text-sm font-medium bg-blue-100 text-blue-700 whitespace-nowrap'
      : 'px-2 2xl:px-3 py-2 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-100 whitespace-nowrap';
    return `<a href="${p.href}" class="${cls}">${p.label}</a>`;
  }).join('');
  nav.className = 'fixed top-0 left-0 right-0 bg-white shadow-lg z-40';
  nav.innerHTML =
    '<div class="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8">' +
      '<div class="flex justify-between h-16">' +
        '<div class="flex items-center min-w-0">' +
          '<button id="glBurger" type="button" onclick="toggleMobileMenu()" aria-label="Apri o chiudi il menu" aria-expanded="false" class="mr-2 w-10 h-10 items-center justify-center rounded-lg text-gray-700 hover:bg-gray-100 flex-shrink-0">' +
            '<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path id="glBurgerPath" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"></path></svg>' +
          '</button>' +
          '<button onclick="window.location.href=\'dashboard.html\'" class="flex items-center space-x-3 flex-shrink-0">' +
            '<div class="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0"><img src="logo.png" alt="Logo" class="w-full h-full object-cover"></div>' +
            '<span class="text-lg font-bold hidden sm:inline">Grappoli &amp; Luppoli</span>' +
          '</button>' +
          '<div class="hidden md:flex md:ml-6 lg:ml-10 md:space-x-1 lg:space-x-2 overflow-x-auto">' + links + '</div>' +
        '</div>' +
        '<div class="flex items-center space-x-3 flex-shrink-0">' +
          '<span id="userName" class="hidden sm:inline text-sm text-gray-600 whitespace-nowrap"></span>' +
          '<button onclick="logout()" class="px-4 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200">Esci</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  const el = document.getElementById('userName');
  if (el && currentProfile) el.textContent = `Ciao, ${currentProfile.nome || 'Utente'}`;
  syncBurgerIcon();
  ensureMobileNav();
  startMobileNavObserver();
}

// ----- Menù mobile -----
function syncBurgerIcon() {
  const open = document.body && document.body.classList.contains('gl-menu-open');
  const path = document.getElementById('glBurgerPath');
  if (path) path.setAttribute('d', open ? 'M6 18L18 6M6 6l12 12' : 'M4 6h16M4 12h16M4 18h16');
  const btn = document.getElementById('glBurger');
  if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
}
function toggleMobileMenu() {
  document.body.classList.toggle('gl-menu-open');
  syncBurgerIcon();
}
function closeMobileMenu() {
  document.body.classList.remove('gl-menu-open');
  syncBurgerIcon();
}

// Inserisce i link alle pagine in cima al menù laterale (visibili solo su mobile).
// Se la pagina non ha un menù laterale ne crea uno minimo, usato solo su mobile.
function ensureMobileNav() {
  if (!document.body || !document.querySelector('nav')) return;
  if (!document.getElementById('glBackdrop')) {
    const bd = document.createElement('div');
    bd.id = 'glBackdrop';
    bd.addEventListener('click', closeMobileMenu);
    document.body.appendChild(bd);
  }
  const real = document.querySelector('.sidebar:not(.gl-auto-sidebar)');
  let auto = document.querySelector('.gl-auto-sidebar');
  let side = real;
  if (real) {
    if (auto) auto.remove();
  } else {
    if (!auto) {
      auto = document.createElement('aside');
      auto.className = 'sidebar gl-auto-sidebar';
      document.body.appendChild(auto);
    }
    side = auto;
  }
  if (side.querySelector(':scope > .gl-mobile-nav')) return;
  const current = (location.pathname.split('/').pop() || 'dashboard.html');
  const box = document.createElement('div');
  box.className = 'gl-mobile-nav';
  box.innerHTML = '<div class="gl-mobile-nav-title">Pagine</div><div class="gl-mobile-nav-grid">' +
    NAV_PAGES.map(p => `<a href="${p.href}"${p.href === current ? ' class="is-active"' : ''}>${p.label}</a>`).join('') +
    '</div>';
  side.prepend(box);
}

// Alcune pagine ridisegnano il menù laterale (es. fatture): i link vanno reinseriti dopo ogni ridisegno.
let mobileNavObserverStarted = false;
function startMobileNavObserver() {
  if (mobileNavObserverStarted || !document.body || !document.querySelector('nav')) return;
  mobileNavObserverStarted = true;
  let pending = false;
  new MutationObserver(() => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; ensureMobileNav(); });
  }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMobileMenu(); });
  try {
    window.matchMedia('(min-width:768px)').addEventListener('change', (e) => { if (e.matches) closeMobileMenu(); });
  } catch (e) {}
}

// Da chiamare a inizio pagina protetta: await requireAuth('fatture.html');
async function requireAuth(pageName, opts = {}) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) { window.location.href = 'index.html'; return null; }

  const { data: profile, error } = await supabaseClient
    .from('utenti').select('*').eq('auth_id', session.user.id).single();
  if (error || !profile) { await supabaseClient.auth.signOut(); window.location.href = 'index.html'; return null; }
  if (!profile.attivo) { alert('Utente disattivato.'); await supabaseClient.auth.signOut(); window.location.href = 'index.html'; return null; }
  currentProfile = profile;

  if (opts.adminOnly && profile.ruolo !== 'Admin') {
    alert('Accesso negato.'); window.location.href = 'dashboard.html'; return null;
  }

  // Permesso per-profilo (Admin sempre dentro; dashboard sempre accessibile; default NEGATO: serve grant esplicito)
  if (profile.ruolo !== 'Admin' && pageName !== 'dashboard.html') {
    const { data: perm } = await supabaseClient
      .from('permessi_profili').select('can_access')
      .eq('profilo', profile.ruolo).eq('pagina', pageName).maybeSingle();
    if (!perm || perm.can_access !== true) {
      alert('Non hai i permessi per accedere a questa pagina.');
      window.location.href = 'dashboard.html'; return null;
    }
  }

  buildNavbar();

  await applyMenuPermissions();
  checkRicaviSerali();
  registraAccesso(pageName, 'visualizzazione');
  return profile;
}

// Badge Admin: numero di ricavi serali (da PWA) in attesa di approvazione, sulla voce Ricavi
async function checkRicaviSerali() {
  try {
    if (!currentProfile || currentProfile.ruolo !== 'Admin') return;
    const { count } = await supabaseClient.from('ricavi_serali').select('*', { count: 'exact', head: true }).eq('stato', 'in_attesa');
    if (!count) return;
    document.querySelectorAll('a[href$="ricavi.html"]').forEach(a => {
      if (a.querySelector('.serali-badge')) return;
      const b = document.createElement('span');
      b.className = 'serali-badge';
      b.textContent = count;
      b.style.cssText = 'display:inline-block;min-width:18px;height:18px;line-height:18px;text-align:center;background:#dc2626;color:#fff;border-radius:9px;font-size:11px;font-weight:700;margin-left:6px;padding:0 5px;';
      a.appendChild(b);
    });
  } catch (e) {}
}

// Calcola le pagine vietate al profilo, le memorizza in cache di sessione e le nasconde via CSS.
// Default STRUTTURALE: una pagina gestita è nascosta se il profilo non ha un grant esplicito (can_access=true).
// L'universo delle pagine gestite = tutte quelle presenti nella matrice permessi_profili → ogni pagina nuova è nascosta finché non viene concessa.
async function applyMenuPermissions() {
  if (!currentProfile) return;
  const isAdminUser = currentProfile.ruolo === 'Admin';
  const denied = [];
  if (!isAdminUser) {
    const { data: tutte } = await supabaseClient.from('permessi_profili').select('pagina');
    const universo = new Set((tutte || []).map(r => r.pagina));
    // Anche le pagine del menù non ancora presenti in matrice (es. una pagina appena aggiunta) sono negate
    // finché non c'è un grant: stessa regola usata da requireAuth. La dashboard è sempre accessibile.
    NAV_PAGES.forEach(p => { if (p.href !== 'dashboard.html') universo.add(p.href); });
    const { data: mie } = await supabaseClient.from('permessi_profili')
      .select('pagina, can_access').eq('profilo', currentProfile.ruolo);
    const granted = new Set((mie || []).filter(r => r.can_access === true).map(r => r.pagina));
    universo.forEach(pg => { if (!granted.has(pg)) denied.push(pg); });
    ['utenti.html', 'crea-utente.html'].forEach(p => { if (!denied.includes(p)) denied.push(p); }); // solo-Admin
  }
  try { sessionStorage.setItem('menu_denied', JSON.stringify(denied)); } catch (e) {}
  let st = document.getElementById('menu-denied-style');
  if (!st) { st = document.createElement('style'); st.id = 'menu-denied-style'; (document.head || document.documentElement).appendChild(st); }
  st.textContent = denied.length ? (denied.map(p => `a[href$="${p}"]`).join(',') + '{display:none !important;}') : '';
}

function getCurrentUser() { return currentProfile; }
function isAdmin() { return !!currentProfile && currentProfile.ruolo === 'Admin'; }

async function logout() {
  try { sessionStorage.removeItem('menu_denied'); } catch (e) {}
  await supabaseClient.auth.signOut();
  window.location.href = 'index.html';
}

async function registraAccesso(pagina, azione = 'visualizzazione') {
  try {
    if (!currentProfile) return;
    await supabaseClient.from('log_accessi').insert([{
      user_id: currentProfile.id,
      user_email: currentProfile.email,
      user_nome: `${currentProfile.nome || ''} ${currentProfile.cognome || ''}`.trim(),
      user_ruolo: currentProfile.ruolo,
      pagina, azione, timestamp: new Date().toISOString()
    }]);
    await supabaseClient.rpc('tocca_ultimo_accesso');
  } catch (e) { console.error('Errore tracciamento:', e); }
}

// Helper per azioni personalizzate dalle pagine
async function traccia(azione, pagina) { await registraAccesso(pagina || document.title, azione); }

// Costruisce subito la barra uniforme non appena il DOM è pronto (indipendente dal login)
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', buildNavbar);
} else {
  buildNavbar();
}
