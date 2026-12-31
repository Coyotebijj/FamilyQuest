// ===== Rôles : parent / enfant (verrouillage par code) =====
const DEV_KEY = "fqDevice";
const DEV_DEFAULT = { set: false, base: "child", locked: false, until: 0, me: null, family: "", secure: false };
function loadDevice() {
  try {
    const d = Object.assign({}, DEV_DEFAULT, JSON.parse(localStorage.getItem(DEV_KEY) || "{}"));
    if (!d.secure) d.family = "";            // reste de l'ancienne synchronisation (code famille) : téléphone traité comme local
    if (d.base === "parent") d.locked = false;   // un téléphone de parent reste toujours en mode parent (plus de cadenas)
    return d;
  }
  catch { return { ...DEV_DEFAULT }; }
}
let device = loadDevice();
const saveDevice = () => localStorage.setItem(DEV_KEY, JSON.stringify(device));
const UNLOCK_MS = 10 * 60 * 1000;
const uid = () => Date.now().toString(36) + Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(36).padStart(2, "0")).join("");
const plural = n => (n > 1 ? "s" : "");
const persistLocal = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
const meValid = () => !!device.me && data.members.some(m => m.name === device.me);
const pendingReq = (kind, ref, person) => data.requests.find(r => r.status === "pending" && r.kind === kind && r.ref === ref && (!person || r.person === person));
const pubReq = r => ({ id: r.id, kind: r.kind, person: r.person, label: r.label, points: r.points, ref: r.ref, status: r.status, note: r.note || "", iso: r.iso, date: r.date || "", doneIso: r.doneIso || "" });

// Parent : téléphone de parent déverrouillé, ou déverrouillé temporairement (10 min) avec le code
function isParent() {
  if (!device.set) return false;
  return device.base === "parent" ? !device.locked : Date.now() < (device.until || 0);
}
function requireParent() {
  if (isParent()) {
    if (device.base !== "parent") { device.until = Date.now() + UNLOCK_MS; saveDevice(); }
    return true;
  }
  toast("Réservé aux parents 🔒");
  return false;
}

const toHex = buf => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, "0")).join("");
// Le code n'est jamais stocké en clair : empreinte PBKDF2 (150 000 tours) + sel propre à la famille.
async function hashPin(pin, salt) {
  const s = "fq|" + pin;
  if (window.crypto && crypto.subtle) {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(s), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode("fq-salt|" + (salt || "")), iterations: 150000 }, key, 256);
    return "p2:" + toHex(bits);
  }
  let h = 5381; for (const c of s + "|" + (salt || "")) h = ((h << 5) + h + c.charCodeAt(0)) | 0;
  return "x2:" + h;
}
async function legacyHash(pin) {   // anciens codes (avant la v2), pour pouvoir les vérifier une dernière fois
  const s = "fq|" + pin;
  if (window.crypto && crypto.subtle) return toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  let h = 5381; for (const c of s) h = ((h << 5) + h + c.charCodeAt(0)) | 0;
  return "x" + h;
}
async function pinMatches(pin) {
  if (/^(p2|x2):/.test(data.pin)) return (await hashPin(pin, data.pinSalt)) === data.pin;
  return (await legacyHash(pin)) === data.pin;
}
const pinIsStrong = () => /^(p2|x2):/.test(data.pin || "") && data.pinLen >= 6;

// ----- petites fenêtres centrées -----
function dialog(html, bind) {
  const o = document.createElement("div");
  o.className = "sheet";
  o.style.cssText = "align-items:center;justify-content:center;padding:1rem";
  o.innerHTML = `<div class="sheet-box" style="max-width:420px;border-radius:18px">${html}</div>`;
  document.body.appendChild(o);
  bind(o.firstElementChild, () => o.remove());
}
function choose(title, opts) {
  return new Promise(res => dialog(`<h3>${esc(title)}</h3>` + opts.map(([k, l], i) =>
    `<button class="btn ${i ? "btn-secondary" : "btn-primary"}" data-k="${k}">${l}</button>`).join(""), (box, close) => {
    box.onclick = e => { const b = e.target.closest("button[data-k]"); if (b) { close(); res(b.dataset.k); } };
  }));
}
function askPin(title, cb, opts = {}) {
  dialog(`<h3>${esc(title)}</h3><input class="fq-field" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="••••" aria-label="Code"><div class="fq-err"></div><button class="btn btn-primary" data-ok>Valider</button>${opts.noCancel ? "" : '<button class="btn btn-secondary" data-cancel>Annuler</button>'}`, (box, close) => {
    const inp = box.querySelector("input"), err = box.querySelector(".fq-err");
    setTimeout(() => inp.focus(), 50);
    const go = () => cb(inp.value, close, m => { err.textContent = m; });
    box.querySelector("[data-ok]").onclick = go;
    inp.onkeydown = e => { if (e.key === "Enter") go(); };
    const c = box.querySelector("[data-cancel]");
    if (c) c.onclick = () => { close(); opts.onCancel && opts.onCancel(); };
  });
}
const PIN_KEY = "fqPinGuard";
const pinGuard = () => { try { return Object.assign({ f: 0, u: 0, n: 0 }, JSON.parse(localStorage.getItem(PIN_KEY) || "{}")); } catch { return { f: 0, u: 0, n: 0 }; } };
const savePinGuard = g => localStorage.setItem(PIN_KEY, JSON.stringify(g));
function askPinVerify(title) {
  return new Promise(resolve => {
    if (!data.pin) { toast("Aucun code parent défini pour l'instant."); resolve(false); return; }
    askPin(title, async (v, close, err) => {
      const g = pinGuard(), wait = () => { const s = Math.ceil((g.u - Date.now()) / 1000); return s > 90 ? Math.ceil(s / 60) + " min" : s + " s"; };
      if (Date.now() < g.u) { err("Trop d'essais, réessaie dans " + wait()); return; }
      if (await pinMatches(v)) { savePinGuard({ f: 0, u: 0, n: 0 }); close(); resolve(true); }
      else {
        g.f++;
        if (g.f >= 5) { g.u = Date.now() + [60, 300, 900][Math.min(g.n, 2)] * 1000; g.n++; g.f = 0; }
        savePinGuard(g);
        err(Date.now() < g.u ? "Trop d'essais, réessaie dans " + wait() : "Code incorrect · " + (5 - g.f) + " essai" + (5 - g.f > 1 ? "s" : "") + " restant" + (5 - g.f > 1 ? "s" : ""));
      }
    }, { onCancel: () => resolve(false) });
  });
}
function createPin(done, noCancel) {
  askPin("Crée ton code parent (6 à 8 chiffres)", (v, close, err) => {
    if (!/^\d{6,8}$/.test(v)) { err("6 à 8 chiffres, rien d'autre."); return; }
    close();
    askPin("Confirme le code", async (v2, close2, err2) => {
      if (v2 !== v) { err2("Les deux codes sont différents."); return; }
      data.pinSalt = toHex(crypto.getRandomValues(new Uint8Array(16)));
      data.pin = await hashPin(v, data.pinSalt);
      data.pinLen = v.length;
      close2();
      saveData(data);
      toast("Code parent enregistré 🔑");
      done && done();
    }, { noCancel });
  }, { noCancel });
}
async function unlockParent() {
  // synchro sécurisée : le serveur ne reconnaît un parent que par son compte, pas par le code : pas de mode parent sur un téléphone enfant
  if (device.secure && device.base !== "parent") { toast("Sur un téléphone d'enfant, la validation se fait depuis le téléphone d'un parent (compte famille)."); return; }
  if (await askPinVerify("Code parent")) {
    if (device.base === "parent") device.locked = false; else device.until = Date.now() + UNLOCK_MS;
    saveDevice(); applyRole(); Sync.flush();
  }
}
function lockDevice() {
  if (device.base === "parent") return;            // téléphone de parent : pas de verrouillage ni de bascule vers un profil enfant
  device.until = 0;
  saveDevice();
  applyRole();
  if (!meValid()) chooseMe(() => applyRole());
}
function changePin() { if (requireParent()) createPin(null, false); }

function chooseMe(cb) {
  const kids = data.members.filter(m => m.role === "child"), list = kids.length ? kids : data.members;
  if (!list.length) { toast("Aucun membre pour l'instant."); return; }
  dialog(`<h3>Qui es-tu ?</h3>` + list.map((m, i) => `<button class="btn btn-secondary" data-i="${i}">${esc(m.name)}</button>`).join(""), (box, close) => {
    box.onclick = e => {
      const b = e.target.closest("button[data-i]"); if (!b) return;
      device.me = list[+b.dataset.i].name; saveDevice(); close(); cb && cb();
    };
  });
}
const needMe = cb => (meValid() ? cb() : chooseMe(cb));

// ----- première utilisation d'un téléphone -----
async function roleChooser() {
  const r = await choose("Qui utilise ce téléphone ?", [["parent", "👨‍👩‍👧 Un parent"], ["child", Sync.available() ? "🧒 Un enfant (avec un code d'invitation)" : "🧒 Un enfant"]]);
  if (r === "parent") await setupParent(); else await setupChild();
}
async function setupParent() {
  const backup = data;
  if (Sync.available()) {
    const c = await choose("Ce téléphone est celui d'un parent", [["secure", "🔐 Me connecter avec le compte famille"], ["local", "🌱 Démarrer sans synchronisation (je me connecterai ensuite)"]]);
    if (c === "secure") {
      if (!(await FQSecure.parentLoginFlow())) { data = backup; persistLocal(); return roleChooser(); }
      return;                                   // le code parent se crée dans startFlow
    }
  }
  device = { ...DEV_DEFAULT, set: true, base: "parent" }; saveDevice();
  if (!data.pin) await new Promise(r => createPin(r, true));
}
async function setupChild() {
  if (Sync.available()) {                       // enfant : toujours rattaché par une invitation (code saisi)
    if (await FQSecure.childJoinFlow()) return;
    return roleChooser();
  }
  device = { ...DEV_DEFAULT, set: true, base: "child" }; saveDevice();
  if (!data.members.length) { toast("Pas encore de membres : un parent doit d'abord configurer l'app."); return; }
  await new Promise(r => chooseMe(r));
}
async function startFlow() {
  if (!device.set) await roleChooser(); else await Sync.start();
  if (isParent() && !pinIsStrong()) {
    if (data.pin) toast("Pour plus de sécurité, choisis un nouveau code (6 chiffres minimum).");
    await new Promise(r => createPin(r, true));
  }
  if (isParent() && (!data.members || !data.members.length)) showSetupWizard();
  checkMonth(); runRecurring(); applyRole(); maybeShowCongrats();
  if (device.set && !isParent() && data.members.length && !meValid()) chooseMe(() => applyRole());
}

function updateLockTimer() {
  const el = document.getElementById("lockTimer"); if (!el) return;
  const temp = isParent() && device.base !== "parent";
  el.textContent = temp ? Math.max(1, Math.ceil((device.until - Date.now()) / 60000)) + " min" : "";
  const lb = document.getElementById("lockBtn");
  if (lb) lb.title = temp ? "Mode parent temporaire : se referme tout seul" : "";
}
setInterval(updateLockTimer, 15000);

let roleTimer;
function applyRole() {
  const p = isParent();
  document.body.classList.toggle("parent", p);
  document.body.classList.toggle("kid", !p);
  const ic = document.getElementById("lockIcon"), lb = document.getElementById("lockLbl");
  if (ic) { ic.textContent = p ? "🔒" : "🔓"; lb.textContent = p ? "Verrouiller" : "Mode parent"; }
  const lk = document.getElementById("lockBtn"); if (lk) lk.style.display = device.set && device.base === "parent" ? "none" : "";   // pas de cadenas sur un téléphone de parent
  clearTimeout(roleTimer);
  if (p && device.base !== "parent") roleTimer = setTimeout(applyRole, Math.max(1000, device.until - Date.now() + 300));
  if (!p) document.getElementById("settingsOverlay").classList.remove("active");
  buildTabbar(); setTab(currentTab, true);
  updateLockTimer();
  runMissions();
  renderAll();
  notifyRequests();
  notifyProgress();
  notifyTasks();
}

