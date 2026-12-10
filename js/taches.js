    // ---------- Rendu Tâches ----------
    function addTask() {
  if (!requireParent()) return;
  const name = document.getElementById("taskNameInput").value.trim();
  const points = parseFloat(document.getElementById("taskPointsInput").value);

  if (!(points === 0.5 || (Number.isInteger(points) && points > 0))) {
    toast("Tu peux seulement mettre 0,5 ou un nombre entier.");
    return;
  }

      if (!name || !points) return;

      data.tasks.push({ name, points, done: false });
      saveData(data);
      renderTasks();
      renderStats();
      document.getElementById("taskNameInput").value = "";
      document.getElementById("taskPointsInput").value = "";
    }

function toggleTaskDone(index) {
  if (!requireParent()) return;
  const t = data.tasks[index];
  if (!t) return;
  if (t.mission && t.for) completeTask(t, t.for);
  else pickMember("Qui a fait : " + t.name + " ?", person => completeTask(t, person));
}

// Valide une tâche pour une personne (par le parent, ou à l'acceptation d'une demande d'enfant)
function completeTask(t, person) {
  if (!requireParent()) return false;
  const i = data.tasks.indexOf(t);
  if (i < 0) return false;
  const iso = new Date().toISOString();
  data.points[person] = (data.points[person] || 0) + t.points;
  data.xp[person] = xpOf(person) + t.points;
  data.history.push({
    name: t.name, person, points: t.points, xp: t.points, iso,
    date: new Date().toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })
  });
  updateStatsForTask(person, true);
  data.tasks.splice(i, 1);
  let bonus = false;
  if (t.mission) { data.missionDone[t.day + "|" + t.for + "|" + t.mid] = 1; bonus = awardDailyBonus(t.for, t.day); }
  saveData(data);
  renderFamily(); renderTasks(); renderHistory(); renderStats(); renderCalendar();
  toast(`+${t.points} pt${t.points > 1 ? "s" : ""} pour ${person}` + (bonus ? ` · 🌟 +${DAILY_BONUS_XP} XP bonus !` : ""), "Annuler", () => undoTask(t, person, iso, i, bonus));
  return true;
}

function undoTask(t, person, iso, i, bonus) {
  if (!requireParent()) return;
  const h = data.history.findIndex(x => x.iso === iso);
  if (h < 0) return;
  data.history.splice(h, 1);
  data.points[person] = Math.max(0, (data.points[person] || 0) - t.points);
  data.xp[person] = Math.max(0, xpOf(person) - t.points);
  if (t.mission) { if (bonus) undoDailyBonus(t.for, t.day); delete data.missionDone[t.day + "|" + t.for + "|" + t.mid]; }
  updateStatsForTask(person, false);
  data.tasks.splice(Math.min(i, data.tasks.length), 0, t);
  saveData(data);
  renderFamily(); renderTasks(); renderHistory(); renderStats(); renderCalendar();
}

    function deleteTask(index) {
  if (!requireParent()) return;
      const t = data.tasks[index];
      if (!t) return;
      cancelRequestsFor("task", t.id, "Tâche supprimée");
      if (t.done) {
        data.points[t.person] = Math.max(0, (data.points[t.person] || 0) - t.points);
        updateStatsForTask(t.person, false);
      }
      data.tasks.splice(index, 1);
      saveData(data);
      renderFamily();
      renderTasks();
      renderStats();
    }

    function duplicateTask(index) {
  if (!requireParent()) return;
      const t = data.tasks[index];
      data.tasks.push({ ...t, id: uid(), done: false, mission: false, for: "", mid: "", day: "" });
      saveData(data);
      renderTasks();
    }

