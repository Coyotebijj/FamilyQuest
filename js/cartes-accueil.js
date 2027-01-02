// ===== Phase 1 : cartes (remplacent les tableaux) =====
const ptsChip = (n, minus) => `<span class="pts${minus ? " minus" : ""}">${minus ? "−" : "+"}${n} pt${plural(n)}</span>`;
const emptyMsg = t => `<div class="empty">${t}</div>`;
const avatarOf = m => `<span class="avatar ${m.role === "parent" ? "avatar-parent" : "avatar-child"}">${esc(m.name.charAt(0))}</span>`;
const greeting = () => { const h = new Date().getHours(); return h >= 18 || h < 4 ? "Bonsoir" : "Bonjour"; };

function taskCard(t, index, compact) {
  const P = isParent(), req = pendingReq("task", t.id);
  const tag = t.mission ? `<div class="item-sub">🎯 Mission du jour · ${esc(t.for)}</div>` : "";
  const sub = tag + (req ? `<div class="item-sub">⏳ ${esc(req.person)} a terminé · à valider</div>` : "");
  let actions;
  if (P) {
    actions = `<button class="btn btn-primary" data-action="toggleTaskDone" data-arg="${index}">✅ Valider</button>` + (compact ? "" :
      `<button class="btn btn-secondary" data-action="editTask" data-arg="${index}">✏️ Modifier</button>
       <button class="btn btn-secondary" data-action="duplicateTask" data-arg="${index}">Dupliquer</button>
       <button class="btn btn-danger" data-action="deleteTask" data-arg="${index}">Supprimer</button>`);
  } else if (req) {
    actions = `<div class="req-state-pending item-wait">⏳ En attente de validation</div>`;
  } else {
    actions = `<button class="btn btn-primary" data-action="askTask" data-arg="${esc(t.id)}">✅ J'ai terminé</button>`;
  }
  return `<div class="item"><div class="item-top"><div><div class="item-title">${esc(t.name)}</div>${sub}</div>${ptsChip(t.points)}</div><div class="item-actions">${actions}</div></div>`;
}

function validPts(v) { return v === 0.5 || (Number.isInteger(v) && v > 0); }
function editDialog(title, fields, onSave) {
  dialog(`<h3>${esc(title)}</h3>` + fields.map(f => `<input class="fq-field" data-f="${f.k}" ${f.num ? 'type="number" inputmode="decimal" min="0.5" step="0.5"' : 'type="text" maxlength="80"'} value="${esc(f.v)}" placeholder="${esc(f.label)}" aria-label="${esc(f.label)}">`).join("")
    + `<div class="fq-err"></div><button class="btn btn-primary" data-ok>Enregistrer</button><button class="btn btn-secondary" data-cancel>Annuler</button>`, (box, close) => {
    const err = box.querySelector(".fq-err");
    box.querySelector("[data-cancel]").onclick = close;
    box.querySelector("[data-ok]").onclick = () => {
      const vals = {}; box.querySelectorAll("[data-f]").forEach(i => { vals[i.dataset.f] = i.value.trim(); });
      const msg = onSave(vals);
      if (msg) err.textContent = msg; else close();
    };
  });
}
function editTask(index) {
  if (!requireParent()) return;
  const t = data.tasks[index]; if (!t) return;
  editDialog("Modifier la tâche", [{ k: "name", label: "Nom de la tâche", v: t.name }, { k: "pts", label: "Points", v: t.points, num: true }], v => {
    const pts = parseFloat(v.pts);
    if (!v.name) return "Donne un nom à la tâche.";
    if (!validPts(pts)) return "Points : 0,5 ou un nombre entier.";
    t.name = v.name; t.points = pts;
    data.requests.filter(r => r.status === "pending" && r.kind === "task" && r.ref === t.id).forEach(r => { r.label = t.name; r.points = t.points; });
    saveData(data); renderTasks(); renderRequests(); renderStats(); toast("Tâche modifiée ✏️");
  });
}
function editReward(index) {
  if (!requireParent()) return;
  const r = data.rewards[index]; if (!r) return;
  editDialog("Modifier la récompense", [{ k: "desc", label: "Description", v: r.desc }, { k: "pts", label: "Points requis", v: r.points, num: true }], v => {
    const pts = parseFloat(v.pts);
    if (!v.desc) return "Donne une description.";
    if (!validPts(pts)) return "Points : 0,5 ou un nombre entier.";
    r.desc = v.desc; r.points = pts;
    data.requests.filter(q => q.status === "pending" && q.kind === "reward" && q.ref === r.id).forEach(q => { q.label = r.desc; q.points = r.points; });
    saveData(data); renderRewards(); renderRequests(); toast("Récompense modifiée ✏️");
  });
}

function rewardCard(r, index) {
  const P = isParent(), me = meValid() ? device.me : null, pts = me ? (data.points[me] || 0) : 0;
  let actions = "", sub = "";
  if (P) {
    actions = `<button class="btn btn-primary" data-action="buyReward" data-arg="${index}">Acheter</button>
      <button class="btn btn-secondary" data-action="editReward" data-arg="${index}">✏️ Modifier</button>
      <button class="btn btn-danger" data-action="deleteReward" data-arg="${index}">Supprimer</button>`;
  } else if (me && pendingReq("reward", r.id, me)) {
    actions = `<div class="req-state-pending item-wait">⏳ En attente d'accord</div>`;
  } else if (me && pts < r.points) {
    const k = r.points - pts;
    sub = `<div class="xp"><i style="width:${Math.round(pts / r.points * 100)}%"></i></div><div class="item-sub">Il te manque ${k} pt${plural(k)}</div>`;
  } else {
    actions = `<button class="btn btn-primary" data-action="askReward" data-arg="${esc(r.id)}">🎁 Demander</button>`;
  }
  return `<div class="item"><div class="item-top"><div class="item-title">${esc(r.desc)}</div><span class="pts">${r.points} pt${plural(r.points)}</span></div>${sub}${actions ? `<div class="item-actions">${actions}</div>` : ""}</div>`;
}

function renderFamily() {
  const box = document.getElementById("familyList");
  box.innerHTML = data.members.length ? data.members.map(m => {
    const pts = data.points[m.name] || 0, xp = xpOf(m.name);
    const badges = data.badges.filter(b => xp >= b.min).map(b => `<span class="badge">${esc(b.name)}</span>`).join("");
    return `<div class="item${m.name === device.me && !isParent() ? " me" : ""}">
      <div class="item-top"><div class="who">${avatarOf(m)}<div><div class="item-title">${esc(m.name)}</div><div class="item-sub">${m.role === "parent" ? "Parent" : "Enfant"} · ${fmtN(xp)} XP</div></div></div>
      <span class="pts big">${fmtN(pts)} pt${plural(pts)}</span></div>
      ${levelCell(xp)}${badges ? `<div class="badges-row">${badges}</div>` : ""}</div>`;
  }).join("") : emptyMsg("Aucun membre pour l'instant.");
  renderHome();
}

function renderTasks() {
  document.getElementById("tasksTitle").textContent = isParent() ? "Gestion des tâches" : "Mes tâches";
  const box = document.getElementById("tasksList");
  const vt = visibleTasks();
  box.innerHTML = vt.length ? vt.map(x => taskCard(x.t, x.i, false)).join("") : emptyMsg("Aucune tâche pour le moment 🎉");
  renderHome();
}

function renderRewards() {
  document.getElementById("shopTitle").textContent = isParent() ? "Récompenses & sanctions" : "Récompenses";
  const box = document.getElementById("rewardsList");
  box.innerHTML = data.rewards.length ? data.rewards.map((r, i) => rewardCard(r, i)).join("") : emptyMsg("Aucune récompense pour le moment.");
  renderHome();
}

function renderPenalties() {
  const box = document.getElementById("penaltiesList");
  box.innerHTML = data.penalties.length ? data.penalties.map(p =>
    `<div class="item row"><div><div class="item-title">${esc(p.person)}</div><div class="item-sub">${esc(p.reason)}</div></div>${ptsChip(p.points, true)}</div>`
  ).join("") : emptyMsg("Aucune sanction.");
}

function renderGoals() {
  const P = isParent(), box = document.getElementById("goalsList");
  box.innerHTML = data.goals.length ? data.goals.map((g, i) =>
    `<div class="item"><div class="item-top"><div><div class="item-title">${esc(g.text)}</div><div class="item-sub">${esc(g.person)}</div></div>
      <span class="goal-state${g.done ? " ok" : ""}">${g.done ? "✔ Atteint" : "En cours"}</span></div>
      ${P ? `<div class="item-actions"><button class="btn btn-secondary" data-action="toggleGoalDone" data-arg="${i}">${g.done ? "Annuler" : "✅ Valider"}</button>
      <button class="btn btn-danger" data-action="deleteGoal" data-arg="${i}">Supprimer</button></div>` : ""}</div>`
  ).join("") : emptyMsg("Aucun objectif cette semaine.");
}

// ===== Écran d'accueil =====
function renderHome() {
  const hero = document.getElementById("homeHeroBody");
  if (!hero) return;
  const P = isParent(), me = meValid() ? device.me : null;
  if (P) {
    const n = data.requests.filter(r => r.status === "pending").length;
    hero.innerHTML = `<div class="hero-hello">${greeting()} 👋</div>
      <div class="hero-line">${n ? `<strong>${n}</strong> demande${plural(n)} à valider` : "Tout est à jour ✨"}</div>
      <div class="item-sub">${data.tasks.length} tâche${plural(data.tasks.length)} en cours</div>`;
  } else if (me) {
    const pts = data.points[me] || 0, xp = xpOf(me), nb = nextBadge(xp);
    hero.innerHTML = `<div class="hero-hello">${greeting()} ${esc(me)} ! 👋</div>
      <div class="hero-points">${fmtN(pts)} <small>point${plural(pts)} à dépenser</small></div>${levelCell(xp)}${nb ? `<div class="item-sub" style="margin-top:.4rem">${nb}</div>` : ""}`;
  } else {
    hero.innerHTML = `<div class="hero-hello">${greeting()} 👋</div><div class="item-sub">Bienvenue dans ${esc(data.clanName || "FamiliQuest")}.</div>`;
  }

  // Tâches du jour
  const tasks = visibleTasks().filter(x => !x.t.mission), shown = tasks.slice(0, 4);
  document.getElementById("homeTasksSub").textContent = tasks.length ? tasks.length + " à faire" : "";
  document.getElementById("homeTasks").innerHTML = (shown.length ? shown.map(x => taskCard(x.t, x.i, true)).join("") : emptyMsg("Aucune tâche aujourd'hui 🎉"))
    + (tasks.length > shown.length ? `<button class="btn btn-secondary more-btn" data-go="tasks">Voir toutes les tâches (${tasks.length})</button>` : "");

  renderHomeMissions();

  // Classement familial
  const pool = data.members.filter(m => m.role === "child");
  const rows = (pool.length ? pool : data.members).map(m => ({ m, pts: xpOf(m.name) })).sort((a, b) => b.pts - a.pts);
  const max = Math.max(...rows.map(x => x.pts), 1);
  document.getElementById("homeRank").innerHTML = rows.length ? rows.map((x, i) =>
    `<div class="rank-row${x.m.name === me ? " me" : ""}"><span class="rank-medal">${["🥇", "🥈", "🥉"][i] || i + 1}</span>${avatarOf(x.m)}
      <div class="rank-main"><div class="rank-name">${esc(x.m.name)}${x.m.name === me ? " (toi)" : ""}</div><div class="xp"><i style="width:${Math.round(x.pts / max * 100)}%"></i></div></div>
      <strong class="rank-pts">${fmtN(x.pts)} XP</strong></div>`).join("") : emptyMsg("Aucun membre pour l'instant.");

  // Récompenses disponibles
  const myPts = me ? (data.points[me] || 0) : null;
  const sorted = [...data.rewards].sort((a, b) => a.points - b.points);
  const avail = myPts === null ? sorted : sorted.filter(r => r.points <= myPts);
  const list = (avail.length ? avail : sorted).slice(0, 3);
  document.getElementById("homeRewardsSub").textContent = myPts === null ? "" : (avail.length ? avail.length + " accessible" + plural(avail.length) : "Continue, ça vient !");
  document.getElementById("homeRewards").innerHTML = (list.length ? list.map(r => rewardCard(r, data.rewards.indexOf(r))).join("") : emptyMsg("Aucune récompense pour le moment."))
    + (data.rewards.length > list.length ? `<button class="btn btn-secondary more-btn" data-go="shop">Voir toutes les récompenses (${data.rewards.length})</button>` : "");
}

