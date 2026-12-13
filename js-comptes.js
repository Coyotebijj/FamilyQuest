// ===== Comptes parents (sécurisation · morceau A) =====
// Comptes Firebase e-mail + mot de passe pour les parents : création, connexion, e-mail de vérification,
// mot de passe oublié. Ce morceau n'est PAS encore relié à la synchronisation (morceaux B et C) :
// l'application continue de se synchroniser comme avant. Aucun secret n'est stocké ici.
const FQAuth = {
  _a: null,
  available() { return !!(FQ_FIREBASE.apiKey && FQ_FIREBASE.projectId); },
  async auth() {
    if (this._a) return this._a;
    await loadFirebase();
    if (!firebase.apps.length) firebase.initializeApp(FQ_FIREBASE);
    const a = firebase.auth();
    a.languageCode = "fr";                                   // e-mails de vérification / réinitialisation en français
    this._a = a; return a;
  },
  // attend que Firebase ait restauré la session enregistrée (au plus 4 s)
  async user() {
    const a = await this.auth();
    await new Promise(r => { const t = setTimeout(r, 4000); const off = a.onAuthStateChanged(() => { clearTimeout(t); off(); r(); }); });
    return a.currentUser;
  },
  // un compte parent « réel » n'est pas anonyme
  async info() {
    const u = await this.user();
    return u && !u.isAnonymous ? { email: u.email || "", verified: !!u.emailVerified, uid: u.uid } : null;
  },
  checkEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? "" : "Adresse e-mail invalide."; },
  checkPassword(p, email) {
    if (p.length < 8) return "Mot de passe : 8 caractères minimum.";
    if (email && p.toLowerCase() === email.toLowerCase()) return "Le mot de passe ne doit pas être ton adresse e-mail.";
    return "";
  },
  async signUp(email, pw) {
    const a = await this.auth();
    const cred = await a.createUserWithEmailAndPassword(email, pw);
    let sent = true;
    try { await cred.user.sendEmailVerification(); } catch { sent = false; }
    return { sent };
  },
  async signIn(email, pw) { const a = await this.auth(); await a.signInWithEmailAndPassword(email, pw); },
  async resetPassword(email) { const a = await this.auth(); await a.sendPasswordResetEmail(email); },
  async resendVerification() { const u = await this.user(); if (!u) throw { code: "auth/no-user" }; await u.sendEmailVerification(); },
  // après avoir cliqué sur le lien reçu par e-mail : recharge le profil et le jeton (nécessaire aux règles Firestore)
  async refresh() { const u = await this.user(); if (!u) return null; await u.reload(); await u.getIdToken(true); return !!u.emailVerified; },
  async signOut() {
    const a = await this.auth(); await a.signOut();
    // la synchronisation actuelle (v2.9) a besoin d'une session : on repasse en anonyme, comme avant
    try { await a.signInAnonymously(); } catch { }
  },
  message(e) {
    const c = (e && e.code) || "";
    if (c === "auth/email-already-in-use") return "Un compte existe déjà avec cette adresse : connecte-toi.";
    if (c === "auth/invalid-email") return "Adresse e-mail invalide.";
    if (c === "auth/weak-password") return "Mot de passe trop faible : 8 caractères minimum.";
    if (["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-login-credentials"].includes(c)) return "E-mail ou mot de passe incorrect.";
    if (c === "auth/too-many-requests") return "Trop d'essais : réessaie dans quelques minutes.";
    if (c === "auth/network-request-failed") return "Pas de réseau : réessaie quand tu es connecté.";
    if (c === "auth/operation-not-allowed") return "La connexion E-mail/Mot de passe n'est pas activée dans Firebase.";
    if (c === "auth/no-user") return "Aucun compte connecté.";
    return "Erreur" + (c ? " (" + c + ")" : "") + " : réessaie.";
  }
};

// ----- affichage dans Paramètres › Famille et sécurité -----
async function renderAccount() {
  const t = document.getElementById("accountStatusText"), b = document.getElementById("accountBtn");
  if (!t) return;
  if (!FQAuth.available()) { t.textContent = "Indisponible : Firebase n'est pas configuré."; if (b) b.disabled = true; return; }
  if (b) b.disabled = false;
  // ne charge pas Firebase juste pour afficher cette ligne : on l'interroge seulement s'il est déjà chargé
  if (!(window.firebase && firebase.auth)) { t.textContent = "Appuie sur « Compte parent » pour te connecter ou créer ton compte."; return; }
  try {
    const i = await FQAuth.info();
    t.textContent = i ? i.email + (i.verified ? " · adresse vérifiée ✅" : " · adresse à vérifier (voir l'e-mail reçu)") : "Aucun compte parent connecté sur ce téléphone.";
  } catch { t.textContent = "État du compte inconnu (réseau ?)."; }
}

// ----- fenêtres -----
const ACC_TITLES = { login: "Connexion parent", signup: "Créer un compte parent", reset: "Mot de passe oublié" };
function accountDialog(mode) {
  mode = ACC_TITLES[mode] ? mode : "login";
  const tab = (m, l) => `<button class="btn ${m === mode ? "btn-primary" : "btn-secondary"}" data-mode="${m}" type="button">${l}</button>`;
  const html = `<h3>${esc(ACC_TITLES[mode])}</h3>
    <div class="fq-tabs">${tab("login", "Connexion")}${tab("signup", "Créer un compte")}</div>
    <input class="fq-field" type="email" name="email" autocomplete="email" inputmode="email" placeholder="Adresse e-mail" aria-label="Adresse e-mail">
    ${mode === "reset" ? "" : `<input class="fq-field" type="password" name="pw" autocomplete="${mode === "signup" ? "new-password" : "current-password"}" placeholder="Mot de passe" aria-label="Mot de passe">`}
    ${mode === "signup" ? `<input class="fq-field" type="password" name="pw2" autocomplete="new-password" placeholder="Confirmer le mot de passe" aria-label="Confirmer le mot de passe"><div class="fq-hint">8 caractères minimum. Un e-mail de vérification te sera envoyé.</div>` : ""}
    <div class="fq-err" role="alert"></div>
    <button class="btn btn-primary" data-ok type="button">${mode === "signup" ? "Créer mon compte" : mode === "reset" ? "Envoyer le lien" : "Me connecter"}</button>
    ${mode === "login" ? `<button class="btn fq-link" data-mode="reset" type="button">Mot de passe oublié ?</button>` : ""}
    <button class="btn btn-secondary" data-cancel type="button">Annuler</button>`;
  dialog(html, (box, close) => {
    const f = n => (box.querySelector(`[name="${n}"]`) || { value: "" }).value.trim();
    const err = box.querySelector(".fq-err"), ok = box.querySelector("[data-ok]");
    const fail = m => { err.textContent = m; };
    box.querySelectorAll("[data-mode]").forEach(el => { el.onclick = () => { close(); accountDialog(el.dataset.mode); }; });
    box.querySelector("[data-cancel]").onclick = close;
    const submit = async () => {
      fail("");
      const email = f("email"), pw = (box.querySelector('[name="pw"]') || { value: "" }).value, pw2 = (box.querySelector('[name="pw2"]') || { value: "" }).value;
      let m = FQAuth.checkEmail(email);
      if (!m && mode === "signup") m = FQAuth.checkPassword(pw, email) || (pw !== pw2 ? "Les deux mots de passe sont différents." : "");
      if (!m && mode === "login" && !pw) m = "Saisis ton mot de passe.";
      if (m) { fail(m); return; }
      ok.disabled = true; const label = ok.textContent; ok.textContent = "…";
      try {
        if (mode === "signup") { const r = await FQAuth.signUp(email, pw); close(); toast(r.sent ? "Compte créé. Un e-mail de vérification t'a été envoyé." : "Compte créé, mais l'e-mail de vérification n'a pas pu partir : renvoie-le depuis « Compte parent »."); }
        else if (mode === "login") { await FQAuth.signIn(email, pw); close(); toast("Connecté."); }
        else { await FQAuth.resetPassword(email); close(); toast("Si un compte existe pour cette adresse, un e-mail de réinitialisation vient d'être envoyé."); }
        renderAccount();
      } catch (e) {
        // réinitialisation : même message que si l'adresse existe, pour ne pas révéler quels comptes existent
        if (mode === "reset" && e && e.code === "auth/user-not-found") { close(); toast("Si un compte existe pour cette adresse, un e-mail de réinitialisation vient d'être envoyé."); }
        else fail(FQAuth.message(e));
        ok.disabled = false; ok.textContent = label;
      }
    };
    ok.onclick = submit;
    box.onkeydown = e => { if (e.key === "Enter" && e.target.tagName === "INPUT") submit(); };
    setTimeout(() => { const i = box.querySelector("input"); i && i.focus(); }, 50);
  });
}
function accountInfoDialog(i) {
  dialog(`<h3>Compte parent</h3>
    <p class="fq-hint" style="margin:0 0 .4rem">${esc(i.email)}<br>${i.verified ? "Adresse vérifiée ✅" : "Adresse non vérifiée : ouvre le lien reçu par e-mail, puis appuie sur « J'ai vérifié »."}</p>
    <div class="fq-err" role="alert"></div>
    ${i.verified ? "" : `<button class="btn btn-primary" data-act="refresh" type="button">J'ai vérifié mon adresse</button><button class="btn btn-secondary" data-act="resend" type="button">Renvoyer l'e-mail de vérification</button>`}
    <button class="btn btn-secondary" data-act="out" type="button">Se déconnecter</button>
    <button class="btn btn-secondary" data-cancel type="button">Fermer</button>`, (box, close) => {
    const err = box.querySelector(".fq-err");
    box.querySelector("[data-cancel]").onclick = close;
    box.onclick = async e => {
      const b = e.target.closest("[data-act]"); if (!b) return;
      err.textContent = ""; b.disabled = true;
      try {
        if (b.dataset.act === "resend") { await FQAuth.resendVerification(); toast("E-mail de vérification renvoyé."); }
        else if (b.dataset.act === "refresh") { const v = await FQAuth.refresh(); close(); toast(v ? "Adresse vérifiée ✅" : "Pas encore vérifiée : ouvre d'abord le lien de l'e-mail."); renderAccount(); }
        else { await FQAuth.signOut(); close(); toast("Déconnecté."); renderAccount(); }
      } catch (er) { err.textContent = FQAuth.message(er); }
      b.disabled = false;
    };
  });
}
async function openAccount() {
  if (!FQAuth.available()) { toast("Firebase n'est pas configuré (voir le guide Firebase)."); return; }
  try { const i = await FQAuth.info(); if (i) accountInfoDialog(i); else accountDialog("login"); }
  catch (e) { toast(FQAuth.message(e)); }
}
document.addEventListener("click", e => { if (e.target.closest && e.target.closest("#accountBtn")) openAccount(); });
