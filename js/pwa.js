// ===== Phase 9 : PWA avancée (installation, mise à jour automatique, raccourcis) =====
const APP_VERSION = "2.9";
const TAB_IDS = ["home", "tasks", "shop", "family"];
let deferredInstall = null, swReg = null, lastUpdateCheck = 0, reloading = false;
const isStandalone = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const installDismissed = () => Number(localStorage.getItem("fqInstallDismiss") || 0) > Date.now();
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredInstall = e; renderInstall(); });
window.addEventListener("appinstalled", () => { deferredInstall = null; toast("FamiliQuest est installée 🎉"); renderInstall(); });

function renderInstall() {
  const card = document.getElementById("installCard");
  if (!card) return;
  let msg = "", status;
  const can = !!deferredInstall && !isStandalone();
  if (isStandalone()) status = "✅ Installée sur ce téléphone.";
  else if (can) { msg = "Installe FamiliQuest sur l'écran d'accueil : elle s'ouvre comme une vraie application, même sans réseau."; status = "Prête à installer."; }
  else if (isIos()) { msg = "Pour installer : appuie sur Partager, puis « Sur l'écran d'accueil »."; status = "iPhone : Partager › Sur l'écran d'accueil."; }
  else status = "Le navigateur la proposera (menu ⋮ › Installer l'application).";
  card.classList.toggle("no-data", isStandalone() || !(can || isIos()) || installDismissed());
  document.getElementById("installText").textContent = msg;
  document.getElementById("installCardBtn").classList.toggle("no-data", !can);
  document.getElementById("installBtn").classList.toggle("no-data", !can);
  document.getElementById("installStatusText").textContent = status;
  document.getElementById("appVersionText").textContent = "Version " + APP_VERSION + " · mises à jour automatiques";
}
async function installApp() {
  if (!deferredInstall) return;
  const e = deferredInstall; e.prompt();
  try { await e.userChoice; } catch { }
  deferredInstall = null; renderInstall();
}
function dismissInstall() { localStorage.setItem("fqInstallDismiss", String(Date.now() + 14 * 864e5)); renderInstall(); }

// Mise à jour : le nouveau service worker prend la main tout seul ; on recharge dès que c'est sans risque
function canReloadNow() {
  const a = document.activeElement;
  return !document.querySelector(".sheet") && !document.getElementById("settingsOverlay").classList.contains("active") && !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
}
function reloadForUpdate() {
  if (reloading) return;
  reloading = true;
  try { sessionStorage.setItem("fqUpdated", "1"); } catch { }
  location.reload();
}
function showUpdateBanner() { const b = document.getElementById("updateBanner"); if (b) b.classList.remove("no-data"); }
function checkForUpdate(manual) {
  if (!swReg) { if (manual) toast("Les mises à jour automatiques ne sont pas disponibles ici."); return; }
  lastUpdateCheck = Date.now();
  swReg.update()
    .then(() => { if (manual) toast(swReg.installing || swReg.waiting ? "Mise à jour trouvée, installation…" : "Tu as la dernière version ✅ (" + APP_VERSION + ")"); })
    .catch(() => { if (manual) toast("Impossible de vérifier : pas de réseau ?"); });
}

