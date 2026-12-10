    // ---------- Données & stockage ----------
    const mkey = d => isNaN(d) ? "" : d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    const dkey = d => mkey(d) + "-" + String(d.getDate()).padStart(2, "0");
    const monthLabel = k => new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

    function checkMonth() {
      if (!isParent()) return;
      const cur = mkey(new Date());
      if (data.month === cur) return;
      const old = data.month, pts = {};
      data.history.forEach(h => { if (mkey(new Date(h.iso || "")) === old) pts[h.person] = (pts[h.person] || 0) + h.points; });
      const best = Math.max(0, ...Object.values(pts));
      if (best > 0) {
        const c = { month: old, label: monthLabel(old), names: Object.keys(pts).filter(n => pts[n] === best), points: best };
        data.heroes = [...data.heroes, c].slice(-12);
        data.pendingCongrats = c;
      }
      data.stats = { tasksDone: {}, penalties: {}, rewardsBought: {} };
      data.month = cur;
      saveData(data);
    }

    function maybeShowCongrats() {
      const w = document.getElementById("fq-welcome");
      if (!data.pendingCongrats || getComputedStyle(w).display !== "none") return;
      const c = data.pendingCongrats;
      if (isParent()) { data.pendingCongrats = null; saveData(data); }
      else { if (localStorage.getItem("fqCongratsSeen") === c.month) return; localStorage.setItem("fqCongratsSeen", c.month); }
      const o = document.createElement("div");
      o.className = "sheet";
      o.style.cssText = "align-items:center;justify-content:center;padding:1rem";
      o.innerHTML = `<div class="sheet-box" style="max-width:420px;border-radius:18px;text-align:center"><div style="font-size:3.2rem">🏆</div><h3>Héros de ${esc(c.label)}</h3><p style="font-size:1.3rem;margin:0">${esc(c.names.join(" & "))}</p><p>${c.points} points gagnés ! Les stats repartent à zéro, bonne chance pour le nouveau mois.</p><button class="btn btn-primary">Super !</button></div>`;
      o.onclick = e => { if (e.target === o || e.target.closest("button")) o.remove(); };
      document.body.appendChild(o);
    }

    const STORAGE_KEY = "familyBoardV2";

    const defaultData = {
      members: [],
      points: {},
      tasks: [],
      rewards: [],
      penalties: [],
      goals: [],
      autoTasks: [],
      stats: {
        tasksDone: {},
        penalties: {},
        rewardsBought: {}
      },
      calendar: {},
      history: [],
      requests: [],
      pin: "",
      pinSalt: "",
      pinLen: 0,
      _v: 0,
      heroes: [],
      month: mkey(new Date()),
      levels: structuredClone(DEFAULT_LEVELS),
      badges: structuredClone(DEFAULT_BADGES),
      missions: [],
      historyBase: {},
      rewardLog: [],
      missionDone: {},
      bonusDay: {},
      xpBase: 8,
      xpStep: 1.6,
    };
function showMainApp() {}
    function loadData() {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) { const d = structuredClone(defaultData); d.levelsV5 = true; d.xp = {}; return d; }
      try {
        return Object.assign(structuredClone(defaultData), JSON.parse(raw));
      } catch {
        return structuredClone(defaultData);
      }
    }

    function ensureIds() {
      let ch = false;
      if (!Array.isArray(data.requests)) { data.requests = []; ch = true; }
      data.tasks.forEach(t => { if (!t.id) { t.id = uid(); ch = true; } });
      data.rewards.forEach(r => { if (!r.id) { r.id = uid(); ch = true; } });
      return ch;
    }
    function saveData() {
      ensureIds();
      const mine = !Sync.applying && isParent();
      if (mine) data._v = Date.now();
      persistLocal();
      if (mine) Sync.schedulePush();
    }

    let data = loadData();
if (!data.history) data.history = [];
data.stats = Object.assign({ tasksDone: {}, penalties: {}, rewardsBought: {} }, data.stats);
{ const c1 = ensureIds(), c2 = migrateV5(); if (c1 || c2) persistLocal(); }

    // ---------- Utilitaires ----------
    function getLevel(xp) { const L = levelInfo(xp); return { level: L.level, title: L.title }; }

    function updateStatsForTask(person, done) {
      if (!data.stats.tasksDone[person]) data.stats.tasksDone[person] = 0;
      if (done) data.stats.tasksDone[person] += 1;
      else data.stats.tasksDone[person] = Math.max(0, data.stats.tasksDone[person] - 1);
    }

    function updateStatsForPenalty(person) {
      if (!data.stats.penalties[person]) data.stats.penalties[person] = 0;
      data.stats.penalties[person] += 1;
    }

    function updateStatsForReward(person) {
      if (!data.stats.rewardsBought[person]) data.stats.rewardsBought[person] = 0;
      data.stats.rewardsBought[person] += 1;
    }

