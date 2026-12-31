// ===== Rôles : parent / enfant (verrouillage par code) =====
const DEV_KEY = "fqDevice";
const DEV_DEFAULT = { set: false, base: "child", locked: false, until: 0, me: null, family: "", secure: false, local: false, chosen: false };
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
const uid = () => Date.now().toString(36) + Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(36).padStart(2, "0")).join("");
const plural = n => (n > 1 ? "s" : "");
const persistLocal = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
const meValid = () => !!device.me && data.members.some(m => m.name === device.me);
const pendingReq = (kind, ref, person) => data.requests.find(r => r.status === "pending" && r.kind === kind && r.ref === ref && (!person || r.person === person));
const pubReq = r => ({ id: r.id, kind: r.kind, person: r.person, label: r.label, points: r.points, ref: r.ref, status: r.status, note: r.note || "", iso: r.iso, date: r.date || "", doneIso: r.doneIso || "" });

// Parent : uniquement un téléphone configuré comme téléphone de parent
function isParent() {
  return !!device.set && device.base === "parent";
}
function requireParent() {
  if (isParent()) return true;
  toast("Réservé aux parents");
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

// ----- page de connexion : tant que ni le compte famille ni le compte local n'a été choisi -----
const markChosen = () => { device.chosen = true; saveDevice(); };
async function welcome() {
  if (device.chosen || (device.set && device.secure && device.base !== "parent")) return;   // déjà choisi, ou enfant rattaché
  const on = Sync.available(), opts = [];
  if (on) opts.push(["account", device.secure ? "👨‍👩‍👧 Continuer avec le compte famille" : "👨‍👩‍👧 Compte famille (parent)"]);
  opts.push(["local", "📱 Compte local (ce téléphone seulement)"]);
  if (on && !device.set) opts.push(["child", "🧒 Enfant (avec un code d'invitation)"]);
  const c = await choose("Bienvenue sur FamiliQuest : comment te connecter ?", opts);
  if (c === "account" && device.secure) return markChosen();
  if (c === "local") {
    if (device.secure) {
      if (!confirm("Passer en compte local ? Ce téléphone ne sera plus synchronisé.")) return welcome();
      Sync.reset(); device = { ...device, secure: false, family: "" }; Sync.setState("local");
    }
    await setupLocal();
    return markChosen();
  }
  const backup = data, before = { ...device };
  if (data.members.length) FQSecure.backup();   // copie de sécurité avant de charger les données en ligne
  const ok = c === "account" ? await FQSecure.parentLoginFlow() : await FQSecure.childJoinFlow();
  if (ok) return markChosen();
  Sync.reset(); data = backup; persistLocal(); device = before; saveDevice();
  return welcome();
}
async function setupLocal() {
  device = device.set ? { ...device, local: true } : { ...DEV_DEFAULT, set: true, base: "parent", local: true };
  saveDevice();
  if (device.base === "parent" && !data.pin) await new Promise(r => createPin(r, true));
}
async function startFlow() {
  if (device.set) await Sync.start(); else await welcome();
  if (isParent() && !pinIsStrong()) {
    if (data.pin) toast("Pour plus de sécurité, choisis un nouveau code (6 chiffres minimum).");
    await new Promise(r => createPin(r, true));
  }
  if (isParent() && (!data.members || !data.members.length)) showSetupWizard();
  checkMonth(); runRecurring(); applyRole(); maybeShowCongrats();
  if (device.set && !isParent() && data.members.length && !meValid()) chooseMe(() => applyRole());
}

function applyRole() {
  const p = isParent();
  document.body.classList.toggle("parent", p);
  document.body.classList.toggle("kid", !p);
  if (!p) document.getElementById("settingsOverlay").classList.remove("active");
  buildTabbar(); setTab(currentTab, true);
  runMissions();
  renderAll();
  notifyRequests();
  notifyProgress();
  notifyTasks();
}

