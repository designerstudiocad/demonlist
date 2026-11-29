const app = document.getElementById("app");
const LIST = listAt(CHANGELOG);

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const levelLink = (name, pos) => `<a class="${zone(pos)}" href="#/level/${encodeURIComponent(name)}">${esc(name)}</a>`;
const ytId = url => (url || "").match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/)([\w-]{11})/)?.[1];
const today = () => new Date().toLocaleDateString("en-CA"); // local YYYY-MM-DD

// Real GD difficulty face, picked by list position (see faceFor in logic.js).
function faceImg(pos) {
  const [file, label] = faceFor(pos);
  return `<figure class="face"><img src="faces/${file}.png" alt="" width="84" height="84"><figcaption>${label}</figcaption></figure>`;
}

const nameHtml = name => `${esc(name)}${LEVELS[name].impossible ? "*" : ""}`;
const pct = req => req === null ? "TBA" : `${req}%`;

function cards(names) {
  if (!names.length) return `<p class="panel">No levels here yet.</p>`;
  return names.map(([name, pos]) => {
    const l = LEVELS[name];
    return `<a class="panel card" href="#/level/${encodeURIComponent(name)}">
      <div class="thumb">${faceImg(pos)}</div>
      <div>
        <h2 class="gd">${pos ? `#${pos} – ` : "N/A – "}${nameHtml(name)}</h2>
        <p>published by <b>${esc(l.publisher)}</b></p>
        <p class="muted">${!pos ? `Unranked: ${esc(l.unranked || "removed")}` : zone(pos) === "legacy" ? "Legacy: no points" : `${points(pos, 100, l.requirement)} points · list percent ${zone(pos) === "main" ? pct(l.requirement) : "100%"}`}</p>
        ${l.impossible ? `<p class="warn">Impossible due to updates</p>` : ""}
      </div></a>`;
  }).join("");
}

const ZONES = { main: "Main List", extended: "Extended List", legacy: "Legacy List" };
const TABS = { ...ZONES, unranked: "N/A" };

function listPage(tab = "main") {
  if (!Object.hasOwn(TABS, tab)) tab = "main";
  app.innerHTML = `
    <div class="tabs">${Object.entries(TABS).map(([k, v]) => `<a class="btn ${k === tab ? "on" : ""}" href="#/list/${k}">${v}</a>`).join("")}</div>
    <div class="columns">
      <section>${cards(tab === "unranked"
        ? Object.keys(LEVELS).filter(n => LEVELS[n].unranked).map(n => [n, 0])
        : LIST.map((n, i) => [n, i + 1]).filter(([, pos]) => zone(pos) === tab))}</section>
      <div>
      <aside class="panel">
        <h3 class="gd">Guidelines</h3>
        <ul>
          <li><b>Main List</b> (#1–${MAIN_END}): records count from the level's list percent.</li>
          <li><b>Extended List</b> (#${MAIN_END + 1}–${EXTENDED_END}): only 100% counts.</li>
          <li><b>Legacy List</b> (#${EXTENDED_END + 1}+): no new records, no points.</li>
          <li>No hacks, noclip or other cheats.</li>
          <li>Sign in to submit. Records show up right away.</li>
          <li>Made a mistake? Contact ${esc(ADMIN)}.</li>
          <li>Until a level's list percent is set (TBA), only 100% counts.</li>
          <li><b>*</b> Impossible due to updates.</li>
        </ul>
        <a class="btn" href="#/submit">Submit a record</a>
      </aside>
      <aside class="panel">
        <h3 class="gd">Last level added</h3>
        ${MEMBERS.map(m => `<p><b>${esc(m)}</b>: ${LAST_ADDED[m] ? levelLink(LAST_ADDED[m], LIST.indexOf(LAST_ADDED[m]) + 1) : "N/A"}</p>`).join("")}
      </aside>
      </div>
    </div>`;
}

const RATING_HINT = "Try to factor out your personal experience when considering an enjoyment rating.";

function ratingDialog(name) {
  const mine = player ? ratingsFor(name, ratingEntries()).get(player) : undefined;
  const dialog = document.getElementById("rate");
  if (!player) {
    dialog.innerHTML = `<h2 class="gd">Sign in first</h2><p>You need to be signed in as your player to rate a level.</p>
      <form method="dialog"><a class="btn" href="#/signin">Sign in</a> <button class="btn">Close</button></form>`;
    return dialog.showModal();
  }
  dialog.innerHTML = `<h2 class="gd">Rate ${esc(name)}</h2>
    ${mine === undefined ? "" : `<p class="warn">You already submitted a rating of ${mine}/100 for this level. Are you sure you want to change it?</p>`}
    <p class="muted">${RATING_HINT}</p>
    <form id="rate-form" novalidate>
      <label>Enjoyment (1–100)<input name="enjoyment" type="number" min="1" max="100" step="1"></label>
      <button class="btn" id="rate-save">${mine === undefined ? "Submit rating" : "Yes, change it"}</button>
      <button type="button" class="btn" id="rate-cancel">Cancel</button>
      <p id="rate-error" role="alert" class="warn"></p>
    </form>`;
  const form = document.getElementById("rate-form"), error = document.getElementById("rate-error"), save = document.getElementById("rate-save");
  document.getElementById("rate-cancel").onclick = () => dialog.close();
  form.onsubmit = async e => {
    e.preventDefault();
    const value = Number(form.elements.enjoyment.value);
    if (!Number.isInteger(value) || value < 1 || value > 100) return error.textContent = "Enter a whole number from 1 to 100.";
    save.disabled = true;
    error.textContent = "";
    try {
      await saveRating(name, value);
      // saved: show it even if the re-read fails
      await loadRecords().catch(() => ONLINE_RATINGS.push({ player, level: name, enjoyment: value, at: Date.now() }));
      account();
      if (dialog.isConnected) route();
    } catch (err) {
      error.textContent = err instanceof TypeError ? "Couldn't connect. Check your internet and try again." : err.message;
      save.disabled = false;
      account();
    }
  };
  dialog.showModal();
}

function levelPage(name) {
  if (!Object.hasOwn(LEVELS, name)) return notFound();
  const l = LEVELS[name], pos = LIST.indexOf(name) + 1, id = ytId(l.video);
  const records = levelRecords(name, LEVELS, RECORDS);
  const fun = enjoymentFor(name, ratingEntries());
  const facts = [["Level ID", l.id ?? "TBA"], ["Enjoyment", fun.count ? `${fun.average}/100 (${fun.count} rating${fun.count === 1 ? "" : "s"})` : "No ratings yet"]];
  if (pos) {
    facts.push(["Points (100%)", points(pos, 100, l.requirement)]);
    if (zone(pos) === "main" && l.requirement !== null) facts.push([`Points (${l.requirement}%)`, points(pos, l.requirement, l.requirement)]);
  }
  app.innerHTML = `
    <article class="panel center">
      <h1 class="gd">${pos ? `#${pos} – ` : ""}${nameHtml(name)}</h1>
      ${faceImg(pos)}
      ${l.impossible ? `<p class="warn">Impossible due to updates</p>` : ""}
      <p>by <b>${l.creators.map(esc).join(", ")}</b> · published by <b>${esc(l.publisher)}</b> · verified by <b>${esc(l.verifier ?? "TBA")}</b></p>
      ${id ? `<iframe src="https://www.youtube-nocookie.com/embed/${id}" title="${esc(name)} verification" allowfullscreen></iframe>` : `<p class="muted">No verification video yet</p>`}
      <div class="facts">${facts.map(([k, v]) => `<div><b>${k}</b><span>${esc(v)}</span>${k === "Level ID" && l.id ? `<button type="button" class="btn" id="copy-id" aria-live="polite">Copy ID</button>` : ""}${k === "Enjoyment" && RATING_BUTTON_ENABLED ? `<button type="button" class="btn" id="rate-open">Submit a rating for this level</button>` : ""}</div>`).join("")}</div>
    </article>
    <section class="panel center">
      <h2 class="gd">Records</h2>
      <p class="muted">${!pos ? (l.unranked ? `Unranked: ${esc(l.unranked)}` : "This level is not on the list.") : l.impossible ? "No new records: impossible due to updates." : minProgress(pos, l.requirement) === null ? "No new records are accepted." : `${minProgress(pos, l.requirement)}% or better to qualify`}</p>
      <table><tr><th>Record holder</th><th>Progress</th><th>Points</th>${ATTEMPTS_ENABLED ? "<th>Attempts</th>" : ""}${player === ADMIN ? "<th>Fix</th>" : ""}</tr>
      ${records.map(r => `<tr class="${r.progress === 100 ? "full" : ""}"><td>${esc(r.player)}${r.verification ? ' <span class="muted">(verifier)</span>' : ""}</td><td>${Number(r.progress)}%</td><td>${pos ? points(pos, r.progress, l.requirement) : 0}</td>${ATTEMPTS_ENABLED ? `<td>${r.attempts ? Number(r.attempts).toLocaleString("en-US") : "-"}</td>` : ""}${player !== ADMIN ? "" : `<td>${r.id ? `<button class="remove" data-id="${esc(r.id)}" data-who="${esc(r.player)}">Remove</button>` : "-"}</td>`}</tr>`).join("")}
      </table>
      ${records.length ? "" : `<p class="muted">No records yet.</p>`}
    </section>
    ${historySection(name)}
    <dialog class="panel popup" id="rate"></dialog>`;
  const rateOpen = document.getElementById("rate-open");
  if (rateOpen) rateOpen.onclick = async () => {
    rateOpen.disabled = true;
    await loadRecords().catch(() => {}); // so "you already rated" is current
    rateOpen.disabled = false;
    if (rateOpen.isConnected) ratingDialog(name);
  };
  const copyId = document.getElementById("copy-id");
  if (copyId) copyId.onclick = () => {
    // clipboard can be missing or refused; then show the ID to copy by hand
    const fail = () => prompt("Copy the level ID:", l.id);
    navigator.clipboard ? navigator.clipboard.writeText(l.id).then(() => copyId.textContent = "Copied!", fail) : fail();
  };
  app.querySelectorAll(".remove").forEach(b => b.onclick = async () => {
    if (!confirm(`Remove ${b.dataset.who}'s record on ${name}? This can't be undone.`)) return;
    b.disabled = true;
    try {
      await deleteRecord(b.dataset.id);
      await loadRecords();
      route();
    } catch (e) {
      alert(e.message);
      account();
      route();
    }
  });
}

function historySection(name) {
  const rows = positionHistory(CHANGELOG, name).map(h => {
    const change = h.from === null ? "New" : h.to === null ? "Removed"
      : h.to < h.from ? `<span class="up">▲ ${h.from - h.to}</span>` : `<span class="down">▼ ${h.to - h.from}</span>`;
    const other = () => levelLink(h.by, LIST.indexOf(h.by) + 1 || Infinity);
    const reason = h.by === name
      ? { added: "Added to the list", moved: "Moved", removed: "Removed from the list" }[h.cause]
      : h.cause === "removed" ? `${other()} was removed`
      : h.cause === "added" ? `${other()} was added above`
      : `${other()} was moved ${h.to > h.from ? "above" : "below"}`;
    return `<tr><td>${esc(h.date)}</td><td>${change}</td><td>${h.to === null ? "-" : `#${h.to}`}</td><td>${reason}</td></tr>`;
  });
  if (!rows.length) return "";
  return `<section class="panel center">
      <h2 class="gd">Position History</h2>
      <table><tr><th>Date</th><th>Change</th><th>Position</th><th>Reason</th></tr>${rows.join("")}</table>
    </section>`;
}

function statsPage() {
  const players = playerStats(LIST, LEVELS, RECORDS, MEMBERS);
  app.innerHTML = `
    <h1 class="gd">Stats Viewer</h1>
    <div class="columns stats">
      <section class="panel">
        <input id="search" type="search" placeholder="Search players…" aria-label="Search players">
        <ol id="players">${players.map((p, i) => `<li><button data-i="${i}"><span>#${p.rank} ${esc(p.name)}</span><span>${p.score}</span></button></li>`).join("")}</ol>
      </section>
      <section class="panel center" id="detail"></section>
    </div>`;
  const detail = document.getElementById("detail");
  const show = i => {
    const p = players[i];
    if (!p) return detail.innerHTML = "<p>No players yet.</p>";
    const links = a => a.length ? [...a].sort((x, y) => x.pos - y.pos).map(d => levelLink(d.name, d.pos) + (d.progress < 100 ? ` (${Number(d.progress)}%)` : "")).join(" · ") : "None";
    const beaten = [...p.completed, ...p.verified].sort((a, b) => a.pos - b.pos);
    const count = z => beaten.filter(d => zone(d.pos) === z).length;
    detail.innerHTML = `<h2 class="gd">${esc(p.name)}</h2>
      <div class="facts">
        <div><b>Rank</b><span>#${p.rank}</span></div>
        <div><b>Score</b><span>${p.score}</span></div>
        <div><b>Main / Ext. / Legacy beaten</b><span>${count("main")} / ${count("extended")} / ${count("legacy")}</span></div>
        <div><b>Hardest</b><span>${beaten[0] ? levelLink(beaten[0].name, beaten[0].pos) : "None"}</span></div>
      </div>
      ${[["Completed", p.completed], ["Verified", p.verified], ["Progress on", p.progress], ["Created", p.created], ["Published", p.published]]
        .map(([title, a]) => `<h3>${title} (${a.length})</h3><p>${links(a)}</p>`).join("")}`;
    document.querySelectorAll("#players button").forEach(b => b.classList.toggle("on", +b.dataset.i === i));
  };
  document.getElementById("players").onclick = e => {
    const b = e.target.closest("button");
    if (b) show(+b.dataset.i);
  };
  document.getElementById("search").oninput = e => {
    const q = e.target.value.toLowerCase();
    document.querySelectorAll("#players li").forEach((li, i) => li.hidden = !players[i].name.toLowerCase().includes(q));
  };
  show(0);
}

function timeMachinePage() {
  const first = CHANGELOG[0]?.date ?? today();
  app.innerHTML = `
    <h1 class="gd">Time Machine</h1>
    <div class="panel center">
      <label>Show the list as it was on <input id="date" type="date" min="${first}" max="${today()}" value="${today()}"></label>
      <p class="muted">History starts ${first}. Points shown are what each position and list percent are worth under today's rules.</p>
    </div>
    <div id="then"></div>`;
  const input = document.getElementById("date");
  const render = () => document.getElementById("then").innerHTML = cards(listAt(CHANGELOG, input.value || today()).map((n, i) => [n, i + 1]));
  input.oninput = render;
  render();
}

const levelOptions = filter => LIST.map((n, i) => [n, i + 1]).filter(([, p]) => filter(p))
  .map(([n, p]) => `<option value="${esc(n)}">#${p} – ${esc(n)}</option>`).join("");

// Records go straight into the database: no review step, the group trusts each other.
function submitPage() {
  const blocked = !DATABASE_URL ? "Record submitting isn't switched on yet."
    : !player ? `<a href="#/signin">Sign in</a> as your player to submit a record.` : "";
  if (blocked) {
    app.innerHTML = `<h1 class="gd">Submit a Record</h1><p class="panel narrow center">${blocked}</p>`;
    return;
  }
  app.innerHTML = `
    <h1 class="gd">Submit a Record</h1>
    <form class="panel narrow" id="form" novalidate>
      <label>Level<select name="level">${levelOptions(p => zone(p) !== "legacy" && !LEVELS[LIST[p - 1]].impossible)}</select></label>
      <p class="muted" id="need"></p>
      <label>Record holder<select name="player">${MEMBERS.map(m => `<option ${m === player ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></label>
      <label>Progress (%)<input name="progress" type="number" min="1" max="100" value="100"></label>
      ${ATTEMPTS_ENABLED ? `<label>Attempts (optional)<input name="attempts" type="number" min="1" step="1"></label>` : ""}
      ${ENJOYMENT_ENABLED ? `<label>Enjoyment 1–100 (optional)<input name="enjoyment" type="number" min="1" max="100" step="1" aria-describedby="rating-hint"></label><p class="muted" id="rating-hint">${RATING_HINT}</p>` : ""}
      <button class="btn" id="send">Submit Record</button>
      <p id="error" role="alert"></p>
    </form>
    <dialog class="panel popup" id="popup" aria-labelledby="popup-title">
      <h2 class="gd big" id="popup-title">Good job!</h2>
      <p id="gained"></p>
      <p class="muted"><small>If you think you made a mistake with this submission, contact ${esc(ADMIN)} to get it fixed.</small></p>
      <form method="dialog"><a class="btn" id="view">View level</a> <button class="btn">Close</button></form>
    </dialog>`;
  const $ = id => document.getElementById(id);
  const form = $("form"), error = $("error"), send = $("send"), popup = $("popup");
  const need = () => {
    const name = form.elements.level.value;
    $("need").textContent = name
      ? `Needs ${minProgress(LIST.indexOf(name) + 1, LEVELS[name].requirement)}% or better.` : "";
  };
  form.oninput = () => { error.textContent = ""; need(); };
  form.onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const sub = { level: f.level || "", player: f.player, progress: Number(f.progress) };
    // a half-typed number reads as "", so ask the input whether it is bad rather than blank
    if (form.elements.attempts?.validity.badInput) sub.attempts = NaN;
    else if (f.attempts) sub.attempts = Number(f.attempts);
    if (form.elements.enjoyment?.validity.badInput) sub.enjoyment = NaN;
    else if (f.enjoyment) sub.enjoyment = Number(f.enjoyment);
    send.disabled = true; // no double submits
    error.textContent = "";
    try {
      await loadRecords(); // someone else may have just submitted
      const problem = checkSubmission(sub, LIST, LEVELS, RECORDS);
      if (problem) throw new Error(problem);
      const gained = pointsGained(sub, LIST, LEVELS, RECORDS);
      await saveRecord(sub);
      // saved: show it even if the re-read fails
      await loadRecords().catch(() => RECORDS.push(sub));
      if (!form.isConnected) return;
      $("gained").textContent = `${sub.player === player ? "You" : sub.player} gained ${gained} list points!`;
      $("view").href = `#/level/${encodeURIComponent(sub.level)}`;
      popup.showModal();
    } catch (err) {
      // fetch itself throws a TypeError when offline
      error.textContent = err instanceof TypeError ? "Couldn't connect. Check your internet and try again." : err.message;
      account();
    } finally {
      send.disabled = false;
    }
  };
  need();
}

function calculatorPage() {
  app.innerHTML = `
    <h1 class="gd">Points Calculator</h1>
    <div class="panel narrow">
      <label>Fill from a level<select id="from"><option value="">Custom</option>${levelOptions(() => true)}</select></label>
      <label>List position<input id="pos" type="number" min="1" value="1"></label>
      <label>List percent (%)<input id="req" type="number" min="1" max="100" value="50"></label>
      <label>Your progress (%)<input id="prog" type="number" min="1" max="100" value="100"></label>
      <div id="out" aria-live="polite"></div>
    </div>`;
  const $ = id => document.getElementById(id);
  const calc = () => {
    const pos = +$("pos").value, req = +$("req").value, prog = +$("prog").value;
    const whole = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
    if (!whole(pos, 9999) || !whole(req, 100) || !whole(prog, 100)) {
      return $("out").innerHTML = "<p>Use whole numbers: position 1 or higher, percentages 1–100.</p>";
    }
    const min = minProgress(pos, req);
    const rows = [...new Set([min, prog, 100, ...[10, 20, 30, 40, 50, 60, 70, 80, 90, 99].filter(p => p > min)])]
      .filter(p => p !== null).sort((a, b) => a - b);
    $("out").innerHTML = `
      <p class="big gd">${points(pos, prog, req)} pts</p>
      <p>${ZONES[zone(pos)]} · ${min === null ? "no records or points" : prog < min ? `${prog}% doesn't qualify, needs ${min}%` : `for ${prog}% on #${pos}`}</p>
      ${min === null ? "" : `<table><tr><th>Progress</th><th>Points</th></tr>${rows.filter(p => p >= min).map(p => `<tr class="${p === prog ? "full" : ""}"><td>${p}%${p === min && min < 100 ? " (list %)" : ""}</td><td>${points(pos, p, req)}</td></tr>`).join("")}</table>`}`;
  };
  $("from").onchange = () => {
    const name = $("from").value;
    if (name) { $("pos").value = LIST.indexOf(name) + 1; $("req").value = LEVELS[name].requirement ?? 100; }
    calc();
  };
  ["pos", "req", "prog"].forEach(id => $(id).oninput = () => { if (id !== "prog") $("from").value = ""; calc(); });
  calc();
}

function signInPage() {
  if (!FIREBASE_API_KEY) return notFound();
  if (player) {
    app.innerHTML = `<div class="panel narrow center"><h1 class="gd">Signed in</h1><p>You're <b>${esc(player)}</b>.</p>
      <a class="btn" href="#/">Go to the list</a> <button class="btn" id="signout">Sign out</button></div>`;
    document.getElementById("signout").onclick = () => { setPlayer(null); account(); signInPage(); };
    return;
  }
  app.innerHTML = `
    <h1 class="gd">Who are you?</h1>
    <form class="panel narrow" id="auth" novalidate>
      <div class="tabs" role="group" aria-label="Pick your player">${MEMBERS.map(m => `<button type="button" class="btn" data-name="${esc(m)}" aria-pressed="false">${esc(m)}</button>`).join("")}</div>
      <div class="tabs" role="group" aria-label="First time or returning">
        <button type="button" class="btn" data-claim="" aria-pressed="true">Sign in</button>
        <button type="button" class="btn" data-claim="1" aria-pressed="false">First time: claim player</button>
      </div>
      <input name="username" autocomplete="username" hidden>
      <label>Password<input name="password" type="password" autocomplete="current-password"></label>
      <label id="again" hidden>Type it again<input name="again" type="password" autocomplete="new-password"></label>
      <button class="btn" id="go">Sign in</button>
      <p id="error" role="alert"></p>
      <p class="center"><a href="#/" id="skip">Just browsing? View without signing in</a></p>
    </form>`;
  const form = document.getElementById("auth"), error = document.getElementById("error"), go = document.getElementById("go");
  let name = "", claim = false;
  const press = (attr, value) => form.querySelectorAll(`[data-${attr}]`).forEach(b => b.setAttribute("aria-pressed", b.dataset[attr] === value));
  form.onclick = e => {
    const d = e.target.dataset;
    if (d.name !== undefined) { name = d.name; form.elements.username.value = name; press("name", name); }
    else if (d.claim !== undefined) {
      claim = !!d.claim;
      press("claim", d.claim);
      document.getElementById("again").hidden = !claim;
      form.elements.password.autocomplete = claim ? "new-password" : "current-password";
      go.textContent = claim ? "Claim player" : "Sign in";
    } else return;
    error.textContent = "";
  };
  document.getElementById("skip").onclick = () => store.set("browsing", "1");
  form.onsubmit = async e => {
    e.preventDefault();
    const { password, again } = form.elements;
    error.textContent = !name ? "Pick your player first."
      : password.value.length < 6 ? "Use at least 6 characters."
      : claim && password.value !== again.value ? "Those passwords don't match." : "";
    if (error.textContent) return;
    go.disabled = true;
    error.textContent = await authenticate(name, password.value, claim);
    go.disabled = false;
    if (!error.textContent && form.isConnected) { account(); location.hash = "#/"; }
    else if (player) account();
  };
}

function account() {
  document.getElementById("account").innerHTML = !FIREBASE_API_KEY ? ""
    : `<a class="btn" href="#/signin">${player ? esc(player) : "Sign in"}</a>`;
}

function notFound() {
  app.innerHTML = `<p class="panel center">Nothing here. <a href="#/">Back to the list</a></p>`;
}

// Pick up records other people submitted. Forms are left alone so typing isn't wiped.
async function refreshRecords() {
  if (!DATABASE_URL) return;
  const offline = document.getElementById("offline");
  try {
    const changed = await loadRecords();
    offline.hidden = true;
    if (changed && !document.querySelector("dialog[open]") && !/^#\/(submit|signin|calculator|timemachine)/.test(location.hash)) route();
  } catch {
    offline.hidden = false;
  }
}

function route() {
  const [page = "", arg = ""] = location.hash.slice(2).split("/");
  const pages = {
    "": () => listPage(), list: () => listPage(arg),
    level: () => { let n = arg; try { n = decodeURIComponent(arg); } catch {} levelPage(n); },
    stats: statsPage, timemachine: timeMachinePage, submit: submitPage, calculator: calculatorPage, signin: signInPage,
  };
  (Object.hasOwn(pages, page) ? pages[page] : notFound)();
  const current = page === "list" || page === "level" ? "#/" : `#/${page}`;
  document.querySelectorAll("nav a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === current));
}

addEventListener("hashchange", () => { route(); scrollTo(0, 0); refreshRecords(); });
// First visit: ask who you are. Skipped once signed in or after "just browsing".
if (FIREBASE_API_KEY && !player && !store.get("browsing") && !location.hash) history.replaceState(null, "", "#/signin");
account();
route();
refreshRecords();
