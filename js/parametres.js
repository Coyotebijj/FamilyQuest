    // ---------- Paramètres : Membres ----------
    function renderSettingsMembers() {
      const list = document.getElementById("settingsMembersList");
      list.innerHTML = "";
      data.members.forEach((m, index) => {
        const avatarClass = m.role === "parent" ? "avatar-parent" : "avatar-child";
        const item = document.createElement("div");
        item.className = "settings-item";
        item.innerHTML = `
          <div class="settings-item-main">
            <span class="avatar ${avatarClass}">${esc(m.name.charAt(0))}</span>
            <div>
              <div>${esc(m.name)}</div>
              <div class="settings-item-meta">${m.role === "parent" ? "Parent" : "Enfant"}</div>
            </div>
          </div>
          <div class="settings-actions">
            <button class="btn btn-secondary" data-action="editMember" data-arg="${index}">Modifier</button>
            <button class="btn btn-danger" data-action="deleteMember" data-arg="${index}">Supprimer</button>
          </div>
        `;
        list.appendChild(item);
      });
    }

    function addSettingsMember() {
  if (!requireParent()) return;
      const name = document.getElementById("settingsMemberNameInput").value.trim();
      const role = document.getElementById("settingsMemberRoleInput").value;
      if (!name) return;
      data.members.push({ name, role });
      if (!data.points[name]) data.points[name] = 0;
      if (!data.xp[name]) data.xp[name] = 0;
      saveData(data);
      renderFamily();
      renderSettingsMembers();
      populateMemberSelects();
      document.getElementById("settingsMemberNameInput").value = "";
    }

    function editMember(index) {
  if (!requireParent()) return;
      const m = data.members[index];
      const newName = prompt("Nouveau nom pour " + m.name, m.name);
      if (!newName) return;
      const oldName = m.name;
      m.name = newName;
      if (data.points[oldName] !== undefined) {
        data.points[newName] = data.points[oldName];
        delete data.points[oldName];
      }
      if (data.xp[oldName] !== undefined) { data.xp[newName] = data.xp[oldName]; delete data.xp[oldName]; }
      if (data.historyBase[oldName] !== undefined) { data.historyBase[newName] = data.historyBase[oldName]; delete data.historyBase[oldName]; }
      if (data.bonusDay[oldName] !== undefined) { data.bonusDay[newName] = data.bonusDay[oldName]; delete data.bonusDay[oldName]; }
      data.tasks.forEach(t => { if (t.for === oldName) t.for = newName; });
      Object.keys(data.missionDone).forEach(k => { const p = k.split("|"); if (p[1] === oldName) { p[1] = newName; data.missionDone[p.join("|")] = 1; delete data.missionDone[k]; } });
      ["tasks", "goals", "autoTasks", "penalties", "history", "requests"].forEach(k => data[k].forEach(x => { if (x.person === oldName) x.person = newName; }));
      ["tasksDone", "penalties", "rewardsBought"].forEach(k => {
        if (data.stats[k][oldName] !== undefined) { data.stats[k][newName] = data.stats[k][oldName]; delete data.stats[k][oldName]; }
      });
      renderAll();
      saveData(data);
      renderFamily();
      renderSettingsMembers();
      populateMemberSelects();
    }

    function deleteMember(index) {
  if (!requireParent()) return;
      const m = data.members[index];
      if (!confirm("Supprimer " + m.name + " ?")) return;
      data.members.splice(index, 1);
      delete data.points[m.name];
      delete data.xp[m.name];
      delete data.historyBase[m.name];
      data.requests.filter(r => r.status === "pending" && r.person === m.name).forEach(r => closeRequest(r, "refused", "Membre supprimé"));
      saveData(data);
      renderFamily();
      renderSettingsMembers();
      populateMemberSelects();
    }

    // ---------- Paramètres : Tâches automatiques ----------
    const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
    const freqLabel = t => t.freq === "daily" ? "chaque jour" : t.freq === "weekly" ? "chaque " + JOURS[t.dow] : "manuelle";

    // Date de la dernière échéance (aujourd'hui, ou le dernier jour de semaine choisi)
    function lastDue(t, now) {
      const d = new Date(now);
      if (t.freq === "weekly") d.setDate(d.getDate() - ((d.getDay() - t.dow + 7) % 7));
      return dkey(d);
    }

    // Crée les tâches récurrentes arrivées à échéance (sans doublon si l'ancienne n'est pas validée)
    function runRecurring() {
      if (!isParent()) return;
      runMissions();
      if (compactHistory()) saveData(data);
      const now = new Date();
      let changed = false;
      data.autoTasks.forEach(t => {
        if (t.freq !== "daily" && t.freq !== "weekly") return;
        const due = lastDue(t, now);
        if ((t.last || "") >= due) return;
        t.last = due;
        changed = true;
        if (!data.tasks.some(x => x.auto && x.name === t.name)) {
          data.tasks.push({ name: t.name, points: t.points, done: false, auto: true });
        }
      });
      if (changed) saveData(data);
    }

    function renderSettingsAutoTasks() {
      const list = document.getElementById("settingsAutoTasksList");
      list.innerHTML = "";
      data.autoTasks.forEach((t, index) => {
        const item = document.createElement("div");
        item.className = "settings-item";
        item.innerHTML = `
          <div class="settings-item-main">
            <div>
              <div><strong>${esc(t.name)}</strong></div>
              <div class="settings-item-meta">${t.points} pts · ${freqLabel(t)}</div>
            </div>
          </div>
          <div class="settings-actions">
            <button class="btn btn-secondary" data-action="editAutoTask" data-arg="${index}">Modifier</button>
            <button class="btn btn-danger" data-action="deleteAutoTask" data-arg="${index}">Supprimer</button>
          </div>
        `;
        list.appendChild(item);
      });
    }

    function addSettingsAutoTask() {
  if (!requireParent()) return;
      const name = document.getElementById("settingsAutoTaskNameInput").value.trim();
      const points = parseFloat(document.getElementById("settingsAutoTaskPointsInput").value);
      const freq = document.getElementById("settingsAutoFreq").value;
      const dow = +document.getElementById("settingsAutoDay").value;
      if (!name || !(points === 0.5 || (Number.isInteger(points) && points > 0))) {
        toast("Il faut un nom et des points (0,5 ou un nombre entier).");
        return;
      }
      const t = { name, points, freq, dow };
      const due = lastDue(t, new Date());
      t.last = due === dkey(new Date()) ? "" : due;   // jour d'échéance = aujourd'hui : créée tout de suite
      data.autoTasks.push(t);
      runRecurring();
      saveData(data);
      renderSettingsAutoTasks();
      renderTasks();
      document.getElementById("settingsAutoTaskNameInput").value = "";
      document.getElementById("settingsAutoTaskPointsInput").value = "";
    }

    function editAutoTask(index) {
  if (!requireParent()) return;
      const t = data.autoTasks[index];
      const newName = prompt("Nom de la tâche", t.name) || t.name;
      const newPoints = parseFloat(prompt("Points", t.points) || t.points);
      data.autoTasks[index] = { ...t, name: newName, points: newPoints };
      saveData(data);
      renderSettingsAutoTasks();
    }

    function deleteAutoTask(index) {
  if (!requireParent()) return;
      data.autoTasks.splice(index, 1);
      saveData(data);
      renderSettingsAutoTasks();
    }

    function generateAutoTasks() {
  if (!requireParent()) return;
      data.autoTasks.forEach(t => data.tasks.push({ name: t.name, points: t.points, done: false }));
      saveData(data);
      renderTasks();
      toast("Tâches automatiques générées.");
    }

    // ---------- Paramètres : Niveaux ----------
    function renderSettingsLevelsInfo() {
      const row = (kind, i, min, label, locked) => `
        <div class="settings-item lvl-row">
          <input type="number" min="${kind === "levels" ? 1 : 0}" ${kind === "levels" ? 'max="50" step="1"' : 'step="0.5"'} value="${min}" ${locked ? "disabled" : ""} data-kind="${kind}" data-i="${i}" data-f="min" aria-label="${kind === "levels" ? "Niveau de départ" : "XP minimum"}">
          <input type="text" value="${esc(label)}" data-kind="${kind}" data-i="${i}" data-f="label" aria-label="Nom">
          ${locked ? "" : `<button class="btn btn-danger" data-del="${kind}" data-i="${i}" aria-label="Supprimer">🗑</button>`}
        </div>`;
      document.getElementById("settingsLevelsInfo").innerHTML = data.levels.map((l, i) => row("levels", i, l.min, l.title, i === 0)).join("");
      document.getElementById("settingsBadgesInfo").innerHTML = data.badges.map((b, i) => row("badges", i, b.min, b.name, false)).join("");
      const xb = document.getElementById("xpBaseInput"), xs = document.getElementById("xpStepInput");
      if (xb) { xb.value = data.xpBase; xs.value = data.xpStep; }
    }

    function levelsChanged(e) {
  if (!requireParent()) return;
      const el = e.target, k = el.dataset.kind;
      if (!k) return;
      const item = data[k][+el.dataset.i];
      if (el.dataset.f === "min") {
        let v = parseFloat(el.value);
        if (isNaN(v) || v < 0) v = item.min;
        item.min = k === "levels" ? Math.min(MAX_LEVEL, Math.max(1, Math.round(v))) : v;
      } else if (k === "levels") {
        item.title = el.value.trim() || item.title;
      } else {
        item.name = el.value.trim() || item.name;
      }
      data.levels.sort((a, b) => a.min - b.min);
      data.badges.sort((a, b) => a.min - b.min);
      saveData(data);
      renderSettingsLevelsInfo();
      renderFamily();
    }

    function levelsClick(e) {
  if (!requireParent()) return;
      const b = e.target.closest("[data-del]");
      if (!b) return;
      data[b.dataset.del].splice(+b.dataset.i, 1);
      saveData(data);
      renderSettingsLevelsInfo();
      renderFamily();
    }

    function addLevelOrBadge(kind) {
  if (!requireParent()) return;
      const max = Math.max(0, ...data[kind].map(x => x.min));
      data[kind].push(kind === "levels"
        ? { min: Math.min(MAX_LEVEL, max + 5), title: "Nouveau titre" }
        : { min: max + 10, name: "Nouveau badge" });
      saveData(data);
      renderSettingsLevelsInfo();
      renderFamily();
    }

    // ---------- Paramètres : Réinitialisation ----------
    function resetData() {
  if (!requireParent()) return;
      if (!confirm("Réinitialiser toutes les données (sauf les membres) ?")) return;
      data.requests.filter(r => r.status === "pending").forEach(r => closeRequest(r, "refused", "Réinitialisation"));
      const pinCopy = { pin: data.pin, pinSalt: data.pinSalt, pinLen: data.pinLen }, reqCopy = data.requests;
      const membersCopy = structuredClone(data.members);
      const pointsCopy = structuredClone(data.points), xpCopy = structuredClone(data.xp), missionsCopy = structuredClone(data.missions), curve = [data.xpBase, data.xpStep];
      const levelsCopy = structuredClone(data.levels), badgesCopy = structuredClone(data.badges);
      data = structuredClone(defaultData);
      data.members = membersCopy;
      data.points = pointsCopy;
      data.xp = xpCopy; data.missions = missionsCopy; data.levelsV5 = true; [data.xpBase, data.xpStep] = curve;
      data.levels = levelsCopy;
      data.badges = badgesCopy;
      Object.assign(data, pinCopy); data.requests = reqCopy;
      saveData(data);
      renderAll();
      toast("Données réinitialisées (sauf membres).");
    }

    // ---------- Paramètres : Import / Export ----------
    function exportJson() {
  if (!requireParent()) return;
      const json = JSON.stringify(data, null, 2);
      (navigator.clipboard?.writeText(json) ?? Promise.reject()).then(() => {
        toast("Données copiées dans le presse-papiers.");
      }).catch(() => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
        a.download = "familiquest.json";
        a.click();
        toast("Sauvegarde téléchargée en fichier JSON.");
      });
    }

    function importJson() {
  if (!requireParent()) return;
      const raw = document.getElementById("importJsonTextarea").value.trim();
      if (!raw) return;
      try {
        const imported = JSON.parse(raw);
        if (!imported || !Array.isArray(imported.members)) throw new Error("format");
        const keepPin = { pin: data.pin, pinSalt: data.pinSalt, pinLen: data.pinLen }, keepReq = data.requests;
        data = Object.assign(structuredClone(defaultData), cleanImport(imported));
        if (keepPin.pin) Object.assign(data, keepPin); data.requests = keepReq;
        migrateV5();
        data.stats = Object.assign({ tasksDone: {}, penalties: {}, rewardsBought: {} }, data.stats);
        saveData(data);
        renderAll();
        document.getElementById("importJsonTextarea").value = "";
        toast("Données importées avec succès.");
      } catch {
        toast("JSON invalide.");
      }
    }

    // ---------- Sélecteurs de membres ----------
    function populateMemberSelects() {
      const selects = [
        document.getElementById("penaltyPersonInput"),
        document.getElementById("goalPersonInput")
      ];
      selects.forEach(sel => {
        sel.innerHTML = "";
        data.members.forEach(m => {
          const opt = document.createElement("option");
          opt.value = m.name;
          opt.textContent = m.name;
          sel.appendChild(opt);
        });
      });
    }

    // ---------- Panneau Paramètres : navigation ----------
    function setupSettingsPanel() {
      const overlay = document.getElementById("settingsOverlay");
      const openBtn = document.getElementById("openSettingsBtn");
      const closeBtn = document.getElementById("closeSettingsBtn");
      const navButtons = document.querySelectorAll(".settings-nav-btn");
      const sections = document.querySelectorAll(".settings-section");

      openBtn.addEventListener("click", () => {
        overlay.classList.add("active");
      });

      closeBtn.addEventListener("click", () => {
        overlay.classList.remove("active");
      });

      navButtons.forEach(btn => {
        btn.addEventListener("click", () => {
          navButtons.forEach(b => b.classList.remove("active"));
          btn.classList.add("active");
          const target = btn.dataset.section;
          sections.forEach(sec => {
            sec.classList.toggle("active", sec.id === target);
          });
        });
      });
    }


// sauvegarde importée : aucun texte ne peut former du HTML, les champs chiffrés restent des nombres
function cleanImport(v, key = "") {
  const numeric = /^(points|xp|min|dow|pinLen|xpBase|xpStep|_v|tasksDone|rewardsBought)$/.test(key);
  const text = t => String(t).replace(/</g, "‹").replace(/>/g, "›").replace(/"/g, "”");
  if (Array.isArray(v)) return v.map(x => cleanImport(x));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [text(k), numeric ? Number(x) || 0 : cleanImport(x, k)]));
  if (numeric) return Number(v) || 0;
  return typeof v === "string" ? text(v) : v;
}
