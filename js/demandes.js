// ===== Phase 3 : notifications visuelles des demandes =====
// Le parent est prévenu d'une nouvelle demande ; l'enfant voit sa validation (ou son refus), même s'il avait fermé l'app.
const SEEN_KEY = "fqSeenReq";
function notifyRequests() {
  let seen = null;
  try { seen = JSON.parse(localStorage.getItem(SEEN_KEY)); } catch { }
  const first = !Array.isArray(seen);
  const set = new Set(first ? [] : seen);
  const fresh = data.requests.filter(r => !set.has(r.id + ":" + r.status));
  data.requests.forEach(r => set.add(r.id + ":" + r.status));
  localStorage.setItem(SEEN_KEY, JSON.stringify([...set].slice(-400)));
  if (first || !device.set || !fresh.length) return;
  if (isParent()) {
    const news = fresh.filter(r => r.status === "pending");
    if (news.length) toast(news.length === 1 ? "🔔 " + news[0].person + " : " + news[0].label : "🔔 " + news.length + " nouvelles demandes à valider");
    news.slice(0, 5).forEach(r => r.kind === "task"
      ? notify("✅ " + r.person + " a terminé une tâche", r.label + " (+" + fmtN(r.points) + " pt" + plural(r.points) + ")", "req-" + r.id)
      : notify("🎁 " + r.person + " demande une récompense", r.label + " (" + fmtN(r.points) + " pt" + plural(r.points) + ")", "req-" + r.id));
    if (news.length > 5) notify("🔔 " + (news.length - 5) + " autres demandes à valider", "", "req-more");
    return;
  }
  if (!meValid()) return;
  const mine = fresh.filter(r => r.person === device.me);
  const ok = mine.filter(r => r.status === "approved"), no = mine.filter(r => r.status === "refused");
  ok.forEach(r => r.kind === "task"
    ? notify("🎉 Validé : " + r.label, "+" + fmtN(r.points) + " point" + plural(r.points), "dec-" + r.id)
    : notify("🎁 Accordé : " + r.label, "Profites-en !", "dec-" + r.id));
  no.forEach(r => notify("❌ Refusé : " + r.label, r.note || "", "dec-" + r.id));
  if (ok.length) {
    const pts = ok.filter(r => r.kind === "task").reduce((s, r) => s + r.points, 0);
    const txt = ok.length > 1 ? "🎉 " + ok.length + " demandes validées !" + (pts ? " +" + pts + " pt" + plural(pts) : "")
      : ok[0].kind === "task" ? "🎉 +" + ok[0].points + " pt" + plural(ok[0].points) + " : " + ok[0].label : "🎁 Accordé : " + ok[0].label + " !";
    showRewardAnimation(txt);
  }
  if (no.length) {
    const msg = no.length > 1 ? "❌ " + no.length + " demandes refusées" : "❌ " + no[0].label + " : refusée" + (no[0].note ? " (" + no[0].note + ")" : "");
    setTimeout(() => toast(msg), ok.length ? 1500 : 0);
  }
}

// ===== Demandes des enfants (« j'ai fait » / « j'achète ») =====
function addRequest(p) {
  const req = { id: uid(), status: "pending", note: "", iso: new Date().toISOString(),
    date: new Date().toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }),
    synced: !Sync.available(), dirty: false, ...p };
  data.requests.push(req);
  saveData(data);
  Sync.sendRequest(req);
  renderTasks(); renderRewards(); renderRequests();
  toast("Demande envoyée aux parents 👍", "Annuler", () => cancelRequest(req.id));
}
function askTask(id) {
  if (isParent()) return;
  needMe(() => {
    const t = data.tasks.find(x => x.id === id); if (!t) return;
    if (t.for && t.for !== device.me) return;
    if (pendingReq("task", id)) { toast("Cette tâche attend déjà une validation."); return; }
    addRequest({ kind: "task", person: device.me, label: t.name, points: t.points, ref: id });
  });
}
function askReward(id) {
  if (isParent()) return;
  needMe(() => {
    const r = data.rewards.find(x => x.id === id); if (!r) return;
    if ((data.points[device.me] || 0) < r.points) { toast("Il te manque des points pour : " + r.desc); return; }
    if (pendingReq("reward", id, device.me)) { toast("Demande déjà envoyée."); return; }
    addRequest({ kind: "reward", person: device.me, label: r.desc, points: r.points, ref: id });
  });
}
function closeRequest(r, status, note) {
  r.status = status; r.note = note || ""; r.doneIso = new Date().toISOString();
  Sync.updateRequest(r);
}
function cancelRequestsFor(kind, ref, note) {
  data.requests.filter(r => r.status === "pending" && r.kind === kind && r.ref === ref).forEach(r => closeRequest(r, "refused", note));
}
function afterRequestChange() {
  saveData(data); renderTasks(); renderRewards(); renderRequests(); renderFamily(); renderStats();
}
function cancelRequest(id) {
  const r = data.requests.find(x => x.id === id);
  if (!r || r.status !== "pending") return;
  if (!isParent() && r.person !== device.me) return;
  closeRequest(r, "cancelled", "");
  afterRequestChange();
}
function approveRequest(id) {
  if (!requireParent()) return;
  const r = data.requests.find(x => x.id === id);
  if (!r || r.status !== "pending") return;
  const refuse = (note, msg) => { closeRequest(r, "refused", note); afterRequestChange(); toast(msg); };
  if (!data.members.some(m => m.name === r.person)) { refuse("Membre supprimé", "Ce membre n'existe plus : demande refusée."); return; }
  if (r.kind === "task") {
    runMissions();
    const t = data.tasks.find(x => x.id === r.ref);
    if (!t) { refuse("Tâche déjà validée ou supprimée", "Cette tâche n'existe plus : demande refusée."); return; }
    closeRequest(r, "approved", "");
    completeTask(t, r.person);
    afterRequestChange();
  } else {
    const rw = data.rewards.find(x => x.id === r.ref);
    if (!rw) { refuse("Récompense supprimée", "Cette récompense n'existe plus : demande refusée."); return; }
    if ((data.points[r.person] || 0) < rw.points) { toast(r.person + " n'a pas assez de points pour : " + rw.desc); return; }
    closeRequest(r, "approved", "");
    spendReward(r.person, rw);
    afterRequestChange();
  }
}
function refuseRequest(id) {
  if (!requireParent()) return;
  const r = data.requests.find(x => x.id === id);
  if (!r || r.status !== "pending") return;
  closeRequest(r, "refused", "");
  afterRequestChange();
  toast("Demande refusée.");
}
function renderRequests() {
  const list = document.getElementById("requestsList");
  if (!list) return;
  const P = isParent(), pend = data.requests.filter(r => r.status === "pending");
  const tab = document.querySelector('#tabbar button[data-tab="home"]');
  if (tab) {
    let b = tab.querySelector(".tbadge");
    if (P && pend.length) { if (!b) { b = document.createElement("b"); b.className = "tbadge"; tab.appendChild(b); } b.textContent = pend.length; }
    else if (b) b.remove();
  }
  const title = document.getElementById("requestsTitle"), sub = document.getElementById("requestsSub");
  if (P) {
    title.textContent = "À valider";
    sub.textContent = pend.length ? pend.length + " demande" + plural(pend.length) : "Rien en attente";
    list.innerHTML = pend.length ? pend.map(r => {
      const lab = r.kind === "task"
        ? `✅ <strong>${esc(r.person)}</strong> a fait : ${esc(r.label)} <small>+${r.points} pt${plural(r.points)}</small>`
        : `🎁 <strong>${esc(r.person)}</strong> veut : ${esc(r.label)} <small>−${r.points} pt${plural(r.points)}</small>`;
      return `<div class="req-row"><div>${lab}<small>${esc(r.date || "")}</small></div><div class="req-actions"><button class="btn btn-primary" data-act="ok" data-id="${esc(r.id)}">${r.kind === "task" ? "Valider" : "Accepter"}</button><button class="btn btn-danger" data-act="no" data-id="${esc(r.id)}">Refuser</button></div></div>`;
    }).join("") : '<div class="settings-item-meta">Aucune demande pour le moment.</div>';
  } else {
    const mine = data.requests.filter(r => r.person === device.me && r.status !== "cancelled").slice(-8).reverse();
    title.textContent = "Mes demandes";
    sub.textContent = device.me ? "Salut " + device.me + " !" : "";
    list.innerHTML = mine.length ? mine.map(r => {
      const st = r.status === "pending" ? '<span class="req-state-pending">⏳ en attente</span>'
        : r.status === "approved" ? '<span class="req-state-approved">✔ validée</span>'
        : `<span class="req-state-refused">✖ refusée</span>${r.note ? " <small>" + esc(r.note) + "</small>" : ""}`;
      const cancel = r.status === "pending" ? `<div class="req-actions"><button class="btn btn-secondary" data-act="cancel" data-id="${esc(r.id)}">Annuler</button></div>` : "";
      return `<div class="req-row"><div>${r.kind === "task" ? "✅" : "🎁"} ${esc(r.label)} <small>${st}</small></div>${cancel}</div>`;
    }).join("") : '<div class="settings-item-meta">Appuie sur « J\'ai terminé » dans Tâches, ou « Demander » dans Récompenses.</div>';
  }
}

