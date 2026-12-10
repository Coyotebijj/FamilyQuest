// ===== Phase 6 : statistiques avancées =====
let statsPeriod = "week", statsChild = "", historyFilter = "", historyLimit = 30;
const PERIODS = [["week", "Semaine"], ["month", "Mois"], ["all", "Total"]];
const segHtml = (items, cur, attr) => items.map(([k, l]) => `<button class="${k === cur ? "on" : ""}" data-${attr}="${esc(k)}">${esc(l)}</button>`).join("");
const xpOfH = h => (h.xp !== undefined ? h.xp : h.points) || 0;
const fmtDate = iso => new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
function weekStart(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }   // lundi 00:00
function inPeriod(iso, period) {
  if (period === "all") return true;
  const t = new Date(iso || ""); if (isNaN(t)) return false;
  const now = new Date();
  if (period === "month") return mkey(t) === mkey(now);
  const ws = weekStart(now), we = new Date(ws); we.setDate(we.getDate() + 7);
  return t >= ws && t < we;
}
// Chiffres par membre sur une période : XP, tâches, jours parfaits, récompenses, sanctions, demandes validées/refusées
function periodStats(period) {
  const S = {};
  data.members.forEach(m => { S[m.name] = { xp: 0, tasks: 0, bonus: 0, rewards: 0, penalties: 0, ok: 0, refused: 0 }; });
  data.history.forEach(h => { const s = S[h.person]; if (!s || !inPeriod(h.iso, period)) return; s.xp += xpOfH(h); if (h.bonus) s.bonus++; else s.tasks++; });
  data.rewardLog.forEach(r => { const s = S[r.person]; if (s && inPeriod(r.iso, period)) s.rewards++; });
  data.penalties.forEach(p => { const s = S[p.person]; if (s && (period === "all" || (p.iso && inPeriod(p.iso, period)))) s.penalties++; });
  data.requests.forEach(r => { const s = S[r.person]; if (!s || !r.doneIso || !inPeriod(r.doneIso, period)) return; if (r.status === "approved") s.ok++; else if (r.status === "refused") s.refused++; });
  if (period === "all") Object.entries(data.historyBase || {}).forEach(([n, b]) => { const s = S[n]; if (s) { s.xp += b.xp; s.tasks += b.tasks; s.bonus += b.bonus; } });
  return S;
}
const topOf = (obj, n) => Object.entries(obj).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);

function renderStats() {
  const seg = document.getElementById("statsSeg");
  if (!seg) return;
  const P = isParent(), me = meValid() ? device.me : null, now = new Date(), ws = weekStart(now);
  seg.innerHTML = segHtml(PERIODS, statsPeriod, "p");
  document.getElementById("statsPeriodLabel").textContent = statsPeriod === "week"
    ? "Semaine du " + ws.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })
    : statsPeriod === "month" ? monthLabel(mkey(now)) : "Depuis le début";
  const S = periodStats(statsPeriod);
  const pool = data.members.filter(m => m.role === "child"), list = pool.length ? pool : data.members, names = list.map(m => m.name);

  // classement
  const rows = list.map(m => ({ m, s: S[m.name] })).sort((a, b) => b.s.xp - a.s.xp || b.s.tasks - a.s.tasks);
  const max = Math.max(...rows.map(r => r.s.xp), 1), last = data.heroes[data.heroes.length - 1];
  document.getElementById("statsRank").innerHTML = (rows.some(r => r.s.xp > 0) ? rows.map((r, i) => {
    const mine = !P && r.m.name === me;
    return `<div class="rank-row${mine ? " me" : ""}"><span class="rank-medal">${r.s.xp > 0 ? (["🥇", "🥈", "🥉"][i] || i + 1) : "▫️"}</span>${avatarOf(r.m)}
      <div class="rank-main"><div class="rank-name">${esc(r.m.name)}${mine ? " (toi)" : ""}</div><div class="xp"><i style="width:${Math.round(r.s.xp / max * 100)}%"></i></div>
      <div class="item-sub">${r.s.tasks} tâche${plural(r.s.tasks)} terminée${plural(r.s.tasks)}</div></div><strong class="rank-pts">${fmtN(r.s.xp)} XP</strong></div>`;
  }).join("") : emptyMsg("Pas encore d'XP sur cette période."))
    + (last ? `<div class="item-sub" style="margin-top:.5rem">🏅 Héros de ${esc(last.label)} : ${esc(last.names.join(" & "))}</div>` : "");

  // XP gagnée par semaine (8 dernières semaines)
  document.getElementById("statsChildPick").innerHTML = P ? segHtml([["", "Tous"], ...names.map(n => [n, n])], statsChild, "c") : "";
  const who = P ? statsChild : (me || "");
  const weeks = []; for (let i = 7; i >= 0; i--) { const d = new Date(ws); d.setDate(d.getDate() - 7 * i); weeks.push(d); }
  const vals = weeks.map(d => {
    const e = new Date(d); e.setDate(e.getDate() + 7); let sum = 0;
    data.history.forEach(h => { const t = new Date(h.iso || ""); if (isNaN(t) || t < d || t >= e) return; if (who ? h.person === who : names.includes(h.person)) sum += xpOfH(h); });
    return sum;
  });
  const vmax = Math.max(...vals, 1);
  document.getElementById("statsChartTitle").textContent = "📈 XP gagnée par semaine" + (who ? " · " + who : "");
  document.getElementById("statsChart").innerHTML = weeks.map((d, i) =>
    `<div class="bar-col${i === 7 ? " now" : ""}"><div class="bar-val">${vals[i] ? fmtN(vals[i]) : ""}</div><div class="bar-wrap"><div class="bar" style="height:${Math.round(vals[i] / vmax * 100)}%"></div></div><div class="bar-lab">${d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })}</div></div>`).join("");

  // tableau de bord parent
  const dash = document.getElementById("statsDashBody");
  if (!P) { dash.innerHTML = ""; return; }
  const ks = list.map(m => ({ m, s: S[m.name] }));
  const active = [...ks].sort((a, b) => b.s.tasks - a.s.tasks || b.s.xp - a.s.xp)[0];
  const tc = {}; data.history.forEach(h => { if (!h.bonus && S[h.person] && inPeriod(h.iso, statsPeriod)) tc[h.name] = (tc[h.name] || 0) + 1; });
  const rc = {}; data.rewardLog.forEach(r => { if (S[r.person] && inPeriod(r.iso, statsPeriod)) rc[r.reward] = (rc[r.reward] || 0) + 1; });
  const topT = topOf(tc, 5), topR = topOf(rc, 1)[0];
  const rate = s => { const d = s.ok + s.refused; return d ? Math.round(s.ok / d * 100) + " %" : "—"; };
  dash.innerHTML = `
    <div class="dash-row"><span>🔥 Enfant le plus actif</span><strong>${active && active.s.tasks ? esc(active.m.name) + " · " + active.s.tasks + " tâche" + plural(active.s.tasks) : "—"}</strong></div>
    <div class="dash-row"><span>🎁 Récompense la plus utilisée</span><strong>${topR ? esc(topR[0]) + " · " + topR[1] + " fois" : "—"}</strong></div>
    <div class="dash-row" style="display:block"><span>✅ Tâches les plus réalisées</span><div class="dash-top">${topT.length ? topT.map(([n, c]) => `<div>${esc(n)} <strong>×${c}</strong></div>`).join("") : "<div>—</div>"}</div></div>`
    + ks.map(({ m, s }) => `<div class="item" style="margin-top:.6rem"><div class="item-top"><div class="who">${avatarOf(m)}<div class="item-title">${esc(m.name)}</div></div><span class="pts">${fmtN(s.xp)} XP</span></div>
      <div class="dash-grid"><div><b>${s.tasks}</b><small>tâche${plural(s.tasks)}</small></div><div><b>${rate(s)}</b><small>validées${s.ok + s.refused ? " " + s.ok + "/" + (s.ok + s.refused) : ""}</small></div>
      <div><b>${s.rewards}</b><small>récompense${plural(s.rewards)}</small></div><div><b>${s.penalties}</b><small>sanction${plural(s.penalties)}</small></div><div><b>${s.bonus}</b><small>🌟 parfaits</small></div></div></div>`).join("");
}

// Au-delà de 3 000 lignes, les 500 plus anciennes sont résumées par enfant (les totaux restent justes)
const HISTORY_MAX = 3000, HISTORY_CUT = 500;
function compactHistory() {
  if (!isParent() || data.history.length <= HISTORY_MAX) return false;
  const old = data.history.splice(0, HISTORY_CUT);
  data.historyBase = data.historyBase || {};
  old.forEach(h => {
    const b = data.historyBase[h.person] = data.historyBase[h.person] || { xp: 0, tasks: 0, bonus: 0 };
    b.xp += xpOfH(h); if (h.bonus) b.bonus++; else b.tasks++;
  });
  return true;
}

// ----- historique des validations -----
function historyEvents() {
  const ev = [];
  data.history.forEach(h => { if (h.iso) ev.push({ t: h.iso, kind: h.bonus ? "bonus" : "task", person: h.person, label: h.name, val: h.bonus ? "+" + h.xp + " XP" : "+" + fmtN(h.points) + " pt" + plural(h.points) }); });
  data.rewardLog.forEach(r => ev.push({ t: r.iso, kind: "reward", person: r.person, label: r.reward, val: "−" + fmtN(r.points) + " pt" + plural(r.points) }));
  data.requests.forEach(r => { if (r.status === "refused" && r.doneIso) ev.push({ t: r.doneIso, kind: "refused", person: r.person, label: r.label, val: "refusée" + (r.note ? " · " + r.note : "") }); });
  data.penalties.forEach(p => { if (p.iso) ev.push({ t: p.iso, kind: "penalty", person: p.person, label: p.reason, val: "−" + fmtN(p.points) + " pt" + plural(p.points) }); });
  return ev.sort((a, b) => (a.t < b.t ? 1 : -1));
}
const EV_ICON = { task: "✅", bonus: "🌟", reward: "🎁", refused: "❌", penalty: "⚠️" };
function renderHistory() {
  const box = document.getElementById("historyList");
  if (!box) return;
  const P = isParent(), me = meValid() ? device.me : null;
  document.getElementById("historyFilter").innerHTML = P ? segHtml([["", "Tous"], ...data.members.filter(m => m.role === "child").map(m => [m.name, m.name])], historyFilter, "f") : "";
  const ev = historyEvents().filter(e => P ? (!historyFilter || e.person === historyFilter) : (e.person === me && e.kind !== "penalty"));
  const shown = ev.slice(0, historyLimit);
  box.innerHTML = shown.length ? shown.map(e =>
    `<div class="item row"><div><div class="item-title">${EV_ICON[e.kind]} ${esc(e.label)}</div><div class="item-sub">${esc(e.person)} · ${esc(fmtDate(e.t))}</div></div><span class="pts${e.kind === "refused" || e.kind === "penalty" || e.kind === "reward" ? " minus" : ""}">${esc(e.val)}</span></div>`).join("")
    : emptyMsg("Rien pour l'instant.");
  const more = document.getElementById("historyMore");
  more.classList.toggle("no-data", ev.length <= shown.length);
  more.textContent = "Voir plus (" + (ev.length - shown.length) + ")";
}

