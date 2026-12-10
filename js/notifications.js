// ===== Phase 8 : centre de notifications (dans l'app + notifications du téléphone) =====
const NOTIF_KEY = "fqNotifs", NOTIF_PREF = "fqNotifOs";
const loadNotifs = () => { try { return JSON.parse(localStorage.getItem(NOTIF_KEY)) || []; } catch { return []; } };
const saveNotifs = l => localStorage.setItem(NOTIF_KEY, JSON.stringify(l.slice(-50)));
const osSupported = () => typeof Notification !== "undefined";
const osEnabled = () => osSupported() && Notification.permission === "granted" && localStorage.getItem(NOTIF_PREF) !== "off";

function updateBell() {
  const el = document.getElementById("bellBadge");
  if (!el) return;
  const n = loadNotifs().filter(x => !x.read).length;
  el.textContent = n > 9 ? "9+" : n ? String(n) : "";
}
// Affiche une notification du téléphone (service worker si possible, sinon l'API directe)
async function osShow(title, body, tag) {
  try {
    const opts = { body: body || "", icon: "icon-192.png", badge: "icon-192.png", tag: tag || "fq", data: { url: "./index.html" } };
    const reg = navigator.serviceWorker && navigator.serviceWorker.controller ? await navigator.serviceWorker.ready : null;
    if (reg && reg.showNotification) await reg.showNotification(title, opts);
    else new Notification(title, opts);
  } catch (e) { console.error("Notification :", e); }
}
// Garde la trace dans le centre ; si l'app est en arrière-plan, prévient aussi le téléphone
function notify(title, body, tag) {
  const l = loadNotifs();
  l.push({ id: uid(), t: new Date().toISOString(), title, body: body || "", read: false });
  saveNotifs(l); updateBell();
  if (osEnabled() && document.hidden) osShow(title, body, tag);
}
async function enableOsNotifs() {
  try {
    const p = await Notification.requestPermission();
    if (p === "granted") { localStorage.setItem(NOTIF_PREF, "on"); await osShow("Notifications activées ✅", "Tu seras prévenu ici et sur ton téléphone.", "test"); }
  } catch (e) { console.error(e); }
}
function openNotifPanel() {
  dialog("", (box, close) => {
    const paint = () => {
      const list = loadNotifs().slice().reverse().slice(0, 30);
      const perm = osSupported() ? Notification.permission : "unsupported", on = osEnabled();
      let state, btn = "";
      if (perm === "unsupported") state = "Ce navigateur n'affiche pas les notifications du téléphone. Les alertes restent visibles ici et dans l'application.";
      else if (perm === "denied") state = "Les notifications sont bloquées pour cette application : autorise-les dans les réglages du navigateur ou du téléphone.";
      else if (on) { state = "✅ Notifications du téléphone actives : elles s'affichent quand l'application est en arrière-plan."; btn = '<button class="btn btn-secondary" data-n="off">🔕 Désactiver sur ce téléphone</button>'; }
      else { state = "Active les notifications pour être prévenu même quand l'application est en arrière-plan."; btn = '<button class="btn btn-primary" data-n="on">🔔 Activer les notifications</button>'; }
      box.innerHTML = `<h3>🔔 Notifications</h3><div class="item-sub">${state}</div>${btn}
        <div class="cards" style="margin-top:0.8rem">${list.length ? list.map(n =>
          `<div class="item row${n.read ? "" : " me"}"><div><div class="item-title">${esc(n.title)}</div>${n.body ? `<div class="item-sub">${esc(n.body)}</div>` : ""}<div class="item-sub">${esc(fmtDate(n.t))}</div></div></div>`).join("") : emptyMsg("Rien de nouveau pour l'instant.")}</div>
        <button class="btn btn-secondary" data-n="close">Fermer</button>`;
    };
    saveNotifs(loadNotifs().map(n => ({ ...n, read: true }))); updateBell();
    paint();
    box.onclick = async e => {
      const b = e.target.closest("button[data-n]"); if (!b) return;
      if (b.dataset.n === "close") close();
      else if (b.dataset.n === "off") { localStorage.setItem(NOTIF_PREF, "off"); paint(); }
      else if (b.dataset.n === "on") { await enableOsNotifs(); paint(); }
    };
  });
}
// Nouvelles tâches / missions pour l'enfant (silencieux au tout premier lancement)
function notifyTasks() {
  if (!device.set || isParent() || !meValid()) return;
  const key = "fqSeenTasks:" + device.me;
  let seen = null; try { seen = JSON.parse(localStorage.getItem(key)); } catch { }
  const first = !Array.isArray(seen), set = new Set(first ? [] : seen);
  const mine = data.tasks.filter(t => !t.for || t.for === device.me);
  const fresh = mine.filter(t => !set.has(t.id));
  mine.forEach(t => set.add(t.id));
  localStorage.setItem(key, JSON.stringify([...set].slice(-300)));
  if (first || !fresh.length) return;
  const ms = fresh.filter(t => t.mission), ts = fresh.filter(t => !t.mission);
  if (ms.length) notify(ms.length > 1 ? "🎯 " + ms.length + " nouvelles missions du jour" : "🎯 Nouvelle mission du jour", ms.map(t => t.name).join(", "), "missions");
  ts.slice(0, 5).forEach(t => notify("🆕 Nouvelle tâche", t.name + " (" + fmtN(t.points) + " pt" + plural(t.points) + ")", "task-" + t.id));
  if (ts.length > 5) notify("🆕 " + (ts.length - 5) + " autres nouvelles tâches", "", "tasks-more");
}

