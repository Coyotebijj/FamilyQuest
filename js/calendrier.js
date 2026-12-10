    // ---------- Calendrier ----------
    function renderCalendar() {
      const grid = document.getElementById("calendarGrid");
      const now = new Date(), y = now.getFullYear(), mo = now.getMonth();
      const doneDays = new Set();
      data.history.forEach(h => {
        const d = new Date(h.iso || "");
        if (d.getFullYear() === y && d.getMonth() === mo) doneDays.add(d.getDate());
      });
      const offset = (new Date(y, mo, 1).getDay() + 6) % 7;
      let html = ["L", "M", "M", "J", "V", "S", "D"].map(d => `<div class="cal-head">${d}</div>`).join("") + "<div></div>".repeat(offset);
      for (let d = 1, n = new Date(y, mo + 1, 0).getDate(); d <= n; d++) {
        html += `<div class="calendar-day${d === now.getDate() ? " today" : ""}"><span>${d}</span>${doneDays.has(d) ? '<div class="calendar-dot calendar-dot-task"></div>' : ""}</div>`;
      }
      grid.innerHTML = html;
      document.getElementById("calMonth").textContent = now.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    }

    // ---------- Stats ----------
