// ===== Famille sécurisée (sécurisation · morceau B) =====
// Création de la famille (compte parent vérifié), invitations ENFANT à usage unique (code + QR code, 24 h) et
// rattachement des appareils. Décision validée : un seul compte e-mail par famille ; un second parent se connecte avec
// le même compte (aucune invitation ne peut donner le rôle parent). Dépend des règles Firestore « Spark-v3 » (securite/firestore.rules.spark-v3).
// Ce morceau n'est PAS encore relié à la synchronisation des données (morceau C).
const FQ_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";          // Crockford : sans I, L, O, U (32 symboles = 5 bits chacun)
const FQFam = {
  KEY: "fqFamily2",
  mine() { try { return JSON.parse(localStorage.getItem(this.KEY) || "null"); } catch { return null; } },
  save(v) { try { v ? localStorage.setItem(this.KEY, JSON.stringify(v)) : localStorage.removeItem(this.KEY); } catch { } },
  async db() { await fbBackend.init(); return fbBackend.db; },
  uid() { const u = firebase.auth().currentUser; return u ? u.uid : ""; },
  cleanName(n) { return String(n || "").trim().replace(/\s+/g, " ").slice(0, 40); },

  // ----- codes d'invitation : 16 symboles aléatoires = 80 bits (Web Crypto) -----
  newCode() { const b = new Uint8Array(16); crypto.getRandomValues(b); return Array.from(b, x => FQ_ALPHABET[x & 31]).join(""); },
  fmt(c) { return c.replace(/(.{4})(?=.)/g, "$1-"); },
  norm(s) { const c = String(s || "").toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1"); return /^[0-9A-HJKMNP-TV-Z]{16}$/.test(c) ? c : ""; },
  link(c) { return location.origin + location.pathname + "#join=" + c; },

  // ----- parent : compte vérifié exigé (les règles lisent email_verified dans le jeton) -----
  async ensureParent() {
    const i = await FQAuth.info();
    if (!i) throw { code: "fq/not-signed-in" };
    if (!i.verified && !(await FQAuth.refresh())) throw { code: "fq/not-verified" };
    return i.uid;
  },
  // second téléphone parent (même compte famille) : la famille existe déjà, on la retrouve au lieu d'en créer une
  async restore() {
    const uid = await this.ensureParent(), db = await this.db(), fam = db.collection("fq2").doc(uid);
    try {
      const m = await fam.collection("members").doc(uid).get(); if (!m.exists) return null;
      const f = await fam.get(); const v = { fid: uid, role: "parent", memberName: m.data().memberName, name: f.exists ? f.data().name || "" : "" };
      this.save(v); return v;
    } catch (e) { if (e.code === "permission-denied") return null; throw e; }     // pas membre = pas encore de famille
  },
  async createFamily(name, myName) {
    const uid = await this.ensureParent(), db = await this.db(), fam = db.collection("fq2").doc(uid), mem = fam.collection("members").doc(uid);
    myName = this.cleanName(myName); name = this.cleanName(name) || "Famille";
    if (!myName) throw { code: "fq/name" };
    let exists = false;
    try { exists = (await mem.get()).exists; } catch (e) { if (e.code !== "permission-denied") throw e; }   // pas membre = pas encore de famille
    if (!exists) {
      const b = db.batch(), now = firebase.firestore.FieldValue.serverTimestamp();
      b.set(fam, { name, ownerUid: uid, createdAt: now, schema: 2 });
      b.set(mem, { role: "parent", memberName: myName, joinedAt: now });
      await b.commit();
    }
    const v = { fid: uid, role: "parent", memberName: myName, name }; this.save(v); return v;
  },
  async members(fid) { const db = await this.db(); const qs = await db.collection("fq2").doc(fid).collection("members").get(); return qs.docs.map(d => ({ uid: d.id, ...d.data() })); },
  async invites(fid) {
    const db = await this.db(); const qs = await db.collection("fq2inv").where("fid", "==", fid).get();
    return qs.docs.map(d => ({ code: d.id, ...d.data() })).filter(i => !i.used && i.expiresAt.toMillis() > Date.now());
  },
  async createInvite(fid, role, memberName) {
    if (role !== "child") throw { code: "fq/role" };                       // jamais d'invitation parent
    const uid = await this.ensureParent(), db = await this.db(); memberName = this.cleanName(memberName);
    if (!memberName) throw { code: "fq/name" };
    const code = this.newCode(), exp = firebase.firestore.Timestamp.fromMillis(Date.now() + 24 * 3600 * 1000);
    await db.collection("fq2inv").doc(code).set({ fid, role, memberName, createdBy: uid, createdAt: firebase.firestore.FieldValue.serverTimestamp(), expiresAt: exp, used: false });
    return { code, role, memberName, expiresAt: exp.toMillis() };
  },
  async revokeInvite(code) { const db = await this.db(); await db.collection("fq2inv").doc(code).delete(); },
  async removeMember(fid, uid) { const db = await this.db(); await db.collection("fq2").doc(fid).collection("members").doc(uid).delete(); },

  // ----- rattachement : 1) lire l'invitation (le code seul suffit) 2) créer le membre + marquer « utilisée » dans UN lot -----
  async lookup(input) {
    const code = this.norm(input); if (!code) return { error: "format" };
    const db = await this.db(); let s;
    s = await db.collection("fq2inv").doc(code).get();
    if (!s.exists) return { error: "unknown" };
    const d = s.data();
    if (d.role !== "child") return { error: "unknown" };
    if (d.used) return { error: "used" };
    if (d.expiresAt.toMillis() <= Date.now()) return { error: "expired" };
    return { code, fid: d.fid, role: d.role, memberName: d.memberName };
  },
  async join(input) {
    const inv = await this.lookup(input); if (inv.error) throw { code: "fq/invite-" + inv.error };
    await this.db();                                                          // session anonyme créée si besoin
    const uid = this.uid(); if (!uid) throw { code: "fq/not-signed-in" };
    const db = await this.db(), now = firebase.firestore.FieldValue.serverTimestamp(), b = db.batch();
    b.set(db.collection("fq2").doc(inv.fid).collection("members").doc(uid), { role: inv.role, memberName: inv.memberName, joinedAt: now, inviteToken: inv.code });
    b.update(db.collection("fq2inv").doc(inv.code), { used: true, usedBy: uid, usedAt: now });
    await b.commit();
    const v = { fid: inv.fid, role: inv.role, memberName: inv.memberName }; this.save(v); return v;
  },
  message(e) {
    const c = (e && e.code) || "";
    const m = { "fq/not-signed-in": "Connecte-toi d'abord à ton compte parent.", "fq/not-verified": "Adresse e-mail pas encore vérifiée : ouvre le lien reçu par e-mail.", "fq/name": "Saisis un prénom.", "fq/no-family": "Aucune famille sécurisée pour ce compte : crée-la d'abord depuis Paramètres › Famille sécurisée sur le premier téléphone.", "fq/pending": "Il reste des demandes en attente : valide, refuse ou annule-les d'abord (elles ne peuvent pas être transférées).", "fq/parent-login": "Connecte-toi avec le compte famille (Paramètres › Compte parent).", "fq/role": "Seuls les enfants s'invitent : un second parent se connecte avec le même compte.",
      "fq/invite-format": "Code invalide : 16 caractères (lettres et chiffres).", "fq/invite-unknown": "Code introuvable. Vérifie-le ou demande une nouvelle invitation.",
      "fq/invite-used": "Cette invitation a déjà été utilisée.", "fq/invite-expired": "Cette invitation a expiré (24 h). Demande-en une nouvelle.",
      "permission-denied": "Refusé : invitation invalide, expirée ou déjà utilisée, ou règles Firestore « Spark-v3 » pas encore publiées.",
      "unavailable": "Pas de réseau : réessaie quand tu es connecté.", "auth/network-request-failed": "Pas de réseau : réessaie quand tu es connecté." };
    return m[c] || (c.startsWith("auth/") ? FQAuth.message(e) : "Erreur" + (c ? " (" + c + ")" : "") + " : réessaie.");
  }
};

function renderFam2() {
  const t = document.getElementById("fam2StatusText"); if (!t) return;
  const m = FQFam.mine();
  t.textContent = m ? "Rattaché · " + (m.role === "parent" ? "parent" : "enfant") + " · " + m.memberName + (device.secure ? " · synchro sécurisée 🔐" : " · ancienne synchro") : "Pas encore (voir « Famille sécurisée »).";
}
const famDate = ms => new Date(ms).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
function qrSvg(text) { const q = qrcode(0, "M"); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 4, scalable: true }); }
async function copyText(s) { try { await navigator.clipboard.writeText(s); toast("Copié."); } catch { toast("Copie impossible : sélectionne le texte."); } }

// ----- fenêtre parent : famille, invitations, appareils -----
async function famDialog() {
  if (!FQAuth.available()) { toast("Firebase n'est pas configuré (voir le guide Firebase)."); return; }
  dialog(`<h3>Famille sécurisée</h3><div class="fq-hint" data-body>Chargement…</div><div class="fq-err" role="alert"></div><button class="btn btn-secondary" data-cancel type="button">Fermer</button>`, (box, close) => {
    const body = box.querySelector("[data-body]"), err = box.querySelector(".fq-err");
    box.querySelector("[data-cancel]").onclick = close;
    const fail = e => { err.textContent = FQFam.message(e); };
    const val = n => (box.querySelector(`[name="${n}"]`) || { value: "" }).value;
    let view = null;
    async function show() {
      err.textContent = "";
      try {
        const i = await FQAuth.info();
        if (!i) { body.innerHTML = `<p>Pour créer la famille sécurisée, connecte-toi d'abord avec ton compte parent.</p><button class="btn btn-primary" data-act="account" type="button">Compte parent</button>`; return; }
        if (!i.verified && !(await FQAuth.refresh())) { body.innerHTML = `<p>Ton adresse <strong>${esc(i.email)}</strong> n'est pas encore vérifiée. Ouvre le lien reçu par e-mail, puis reviens ici.</p><button class="btn btn-primary" data-act="reload" type="button">J'ai vérifié mon adresse</button>`; return; }
        let loc = FQFam.mine();
        if (!loc || loc.role !== "parent" || loc.fid !== i.uid) loc = await FQFam.restore();      // 2e téléphone : même compte = même famille
        if (!loc) {
          body.innerHTML = `<p>Crée la famille sécurisée : tu en seras le parent. Les enfants la rejoindront avec un code ou un QR code.</p>
            <input class="fq-field" name="fname" placeholder="Nom de la famille" value="${esc(((typeof data !== "undefined" && data.familyName) || "Famille"))}" aria-label="Nom de la famille">
            <input class="fq-field" name="myname" placeholder="Ton prénom" value="${esc(device.me || "")}" aria-label="Ton prénom">
            <button class="btn btn-primary" data-act="create" type="button">Créer la famille sécurisée</button>`; return;
        }
        const [mem, inv] = await Promise.all([FQFam.members(loc.fid), FQFam.invites(loc.fid)]);
        const kids = (data.members || []).filter(x => x.role !== "parent");
        view = { loc, mem, inv };
        body.innerHTML = `<p style="margin:0 0 .3rem"><strong>${esc(loc.name || "Famille")}</strong> · tu es ${esc(loc.memberName)} (parent)</p>
          <div class="fq-sub">Appareils rattachés</div>
          ${mem.map(x => `<div class="fq-row"><span>${esc(x.memberName)} · ${x.role === "parent" ? "parent" : "enfant"}</span>${x.uid === FQFam.uid() || x.uid === loc.fid ? "" : `<button class="btn btn-secondary fq-mini" data-act="rm" data-uid="${esc(x.uid)}" type="button">Retirer</button>`}</div>`).join("")}
          <div class="fq-sub">Invitations en attente</div>
          ${inv.length ? inv.map(x => `<div class="fq-row"><span>${esc(x.memberName)} · jusqu'à ${famDate(x.expiresAt.toMillis())}</span><span><button class="btn btn-secondary fq-mini" data-act="see" data-code="${esc(x.code)}" type="button">Afficher</button> <button class="btn btn-secondary fq-mini" data-act="rev" data-code="${esc(x.code)}" type="button">Annuler</button></span></div>`).join("") : `<div class="fq-hint">Aucune.</div>`}
          <div class="fq-sub">Synchronisation sur ce téléphone</div>
          ${device.secure ? `<div class="fq-hint">🔐 Sécurisée : seul un parent connecté peut écrire les points, l'XP et les validations.</div><button class="btn btn-secondary" data-act="secure-off" type="button">Revenir à l'ancienne synchronisation</button>`
            : `<div class="fq-hint">Ancienne synchronisation (code famille) : non protégée. Une sauvegarde JSON est téléchargée à l'activation ; traite d'abord les demandes en attente.</div><button class="btn btn-primary" data-act="secure-on" type="button">Activer la synchronisation sécurisée</button>`}
          <div class="fq-sub">Inviter un enfant</div>
          ${kids.length ? `<div class="fq-tabs">${kids.map(k => `<button class="btn btn-secondary" data-act="inv-child" data-name="${esc(k.name)}" type="button">${esc(k.name)}</button>`).join("")}</div>` : `<div class="fq-hint">Ajoute d'abord les enfants dans Paramètres › Membres.</div>`}`;
      } catch (e) { fail(e); body.innerHTML = ""; }
    }
    function showInvite(code, memberName, expiresAt) {
      body.innerHTML = `<p style="margin:0">Invitation pour <strong>${esc(memberName)}</strong>, valable jusqu'au ${famDate(expiresAt)}, une seule fois.</p>
        <div class="fq-code" aria-label="Code d'invitation">${esc(FQFam.fmt(code))}</div>
        <div class="fq-qr">${qrSvg(FQFam.link(code))}</div>
        <div class="fq-hint">Sur le téléphone de l'enfant : scanne ce QR code, ou saisis le code. Ne l'envoie qu'à la bonne personne.</div>
        <button class="btn btn-secondary" data-act="copy" data-code="${esc(code)}" type="button">Copier le code</button>
        <button class="btn btn-secondary" data-act="back" type="button">Retour</button>`;
    }
    box.onclick = async e => {
      const b = e.target.closest("[data-act]"); if (!b) return; const a = b.dataset.act; err.textContent = ""; b.disabled = true;
      try {
        if (a === "account") { close(); accountDialog("login"); return; }
        if (a === "reload" || a === "back") await show();
        else if (a === "create") { await FQFam.createFamily(val("fname"), val("myname")); renderFam2(); await show(); }
        else if (a === "inv-child") {
          const r = await FQFam.createInvite(view.loc.fid, "child", b.dataset.name);
          showInvite(r.code, r.memberName, r.expiresAt);
        }
        else if (a === "see") { const x = view.inv.find(i => i.code === b.dataset.code); showInvite(x.code, x.memberName, x.expiresAt.toMillis()); }
        else if (a === "copy") await copyText(FQFam.fmt(b.dataset.code));
        else if (a === "secure-on") { await FQSecure.enable(); toast("Synchronisation sécurisée activée ✅"); await show(); }
        else if (a === "secure-off") { await FQSecure.disable(); toast("Ancienne synchronisation rétablie."); await show(); }
        else if (a === "rev") { await FQFam.revokeInvite(b.dataset.code); await show(); }
        else if (a === "rm") { if (confirm("Retirer cet appareil de la famille ?")) { await FQFam.removeMember(view.loc.fid, b.dataset.uid); await show(); } }
      } catch (er) { fail(er); }
      b.disabled = false;
    };
    show();
  });
}

// ----- fenêtre de rattachement (enfant ou second parent) : code saisi ou lien/QR (#join=CODE) -----
function joinDialog(prefill, onDone) {
  dialog(`<h3>Rejoindre la famille</h3><p class="fq-hint" style="margin:0">Saisis le code d'invitation donné par un parent (enfant uniquement).</p>
    <input class="fq-field fq-codein" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX" aria-label="Code d'invitation" value="${esc(prefill ? FQFam.fmt(FQFam.norm(prefill) || prefill) : "")}">
    <div class="fq-err" role="alert"></div>
    <button class="btn btn-primary" data-ok type="button">Continuer</button>
    <button class="btn btn-secondary" data-cancel type="button">Annuler</button>`, (box, close) => {
    const inp = box.querySelector("[name=code]"), err = box.querySelector(".fq-err"), ok = box.querySelector("[data-ok]");
    box.querySelector("[data-cancel]").onclick = () => { close(); onDone && onDone(null); };
    inp.oninput = () => { const c = inp.value.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 16); inp.value = FQFam.fmt(c); };
    let step = 1, inv = null;
    const go = async () => {
      err.textContent = ""; ok.disabled = true;
      try {
        if (step === 1) {
          inv = await FQFam.lookup(inp.value);
          if (inv.error) throw { code: "fq/invite-" + inv.error };
          box.querySelector("p").innerHTML = `Invitation valide : cet appareil sera rattaché à <strong>${esc(inv.memberName)}</strong> (enfant).`;
          inp.style.display = "none"; ok.textContent = "Rejoindre"; step = 2;
        } else {
          const v = await FQFam.join(inv.code); close(); renderFam2();
          if (onDone) { onDone(v); return; }
          toast("Appareil rattaché ✅");
          if (device.set && !device.secure && confirm("Activer maintenant la synchronisation sécurisée sur ce téléphone ?\n\nLes demandes en attente doivent être traitées avant.")) {
            FQSecure.enable().then(() => toast("Synchronisation sécurisée activée ✅")).catch(e => toast(FQFam.message(e)));
          }
        }
      } catch (e) { err.textContent = FQFam.message(e); }
      ok.disabled = false;
    };
    ok.onclick = go; inp.onkeydown = e => { if (e.key === "Enter") go(); };
    setTimeout(() => inp.focus(), 50);
  });
}
function handleJoinHash() {
  const m = /^#join=([0-9A-Za-z-]+)$/.exec(location.hash); if (!m) return;
  try { history.replaceState(null, "", location.pathname + location.search); } catch { }
  setTimeout(() => joinDialog(m[1]), 500);
}
document.addEventListener("click", e => {
  const t = e.target.closest && e.target.closest("#fam2Btn,#joinBtn"); if (!t) return;
  if (t.id === "fam2Btn") famDialog(); else joinDialog("");
});
window.addEventListener("load", handleJoinHash);
window.addEventListener("hashchange", handleJoinHash);
