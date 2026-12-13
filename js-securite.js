// ===== Synchronisation sécurisée (sécurisation · morceau C) =====
// Même interface que fbBackend (voir js-sync.js) mais sur le chemin protégé fq2/{famille}/… :
//  - l'état de la famille (points, XP, tâches…) n'est écrit que par un parent (règles Spark-v3) ;
//  - le code parent (PIN) ne quitte JAMAIS le téléphone : il est retiré de l'état envoyé et conservé localement ;
//  - un enfant ne lit et ne crée que SES demandes ; seul un parent les valide ou les refuse.
// Activation par téléphone et réversible : l'ancienne synchronisation (code famille) n'est ni modifiée ni supprimée.
const fbBackend2 = {
  async init() {
    await fbBackend.init();                                   // SDK, Firestore, session (anonyme seulement s'il n'y en a aucune)
    this.db = fbBackend.db;
    const u = firebase.auth().currentUser;
    if (device.base === "parent" && (!u || u.isAnonymous)) throw { code: "fq/parent-login" };
  },
  fam(fid) { return this.db.collection("fq2").doc(fid); },
  async pushState(fid, json, v) {
    const s = JSON.parse(json); delete s.pin; delete s.pinSalt; delete s.pinLen;
    await this.fam(fid).collection("state").doc("main").set({ s: JSON.stringify(s), v });
  },
  onState(fid, cb) {
    return this.fam(fid).collection("state").doc("main").onSnapshot(
      snap => {
        if (!snap.exists) return cb(null);
        try {
          const s = JSON.parse(snap.data().s);
          ["pin", "pinSalt", "pinLen"].forEach(k => { if (data[k] !== undefined) s[k] = data[k]; });   // le code parent reste local
          cb(s);
        } catch { }
      },
      e => Sync.fail(e, true));
  },
  async addRequest(fid, req) { await this.fam(fid).collection("requests").doc(req.id).set({ ...req, uid: firebase.auth().currentUser.uid }); },
  async setRequest(fid, id, patch) { await this.fam(fid).collection("requests").doc(id).update(patch); },
  async deleteRequest(fid, id) { await this.fam(fid).collection("requests").doc(id).delete(); },
  onRequests(fid, cb) {
    const col = this.fam(fid).collection("requests");
    const q = device.base === "parent" ? col : col.where("uid", "==", firebase.auth().currentUser.uid);   // enfant : seulement les siennes
    return q.onSnapshot(qs => cb(qs.docs.map(d => d.data())), e => Sync.fail(e, true));
  }
};

const FQSecure = {
  backup() {
    try {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      a.download = "familiquest-sauvegarde-" + dkey(new Date()) + ".json"; a.click();
    } catch { }
  },
  // Passe CE téléphone sur la synchronisation sécurisée (retour possible avec disable()).
  async enable() {
    const loc = FQFam.mine(); if (!loc) throw { code: "fq/no-family" };
    if (loc.role === "parent") await FQFam.ensureParent();
    if (data.requests.some(r => r.status === "pending")) throw { code: "fq/pending" };   // une demande ne peut être créée que par l'enfant lui-même
    if (device.base === "parent") this.backup();
    const before = { family: device.family, secure: device.secure, me: device.me, legacy: device.legacyFamily };
    device.legacyFamily = device.family || ""; device.family = loc.fid; device.secure = true;
    if (loc.role === "child") device.me = loc.memberName;
    saveDevice(); Sync.reset();
    const ok = await Sync.start();
    if (!ok) { device.family = before.family; device.secure = before.secure; device.me = before.me; device.legacyFamily = before.legacy; saveDevice(); Sync.reset(); await Sync.start(); throw { code: Sync.lastError || "offline" }; }
    if (loc.role === "parent") Sync.flush();
    renderSecurity(); return true;
  },
  async disable() {
    device.secure = false; device.family = device.legacyFamily || ""; delete device.legacyFamily; saveDevice();
    Sync.reset(); await Sync.start(); Sync.flush(); renderSecurity();
  },
  // ----- téléphone neuf : parent, avec le compte famille -----
  async parentLoginFlow() {
    const loc = await new Promise(resolve => dialog(`<h3>Compte famille</h3><p class="fq-hint" style="margin:0">Connecte-toi avec l'adresse e-mail et le mot de passe du compte famille.</p>
      <input class="fq-field" type="email" name="email" autocomplete="email" inputmode="email" placeholder="Adresse e-mail" aria-label="Adresse e-mail">
      <input class="fq-field" type="password" name="pw" autocomplete="current-password" placeholder="Mot de passe" aria-label="Mot de passe">
      <div class="fq-err" role="alert"></div>
      <button class="btn btn-primary" data-ok type="button">Me connecter</button><button class="btn btn-secondary" data-cancel type="button">Annuler</button>`, (box, close) => {
      const err = box.querySelector(".fq-err"), ok = box.querySelector("[data-ok]"), f = n => box.querySelector(`[name="${n}"]`).value;
      const go = async () => {
        err.textContent = ""; const email = f("email").trim(), pw = f("pw");
        const m = FQAuth.checkEmail(email) || (pw ? "" : "Saisis ton mot de passe."); if (m) { err.textContent = m; return; }
        ok.disabled = true;
        try { await FQAuth.signIn(email, pw); const l = await FQFam.restore(); if (!l) throw { code: "fq/no-family" }; close(); resolve(l); }
        catch (e) { err.textContent = FQFam.message(e); ok.disabled = false; }
      };
      ok.onclick = go; box.onkeydown = e => { if (e.key === "Enter" && e.target.tagName === "INPUT") go(); };
      box.querySelector("[data-cancel]").onclick = () => { close(); resolve(null); };
    }));
    if (!loc) return false;
    return this.attach({ base: "parent", me: loc.memberName, family: loc.fid });
  },
  // ----- téléphone neuf : enfant, avec une invitation (code saisi) -----
  async childJoinFlow() {
    const v = await new Promise(res => joinDialog("", res));
    if (!v) return false;
    return this.attach({ base: "child", me: v.memberName, family: v.fid, keepIfEmpty: true });
  },
  async attach(o) {
    data = structuredClone(defaultData); data.requests = [];                      // téléphone neuf : on attend l'état de la famille
    device = { ...DEV_DEFAULT, set: true, base: o.base, me: o.me, family: o.family, secure: true }; saveDevice();
    Sync.reset(); Sync.noPush = true;
    const ok = await Sync.start(); const r = ok ? await Sync.waitFirst(10000) : "offline";
    Sync.noPush = false;
    if (r === "state") return true;
    if (o.keepIfEmpty) { toast("Rattaché ✅. En attente des données : un parent doit d'abord activer la synchronisation sécurisée."); return true; }
    toast(r === "missing" ? "La famille n'a pas encore de données sécurisées : active-la d'abord sur le premier téléphone parent." : "Pas de connexion : réessaie.");
    Sync.reset(); device = { ...DEV_DEFAULT }; saveDevice(); return false;
  }
};
