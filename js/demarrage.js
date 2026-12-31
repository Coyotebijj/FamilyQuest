function showRewardAnimation(text) {
  const div = document.createElement("div");
  div.className = "reward-animation";
  div.textContent = text;
  document.body.appendChild(div);

  setTimeout(() => {
    div.remove();
  }, 1200);
}
// page de connexion : une seule fois, par-dessus l'écran d'accueil, avant d'entrer dans la quête
window.addEventListener("load", () => welcome());
document.getElementById("fq-enter-btn").addEventListener("click", () => {
  document.getElementById("fq-welcome").style.display = "none";
  startFlow();
});
if ("serviceWorker" in navigator) {
  const dejaControle = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!dejaControle) return;                       // première installation : rien à recharger
    if (canReloadNow()) reloadForUpdate(); else showUpdateBanner();
  });
  navigator.serviceWorker.register("service-worker.js")
    .then(reg => { swReg = reg; checkForUpdate(false); setInterval(() => checkForUpdate(false), 60 * 60 * 1000); console.log("Service worker enregistré"); })
    .catch((err) => console.error("Erreur SW:", err));
  document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - lastUpdateCheck > 10 * 60 * 1000) checkForUpdate(false); });
}
try { if (sessionStorage.getItem("fqUpdated")) { sessionStorage.removeItem("fqUpdated"); setTimeout(() => toast("✨ FamiliQuest vient d'être mise à jour"), 1200); } } catch { }
window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if (TAB_IDS.includes(h)) setTab(h); });

/* ============================
   ASSISTANT DE QUÊTE — CORRIGÉ
   ============================ */

let wizardMembers = [];

function showSetupWizard() {
  document.getElementById("setup-wizard").classList.remove("hidden");
  nextScreen(1);
}

function nextScreen(id) {
  if (id === 3 && !wizardMembers.length) addMember();
  document.querySelectorAll(".wizard-screen").forEach(s => s.classList.add("hidden"));
  document.getElementById("screen-" + id).classList.remove("hidden");
}

function addMember() {
  const container = document.getElementById("members-list");

  const card = document.createElement("div");
  card.className = "member-card";

  card.innerHTML = `
    <input class="wizard-input" placeholder="Nom du héros">
    <select class="wizard-input">
      <option value="parent">Parent</option>
      <option value="child">Enfant</option>
    </select>
  `;

  container.appendChild(card);
  wizardMembers.push(card);
}

function finishSetup() {
  if (!requireParent()) return;
  const clanName = document.getElementById("clan-name").value.trim();

  const finalMembers = wizardMembers.map(card => {
    const inputs = card.querySelectorAll("input, select");
    return {
      name: inputs[0].value.trim(),
      role: inputs[1].value
    };
  }).filter(m => m.name);

  if (!finalMembers.length) {
    toast("Ajoute au moins un héros.");
    nextScreen(3);
    return;
  }

  // Injecter dans la structure complète de l’app
  data.members = finalMembers;
  data.points = Object.fromEntries(finalMembers.map(m => [m.name, 0]));
  data.xp = Object.fromEntries(finalMembers.map(m => [m.name, 0]));
  data.levelsV5 = true;
  data.tasks = [];
  data.rewards = [];
  data.penalties = [];
  data.goals = [];
  data.autoTasks = [];
  data.stats = {
    tasksDone: {},
    penalties: {},
    rewardsBought: {}
  };
  data.calendar = {};
  data.history = [];
  data.clanName = clanName;

  saveData(data);

  document.getElementById("setup-wizard").classList.add("hidden");
  showMainApp();
  renderAll();
}

// Si aucun membre → lancer l’assistant au démarrage
// (l'assistant de quête est lancé par startFlow(), une fois le rôle du téléphone choisi)
