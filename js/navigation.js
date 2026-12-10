// ===== Navigation du bas =====
let currentTab = TAB_IDS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "home";
function tabsForRole() {
  const t = [
    { id: "home", icon: "🏠", label: "Accueil" },
    { id: "tasks", icon: "✅", label: "Tâches" },
    { id: "shop", icon: "🎁", label: "Récompenses", short: "Récomp." },
    { id: "family", icon: "👨‍👩‍👧", label: "Famille" }
  ];
  if (isParent()) t.push({ id: "settings", icon: "⚙️", label: "Paramètres" });
  return t;
}
function buildTabbar() {
  document.getElementById("tabbar").innerHTML =
    tabsForRole().map(t => `<button data-tab="${t.id}" aria-label="${t.label}"><span aria-hidden="true">${t.icon}</span>${t.short ? `<i class="lbl-full">${t.label}</i><i class="lbl-short">${t.short}</i>` : t.label}</button>`).join("");
}
function setTab(t, keepScroll) {
  if (t === "settings") { document.getElementById("openSettingsBtn").click(); return; }
  currentTab = t;
  document.querySelectorAll("main .card").forEach(c => c.classList.toggle("tab-active", c.dataset.tab === t));
  document.querySelectorAll("#tabbar button").forEach(b => {
    const on = b.dataset.tab === t;
    b.classList.toggle("active", on);
    if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  if (!keepScroll) window.scrollTo(0, 0);
}

