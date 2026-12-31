// ===== Connexion / création / suppression du compte famille =====
const FQConnect = {
  // petite fenêtre : champs + boutons ; renvoie { k: bouton choisi, v: valeurs }
  ask(title, text, fields, buttons, error) {
    return new Promise(res => dialog(`<h3>${esc(title)}</h3>${text ? `<p class="fq-hint" style="margin:0">${esc(text)}</p>` : ""}
      ${fields.map(([n, type, label]) => `<input class="fq-field" name="${n}" type="${type}" placeholder="${label}" aria-label="${label}">`).join("")}
      <div class="fq-err" role="alert">${esc(error || "")}</div>
      ${buttons.map(([k, l], i) => `<button class="btn ${i ? "btn-secondary" : "btn-primary"}" data-k="${k}" type="button">${l}</button>`).join("")}`, (box, close) => {
      const done = k => { const v = {}; box.querySelectorAll("input").forEach(i => { v[i.name] = i.type === "password" ? i.value : i.value.trim(); }); close(); res({ k, v }); };
      box.onclick = e => { const b = e.target.closest("button[data-k]"); if (b) done(b.dataset.k); };
      box.onkeydown = e => { if (e.key === "Enter" && e.target.tagName === "INPUT") done(buttons[0][0]); };
    }));
  },
  // connexion ou création de compte ; true = téléphone rattaché, false = annulé
  async parent() {
    let mode = "login", error = "";
    for (;;) {
      try {
        const i = await FQAuth.info();
        if (!i) {
          const signup = mode === "signup";
          const fields = [["email", "email", "Adresse e-mail"], ["pw", "password", "Mot de passe"]];
          if (signup) fields.push(["pw2", "password", "Confirmer le mot de passe"]);
          const r = await this.ask(signup ? "Créer un compte famille" : "Connexion", signup ? "8 caractères minimum. Un e-mail de vérification te sera envoyé." : "", fields,
            signup ? [["ok", "Créer mon compte"], ["login", "J'ai déjà un compte"], ["cancel", "Retour"]]
              : [["ok", "Me connecter"], ["signup", "Créer un compte"], ["reset", "Mot de passe oublié ?"], ["cancel", "Retour"]], error);
          error = "";
          if (r.k === "cancel") return false;
          if (r.k === "login" || r.k === "signup") { mode = r.k; continue; }
          const { email, pw, pw2 } = r.v;
          error = FQAuth.checkEmail(email);
          if (!error && r.k === "reset") { await FQAuth.resetPassword(email); toast("Si un compte existe, un e-mail vient d'être envoyé."); continue; }
          if (!error && signup) error = FQAuth.checkPassword(pw, email) || (pw !== pw2 ? "Les deux mots de passe sont différents." : "");
          if (!error && !pw) error = "Saisis ton mot de passe.";
          if (error) continue;
          if (signup) await FQAuth.signUp(email, pw); else await FQAuth.signIn(email, pw);
          continue;
        }
        if (!i.verified && !(await FQAuth.refresh())) {
          const r = await this.ask("Vérifie ton adresse", "Ouvre le lien envoyé à " + i.email + " (regarde aussi les indésirables).", [],
            [["ok", "J'ai vérifié"], ["resend", "Renvoyer l'e-mail"], ["out", "Changer de compte"], ["cancel", "Retour"]], error);
          error = r.k === "ok" ? "Pas encore vérifiée." : "";
          if (r.k === "cancel") return false;
          if (r.k === "resend") { await FQAuth.resendVerification(); toast("E-mail renvoyé."); error = ""; }
          if (r.k === "out") { await FQAuth.signOut(); error = ""; }
          continue;
        }
        const c = await this.ask("Compte famille", "Connecté avec " + i.email, [], [["ok", "Continuer"], ["out", "Utiliser un autre compte"], ["cancel", "Retour"]], error);
        error = "";
        if (c.k === "cancel") return false;
        if (c.k === "out") { await FQAuth.signOut(); continue; }
        let loc = await FQFam.restore();
        if (!loc) {
          const f = await this.ask("Ta famille", "Dernière étape : donne un nom à ta famille et ton prénom.", [["name", "text", "Nom de la famille"], ["me", "text", "Ton prénom"]], [["ok", "Créer"], ["cancel", "Retour"]]);
          if (f.k === "cancel") return false;
          loc = await FQFam.createFamily(f.v.name, f.v.me);
        }
        if (device.secure && device.family === loc.fid) return true;
        await fbCore.init();
        const state = await fbCore.db.collection("fq2").doc(loc.fid).collection("state").doc("main").get();
        if (state.exists) return await FQSecure.attach({ base: "parent", me: loc.memberName, family: loc.fid });
        // pas encore de données en ligne : on garde celles de ce téléphone et on les envoie
        device = { ...DEV_DEFAULT, set: true, base: "parent", me: loc.memberName }; saveDevice();
        await FQSecure.enable();
        return true;
      } catch (e) {
        if (device.secure && e && e.code === "auth/network-request-failed") return true;
        error = FQFam.message(e);
        const i = window.firebase && firebase.auth && firebase.auth().currentUser;
        if (i && !i.isAnonymous) { const r = await this.ask("Erreur", error, [], [["ok", "Réessayer"], ["cancel", "Retour"]]); error = ""; if (r.k === "cancel") return false; }
      }
    }
  },
  eraseLocal() {
    Object.keys(localStorage).filter(k => /^fq/.test(k) || k === STORAGE_KEY || k === DEV_KEY).forEach(k => localStorage.removeItem(k));
    location.reload();
  },
  async deleteCloud(fid) {
    const db = fbCore.db, fam = db.collection("fq2").doc(fid);
    await fam.collection("state").doc("main").delete();   // en premier : refusé = rien n'est supprimé (règles pas publiées)
    for (const q of [db.collection("fq2inv").where("fid", "==", fid), fam.collection("requests"), fam.collection("members")])
      for (const d of (await q.get()).docs) await d.ref.delete();
    await fam.delete();
  },
  async remove() {
    if (!requireParent()) return;
    let i = null;
    const loc = FQFam.mine();
    if (device.secure || loc) {
      try { i = await FQAuth.info(); } catch { toast("Pas de réseau : réessaie."); return; }
      if (!i && device.secure) { toast("Connecte-toi d'abord (Compte parent)."); return; }
    }
    const r = await this.ask("Supprimer le compte", i ? "Le compte " + i.email + " et toutes les données en ligne de la famille seront supprimés définitivement. Une sauvegarde est téléchargée avant." : "Les données de ce téléphone seront effacées. Aucun compte en ligne n'est concerné. Une sauvegarde est téléchargée avant.",
      [["word", "text", "Écris SUPPRIMER"], ...(i ? [["pw", "password", "Mot de passe"]] : [])], [["ok", "Supprimer définitivement"], ["cancel", "Annuler"]]);
    if (r.k !== "ok") return;
    if (r.v.word !== "SUPPRIMER") { toast("Suppression annulée : écris SUPPRIMER."); return; }
    FQSecure.backup();
    try {
      if (i) {
        const u = firebase.auth().currentUser;
        await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(i.email, r.v.pw));
        await u.getIdToken(true);
        await fbCore.init();
        clearTimeout(Sync.pushTimer); Sync.reset();
        if (i.verified) await this.deleteCloud(i.uid);
        await u.delete();
      }
      setTimeout(() => this.eraseLocal(), 1500);   // laisse le temps à la sauvegarde de partir
    } catch (e) { toast(FQAuth.message(e)); Sync.start(); }
  }
};
document.addEventListener("click", e => { if (e.target.closest && e.target.closest("#deleteAccountBtn")) FQConnect.remove(); });
