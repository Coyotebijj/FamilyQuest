// ===== Synchronisation =====
// ----- Firebase : SDK « compat » chargé comme un script classique (réessayable si le réseau coupe) -----
const FB_SDK = "https://www.gstatic.com/firebasejs/10.14.1/";
function loadScript(url) {
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = url; s.async = false;
    s.onload = res;
    s.onerror = () => { s.remove(); rej(new Error("Chargement impossible : " + url)); };
    document.head.appendChild(s);
  });
}
async function loadFirebase() {
  if (window.firebase && firebase.firestore && firebase.auth) return;
  for (const f of ["firebase-app-compat.js", "firebase-auth-compat.js", "firebase-firestore-compat.js"]) await loadScript(FB_SDK + f);
}
const fbBackend = {
  async init() {
    if (this.db) return;
    await loadFirebase();
    if (!firebase.apps.length) firebase.initializeApp(FQ_FIREBASE);
    this.db = firebase.firestore();
    try { this.db.settings({ experimentalAutoDetectLongPolling: true, merge: true }); } catch { }
    // ne pas écraser une session e-mail (compte parent) : connexion anonyme seulement s'il n'y a aucune session
    const a = firebase.auth();
    await new Promise(r => { const t = setTimeout(r, 4000); const off = a.onAuthStateChanged(() => { clearTimeout(t); off(); r(); }); });
    if (!a.currentUser) await a.signInAnonymously();
  },
  fam(code) { return this.db.collection("families").doc(code); },
  async pushState(code, json, v) { await this.fam(code).set({ s: json, v }); },
  onState(code, cb) {
    return this.fam(code).onSnapshot(
      snap => { if (!snap.exists) return cb(null); try { cb(JSON.parse(snap.data().s)); } catch { } },
      e => Sync.fail(e, true));
  },
  async addRequest(code, req) { await this.fam(code).collection("requests").doc(req.id).set(req); },
  async setRequest(code, id, patch) { await this.fam(code).collection("requests").doc(id).set(patch, { merge: true }); },
  async deleteRequest(code, id) { await this.fam(code).collection("requests").doc(id).delete(); },
  onRequests(code, cb) {
    return this.fam(code).collection("requests").onSnapshot(qs => cb(qs.docs.map(d => d.data())), e => Sync.fail(e, true));
  }
};

const SYNC_TXT = {
  local: "Non configurée : l'app fonctionne sur ce téléphone seulement.",
  connecting: "Connexion…",
  online: "Connecté : les téléphones se synchronisent.",
  offline: "Hors ligne : les modifications partiront au retour du réseau."
};
const SYNC_ICON = { local: "", connecting: "🟡", online: "🟢", offline: "🟠" };
function updateSyncBadge() {
  const el = document.getElementById("syncBadge");
  if (el) { el.textContent = SYNC_ICON[Sync.state]; el.title = SYNC_TXT[Sync.state]; }
  const t = document.getElementById("syncStatusText");
  if (!t) return;
  if (!Sync.available()) { t.textContent = SYNC_TXT.local; return; }
  let txt = SYNC_TXT[Sync.state];
  if (Sync.state === "offline" && Sync.lastError) txt += " Détail : " + Sync.lastError + (/permission/i.test(Sync.lastError) ? (device.secure ? " (règles Spark-v3 publiées ? compte parent connecté ?)." : " (vérifie les règles Firestore et l'authentification anonyme).") : ".");
  if (Sync.lastError === "fq/parent-login") txt += " Connecte-toi avec le compte famille (Paramètres › Compte parent).";
  if (Sync.lastOk) txt += " Dernière synchro : " + new Date(Sync.lastOk).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) + ".";
  t.textContent = txt;
}
async function syncNow() {
  if (!Sync.available()) { toast("La synchro n'est pas configurée (voir le guide Firebase)."); return; }
  toast("Synchronisation…");
  Sync.reset();
  await Sync.start();
  Sync.flush();
}
function renderSecurity() {
  const c = document.getElementById("familyCodeText");
  if (c) c.textContent = device.secure ? "Synchronisation sécurisée (code non utilisé)" : (device.family || (Sync.available() ? "Pas encore créé" : "—"));
  if (typeof renderAccount === "function") renderAccount();
  if (typeof renderFam2 === "function") renderFam2();
}

const Sync = {
  b: null, active: false, code: "", state: "local", pushedV: 0, pushTimer: null,
  gotState: false, remoteMissing: false, unsubs: [], applying: false, noPush: false,
  available() { return !!(window.__FQ_BACKEND__ || (FQ_FIREBASE.apiKey && FQ_FIREBASE.projectId)); },
  lastOk: 0, lastError: "",
  setState(s) { this.state = s; if (s === "online") { this.lastOk = Date.now(); this.lastError = ""; } updateSyncBadge(); },
  // dead = l'écoute temps réel s'est arrêtée (ex. règles refusées) : on la relance toute seule toutes les 15 s
  fail(e, dead) {
    console.error("Synchro :", e); this.lastError = (e && (e.code || e.message)) || String(e); this.setState("offline");
    if (dead) {
      this.active = false;
      if (!this.retryTimer) this.retryTimer = setTimeout(() => { this.retryTimer = null; this.start().then(ok => ok && this.flush()); }, 15000);
    }
  },
  reset() {
    this.unsubs.forEach(u => { try { u(); } catch { } });
    this.unsubs = []; this.active = false; this.gotState = false; this.remoteMissing = false; this.pushedV = 0;
  },
  async start() {
    if (!this.available() || !device.family) { this.setState("local"); return false; }
    if (this.active && this.code === device.family) return true;
    this.reset();
    this.setState("connecting");
    try {
      this.b = window.__FQ_BACKEND__ || (device.secure ? fbBackend2 : fbBackend);
      await this.b.init();
      this.code = device.family; this.active = true;
      this.unsubs.push(this.b.onState(this.code, s => this.onRemoteState(s)));
      this.unsubs.push(this.b.onRequests(this.code, l => this.onRemoteRequests(l)));
      this.setState("online");
      this.flush();
      return true;
    } catch (e) { this.active = false; this.fail(e); return false; }
  },
  waitFirst(ms) {
    return new Promise(res => {
      const t0 = Date.now();
      const iv = setInterval(() => {
        if (this.gotState) { clearInterval(iv); res("state"); }
        else if (this.remoteMissing) { clearInterval(iv); res("missing"); }
        else if (Date.now() - t0 > ms) { clearInterval(iv); res("timeout"); }
      }, 100);
    });
  },
  onRemoteState(s) {
    this.setState("online");
    if (!s) { this.remoteMissing = true; if (isParent()) this.schedulePush(true); return; }
    this.gotState = true; this.remoteMissing = false;
    const rv = s._v || 0, lv = data._v || 0;
    if (rv > lv) applyRemote(s);
    else if (lv > rv && isParent()) this.schedulePush(true);
  },
  onRemoteRequests(list) {
    this.setState("online");
    const local = new Map(data.requests.map(r => [r.id, r])), ids = new Set(list.map(r => r.id));
    const merged = list.map(r => (local.get(r.id) && local.get(r.id).dirty) ? local.get(r.id) : { ...r, synced: true, dirty: false });
    data.requests.forEach(r => { if (!ids.has(r.id) && r.synced === false) merged.push(r); });
    merged.sort((a, b) => (a.iso < b.iso ? -1 : 1));
    data.requests = merged;
    persistLocal();
    renderRequests(); renderTasks(); renderRewards();
    notifyRequests();
  },
  schedulePush(force) { clearTimeout(this.pushTimer); this.pushTimer = setTimeout(() => this.push(), force ? 50 : 700); },
  async push() {
    if (!this.active || this.noPush || !isParent()) return;
    if (!data._v) { data._v = Date.now(); persistLocal(); }
    if (data._v <= this.pushedV) return;
    const { requests, ...rest } = data;
    try { await this.b.pushState(this.code, JSON.stringify(rest), rest._v); this.pushedV = rest._v; this.setState("online"); }
    catch (e) { this.fail(e); }
  },
  sendRequest(r) {
    if (!this.active) return;
    this.b.addRequest(this.code, pubReq(r)).then(() => { r.synced = true; persistLocal(); }).catch(e => this.fail(e));
  },
  updateRequest(r) {
    if (!this.available()) return;
    r.dirty = true;
    if (!this.active) return;
    this.b.setRequest(this.code, r.id, { status: r.status, note: r.note || "", doneIso: r.doneIso || "" })
      .then(() => { r.dirty = false; persistLocal(); }).catch(e => this.fail(e));
  },
  flush() {
    if (!this.active) return;
    data.requests.forEach(r => { if (r.synced === false) this.sendRequest(r); if (r.dirty) this.updateRequest(r); });
    if (isParent()) { this.schedulePush(true); this.pruneRequests(); }
  },
  // Le parent supprime de Firebase les demandes traitées depuis plus de 30 jours (garde la base légère et gratuite)
  pruneRequests() {
    if (!this.active || !isParent() || !this.b.deleteRequest) return;
    const day = dkey(new Date());
    if (localStorage.getItem("fqPrune") === day) return;
    localStorage.setItem("fqPrune", day);
    const cut = Date.now() - 30 * 864e5;
    data.requests.filter(r => r.status !== "pending" && r.doneIso && new Date(r.doneIso).getTime() < cut)
      .forEach(r => this.b.deleteRequest(this.code, r.id).catch(e => this.fail(e)));
  }
};
function applyRemote(s) {
  const reqs = data.requests;
  Sync.applying = true;
  data = Object.assign(structuredClone(defaultData), s);
  data.stats = Object.assign({ tasksDone: {}, penalties: {}, rewardsBought: {} }, data.stats);
  data.requests = reqs;
  migrateV5();
  persistLocal();
  Sync.applying = false;
  applyRole();
  if (device.set && !isParent() && data.members.length && !meValid() && !document.querySelector(".sheet")) chooseMe(() => applyRole());
}
window.addEventListener("online", () => { Sync.start().then(() => Sync.flush()); });
window.addEventListener("offline", () => { if (Sync.active) Sync.setState("offline"); });

