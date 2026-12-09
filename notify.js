// Posts list news to Discord. Run by .github/workflows/discord.yml, not by the website.
//   node notify.js state.json     (webhook links come from environment variables)
//   DAILY=1 posts only the website update log (.github/workflows/daily-updates.yml)
//   DRY=1 prints instead of posting. TEST=all (or one channel's name) sends a hello.
//   TEST=hardests posts everyone's current hardest to Milestones.
const fs = require("fs");
const L = require("./logic.js");

const SITE = "https://designerstudiocad.github.io/demonlist/";
const CHANNELS = {
  pending: "DISCORD_PENDING", milestones: "DISCORD_MILESTONES",
  changelog: "DISCORD_CHANGELOG", updates: "DISCORD_UPDATES",
};

const { md } = L;
const bold = s => `**${md(s)}**`;
const when = (ms, style) => `<t:${Math.floor(ms / 1000)}:${style}>`; // shown in each reader's own time zone
const link = path => `<${SITE}#/${path}>`; // <> stops a preview, so only the video gets one

// "above A and below B" for the level at index i
const between = (list, i) => [list[i + 1] && `above ${bold(list[i + 1])}`, list[i - 1] && `below ${bold(list[i - 1])}`]
  .filter(Boolean).join(" and ");

// One line of list history in words, or null if nothing moved.
function describeMove(before, after, name, requirement) {
  const from = before.indexOf(name), to = after.indexOf(name);
  if (from === to) return null;
  if (to === -1) return `${bold(name)} has been removed from the list (it was #${from + 1}).`;
  const spot = [`#${to + 1}`, between(after, to)].filter(Boolean).join(", ");
  let text = from === -1
    ? `${bold(name)} has been placed at ${spot}${requirement && to < L.MAIN_END ? `, with a list requirement of ${requirement}%` : ""}.`
    : `${bold(name)} has been ${to < from ? "raised" : "lowered"} from #${from + 1} to ${spot}.`;
  // other levels that crossed into a lower list because of this
  const pushed = [[L.MAIN_END, "Extended List"], [L.EXTENDED_END, "Legacy List"]].flatMap(([end, title]) => {
    const names = before.filter((n, i) => n !== name && i < end && after.indexOf(n) >= end);
    return names.length ? [`${names.map(bold).join(", ")} into the ${title}`] : [];
  });
  if (pushed.length) text += ` This pushes ${pushed.join(", and ")}.`;
  return text;
}

// "Would place at #12 (above X)" for a pending level, as the votes stand now
function wouldPlace(v, site) {
  const projected = Math.min(L.placementFor(v, site.VOTES), site.LIST.length + 1);
  const below = site.LIST[projected - 1];
  return `Would place at #${projected}${below ? ` (above ${md(below)})` : " (bottom of the list)"}`;
}

function pendingText(v, site) {
  return [
    `🆕 ${bold(v.name)} has been verified by ${bold(v.player)}!`,
    `Sent ${when(v.at, "f")} · places ${when(v.at + L.REVIEW_MS, "R")}`,
    `Level ID: \`${v.levelId}\``,
    `Enjoyment: ${v.enjoyment}/100`,
    `Attempts: ${v.attempts ? v.attempts.toLocaleString("en-US") : "-"}`,
    v.listPercent && `List percent 🔒 set by ${md(v.player)}: ${v.listPercent}%`,
    wouldPlace(v, site),
    `\nSubmit a record to suggest a placement: ${link(`pending/${v.id}`)}`,
    v.video ? `Verification video: ${v.video}` : "No verification video",
  ].filter(Boolean).join("\n");
}

const REMIND_MS = 12 * 60 * 60 * 1000; // reminder this long before a pending level places
const reminderText = (v, site) => [
  `⏰ ${bold(v.name)} places ${when(v.at + L.REVIEW_MS, "R")}!`,
  `Play it and submit a record to vote on its placement: ${link(`pending/${v.id}`)}`,
  wouldPlace(v, site),
].join("\n");

// Placements before milestones existed are never celebrated.
const MILESTONES_FROM = Date.parse("2026-11-30T20:30:00-08:00");

// The website celebrates records as they're sent. These are the ones nobody is there to send:
// when a pending level places, for its verifier and anyone who beat it while it waited.
function placementMilestones(site, since, names) {
  const found = [], list = [];
  for (const c of site.CHANGELOG) {
    const i = list.indexOf(c.level);
    if (i !== -1) list.splice(i, 1);
    if (c.to !== null) list.splice(c.to - 1, 0, c.level);
    const v = site.PLACED.find(p => p.name === c.level && p.at + L.REVIEW_MS === c.at);
    if (!v || c.at < Math.max(since, MILESTONES_FROM)) continue;
    // only what had been beaten by the time it placed
    const records = site.RECORDS.filter(r => (r.at || 0) < c.at);
    for (const r of L.levelRecords(v.name, site.LEVELS, records).filter(r => r.progress === 100)) {
      const hardest = L.newHardest(r.player, v.name, list, site.LEVELS, records);
      if (!hardest) continue;
      found.push({ at: c.at, channel: "milestones", key: `milestone:${r.player}|${v.id}`, text: L.milestoneText({
        player: r.player, level: v.name, ...hardest, attempts: r.attempts, video: r.video,
        enjoyment: r.verification ? v.enjoyment : r.enjoyment ?? L.ratingsFor(v.name, site.RATINGS_ALL).get(r.player),
      }, names) });
    }
  }
  return found;
}

// Standing milestones: every 1,000 list points, and beating every level of a list.
// state.held[key] is 0 while the player has it, or the time they lost it.
// Getting one back is only news after a long time without it.
const DAY = 24 * 60 * 60 * 1000;
const GAP = { points: 10 * DAY, done: 30 * DAY };
const LISTS = { main: "Main List", extended: "Extended List", all: "entire list" };

function standings(site, now) {
  const have = new Map(); // key -> text
  for (const p of L.playerStats(site.LIST, site.LEVELS, site.RECORDS)) {
    // the record that took them over, if their newest one did (not a list move)
    const last = site.LIST.flatMap((name, i) => L.levelRecords(name, site.LEVELS, site.RECORDS)
      .filter(r => r.player === p.name && r.at).map(r => ({ r, pos: i + 1 }))).sort((a, b) => b.r.at - a.r.at)[0];
    const before = last ? p.score - L.points(last.pos, last.r.progress, site.LEVELS[last.r.level].requirement) : p.score;
    for (let k = 1000; k <= p.score; k += 1000) have.set(`points|${p.name}|${k}`, { player: p.name, k, score: p.score, by: before < k ? last.r : null });
  }
  const live = site.LIST.slice(0, L.EXTENDED_END).map((name, i) => ({ name, pos: i + 1 })).filter(l => !site.LEVELS[l.name].impossible);
  // the Extended List (and so the whole list) only counts once all 50 of its spots are filled
  const full = site.LIST.length >= L.EXTENDED_END;
  const groups = { main: live.filter(l => l.pos <= L.MAIN_END), extended: full ? live.filter(l => l.pos > L.MAIN_END) : [], all: full ? live : [] };
  const beat = new Map(); // level -> players with 100%
  for (const l of live) beat.set(l.name, new Set(L.levelRecords(l.name, site.LEVELS, site.RECORDS).filter(r => r.progress === 100).map(r => r.player)));
  for (const player of new Set(site.RECORDS.map(r => r.player))) {
    for (const [list, levels] of Object.entries(groups)) {
      if (!levels.length || !levels.every(l => beat.get(l.name).has(player))) continue;
      // the level that finished it: their newest one there, if it's from the last day (not a list move)
      const newest = levels.flatMap(l => L.levelRecords(l.name, site.LEVELS, site.RECORDS).filter(r => r.player === player && r.progress === 100 && r.at))
        .sort((a, b) => b.at - a.at)[0];
      have.set(`done|${player}|${list}`, { player, list, levels, by: newest && now - newest.at < DAY ? newest : null });
    }
  }
  return have;
}

function standingMilestones(site, state, now, names) {
  const have = standings(site, now);
  if (!state.held) { // first run: what people already have isn't news
    state.held = Object.fromEntries([...have.keys()].map(k => [k, 0]));
    return [];
  }
  const held = state.held, fresh = [];
  for (const k of Object.keys(held)) if (held[k] === 0 && !have.has(k)) held[k] = now;
  for (const k of have.keys()) {
    if (!(k in held) || (held[k] && now - held[k] >= GAP[k.split("|")[0]])) fresh.push(k);
    else held[k] = 0; // came back too soon: no message
  }
  // one message per player and kind: the biggest one
  const best = new Map();
  for (const k of fresh) {
    const [kind, player] = k.split("|"), id = `${kind}|${player}`;
    best.set(id, [...(best.get(id) || []), k]);
  }
  const who = p => bold(names?.[p] ? `${names[p]} (${p})` : p);
  return [...best.values()].map(keys => {
    const top = keys.reduce((a, b) => have.get(b).k > have.get(a).k || have.get(b).list === "all" ? b : a);
    const m = have.get(top);
    const text = m.k ? [`🏆 ${who(m.player)} passed **${m.k.toLocaleString("en-US")} list points**${!m.by ? "" : m.by.progress === 100 ? ` with their completion of ${bold(m.by.level)}` : ` with their ${m.by.progress}% on ${bold(m.by.level)}`}!`, "", `Total: ${m.score.toLocaleString("en-US")} points`, link("stats")]
      : [`🏆 ${who(m.player)} has beaten every level on the **${LISTS[m.list]}**${m.by ? ` with their completion of ${bold(m.by.level)}` : ""}!`, "",
        `That's all ${m.levels.length} levels from #${m.levels[0].pos} to #${m.levels.at(-1).pos}.`];
    return { channel: "milestones", key: `${top}@${now}`, hold: keys, text: text.join("\n") };
  });
}

// Each player's current hardest, in the order given. "Jump from" is the next hardest they've beaten.
function currentHardests(site, players, names) {
  return players.flatMap(player => {
    const level = site.LIST.find(n => L.levelRecords(n, site.LEVELS, site.RECORDS).some(r => r.player === player && r.progress === 100));
    if (!level) return [];
    const r = L.levelRecords(level, site.LEVELS, site.RECORDS).find(r => r.player === player);
    return [L.milestoneText({ player, level, ...L.newHardest(player, level, site.LIST, site.LEVELS, site.RECORDS),
      attempts: r.attempts, video: r.video, enjoyment: L.ratingsFor(level, site.RATINGS_ALL).get(player) ?? r.enjoyment }, names)];
  });
}
const SHOWCASE_ORDER = ["IGotSkillz", "Beastness09", "Xriv2o", "KingPenguin108"];

// updates.json is a list of { id, at, text }, `at` being when the change shipped. At 9 PM
// Pacific, everything shipped since the last 9 PM goes out as one message (or as soon after
// as a run happens). No bullets, no message.
function updateDigests(updates, sent, now) {
  // Pacific wall-clock time, "2026-12-01 21:00:00": comparing these handles summer time
  const wall = ms => new Date(ms).toLocaleString("sv-SE", { timeZone: "America/Los_Angeles" });
  let [day, time] = wall(now).split(" ");
  if (time < "21:00:00") day = new Date(Date.parse(`${day}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);
  const items = updates.filter(u => !sent.includes(`update:${u.id}`) && wall(Date.parse(u.at)) <= `${day} 21:00:00`);
  if (!items.length) return [];
  const keys = items.map(u => `update:${u.id}`);
  const title = new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });
  return [{ channel: "updates", key: keys[0], keys, text: [`🛠️ **Website updates · ${title}**`, ...items.map(u => `• ${u.text}`)].join("\n") }];
}

// Everything not posted yet, as [{ channel, key, text }].
// state.since: results from before the bot was switched on are never announced.
function messages(site, state, now, names) {
  const results = [], list = [], moved = new Set();
  for (const c of site.CHANGELOG) {
    const before = [...list];
    const i = list.indexOf(c.level);
    if (i !== -1) list.splice(i, 1);
    if (c.to !== null) list.splice(c.to - 1, 0, c.level);
    // hand-written lines in data.js have only a date
    const at = c.at ?? Date.parse(`${c.date}T23:59:59-08:00`);
    const text = describeMove(before, list, c.level, site.LEVELS[c.level]?.requirement);
    if (!text) continue;
    if (c.at) moved.add(`${c.level}|${c.at}`);
    // the position is left out of timed keys, so editing older history can't repost them
    if (at >= state.since) results.push({ at, level: c.level, to: c.to, key: `log:${c.level}|${c.at ?? `${c.date}|${c.to}`}`, text: `📋 ${text}` });
  }
  // History was rewritten (a rule changed) if a change is dated before news already posted, or
  // a posted change now lands somewhere else. Say where the level was last shown and where it
  // is now, once per level, instead of the old history.
  const lastPosted = Math.max(0, ...results.filter(m => state.sent.includes(m.key)).map(m => m.at));
  const tos = state.tos || {}, sent = m => state.sent.includes(m.key);
  const late = state.list ? results.filter(m => sent(m) ? m.key in tos && tos[m.key] !== m.to : m.at < lastPosted) : [];
  for (const level of new Set(late.map(m => m.level))) {
    const mine = late.filter(m => m.level === level), text = describeMove(state.list, site.LIST, level, site.LEVELS[level]?.requirement);
    results.splice(results.indexOf(mine[0]), 1, { ...mine.at(-1), key: `late:${level}@${now}`, keys: mine.map(m => m.key),
      tos: Object.fromEntries(mine.map(m => [m.key, m.to])), text: text && `📋 ${text}` });
    mine.slice(1).forEach(m => results.splice(results.indexOf(m), 1));
  }
  return [
    ...site.PENDING.map(v => ({ channel: "pending", key: `pending:${v.id}`, text: pendingText(v, site) })),
    ...site.PENDING.filter(v => now >= v.at + L.REVIEW_MS - REMIND_MS)
      .map(v => ({ channel: "pending", key: `reminder:${v.id}`, text: reminderText(v, site) })),
    ...results.sort((a, b) => a.at - b.at).map(({ key, keys, to, tos, text }) => ({ channel: "changelog", key, keys, tos: tos ?? { [key]: to }, text })),
    ...placementMilestones(site, state.since, names),
  ].filter(m => !state.sent.includes(m.key));
}

// The same list the website shows: its own code, reading the same database.
async function loadSite() {
  const code = ["data.js", "logic.js", "db.js"].map(f => fs.readFileSync(`${__dirname}/${f}`, "utf8")).join("\n");
  return new Function(`const LIST = []; // app.js makes this on the website
    ${code}
    return loadRecords().then(() => ({ LEVELS, CHANGELOG, LIST, PENDING, PLACED, VOTES,
      RECORDS, RATINGS_ALL: ratingEntries() }));`)();
}

// Errors never include the webhook link: logs of a public repo are public.
async function send(url, text) {
  const res = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: `@everyone\n${text}`.slice(0, 2000), allowed_mentions: { parse: ["everyone"] } }),
  }).catch(() => ({ ok: false, status: "no connection" }));
  if (!res.ok) throw new Error(`Discord refused (${res.status})`);
  await new Promise(done => setTimeout(done, 1200)); // Discord limits how fast webhooks post
}

async function main(stateFile) {
  const { DRY, TEST, DAILY } = process.env;
  // logs of this public repo are public: never print the names
  const names = JSON.parse(process.env.MILESTONE_NAMES || "{}");
  const hooks = Object.fromEntries(Object.entries(CHANNELS).map(([channel, name]) => [channel, process.env[name]?.trim()]));
  // the daily job only has the updates webhook; the other job has the rest
  const mine = Object.keys(CHANNELS).filter(c => TEST ? TEST === "all" || TEST === c || (TEST === "hardests" && c === "milestones") : (c === "updates") === !!DAILY);
  const missing = mine.filter(c => !hooks[c]);
  missing.forEach(c => console.log(`No webhook saved for ${c} (${CHANNELS[c]}).`));
  if (TEST === "hardests") {
    if (!DRY && !hooks.milestones) throw new Error("No webhook saved for milestones.");
    for (const text of currentHardests(await loadSite(), SHOWCASE_ORDER, names)) {
      DRY ? console.log(`--- milestones\n${text}`) : await send(hooks.milestones, text);
      if (!DRY) console.log("Sent a current hardest.");
    }
    return;
  }
  if (TEST) {
    for (const channel of mine.filter(c => hooks[c])) {
      await send(hooks[channel], `✅ Demonlist is connected. This channel gets the **${channel}** messages.`);
      console.log(`Test sent: ${channel}`);
    }
    if (missing.length || !mine.length) process.exitCode = 1;
    return;
  }
  const updates = JSON.parse(fs.readFileSync(`${__dirname}/updates.json`, "utf8"));
  const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8"))
    : { since: Date.now(), sent: updates.map(u => `update:${u.id}`) }; // first run: no backlog
  const save = () => DRY || fs.writeFileSync(stateFile, JSON.stringify(state, null, 1) + "\n");
  save();
  const broken = new Set();
  const site = DAILY ? null : await loadSite(), now = Date.now();
  const queue = DAILY ? updateDigests(updates, state.sent, now) : [...messages(site, state, now, names), ...standingMilestones(site, state, now, names)];
  save();
  for (const m of queue) {
    if (broken.has(m.channel) || (!DRY && !hooks[m.channel])) continue;
    try {
      if (m.text) DRY ? console.log(`--- ${m.channel}\n${m.text}`) : await send(hooks[m.channel], m.text); // null: nothing to say
      if (m.hold) m.hold.forEach(k => state.held[k] = 0);
      else state.sent.push(...(m.keys || [m.key]).filter(k => !state.sent.includes(k)));
      if (m.tos) Object.assign(state.tos ||= {}, m.tos); // where each posted change put its level
      save();
    } catch (err) {
      console.error(`${m.channel}: ${err.message}`);
      broken.add(m.channel); // keep its order; try again next run
      process.exitCode = 1;
    }
  }
  if (site && !broken.has("changelog") && (DRY || hooks.changelog)) { state.list = site.LIST; save(); } // what Discord has been told
}

if (require.main === module) main(process.argv[2] || "state.json");
else module.exports = { describeMove, messages, updateDigests, placementMilestones, standingMilestones };
