// Posts list news to Discord. Run by .github/workflows/discord.yml, not by the website.
//   node notify.js state.json     (webhook links come from environment variables)
//   DAILY=1 posts only the website update log (.github/workflows/daily-updates.yml)
//   DRY=1 prints instead of posting. TEST=1 sends a hello to each channel.
const fs = require("fs");
const L = require("./logic.js");

const SITE = "https://designerstudiocad.github.io/demonlist/";
const CHANNELS = {
  pending: "DISCORD_PENDING", changes: "DISCORD_CHANGES",
  changelog: "DISCORD_CHANGELOG", updates: "DISCORD_UPDATES",
};

// level names are typed by players: stop them turning into Discord formatting
const md = s => String(s).replace(/[\\*_~`|<>\[\]#]/g, "\\$&");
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

function pendingText(v, site) {
  const projected = Math.min(L.placementFor(v, site.VOTES), site.LIST.length + 1);
  const others = [...L.votesFor(v, site.VOTES)].map(([who, n]) => `${md(who)}: #${n}`);
  const below = site.LIST[projected - 1];
  return [
    `🆕 ${bold(v.name)} has been verified by ${bold(v.player)}!`,
    `Sent ${when(v.at, "f")} · places ${when(v.at + L.REVIEW_MS, "R")}`,
    `Level ID: \`${v.levelId}\``,
    `Enjoyment: ${v.enjoyment}/100`,
    `Attempts: ${v.attempts ? v.attempts.toLocaleString("en-US") : "-"}`,
    `${md(v.player)}'s suggestion: #${v.placement}`,
    v.listPercent && `List percent 🔒 set by ${md(v.player)}: ${v.listPercent}%`,
    `Others' suggestions: ${others.join(" · ") || "none yet"}`,
    `Would place at #${projected}${below ? ` (above ${md(below)})` : " (bottom of the list)"}`,
    v.listPercent && projected <= L.MAIN_END && `On the Main List, so records would count from ${v.listPercent}%.`,
    `\nSuggest a placement or submit a record: ${link(`pending/${v.id}`)}`,
    v.video ? `Verification video: ${v.video}` : "No verification video",
  ].filter(Boolean).join("\n");
}

function changeText(c, site) {
  const now = site.LIST.indexOf(c.level) + 1;
  const { options, rejects } = L.tallyChange(c, site.CHANGE_VOTES);
  const names = who => who.map(md).join(", ") || "nobody yet";
  return [
    `🔀 ${bold(c.player)} suggested moving ${bold(c.level)} to #${c.to}`,
    `Currently #${now} · suggested ${when(c.at, "f")} · voting ends ${when(c.at + L.CHANGE_MS, "R")}`,
    ...[...options].flatMap(([to, who]) => {
      const { harder, easier } = L.neighbours(site.LIST, c.level, Math.min(to, site.LIST.length));
      return [`\n__Move to #${to}__`,
        `Easier than: ${harder ? md(harder) : "nothing, it would be the new #1"}`,
        `Harder than: ${easier ? md(easier) : "nothing, it would be last"}`,
        `Approved by: ${names(who)}`];
    }),
    `\nRejected by: ${names(rejects)}`,
    `\nVote here: ${link(`changes/${c.id}`)}`,
  ].join("\n");
}

// updates.json is a list of { id, date, text }. A day's bullets go out together at 9 PM
// Pacific on the following day (or as soon after as a run happens). No bullets, no message.
function updateDigests(updates, sent, now) {
  const zone = { timeZone: "America/Los_Angeles" };
  // before 9 PM, the newest day that is due is the day before yesterday
  const hour = Number(new Date(now).toLocaleString("en-US", { ...zone, hour: "2-digit", hourCycle: "h23" }));
  const today = new Date(now).toLocaleDateString("en-CA", zone);
  const newest = new Date(Date.parse(`${today}T12:00:00Z`) - (hour >= 21 ? 1 : 2) * 864e5).toISOString().slice(0, 10);
  const days = new Map();
  for (const u of updates) {
    if (sent.includes(`update:${u.id}`) || u.date > newest) continue;
    days.set(u.date, [...(days.get(u.date) || []), u]);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, items]) => {
    const keys = items.map(u => `update:${u.id}`);
    const title = new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });
    return { channel: "updates", key: keys[0], keys, text: [`🛠️ **Website updates · ${title}**`, ...items.map(u => `• ${u.text}`)].join("\n") };
  });
}

// Everything not posted yet, as [{ channel, key, text }].
// state.since: results from before the bot was switched on are never announced.
function messages(site, state, now) {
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
    if (at >= state.since) results.push({ at, key: `log:${c.level}|${c.at ?? `${c.date}|${c.to}`}`, text: `📋 ${text}` });
  }
  // votes that ended without moving anything
  for (const c of site.CHANGES) {
    const end = c.at + L.CHANGE_MS, pos = site.LIST.indexOf(c.level) + 1;
    if (end > now || end < state.since || !pos || moved.has(`${c.level}|${end}`)) continue;
    results.push({ at: end, key: `kept:${c.id}`, text: `📋 ${bold(c.level)} stays where it is. The vote to move it to #${c.to} ended with no change.` });
  }
  return [
    ...site.PENDING.map(v => ({ channel: "pending", key: `pending:${v.id}`, text: pendingText(v, site) })),
    ...site.OPEN_CHANGES.map(c => ({ channel: "changes", key: `change:${c.id}`, text: changeText(c, site) })),
    ...results.sort((a, b) => a.at - b.at).map(({ key, text }) => ({ channel: "changelog", key, text })),
  ].filter(m => !state.sent.includes(m.key));
}

// The same list the website shows: its own code, reading the same database.
async function loadSite() {
  const code = ["data.js", "logic.js", "db.js"].map(f => fs.readFileSync(`${__dirname}/${f}`, "utf8")).join("\n");
  return new Function(`const LIST = []; // app.js makes this on the website
    ${code}
    return loadRecords().then(() => ({ LEVELS, CHANGELOG, LIST, PENDING, VOTES, CHANGES, CHANGE_VOTES, OPEN_CHANGES }));`)();
}

// Errors never include the webhook link: logs of a public repo are public.
async function send(url, text) {
  const res = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: text.slice(0, 2000), allowed_mentions: { parse: [] } }),
  }).catch(() => ({ ok: false, status: "no connection" }));
  if (!res.ok) throw new Error(`Discord refused (${res.status})`);
  await new Promise(done => setTimeout(done, 1200)); // Discord limits how fast webhooks post
}

async function main(stateFile) {
  const { DRY, TEST, DAILY } = process.env;
  const hooks = Object.fromEntries(Object.entries(CHANNELS).map(([channel, name]) => [channel, process.env[name]?.trim()]));
  // the daily job only has the updates webhook; the other job has the rest
  const mine = Object.keys(CHANNELS).filter(c => TEST || (c === "updates") === !!DAILY);
  const missing = mine.filter(c => !hooks[c]);
  missing.forEach(c => console.log(`No webhook saved for ${c} (${CHANNELS[c]}).`));
  if (TEST) {
    for (const channel of Object.keys(CHANNELS).filter(c => hooks[c])) {
      await send(hooks[channel], `✅ Demonlist is connected. This channel gets the **${channel}** messages.`);
      console.log(`Test sent: ${channel}`);
    }
    if (missing.length) process.exitCode = 1;
    return;
  }
  const updates = JSON.parse(fs.readFileSync(`${__dirname}/updates.json`, "utf8"));
  const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8"))
    : { since: Date.now(), sent: updates.map(u => `update:${u.id}`) }; // first run: no backlog
  const save = () => DRY || fs.writeFileSync(stateFile, JSON.stringify(state, null, 1) + "\n");
  save();
  const broken = new Set();
  const queue = DAILY ? updateDigests(updates, state.sent, Date.now()) : messages(await loadSite(), state, Date.now());
  for (const m of queue) {
    if (broken.has(m.channel) || (!DRY && !hooks[m.channel])) continue;
    try {
      DRY ? console.log(`--- ${m.channel}\n${m.text}`) : await send(hooks[m.channel], m.text);
      state.sent.push(...(m.keys || [m.key]));
      save();
    } catch (err) {
      console.error(`${m.channel}: ${err.message}`);
      broken.add(m.channel); // keep its order; try again next run
      process.exitCode = 1;
    }
  }
}

if (require.main === module) main(process.argv[2] || "state.json");
else module.exports = { describeMove, messages, updateDigests };
