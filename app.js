const app = document.getElementById("app");
const LIST = listAt(CHANGELOG); // rebuilt in place when verifications are placed

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const levelLink = (name, pos) => `<a class="${zone(pos)}" href="#/level/${encodeURIComponent(name)}">${esc(name)}</a>`;
const ytId = url => (url || "").match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/)([\w-]{11})/)?.[1];
const videoLink = url => /^https?:/i.test(url || "") ? `<a href="${esc(url)}" target="_blank" rel="noopener">Watch</a>` : "-";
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
    const l = LEVELS[name], id = ytId(l.video);
    return `<a class="panel card" href="#/level/${encodeURIComponent(name)}">
      <div class="thumb">${id ? `<img class="yt" src="https://i.ytimg.com/vi/${id}/mqdefault.jpg" alt="" loading="lazy">` : faceImg(pos)}</div>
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

const PERCENT_HINT = "The list percent should be at about 50% of the level's entire difficulty. Only levels placed on the Main List keep it; Extended List levels need 100%.";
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

const isYouTube = url => /^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(url) && !!ytId(url);

function videoDialog(name) {
  const dialog = document.getElementById("video-dialog");
  dialog.innerHTML = `<h2 class="gd">Verification video</h2>
    <p>Add your verification video for <b>${esc(name)}</b>.</p>
    <form id="video-form" novalidate>
      <label>YouTube link<input name="video" type="url" maxlength="300" placeholder="https://youtu.be/…"></label>
      <button class="btn">Submit video</button>
      <button type="button" class="btn" id="video-cancel">Cancel</button>
      <p id="video-error" role="alert" class="warn"></p>
    </form>
    <p class="muted"><small>Wrong link? Contact ${esc(ADMIN)} to get it fixed.</small></p>`;
  const form = document.getElementById("video-form"), error = document.getElementById("video-error"), save = form.querySelector("button");
  document.getElementById("video-cancel").onclick = () => dialog.close();
  form.onsubmit = async e => {
    e.preventDefault();
    const video = form.elements.video.value.trim();
    error.textContent = isYouTube(video) ? "" : "Paste a YouTube video link, like https://youtu.be/…";
    if (error.textContent) return;
    save.disabled = true;
    try {
      await loadRecords();
      if (player !== LEVELS[name]?.verifier) throw new Error("Only this level's verifier can add its video.");
      if (LEVELS[name].video) throw new Error("This level already has a verification video.");
      // once editing is on, this is an edit too, so later changes replace it cleanly
      if (EDITS_ENABLED) await saveEdit(name, { attempts: LEVELS[name].verifierAttempts || 0, video });
      else await saveRecord({ player, level: name, progress: 100, video });
      // saved: show it even if the re-read fails
      await loadRecords().catch(() => Object.assign(LEVELS[name], { video }));
      if (dialog.isConnected) route();
    } catch (err) {
      error.textContent = err instanceof TypeError ? "Couldn't connect. Check your internet and try again." : err.message;
      save.disabled = false;
      account();
    }
  };
  dialog.showModal();
}

const removalOn = () => OWN_REMOVE_ENABLED || player === ADMIN;

// "Are you sure?" box before taking a record down. Resolves true only on Yes.
function confirmRemove(level) {
  const dialog = document.getElementById("remove-box");
  dialog.innerHTML = `<h2 class="gd">Are you sure?</h2>
    <p>Do you want to remove your record on <b>${esc(level)}</b>?</p>
    <p class="warn">You'll lose list points and you'll have to resubmit your record again.</p>
    <form method="dialog"><button class="remove big-remove" value="yes">Yes, remove it</button> <button class="btn" value="no" autofocus>Cancel</button></form>`;
  dialog.returnValue = ""; // Escape must not reuse an earlier Yes
  dialog.showModal();
  return new Promise(done => dialog.addEventListener("close", () => done(dialog.returnValue === "yes"), { once: true }));
}

function editDialog(name) {
  const mine = () => levelRecords(name, LEVELS, RECORDS).find(r => canEdit(r, player));
  const record = mine();
  if (!record) return;
  const dialog = document.getElementById("edit-dialog");
  const verifier = !!record.verification;
  const rating = ratingsFor(name, ratingEntries()).get(player);
  // why the remove button is greyed out ("" = it works)
  const locked = verifier ? "Verifier cannot remove their own record"
    : !record.id ? "This record was added by hand, so it can't be removed here"
    : !removalOn() ? "Removing records isn't switched on yet" : "";
  dialog.innerHTML = `<h2 class="gd">Edit your record</h2>
    <p><b>${esc(name)}</b> · ${Number(record.progress)}%</p>
    <form id="edit-form" novalidate>
      ${EDITS_ENABLED ? `<label>Attempts<input name="attempts" type="number" min="1" step="1" value="${record.attempts ?? ""}" placeholder="None"></label>` : ""}
      <label>Enjoyment 1–100<input name="enjoyment" type="number" min="1" max="100" step="1" value="${rating ?? ""}" placeholder="No rating yet" aria-describedby="edit-hint"></label>
      <p class="muted" id="edit-hint">${RATING_HINT}</p>
      ${EDITS_ENABLED ? `<label>${verifier ? "Verification video (YouTube link)" : "Completion video link"}<input name="video" type="url" maxlength="300" value="${esc(record.video || "")}" placeholder="https://youtu.be/…"></label>
      ${verifier ? `<p class="muted">This is the video shown on the level and in the list.</p>` : ""}` : `<p class="muted">Editing attempts and videos is being switched on soon.</p>`}
      <button class="btn">Save changes</button>
      <button type="button" class="btn" id="edit-cancel">Cancel</button>
      <p id="edit-error" role="alert" class="warn"></p>
    </form>
    <div class="edit-danger">
      <button type="button" class="remove" id="edit-remove" aria-disabled="${!!locked}">Remove completion</button>
      <p id="edit-locked" class="locked-note" role="status"></p>
    </div>`;
  const $ = id => document.getElementById(id);
  const form = $("edit-form"), error = $("edit-error"), save = form.querySelector("button"), remove = $("edit-remove");
  $("edit-cancel").onclick = () => dialog.close();
  const fail = err => {
    error.textContent = err instanceof TypeError ? "Couldn't connect. Check your internet and try again." : err.message;
    save.disabled = false;
    account();
  };

  let hide;
  remove.onclick = async () => {
    if (locked) { // greyed out: just flash why
      const note = $("edit-locked");
      clearTimeout(hide);
      note.textContent = "";
      void note.offsetWidth; // restart the flash
      note.textContent = locked;
      hide = setTimeout(() => note.textContent = "", 2800);
      return;
    }
    dialog.close();
    if (!await confirmRemove(name)) return dialog.showModal();
    try {
      await deleteRecord(record.id);
      await loadRecords();
      route();
    } catch (err) {
      alert(err.message);
      account();
      route();
    }
  };

  form.onsubmit = async e => {
    e.preventDefault();
    const { attempts, enjoyment, video } = form.elements;
    const next = {
      // blank means none (stored as 0); a typed 0 is a mistake, not blank
      attempts: !attempts ? record.attempts || 0 : attempts.validity.badInput ? NaN : attempts.value === "" ? 0 : Number(attempts.value) || NaN,
      video: video ? video.value.trim() : record.video || "",
      ...((enjoyment.value || enjoyment.validity.badInput) && { enjoyment: enjoyment.validity.badInput ? NaN : Number(enjoyment.value) }),
    };
    const videoChanged = next.video !== (record.video || "");
    error.textContent = checkEdit(next)
      || (verifier && videoChanged && next.video && !isYouTube(next.video) ? "The verification video has to be a YouTube link." : "")
      || (next.enjoyment === undefined && rating !== undefined ? "A rating can be changed but not cleared." : "");
    if (error.textContent) return;
    save.disabled = true;
    try {
      await loadRecords();
      if (!mine()) throw new Error("That record isn't there any more.");
      if (videoChanged || next.attempts !== (record.attempts || 0)) await saveEdit(name, next);
      if (next.enjoyment !== undefined && next.enjoyment !== rating) await saveRating(name, next.enjoyment);
      await loadRecords();
      if (dialog.isConnected) route();
    } catch (err) {
      fail(err);
    }
  };
  dialog.showModal();
}

function levelPage(name) {
  if (!Object.hasOwn(LEVELS, name)) return notFound();
  const l = LEVELS[name], pos = LIST.indexOf(name) + 1, id = ytId(l.video);
  const records = levelRecords(name, LEVELS, RECORDS);
  // only the signed-in verifier (not the publisher) of a listed level that has no video yet
  const canAddVideo = !!(DATABASE_URL && RECORD_VIDEO_ENABLED && pos && player && player === l.verifier && !l.video);
  const fun = enjoymentFor(name, ratingEntries());
  const facts = [["Level ID", l.id ?? "TBA"], ["Enjoyment", fun.count ? `${fun.average}/100 (${fun.count} rating${fun.count === 1 ? "" : "s"})` : "No ratings yet"]];
  if (pos) {
    facts.push(["Points (100%)", points(pos, 100, l.requirement)]);
    if (zone(pos) === "main" && l.requirement !== null) facts.push([`Points (${l.requirement}%)`, points(pos, l.requirement, l.requirement)]);
  }
  app.innerHTML = `
    <article class="panel center">
      <h1 class="gd">${pos ? `#${pos} – ` : ""}${nameHtml(name)}</h1>
      ${id ? `<iframe src="https://www.youtube-nocookie.com/embed/${id}" title="${esc(name)} verification" allowfullscreen></iframe>`
        : canAddVideo ? `<div class="face-row">${faceImg(pos)}<button type="button" class="btn" id="video-open">Submit verification video</button></div>` : faceImg(pos)}
      ${l.impossible ? `<p class="warn">Impossible due to updates</p>` : ""}
      <p>by <b>${l.creators.map(esc).join(", ")}</b> · published by <b>${esc(l.publisher)}</b> · verified by <b>${esc(l.verifier ?? "TBA")}</b></p>
      ${id ? "" : l.video ? `<p><a href="${esc(l.video)}" target="_blank" rel="noopener">Verification video</a></p>` : `<p class="muted">No verification video yet</p>`}
      <div class="facts">${facts.map(([k, v]) => `<div><b>${k}</b><span>${esc(v)}</span>${k === "Level ID" && l.id ? `<button type="button" class="btn" id="copy-id" aria-live="polite">Copy ID</button>` : ""}${k === "Enjoyment" && RATING_BUTTON_ENABLED ? `<button type="button" class="btn" id="rate-open">Submit a rating</button>` : ""}</div>`).join("")}</div>
    </article>
    <section class="panel center records-box">
      <h2 class="gd">Records</h2>
      <p class="muted">${!pos ? (l.unranked ? `Unranked: ${esc(l.unranked)}` : "This level is not on the list.") : l.impossible ? "No new records: impossible due to updates." : minProgress(pos, l.requirement) === null ? "No new records are accepted." : `${minProgress(pos, l.requirement)}% or better to qualify`}</p>
      <table class="records"><colgroup><col span="${2 + !!RECORD_VIDEO_ENABLED + !!ATTEMPTS_ENABLED}"><col class="act"></colgroup>
      <tr><th>Record holder</th><th>Progress</th>${RECORD_VIDEO_ENABLED ? "<th>Video</th>" : ""}${ATTEMPTS_ENABLED ? "<th>Attempts</th>" : ""}<th><span class="sr-only">Edit</span></th></tr>
      ${records.map(r => `<tr class="${r.progress === 100 ? "full" : ""}"><td>${esc(r.player)}${r.verification ? ' <span class="muted">(verifier)</span>' : ""}</td><td>${Number(r.progress)}%</td>${RECORD_VIDEO_ENABLED ? `<td>${videoLink(r.video)}</td>` : ""}${ATTEMPTS_ENABLED ? `<td>${r.attempts ? Number(r.attempts).toLocaleString("en-US") : "-"}</td>` : ""}<td>${canEdit(r, player) ? `<button type="button" class="edit-vote edit-record" aria-label="Edit your record">Edit</button>` : ""}</td></tr>`).join("")}
      </table>
      ${records.length ? "" : `<p class="muted">No records yet.</p>`}
    </section>
    ${historySection(name)}
    <dialog class="panel popup" id="rate"></dialog>
    <dialog class="panel popup" id="video-dialog"></dialog>
    <dialog class="panel popup" id="edit-dialog"></dialog>
    <dialog class="panel popup" id="remove-box"></dialog>`;
  app.querySelectorAll(".edit-record").forEach(b => b.onclick = async () => {
    b.disabled = true;
    await loadRecords().catch(() => {}); // edit what is saved now
    b.disabled = false;
    if (b.isConnected) editDialog(name);
  });
  const videoOpen = document.getElementById("video-open");
  if (videoOpen) videoOpen.onclick = () => videoDialog(name);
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

// Every listed level this player has no record on at all (verifying counts as one).
function uncompletedHtml(p, links) {
  const has = new Set([...p.completed, ...p.verified, ...p.progress].map(d => d.name));
  const rest = LIST.map((name, i) => ({ name, pos: i + 1, progress: 100 })).filter(d => !has.has(d.name));
  return `<details class="uncompleted"><summary>See Uncompleted (${rest.length})</summary><p>${links(rest)}</p></details>`;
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
        .map(([title, a]) => `<h3>${title} (${a.length})</h3><p>${links(a)}</p>`).join("")}
      ${uncompletedHtml(p, links)}`;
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
// With a verification id, the same screen is locked to that pending level.
function submitPage(pendingId) {
  const locked = pendingId !== undefined;
  const pendingNow = () => PENDING.find(p => p.id === pendingId && p.at + REVIEW_MS > Date.now());
  const v = locked ? pendingNow() : null;
  if (locked && !v) return blockedPage("Submit a Record", `That level isn't waiting for placement any more. <a href="#/submit">Submit a record</a>`);
  const canSuggest = locked && player !== v.player;
  const mine = canSuggest ? votesFor(v, VOTES).get(player) : undefined;
  const blocked = !DATABASE_URL ? "Record submitting isn't switched on yet."
    : !player ? `<a href="#/signin">Sign in</a> as your player to submit a record.` : "";
  if (blocked) {
    app.innerHTML = `<h1 class="gd">Submit a Record</h1><p class="panel narrow center">${blocked}</p>`;
    return;
  }
  app.innerHTML = `
    <h1 class="gd">Submit a Record</h1>
    <form class="panel narrow" id="form" novalidate>
      <label>Level<select name="level" ${locked ? "disabled" : ""}>${locked ? `<option>${esc(v.name)}</option>` : levelOptions(p => zone(p) !== "legacy" && !LEVELS[LIST[p - 1]].impossible)}</select></label>
      ${locked ? `<p class="muted">This level is still pending. Your record shows up when it's placed.</p>` : ""}
      <p class="muted" id="need"></p>
      <label>Record holder<select name="player">${MEMBERS.filter(m => m !== v?.player).map(m => `<option ${m === player ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></label>
      <label>Progress (%)<input name="progress" type="number" min="1" max="100" value="100"></label>
      ${ATTEMPTS_ENABLED ? `<label>Attempts (optional)<input name="attempts" type="number" min="1" step="1"></label>` : ""}
      ${RECORD_VIDEO_ENABLED ? `<label>Completion video link (optional)<input name="video" type="url" maxlength="300" placeholder="https://youtu.be/…"></label>` : ""}
      ${ENJOYMENT_ENABLED ? `<label>Enjoyment 1–100 (optional)<input name="enjoyment" type="number" min="1" max="100" step="1" aria-describedby="rating-hint"></label><p class="muted" id="rating-hint">${RATING_HINT}</p>` : ""}
      ${canSuggest ? `<label>Suggested placement (optional)<input name="placement" type="number" min="1" max="${LIST.length + 1}" step="1" placeholder="${mine ? `Yours is #${mine}` : ""}"></label>
      <p class="muted">${mine ? `You already suggested #${mine}. Leave this blank to keep it.` : "This counts as your placement suggestion for this level."}</p>` : ""}
      <button class="btn" id="send">Submit Record</button>
      <p id="error" role="alert"></p>
    </form>
    <dialog class="panel popup" id="popup" aria-labelledby="popup-title">
      <h2 class="gd big" id="popup-title">Good job!</h2>
      <p id="gained"></p>
      <p class="muted"><small>If you think you made a mistake with this submission, contact ${esc(ADMIN)} to get it fixed.</small></p>
      <form method="dialog">${locked ? `<a class="btn" href="#/pending">Back to pending additions</a>` : `<a class="btn" id="view">View level</a>`} <button class="btn">Close</button></form>
    </dialog>`;
  const $ = id => document.getElementById(id);
  const form = $("form"), error = $("error"), send = $("send"), popup = $("popup");
  const need = () => {
    if (locked) return $("need").textContent = !v.listPercent || v.listPercent === 100 ? "Needs 100%."
      : `Needs ${v.listPercent}% or better. Under 100% only counts if the level lands on the Main List.`;
    const name = form.elements.level.value;
    $("need").textContent = name
      ? `Needs ${minProgress(LIST.indexOf(name) + 1, LEVELS[name].requirement)}% or better.` : "";
  };
  form.oninput = () => { error.textContent = ""; need(); };
  form.onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const sub = { level: locked ? v.name : f.level || "", player: f.player, progress: Number(f.progress) };
    const spot = form.elements.placement;
    const suggestion = spot && (spot.value || spot.validity.badInput) ? (spot.validity.badInput ? NaN : Number(spot.value)) : undefined;
    if (f.video?.trim()) sub.video = f.video.trim();
    // a half-typed number reads as "", so ask the input whether it is bad rather than blank
    if (form.elements.attempts?.validity.badInput) sub.attempts = NaN;
    else if (f.attempts) sub.attempts = Number(f.attempts);
    if (form.elements.enjoyment?.validity.badInput) sub.enjoyment = NaN;
    else if (f.enjoyment) sub.enjoyment = Number(f.enjoyment);
    send.disabled = true; // no double submits
    error.textContent = "";
    try {
      await loadRecords(); // someone else may have just submitted
      if (locked) {
        if (!pendingNow()) throw new Error("This level isn't waiting for placement any more. Use the Submit Record page.");
        // checked as if the pending level were the only one on the list
        const problem = checkSubmission(sub, [v.name], { [v.name]: levelFromVerification(v) }, pendingRecords(v))
          || (suggestion === undefined ? "" : checkPlacement(suggestion, LIST.length + 1));
        if (problem) throw new Error(problem);
        await saveRecord(sub);
        // the record is in; a failed suggestion mustn't look like a failed record
        let note = "";
        if (suggestion !== undefined) {
          await saveVote(v.id, suggestion).then(() => note = ` Your placement suggestion of #${suggestion} was counted.`,
            () => note = " Your placement suggestion didn't save, so send it from Pending List Additions.");
        }
        await loadRecords().catch(() => {});
        updateBadges();
        if (!form.isConnected) return;
        $("gained").textContent = `The record shows up when ${v.name} is placed, and the list points are added then.${note}`;
        popup.showModal();
        return;
      }
      const problem = checkSubmission(sub, LIST, LEVELS, RECORDS);
      if (problem) throw new Error(problem);
      const gained = pointsGained(sub, LIST, LEVELS, RECORDS);
      const hardest = sub.progress === 100 && newHardest(sub.player, sub.level, LIST, LEVELS, RECORDS);
      const message = hardest && milestoneText({ ...sub, ...hardest,
        enjoyment: sub.enjoyment ?? ratingsFor(sub.level, ratingEntries()).get(sub.player) });
      await saveRecord(sub);
      if (message) celebrate(message); // not awaited: the record is saved either way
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

// ---- List updates: verifications and placement changes ----
const blockedPage = (title, message) => app.innerHTML = `<h1 class="gd">${title}</h1><p class="panel narrow center">${message}</p>`;
const NOT_ON = "Verifications aren't switched on yet.";

// copies text, or shows it to copy by hand if the clipboard is missing or refused
function copyButton(button, text) {
  button.onclick = () => {
    const fail = () => prompt("Copy the level ID:", text);
    navigator.clipboard ? navigator.clipboard.writeText(text).then(() => button.textContent = "Copied!", fail) : fail();
  };
}

function verifyPage() {
  if (!VERIFICATIONS_ENABLED) return blockedPage("Submit Verification", NOT_ON);
  if (!player) return blockedPage("Submit Verification", `<a href="#/signin">Sign in</a> as your player to submit a verification.`);
  app.innerHTML = `
    <h1 class="gd">Submit Verification</h1>
    <form class="panel narrow" id="verify-form" novalidate>
      <p class="muted">You'll be listed as publisher and verifier (<b>${esc(player)}</b>). The level is placed 72 hours after you send it.</p>
      <label>Level name<input name="name" maxlength="50" autocomplete="off"></label>
      <label>Enjoyment 1–100<input name="enjoyment" type="number" min="1" max="100" step="1" aria-describedby="verify-hint"></label>
      <p class="muted" id="verify-hint">${RATING_HINT}</p>
      <label>Verification video link (optional)<input name="video" type="url" maxlength="300" placeholder="https://youtu.be/…"></label>
      <label>Level ID<input name="levelId" inputmode="numeric" maxlength="12" autocomplete="off"></label>
      <label>Attempts (optional)<input name="attempts" type="number" min="1" step="1"></label>
      <label>Suggested placement<input name="placement" type="number" min="1" max="${LIST.length + 1}" step="1"></label>
      ${LIST_PERCENT_ENABLED ? `<label>List percent (1–100)<input name="listPercent" type="number" min="1" max="100" step="1" aria-describedby="percent-hint"></label>
      <p class="muted" id="percent-hint">${PERCENT_HINT} Only you set this; others can't change it.</p>` : ""}
      <button class="btn" id="send">Submit verification</button>
      <p id="error" role="alert" class="warn"></p>
    </form>
    <dialog class="panel popup" id="popup" aria-labelledby="popup-title">
      <h2 class="gd big" id="popup-title">Good job!</h2>
      <p>Please wait 72 hours for your level to be placed.</p>
      <p class="muted"><small>If you think you made a mistake with this submission, contact ${esc(ADMIN)} to get it fixed.</small></p>
      <form method="dialog"><a class="btn" href="#/pending">View pending additions</a> <button class="btn">Close</button></form>
    </dialog>`;
  const form = document.getElementById("verify-form"), error = document.getElementById("error"), send = document.getElementById("send");
  form.oninput = () => error.textContent = "";
  form.onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const number = key => form.elements[key].validity.badInput ? NaN : Number(f[key]);
    const v = { name: f.name.trim(), enjoyment: number("enjoyment"), video: f.video.trim(), levelId: f.levelId.trim(), placement: number("placement") };
    if (form.elements.attempts.validity.badInput || f.attempts) v.attempts = number("attempts");
    if (LIST_PERCENT_ENABLED) v.listPercent = number("listPercent");
    send.disabled = true;
    error.textContent = "";
    try {
      await loadRecords();
      const taken = [...Object.keys(LEVELS), ...PENDING.map(p => p.name)];
      const ids = [...Object.values(LEVELS).map(l => l.id), ...PENDING.map(p => p.levelId)];
      const problem = checkVerification(v, taken, ids, LIST.length + 1);
      if (problem) throw new Error(problem);
      await saveVerification(v);
      await loadRecords().catch(() => {});
      updateBadges();
      if (!form.isConnected) return;
      form.reset();
      document.getElementById("popup").showModal();
    } catch (err) {
      error.textContent = err instanceof TypeError ? "Couldn't connect. Check your internet and try again." : err.message;
      account();
    } finally {
      send.disabled = false;
    }
  };
}

function timeLeft(deadline) {
  const s = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  const days = s > REVIEW_MS / 1000 ? Math.floor(s / 86400) : 0; // only the 7-day votes need days
  return s ? `${days ? `${days}d ` : ""}${Math.floor(s / 3600) - days * 24}h ${String(Math.floor(s / 60) % 60).padStart(2, "0")}m ${String(s % 60).padStart(2, "0")}s` : "placing now…";
}

function pendingCard(v) {
  const deadline = v.at + REVIEW_MS;
  const votes = votesFor(v, VOTES), mine = votes.get(player);
  // where it would land if time ran out now
  const projected = Math.min(placementFor(v, VOTES), LIST.length + 1);
  const below = LIST[projected - 1];
  const id = ytId(v.video);
  const facts = [["Level ID", v.levelId], ["Enjoyment", `${v.enjoyment}/100`], ["Attempts", v.attempts ? v.attempts.toLocaleString("en-US") : "-"], [`${v.player}'s suggestion`, `#${v.placement}`]];
  if (v.listPercent) facts.push([`List percent 🔒 set by ${v.player}`, `${v.listPercent}%`]);
  const voted = !!(player && mine);
  const voting = !player ? `<p><a href="#/signin">Sign in</a> to suggest a placement.</p>`
    : player === v.player ? `<p class="muted">You verified this level, so you already made your suggestion when you submitted it.</p>`
    : voted && !editing.has(v.id) ? `<p>✓ You suggested <b>#${mine}</b></p>${editButton(v.id, "Edit your suggestion")}`
    : `<form class="vote" data-id="${esc(v.id)}" novalidate>
        <label>${mine ? `Your suggestion is #${mine}. Change it` : "Suggest a placement"}<input name="placement" type="number" min="1" max="${LIST.length + 1}" step="1" value="${mine ?? ""}"></label>
        <button class="btn">${mine ? "Update suggestion" : "Suggest placement"}</button>
        <p role="alert" class="warn"></p>
      </form>${voted ? editButton(v.id, "Edit your suggestion") : ""}`;
  const sent = pendingRecords(v).filter(r => r.player === player).sort((a, b) => b.progress - a.progress)[0];
  const record = !player || player === v.player ? ""
    : `<div class="pending-record">${sent ? `<p class="muted">✓ Your ${sent.progress}% record is waiting</p>` : ""}${sent?.progress === 100 ? "" : `<a class="btn" href="#/record/${encodeURIComponent(v.id)}">Submit record</a>`}</div>`;
  return `<article class="panel center pending-card" id="card-${esc(v.id)}">
    <h2 class="gd">${esc(v.name)}</h2>
    <p>verified by <b>${esc(v.player)}</b> · sent ${esc(new Date(v.at).toLocaleString())}</p>
    <p>Places in <b class="countdown" data-deadline="${deadline}">${timeLeft(deadline)}</b></p>
    ${id ? `<iframe src="https://www.youtube-nocookie.com/embed/${id}" title="${esc(v.name)} verification" allowfullscreen></iframe>` : v.video ? `<p><a href="${esc(v.video)}" target="_blank" rel="noopener">Verification video</a></p>` : `<p class="muted">No verification video</p>`}
    <div class="facts">${facts.map(([k, val]) => `<div><b>${esc(k)}</b><span>${esc(val)}</span>${k === "Level ID" ? `<button type="button" class="btn copy" data-copy="${esc(v.levelId)}">Copy ID</button>` : ""}</div>`).join("")}</div>
    <p><b>Others' suggestions:</b> ${votes.size ? [...votes].map(([who, n]) => `${esc(who)}: #${n}`).join(" · ") : "none yet"}</p>
    <p class="big-note">Would place at <b>#${projected}</b>${below ? ` (above ${esc(below)})` : " (bottom of the list)"}</p>
    ${v.listPercent && zone(projected) === "main" ? `<p class="muted">On the Main List, so records would count from ${v.listPercent}%.</p>` : ""}
    ${voting}
    ${record}
    ${player === v.player && removalOn() ? `<button type="button" class="remove" data-remove="${esc(v.id)}" data-name="${esc(v.name)}">Remove submission</button>` : ""}
  </article>`;
}

// Once you've voted, the choices are tucked away behind a small "edit" button.
const editing = new Set(); // ids of the cards currently opened for editing
const editButton = (id, label) => `<button type="button" class="edit-vote" data-edit="${esc(id)}" aria-expanded="${editing.has(id)}">${editing.has(id) ? "Cancel editing" : label}</button>`;
function wireEditButtons() {
  app.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => {
    const id = b.dataset.edit;
    editing.has(id) ? editing.delete(id) : editing.add(id);
    const top = scrollY;
    route();
    scrollTo(0, top);
    app.querySelector(`[data-edit="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  });
}

// Runs a database write from a button, then redraws the page it was on.
async function act(button, showError, action) {
  const page = location.hash;
  button.disabled = true;
  try {
    await action();
    await loadRecords().catch(() => {});
    updateBadges();
    if (location.hash === page) route();
  } catch (err) {
    showError(err instanceof TypeError ? "Couldn't connect. Check your internet and try again." : err.message);
    button.disabled = false;
    account();
  }
}

function pendingPage() {
  if (!VERIFICATIONS_ENABLED) return blockedPage("Pending List Additions", NOT_ON);
  app.innerHTML = `
    <h1 class="gd">Pending List Additions</h1>
    <p class="panel narrow center muted">After 72 hours a level is placed automatically. Go try these levels out and suggest where you think they should go!</p>
    ${PENDING.length ? PENDING.map(pendingCard).join("") : `<p class="panel narrow center">Nothing is waiting for placement.</p>`}`;
  app.querySelectorAll("[data-copy]").forEach(b => copyButton(b, b.dataset.copy));
  wireEditButtons();
  app.querySelectorAll(".vote").forEach(form => form.onsubmit = e => {
    e.preventDefault();
    const out = form.querySelector("[role=alert]"), n = Number(form.elements.placement.value);
    out.textContent = checkPlacement(n, LIST.length + 1);
    if (out.textContent) return;
    act(form.querySelector("button"), m => out.textContent = m, async () => {
      await loadRecords();
      if (!PENDING.some(p => p.id === form.dataset.id && p.at + REVIEW_MS > Date.now())) throw new Error("Time is up for this level.");
      await saveVote(form.dataset.id, n);
      editing.delete(form.dataset.id);
    });
  });
  app.querySelectorAll("[data-remove]").forEach(b => b.onclick = () => {
    if (confirm(`Remove the pending verification of ${b.dataset.name}? This can't be undone.`)) act(b, alert, () => deleteVerification(b.dataset.remove));
  });
}

// Red with "!" = something needs you. Grey = still open, but you've done your part.
function updateBadges() {
  const n = notifications(player, PENDING, VOTES, OPEN_CHANGES, CHANGE_VOTES);
  const shown = { all: badge(n.additions, n.changes), additions: badge(n.additions), changes: badge(n.changes) };
  document.querySelectorAll("[data-badge]").forEach(el => {
    const { count, red } = shown[el.dataset.badge];
    el.hidden = !count;
    el.classList.toggle("done", !red);
    el.innerHTML = `${count}${red ? `<img src="icons/exMark_001.png" alt="">` : ""}`;
    el.title = red ? `${count} need${count === 1 ? "s" : ""} your action` : `${count} pending${player ? ", nothing for you to do" : ""}`;
    el.setAttribute("aria-label", el.title);
  });
}

const CHANGES_OFF = "Placement changes aren't switched on yet.";
const positionOf = name => LIST.indexOf(name) + 1;

// "Easier than ___ / Harder than ___" for a level moved to `position`.
function neighbourBoxes(level, position) {
  const { harder, easier } = neighbours(LIST, level, position);
  const box = (title, name, rank, none) => `<div><b>${title}</b><span>${name ? `#${rank} ${esc(name)}` : none}</span></div>`;
  return `<div class="facts two">${box("Easier than", harder, position - 1, "Nothing: it would be the new #1")}${box("Harder than", easier, position + 1, "Nothing: it would be last")}</div>`;
}

// "" if `to` is a usable new position for the level.
function placementProblem(level, to) {
  if (!Number.isInteger(to) || to < 1 || to > LIST.length) return `Enter a whole number from 1 to ${LIST.length}.`;
  return to === positionOf(level) ? `${level} is already #${to}.` : "";
}

function suggestPage() {
  if (!CHANGES_ENABLED) return blockedPage("Suggest a Placement Change", CHANGES_OFF);
  if (!player) return blockedPage("Suggest a Placement Change", `<a href="#/signin">Sign in</a> as your player to suggest a change.`);
  const open = new Set(OPEN_CHANGES.map(c => c.level));
  app.innerHTML = `
    <h1 class="gd">Suggest a Placement Change</h1>
    <form class="panel narrow" id="suggest-form" novalidate>
      <label>Level<select name="level"><option value="">Pick a level…</option>${LIST.map((n, i) => open.has(n) ? "" : `<option value="${esc(n)}">#${i + 1} – ${esc(n)}</option>`).join("")}</select></label>
      <label>New placement<input name="to" type="number" min="1" max="${LIST.length}" step="1"></label>
      <div id="preview" aria-live="polite"></div>
      <button class="btn" id="send" disabled>Looks right, submit suggestion</button>
      <p id="error" role="alert" class="warn"></p>
      <p class="muted">Levels that already have a vote open aren't listed. Vote on those in <a href="#/changes">Placement changes</a>.</p>
    </form>
    <dialog class="panel popup" id="popup" aria-labelledby="popup-title">
      <h2 class="gd big" id="popup-title">Sent!</h2>
      <p>The others have 7 days to vote on it.</p>
      <form method="dialog"><a class="btn" href="#/changes">View placement changes</a> <button class="btn">Close</button></form>
    </dialog>`;
  const form = document.getElementById("suggest-form"), preview = document.getElementById("preview"),
    send = document.getElementById("send"), error = document.getElementById("error");
  const read = () => ({ level: form.elements.level.value, to: Number(form.elements.to.value) });
  form.oninput = () => {
    const { level, to } = read();
    const problem = level && form.elements.to.value ? placementProblem(level, to) : "";
    const ready = !!(level && form.elements.to.value && !problem);
    error.textContent = problem;
    preview.innerHTML = ready ? `<p class="center">Moving <b>${esc(level)}</b> from #${positionOf(level)} to #${to}. Does this make sense?</p>${neighbourBoxes(level, to)}` : "";
    send.disabled = !ready;
  };
  form.onsubmit = async e => {
    e.preventDefault();
    const { level, to } = read();
    if (send.disabled || !level) return;
    send.disabled = true;
    try {
      await loadRecords();
      if (OPEN_CHANGES.some(c => c.level === level)) throw new Error("That level already has a vote open.");
      const problem = positionOf(level) ? placementProblem(level, to) : "That level is no longer on the list.";
      if (problem) throw new Error(problem);
      await saveChange(level, to, positionOf(level));
      await loadRecords().catch(() => {});
      updateBadges();
      if (!form.isConnected) return;
      form.reset();
      [...form.elements.level.options].find(o => o.value === level)?.remove(); // it has a vote open now
      preview.innerHTML = "";
      document.getElementById("popup").showModal();
    } catch (err) {
      error.textContent = err instanceof TypeError ? "Couldn't connect. Check your internet and try again." : err.message;
      send.disabled = false;
      account();
    }
  };
}

function changeCard(c) {
  const now = positionOf(c.level), deadline = c.at + CHANGE_MS;
  const { latest, options, rejects } = tallyChange(c, CHANGE_VOTES);
  const mine = latest.get(player);
  const voted = mine !== undefined, open = !voted || editing.has(c.id);
  // "suggestion" if you started this change, or the spot you're backing was your own idea
  const firstToSuggest = CHANGE_VOTES.filter(v => v.change === c.id && v.to === mine).sort((a, b) => a.at - b.at)[0]?.player;
  const mySuggestion = player === c.player || (mine !== c.to && mine !== REJECT && firstToSuggest === player);
  const names = who => who.length ? who.map(esc).join(", ") : "nobody yet";
  const voteButton = (to, label) => {
    if (!player) return "";
    if (!open) return mine === to ? `<p class="my-vote">✓ Your vote</p>` : "";
    return `<button type="button" class="btn vote-for" data-id="${esc(c.id)}" data-to="${to}" aria-pressed="${mine === to}">${mine === to ? "✓ Your vote" : label}</button>`;
  };
  return `<article class="panel center" id="card-${esc(c.id)}">
    <h2 class="gd"><a href="#/level/${encodeURIComponent(c.level)}">${esc(c.level)}</a></h2>
    <p>currently <b>#${now}</b> · suggested by <b>${esc(c.player)}</b> · ${esc(new Date(c.at).toLocaleString())}</p>
    <p>Voting ends in <b class="countdown" data-deadline="${deadline}">${timeLeft(deadline)}</b></p>
    ${[...options].map(([to, who]) => `<div class="option">
      <h3 class="gd">Move to #${to}</h3>
      ${to === now ? "" : neighbourBoxes(c.level, Math.min(to, LIST.length))}
      <p>Approved by: ${names(who)}</p>
      ${voteButton(to, "Approve this")}
    </div>`).join("")}
    <div class="option">
      <h3 class="gd">Keep it where it is</h3>
      <p>Rejected by: ${names(rejects)}</p>
      ${voteButton(REJECT, "Reject any change")}
    </div>
    ${!player ? `<p><a href="#/signin">Sign in</a> to vote.</p>` : !open ? "" : `<form class="counter" data-id="${esc(c.id)}" data-level="${esc(c.level)}" novalidate>
        <label>Suggest a different placement<input name="to" type="number" min="1" max="${LIST.length}" step="1"></label>
        <div class="counter-preview" aria-live="polite"></div>
        <button class="btn" disabled>Suggest this instead</button>
        <p role="alert" class="warn"></p>
      </form>`}
    ${player === c.player && open ? `<p><button type="button" class="remove" data-remove="${esc(c.id)}" data-name="${esc(c.level)}">Remove my suggestion</button></p>` : ""}
    ${voted ? editButton(c.id, mySuggestion ? "Edit your suggestion" : "Edit your vote") : ""}
  </article>`;
}

function changesPage() {
  if (!CHANGES_ENABLED) return blockedPage("Placement Changes", CHANGES_OFF);
  app.innerHTML = `
    <h1 class="gd">Placement Changes</h1>
    <p class="center"><a class="btn" href="#/suggest">Suggest a placement change</a></p>
    <p class="panel narrow center muted">Voting stays open for 7 days. Approve a placement, reject the change, or suggest a different spot.</p>
    ${OPEN_CHANGES.length ? OPEN_CHANGES.map(changeCard).join("") : `<p class="panel narrow center">No placement changes are being voted on.</p>`}`;
  const cast = (button, showError, id, to) => act(button, showError, async () => {
    await loadRecords();
    if (!OPEN_CHANGES.some(c => c.id === id && c.at + CHANGE_MS > Date.now())) throw new Error("Voting on this one is over.");
    await saveChangeVote(id, to);
    editing.delete(id);
  });
  wireEditButtons();
  app.querySelectorAll(".vote-for").forEach(b => b.onclick = () => {
    // picking what you already have just closes editing
    if (b.getAttribute("aria-pressed") === "true") app.querySelector(`[data-edit="${CSS.escape(b.dataset.id)}"]`)?.click();
    else cast(b, alert, b.dataset.id, Number(b.dataset.to));
  });
  app.querySelectorAll(".counter").forEach(form => {
    const { id, level } = form.dataset, button = form.querySelector("button"),
      out = form.querySelector("[role=alert]"), preview = form.querySelector(".counter-preview");
    form.oninput = () => {
      const typed = form.elements.to.value, to = Number(typed);
      const problem = typed ? placementProblem(level, to) : "";
      out.textContent = problem;
      preview.innerHTML = typed && !problem ? neighbourBoxes(level, to) : "";
      button.disabled = !typed || !!problem;
    };
    form.onsubmit = e => {
      e.preventDefault();
      if (!button.disabled) cast(button, m => out.textContent = m, id, Number(form.elements.to.value));
    };
  });
  app.querySelectorAll("[data-remove]").forEach(b => b.onclick = () => {
    if (confirm(`Remove your suggestion for ${b.dataset.name}? Its votes go with it.`)) act(b, alert, () => deleteChange(b.dataset.remove));
  });
}

// Live countdowns, and applying a placement or vote the moment its time is up.
function tick() {
  document.querySelectorAll("[data-deadline]").forEach(el => el.textContent = timeLeft(+el.dataset.deadline));
  const due = PENDING.some(v => v.at + REVIEW_MS <= Date.now()) || OPEN_CHANGES.some(c => c.at + CHANGE_MS <= Date.now());
  if (!due) return;
  applyData();
  updateBadges();
  if (!busy()) route();
  refreshRecords(); // pick up any last-second suggestions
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
  updateBadges();
  document.getElementById("account").innerHTML = !FIREBASE_API_KEY ? ""
    : `<a class="btn" href="#/signin">${player ? esc(player) : "Sign in"}</a>`;
}

function notFound() {
  app.innerHTML = `<p class="panel center">Nothing here. <a href="#/">Back to the list</a></p>`;
}

// true while redrawing would wipe something the visitor is doing
const busy = () => !!document.querySelector("dialog[open]") || /^#\/(submit|signin|timemachine|verify|suggest)/.test(location.hash)
  || document.activeElement?.matches("#app input") || !!document.getElementById("form"); // a record form being filled in

// Pick up what other people submitted.
async function refreshRecords() {
  if (!DATABASE_URL) return;
  const offline = document.getElementById("offline");
  try {
    const changed = await loadRecords();
    offline.hidden = true;
    if (!changed) return;
    updateBadges();
    if (!busy()) route();
  } catch {
    offline.hidden = false;
  }
}

function route() {
  const [page = "", arg = ""] = location.hash.slice(2).split("/");
  const pages = {
    "": () => listPage(), list: () => listPage(arg),
    level: () => { let n = arg; try { n = decodeURIComponent(arg); } catch {} levelPage(n); },
    stats: statsPage, timemachine: timeMachinePage, submit: () => submitPage(), record: () => submitPage(arg), verify: verifyPage, pending: pendingPage, suggest: suggestPage, changes: changesPage, signin: signInPage,
  };
  (Object.hasOwn(pages, page) ? pages[page] : notFound)();
  const current = page === "list" || page === "level" ? "#/" : `#/${page}`;
  document.querySelectorAll("nav a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === current));
  const menu = document.getElementById("updates-menu");
  menu.open = false;
  menu.querySelector("summary").classList.toggle("on", ["suggest", "verify", "pending", "changes", "record"].includes(page));
  updateBadges();
  // links like #/pending/<id> (posted in Discord) jump to that card, once, when it has loaded
  const card = ["pending", "changes"].includes(page) && arg && document.getElementById(`card-${arg}`);
  if (card && jumped !== location.hash) {
    jumped = location.hash;
    card.scrollIntoView();
  }
}
let jumped = "";

addEventListener("hashchange", () => { editing.clear(); jumped = ""; scrollTo(0, 0); route(); refreshRecords(); });
// First visit: ask who you are. Skipped once signed in or after "just browsing".
if (FIREBASE_API_KEY && !player && !store.get("browsing") && !location.hash) history.replaceState(null, "", "#/signin");
account();
route();
refreshRecords();
setInterval(tick, 1000);
setInterval(() => document.hidden || refreshRecords(), 60000);
// close the List Updates menu when clicking elsewhere or pressing Escape
const updatesMenu = document.getElementById("updates-menu");
addEventListener("click", e => { if (!updatesMenu.contains(e.target) || e.target.closest("a")) updatesMenu.open = false; });
addEventListener("keydown", e => { if (e.key === "Escape") updatesMenu.open = false; });
