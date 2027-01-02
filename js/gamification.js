// ===== Phase 5 : gamification (XP, niveaux 1 à 50, badges, missions quotidiennes) =====
const MAX_LEVEL = 50;
const DAILY_BONUS_XP = 5;
const DEFAULT_LEVELS = [
  { min: 1, title: "Débutant" }, { min: 5, title: "Apprenti du foyer" }, { min: 10, title: "Super aide" },
  { min: 20, title: "Pilier du foyer" }, { min: 30, title: "Héros du foyer" }, { min: 45, title: "Légende du foyer" }
];
const DEFAULT_BADGES = [
  { min: 20, name: "Ranger débutant" }, { min: 100, name: "Super assistant" },
  { min: 400, name: "Maître du ménage" }, { min: 1200, name: "Héros familial" }
];
const fmtN = n => Math.round(n * 10) / 10;
const xpOf = name => (data.xp && data.xp[name]) || 0;
// XP nécessaire pour passer du niveau n au niveau n+1 (réglable dans les paramètres)
const xpNeed = n => Math.max(1, Math.round((data.xpBase || 8) + (data.xpStep ?? 1.6) * (n - 1)));
function levelInfo(xp) {
  let lvl = 1, rest = Math.max(0, xp);
  while (lvl < MAX_LEVEL && rest >= xpNeed(lvl)) { rest -= xpNeed(lvl); lvl++; }
  const max = lvl >= MAX_LEVEL, need = max ? 0 : xpNeed(lvl);
  return { level: lvl, into: rest, need, max, pct: max ? 100 : Math.floor(rest / need * 100), title: titleFor(lvl) };
}
function titleFor(lvl) {
  const L = [...data.levels].sort((a, b) => a.min - b.min);
  let t = L[0] ? L[0].title : "";
  L.forEach(l => { if (lvl >= l.min) t = l.title; });
  return t;
}
const levelAtXp = xp => levelInfo(xp).level;
function levelCell(xp) {
  const L = levelInfo(xp);
  const txt = L.max ? "Niveau max 🏆" : fmtN(L.into) + " / " + L.need + " XP";
  return `<div class="lvl"><span class="badge badge-level">Niveau ${L.level} · ${esc(L.title)}</span><div class="xp"><i style="width:${L.pct}%"></i></div><small>${txt}</small></div>`;
}
function nextBadge(xp) {
  const b = [...data.badges].sort((a, c) => a.min - c.min).find(x => x.min > xp);
  return b ? `🏅 Prochain badge : ${esc(b.name)} (encore ${fmtN(b.min - xp)} XP)` : "";
}
// Anciennes données (avant la phase 5) : les points gagnés deviennent de l'XP, les paliers deviennent des niveaux
function migrateV5() {
  let ch = false;
  if (!data.xp || typeof data.xp !== "object") {
    data.xp = {};
    const sums = {};
    (data.history || []).forEach(h => { sums[h.person] = (sums[h.person] || 0) + (h.points || 0); });
    (data.members || []).forEach(m => { data.xp[m.name] = Math.max(data.points[m.name] || 0, sums[m.name] || 0); });
    ch = true;
  }
  if (!data.levelsV5) {
    const oldL = JSON.stringify(data.levels.map(l => [l.min, l.title]));
    if (oldL === JSON.stringify([[0, "Débutant"], [10, "Apprenti du foyer"], [25, "Super aide"], [40, "Pilier du foyer"], [60, "Héros du foyer"]])) data.levels = structuredClone(DEFAULT_LEVELS);
    else data.levels = data.levels.map(l => ({ ...l, min: Math.max(1, levelAtXp(l.min)) }));
    data.levels.sort((a, b) => a.min - b.min);
    if (data.levels[0]) data.levels[0].min = 1;
    const oldB = JSON.stringify(data.badges.map(b => [b.min, b.name]));
    if (oldB === JSON.stringify([[10, "Assidu"], [25, "Fiable"], [40, "Exemplaire"], [60, "Héros"]])) data.badges = structuredClone(DEFAULT_BADGES);
    data.levelsV5 = true; ch = true;
  }
  ["missions", "rewardLog"].forEach(k => { if (!Array.isArray(data[k])) { data[k] = []; ch = true; } });
  ["missionDone", "bonusDay", "historyBase"].forEach(k => { if (!data[k] || typeof data[k] !== "object") { data[k] = {}; ch = true; } });
  return ch;
}

// ----- missions quotidiennes -----
function missionProgress(person, day) {
  const left = data.tasks.filter(t => t.mission && t.for === person && t.day === day).length;
  const done = Object.keys(data.missionDone).filter(k => k.startsWith(day + "|" + person + "|")).length;
  return { left, done, total: left + done };
}
// Chaque jour, une mission par enfant (celles non faites la veille disparaissent, sauf si une validation est en attente)
function runMissions() {
  if (!device.set) return;
  const today = dkey(new Date());
  let ch = false;
  const before = data.tasks.length;
  data.tasks = data.tasks.filter(t => !(t.mission && t.day && t.day < today && !pendingReq("task", t.id)));
  if (data.tasks.length !== before) ch = true;
  Object.keys(data.missionDone).forEach(k => { if (k.split("|")[0] < today) { delete data.missionDone[k]; ch = true; } });
  data.members.filter(m => m.role === "child").forEach(k => data.missions.forEach(ms => {
    if (data.tasks.some(t => t.mission && t.day === today && t.for === k.name && t.mid === ms.id)) return;
    if (data.missionDone[today + "|" + k.name + "|" + ms.id]) return;
    data.tasks.push({ id: "m|" + today + "|" + k.name + "|" + ms.id, name: ms.name, points: ms.points, done: false, mission: true, mid: ms.id, for: k.name, day: today });
    ch = true;
  }));
  if (ch) saveData(data);
}
// +5 XP quand toutes les missions du jour d'un enfant sont validées
function awardDailyBonus(person, day) {
  if (!requireParent()) return false;
  if (!day || data.bonusDay[person] === day) return false;
  const p = missionProgress(person, day);
  if (p.left > 0 || p.done === 0) return false;
  data.xp[person] = xpOf(person) + DAILY_BONUS_XP;
  data.history.push({ name: "🌟 Bonus missions du jour", person, points: 0, xp: DAILY_BONUS_XP, bonus: true, iso: new Date().toISOString(),
    date: new Date().toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) });
  data.bonusDay[person] = day;
  return true;
}
function undoDailyBonus(person, day) {
  if (!requireParent()) return;
  if (data.bonusDay[person] !== day) return;
  data.xp[person] = Math.max(0, xpOf(person) - DAILY_BONUS_XP);
  for (let i = data.history.length - 1; i >= 0; i--) { const h = data.history[i]; if (h.bonus && h.person === person) { data.history.splice(i, 1); break; } }
  delete data.bonusDay[person];
}
function renderHomeMissions() {
  const card = document.getElementById("homeMissionsCard"), box = document.getElementById("homeMissions");
  if (!card) return;
  const P = isParent(), me = meValid() ? device.me : null, today = dkey(new Date());
  if (!data.missions.length || (!P && !me)) { card.classList.add("no-data"); return; }
  card.classList.remove("no-data");
  const sub = document.getElementById("homeMissionsSub");
  if (P) {
    const kids = data.members.filter(m => m.role === "child");
    sub.textContent = "Bonus +" + DAILY_BONUS_XP + " XP";
    box.innerHTML = kids.length ? kids.map(k => {
      const mp = missionProgress(k.name, today), pct = mp.total ? Math.round(mp.done / mp.total * 100) : 0;
      return `<div class="rank-row">${avatarOf(k)}<div class="rank-main"><div class="rank-name">${esc(k.name)} · ${mp.done}/${mp.total}</div><div class="xp"><i style="width:${pct}%"></i></div></div><strong>${data.bonusDay[k.name] === today ? "🌟" : ""}</strong></div>`;
    }).join("") : emptyMsg("Aucun enfant dans la famille.");
    return;
  }
  const mp = missionProgress(me, today), pct = mp.total ? Math.round(mp.done / mp.total * 100) : 0;
  sub.textContent = mp.done + "/" + mp.total;
  const mine = data.tasks.map((t, i) => ({ t, i })).filter(x => x.t.mission && x.t.for === me && x.t.day === today);
  const got = data.bonusDay[me] === today;
  box.innerHTML = mp.total === 0 ? emptyMsg("Pas de mission aujourd'hui.") :
    `<div class="xp"><i style="width:${pct}%"></i></div>
     <div class="item-sub" style="margin:.4rem 0 .6rem">${got ? "🌟 Bonus du jour gagné : +" + DAILY_BONUS_XP + " XP !" : "🌟 Termine toutes tes missions : +" + DAILY_BONUS_XP + " XP bonus"}</div>
     <div class="cards">${mine.map(x => taskCard(x.t, x.i, true)).join("") || emptyMsg("Bravo, toutes tes missions sont faites ! 🎉")}</div>`;
}
function visibleTasks() {
  const me = meValid() ? device.me : null;
  return data.tasks.map((t, i) => ({ t, i })).filter(x => isParent() || !x.t.for || x.t.for === me)
    .sort((a, b) => (b.t.mission ? 1 : 0) - (a.t.mission ? 1 : 0));
}
// Niveau gagné / badge débloqué : l'enfant le voit, même si le parent a validé pendant son absence
function notifyProgress() {
  if (!device.set || isParent() || !meValid()) return;
  const xp = xpOf(device.me), L = levelInfo(xp), bd = data.badges.filter(b => xp >= b.min).map(b => b.name);
  const key = "fqProg:" + device.me;
  let st = null; try { st = JSON.parse(localStorage.getItem(key)); } catch { }
  localStorage.setItem(key, JSON.stringify({ lv: L.level, bd }));
  if (!st) return;
  const msgs = [];
  if (L.level > st.lv) msgs.push("🆙 Niveau " + L.level + " ! " + L.title);
  bd.filter(n => !st.bd.includes(n)).forEach(n => msgs.push("🏅 Nouveau badge : " + n));
  const base = document.querySelector(".reward-animation") ? 1400 : 0;
  msgs.forEach((m, i) => { notify(m, "", "progress-" + i); setTimeout(() => showRewardAnimation(m), base + i * 1500); });
}

// ----- réglages : missions et courbe d'XP -----
function renderSettingsMissions() {
  const list = document.getElementById("settingsMissionsList");
  if (!list) return;
  list.innerHTML = data.missions.length ? data.missions.map((m, i) =>
    `<div class="settings-item"><div class="settings-item-main"><div><div><strong>${esc(m.name)}</strong></div><div class="settings-item-meta">${m.points} pt${plural(m.points)} · pour chaque enfant, chaque jour</div></div></div>
     <div class="settings-actions"><button class="btn btn-secondary" data-action="editMission" data-arg="${i}">Modifier</button><button class="btn btn-danger" data-action="deleteMission" data-arg="${i}">Supprimer</button></div></div>`
  ).join("") : '<div class="settings-item-meta">Aucune mission pour le moment.</div>';
}
function afterMissionChange() { runMissions(); saveData(data); renderSettingsMissions(); renderTasks(); renderHome(); }
function addMission() {
  if (!requireParent()) return;
  const name = document.getElementById("missionNameInput").value.trim(), pts = parseFloat(document.getElementById("missionPointsInput").value);
  if (!name || !validPts(pts)) { toast("Il faut un nom et des points (0,5 ou un nombre entier)."); return; }
  data.missions.push({ id: uid(), name, points: pts });
  document.getElementById("missionNameInput").value = ""; document.getElementById("missionPointsInput").value = "";
  afterMissionChange();
}
function addExampleMissions() {
  if (!requireParent()) return;
  ["Ranger sa chambre", "Mettre la table", "Préparer son sac"].forEach(n => { if (!data.missions.some(m => m.name === n)) data.missions.push({ id: uid(), name: n, points: 1 }); });
  afterMissionChange();
  toast("Missions d'exemple ajoutées 🎯");
}
function editMission(i) {
  if (!requireParent()) return;
  const m = data.missions[i]; if (!m) return;
  editDialog("Modifier la mission", [{ k: "name", label: "Nom de la mission", v: m.name }, { k: "pts", label: "Points", v: m.points, num: true }], v => {
    const pts = parseFloat(v.pts);
    if (!v.name) return "Donne un nom à la mission.";
    if (!validPts(pts)) return "Points : 0,5 ou un nombre entier.";
    m.name = v.name; m.points = pts;
    data.tasks.filter(t => t.mission && t.mid === m.id).forEach(t => { t.name = m.name; t.points = m.points; });
    afterMissionChange();
  });
}
function deleteMission(i) {
  if (!requireParent()) return;
  const m = data.missions[i]; if (!m) return;
  data.tasks.filter(t => t.mission && t.mid === m.id).forEach(t => cancelRequestsFor("task", t.id, "Mission supprimée"));
  data.tasks = data.tasks.filter(t => !(t.mission && t.mid === m.id));
  data.missions.splice(i, 1);
  afterMissionChange();
}
function setXpCurve() {
  if (!requireParent()) return;
  const b = parseFloat(document.getElementById("xpBaseInput").value), s = parseFloat(document.getElementById("xpStepInput").value);
  if (!(b >= 1 && b <= 100) || !(s >= 0 && s <= 20)) { toast("XP du niveau 2 : 1 à 100 · augmentation : 0 à 20."); renderSettingsLevelsInfo(); return; }
  data.xpBase = b; data.xpStep = s;
  saveData(data); renderSettingsLevelsInfo(); renderFamily();
}

