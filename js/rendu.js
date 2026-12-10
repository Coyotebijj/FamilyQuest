    // ---------- Rendu global ----------
    function renderAll() {
      renderFamily();
      renderTasks();
      renderRewards();
      renderPenalties();
      renderGoals();
      renderCalendar();
      renderStats();
      renderSettingsMembers();
      renderSettingsAutoTasks();
      renderSettingsLevelsInfo();
      populateMemberSelects();
      renderHistory();
      renderHome();
      renderRequests(); renderSecurity(); updateSyncBadge(); renderSettingsMissions(); updateBell(); renderInstall();
// Affichage du nom du clan
  document.getElementById("clanDisplay").textContent = data.clanName || "";
    }

