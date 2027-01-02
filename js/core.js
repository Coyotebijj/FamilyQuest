if (!window.structuredClone) window.structuredClone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let toastTimer;
function toast(msg, label, fn) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  if (label) {
    const b = document.createElement("button");
    b.className = "btn btn-secondary";
    b.textContent = label;
    b.style.marginLeft = "0.6rem";
    b.onclick = () => { el.classList.remove("show"); fn(); };
    el.appendChild(b);
  }
  el.style.pointerEvents = "";
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), label ? 7000 : 2600);
}

function pickMember(title, cb) {
  const o = document.createElement("div");
  o.className = "sheet";
  o.innerHTML = `<div class="sheet-box"><h3>${esc(title)}</h3>` +
    data.members.map((m, i) => `<button class="btn btn-secondary" data-i="${i}">${esc(m.name)} · ${data.points[m.name] || 0} pts</button>`).join("") +
    `<button class="btn btn-danger" data-i="x">Annuler</button></div>`;
  o.onclick = e => {
    const b = e.target.closest("button");
    if (e.target === o || b) {
      o.remove();
      if (b && b.dataset.i !== "x") cb(data.members[+b.dataset.i].name);
    }
  };
  document.body.appendChild(o);
}


// boutons : data-action nomme la fonction (liste fermée), data-arg reste une simple donnée
const ACTIONS = "nextScreen addMember finishSetup editMission deleteMission toggleTaskDone editTask duplicateTask deleteTask askTask buyReward editReward deleteReward askReward toggleGoalDone deleteGoal editMember deleteMember editAutoTask deleteAutoTask".split(" ");
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("[data-action]");
  if (!b || b.disabled || !ACTIONS.includes(b.dataset.action)) return;
  const { action, arg } = b.dataset;
  window[action](...(arg === undefined ? [] : [action.startsWith("ask") ? arg : Number(arg)]));
});
