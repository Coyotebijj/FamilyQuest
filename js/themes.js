// ===== Thèmes des enfants (choix gardé sur ce téléphone, sans toucher aux données de la famille) =====
const THEMES = [["classique", "⚡ Classique"], ["taniere", "🐲 La Tanière"]];
const FQTheme = {
  open: false,
  apply() {
    const kid = !!device.set && device.base === "child";
    document.body.classList.toggle("theme-taniere", kid && device.theme === "taniere");
    if (kid && device.me && !device.theme && !this.open) this.choose(`Bienvenue ${device.me} ! Choisis ton thème`);
  },
  set(t) { device.theme = t; saveDevice(); this.apply(); },
  choose(title) {
    this.open = true;
    choose(esc(title), THEMES).then(t => { this.open = false; this.set(t); toast("Tu peux changer de thème dans ton profil."); });
  },
  profile() {
    const n = device.me || "", xp = (data.xp && data.xp[n]) || 0;
    dialog(`<h3>Mon profil</h3><p style="margin:0"><b>${esc(n)}</b> · ${Number((data.points || {})[n]) || 0} points · ${Number(xp) || 0} XP</p><p class="fq-hint" style="margin:0">Mon thème</p>
      ${THEMES.map(([k, l]) => `<button class="btn ${(device.theme || "classique") === k ? "btn-primary" : "btn-secondary"}" data-theme-key="${k}" type="button">${l}</button>`).join("")}
      <button class="btn btn-secondary" data-close type="button">Fermer</button>`, (box, close) => {
      box.onclick = e => {
        const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.themeKey) this.set(b.dataset.themeKey);
        close();
      };
    });
  }
};
document.addEventListener("click", e => { if (e.target.closest && e.target.closest("#profileBtn")) FQTheme.profile(); });
