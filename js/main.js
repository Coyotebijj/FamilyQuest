    // ---------- Initialisation ----------
    function init() {
      setupSettingsPanel();

      document.getElementById("addTaskBtn").addEventListener("click", addTask);
      document.getElementById("addRewardBtn").addEventListener("click", addReward);
      document.getElementById("addPenaltyBtn").addEventListener("click", addPenalty);
      document.getElementById("addGoalBtn").addEventListener("click", addGoal);

      document.getElementById("settingsAddMemberBtn").addEventListener("click", addSettingsMember);
      document.getElementById("settingsAddAutoTaskBtn").addEventListener("click", addSettingsAutoTask);
      document.getElementById("generateAutoTasksBtn").addEventListener("click", generateAutoTasks);

      document.getElementById("resetDataBtn").addEventListener("click", resetData);
      document.getElementById("exportJsonBtn").addEventListener("click", exportJson);
      document.getElementById("importJsonBtn").addEventListener("click", importJson);

      document.getElementById("lockBtn").addEventListener("click", () => { if (isParent()) lockDevice(); else unlockParent(); });
      document.getElementById("lockNowBtn").addEventListener("click", lockDevice);
      document.getElementById("changePinBtn").addEventListener("click", changePin);
      document.getElementById("syncNowBtn").addEventListener("click", syncNow);
      document.getElementById("bellBtn").addEventListener("click", openNotifPanel);
      document.getElementById("installCardBtn").addEventListener("click", installApp);
      document.getElementById("installBtn").addEventListener("click", installApp);
      document.getElementById("installLaterBtn").addEventListener("click", dismissInstall);
      document.getElementById("checkUpdateBtn").addEventListener("click", () => checkForUpdate(true));
      document.getElementById("updateBannerBtn").addEventListener("click", reloadForUpdate);
      document.getElementById("resetRoleBtn").addEventListener("click", () => {
        if (!requireParent() || !confirm("Ce téléphone redemandera son rôle (parent ou enfant). Continuer ?")) return;
        device = { ...DEV_DEFAULT }; saveDevice(); location.reload();
      });
      document.getElementById("statsCard").addEventListener("click", e => {
        const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.p) { statsPeriod = b.dataset.p; renderStats(); }
        else if ("c" in b.dataset) { statsChild = b.dataset.c; renderStats(); }
      });
      document.getElementById("historyCard").addEventListener("click", e => {
        const b = e.target.closest("button"); if (!b) return;
        if ("f" in b.dataset) { historyFilter = b.dataset.f; historyLimit = 30; renderHistory(); }
        else if (b.id === "historyMore") { historyLimit += 30; renderHistory(); }
      });
      document.getElementById("requestsList").addEventListener("click", e => {
        const b = e.target.closest("button[data-act]"); if (!b) return;
        if (b.dataset.act === "ok") approveRequest(b.dataset.id);
        else if (b.dataset.act === "no") refuseRequest(b.dataset.id);
        else if (b.dataset.act === "cancel") cancelRequest(b.dataset.id);
      });

      const lvlSection = document.getElementById("levelsSection");
      lvlSection.addEventListener("change", levelsChanged);
      lvlSection.addEventListener("click", levelsClick);
      document.getElementById("addLevelBtn").addEventListener("click", () => addLevelOrBadge("levels"));
      document.getElementById("addMissionBtn").addEventListener("click", addMission);
      document.getElementById("addExampleMissionsBtn").addEventListener("click", addExampleMissions);
      document.getElementById("xpBaseInput").addEventListener("change", setXpCurve);
      document.getElementById("xpStepInput").addEventListener("change", setXpCurve);
      document.getElementById("addBadgeBtn").addEventListener("click", () => addLevelOrBadge("badges"));

      // Barre de navigation du bas (générée depuis TABS)
      document.getElementById("tabbar").addEventListener("click", e => {
        const b = e.target.closest("button");
        if (b) setTab(b.dataset.tab);
      });
      document.querySelector("main").addEventListener("click", e => {
        const g = e.target.closest("[data-go]");
        if (g) setTab(g.dataset.go);
      });

      document.getElementById("settingsAutoFreq").addEventListener("change", e => {
        document.getElementById("settingsAutoDay").style.display = e.target.value === "weekly" ? "" : "none";
      });

      checkMonth();
      runRecurring();
      applyRole();
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState !== "visible") return;
        checkMonth(); runRecurring(); applyRole(); maybeShowCongrats();
        Sync.start().then(() => Sync.flush());
      });
    }

    // Expose quelques fonctions au scope global pour les boutons inline
    window.toggleTaskDone = toggleTaskDone;
    window.deleteTask = deleteTask;
    window.duplicateTask = duplicateTask;
    window.buyReward = buyReward;
    window.deleteReward = deleteReward;
    window.addPenalty = addPenalty;
    window.toggleGoalDone = toggleGoalDone;
    window.deleteGoal = deleteGoal;
    window.editMember = editMember;
    window.deleteMember = deleteMember;
    window.editAutoTask = editAutoTask;
    window.deleteAutoTask = deleteAutoTask;

    document.addEventListener("DOMContentLoaded", init);
