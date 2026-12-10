    // ---------- Récompenses ----------
    function addReward() {
  if (!requireParent()) return;
  const points = parseFloat(document.getElementById("rewardPointsInput").value);
  const desc = document.getElementById("rewardDescInput").value.trim();

  // Autoriser seulement 0,5 ou un entier
  if (!(points === 0.5 || (Number.isInteger(points) && points > 0))) {
    toast("Tu peux seulement mettre 0,5 ou un nombre entier.");
    return;
  }

  if (desc === "") return;

  data.rewards.push({ points, desc });
  saveData(data);
  renderRewards();

  document.getElementById("rewardPointsInput").value = "";
  document.getElementById("rewardDescInput").value = "";
}

    function deleteReward(index) {
  if (!requireParent()) return;
      const rw = data.rewards[index];
      if (rw) cancelRequestsFor("reward", rw.id, "Récompense supprimée");
      data.rewards.splice(index, 1);
      saveData(data);
      renderRewards();
    }

    function spendReward(person, r) {
      if (!requireParent()) return;
      data.points[person] = Math.max(0, (data.points[person] || 0) - r.points);
      updateStatsForReward(person);
      data.rewardLog.push({ reward: r.desc, rid: r.id, person, points: r.points, iso: new Date().toISOString() });
      saveData(data);
      renderFamily(); renderStats(); renderRewards();
      showRewardAnimation(person + " a acheté : " + r.desc);
    }

    function buyReward(index) {
      if (!requireParent()) return;
      const r = data.rewards[index];
      pickMember("Qui achète : " + r.desc + " ?", person => {
        if ((data.points[person] || 0) < r.points) {
          toast(person + " n'a pas assez de points.");
          return;
        }
        spendReward(person, r);
      });
    }

    // ---------- Sanctions ----------
    function addPenalty() {
  if (!requireParent()) return;
  const person = document.getElementById("penaltyPersonInput").value;
  const points = parseFloat(document.getElementById("penaltyPointsInput").value);
  const reason = document.getElementById("penaltyReasonInput").value.trim();

  // Autoriser seulement 0,5 ou un entier
  if (!(points === 0.5 || (Number.isInteger(points) && points > 0))) {
    toast("Tu peux seulement mettre 0,5 ou un nombre entier.");
    return;
  }

  if (!person || reason === "") return;

  data.penalties.push({ person, points, reason, iso: new Date().toISOString() });
  data.points[person] = Math.max(0, (data.points[person] || 0) - points);
  updateStatsForPenalty(person);
  saveData(data);
  renderFamily();
  renderPenalties();
  renderStats();

  document.getElementById("penaltyPointsInput").value = "";
  document.getElementById("penaltyReasonInput").value = "";
}

    // ---------- Objectifs ----------
    function addGoal() {
  if (!requireParent()) return;
      const person = document.getElementById("goalPersonInput").value;
      const text = document.getElementById("goalTextInput").value.trim();
      if (!person || !text) return;
      data.goals.push({ person, text, done: false });
      saveData(data);
      renderGoals();
      document.getElementById("goalTextInput").value = "";
    }

    function toggleGoalDone(index) {
  if (!requireParent()) return;
      const g = data.goals[index];
      g.done = !g.done;
      saveData(data);
      renderGoals();
    }

    function deleteGoal(index) {
  if (!requireParent()) return;
      data.goals.splice(index, 1);
      saveData(data);
      renderGoals();
    }

