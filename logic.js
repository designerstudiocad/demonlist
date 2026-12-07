// List rules and maths. No DOM in here, so test.js can run it in Node.

// Tuning knobs. Same zones as pointercrate.
const MAIN_END = 50;      // #1-50: records from the list percent up
const EXTENDED_END = 100; // #51-100: 100% only. Below that is Legacy (no points).
const TOP_POINTS = 250;   // points for beating #1
const DECAY = 0.97;       // each position down is worth 3% less

const round2 = n => Math.round(n * 100) / 100;

const zone = pos => pos <= MAIN_END ? "main" : pos <= EXTENDED_END ? "extended" : "legacy";

// Lowest progress that counts at this position (null = no records accepted).
// No list percent set yet = 100% only.
const minProgress = (pos, req) => ({ main: req ?? 100, extended: 100, legacy: null })[zone(pos)];

const fullPoints = pos => zone(pos) === "legacy" ? 0 : TOP_POINTS * DECAY ** (pos - 1);

// 100% = full points. Below that, pointercrate's partial curve:
// 10% of full at the list percent, rising towards 50% just under 100%.
function points(pos, progress, req) {
  const min = minProgress(pos, req);
  if (min === null || progress < min || progress > 100) return 0;
  if (progress === 100) return round2(fullPoints(pos));
  // below 100 here means req is set, so no division by zero
  return round2(fullPoints(pos) * 5 ** ((progress - req) / (100 - req)) / 10);
}

// Difficulty faces by list position: [last position with this face, file in faces/, name].
// Bands were chosen by the group; edit the numbers to move them.
const FACES = [
  [9, "demon-extreme", "Extreme Demon"], [17, "demon-insane", "Insane Demon"], [26, "demon-hard", "Hard Demon"],
  [32, "demon-medium", "Medium Demon"], [38, "demon-easy", "Easy Demon"], [44, "insane", "Insane"],
  [49, "harder", "Harder"], [60, "hard", "Hard"], [62, "normal", "Normal"], [Infinity, "easy", "Easy"],
];
const UNRANKED_FACE = ["unrated", "N/A"];

const faceFor = pos => pos ? FACES.find(f => pos <= f[0]).slice(1) : UNRANKED_FACE;

// Replay history up to and including `date` (YYYY-MM-DD). No date = today's list.
function listAt(changelog, date = "9999-12-31") {
  const list = [];
  for (const c of changelog) {
    if (c.date > date) continue;
    const i = list.indexOf(c.level);
    if (i !== -1) list.splice(i, 1);
    if (c.to !== null) list.splice(c.to - 1, 0, c.level);
  }
  return list;
}

// Every time a level's position changed, oldest first, with what caused it.
// from/to are positions; null = not on the list.
// ponytail: replays the whole changelog per level page; fine for hundreds of lines.
function positionHistory(changelog, name) {
  const history = [], list = [];
  const where = n => list.indexOf(n) + 1 || null;
  for (const c of changelog) {
    const from = where(name), otherFrom = where(c.level);
    if (otherFrom) list.splice(otherFrom - 1, 1);
    if (c.to !== null) list.splice(c.to - 1, 0, c.level);
    const to = where(name);
    if (from === to) continue;
    const cause = c.to === null ? "removed" : !otherFrom ? "added" : "moved";
    history.push({ date: c.date, from, to, cause, by: c.level });
  }
  return history;
}

// A verifier can add the video to their own level afterwards. It is stored as a record:
// their own 100% with a link. `by` is who was signed in (the database rules check it),
// so nobody else can set it. A video already on the level wins. Safe to run again.
function attachVerificationVideos(levels, records) {
  for (const [name, level] of Object.entries(levels)) {
    if (level.videoRecord) {
      level.video = "";
      delete level.videoRecord;
      delete level.videoRecordAt;
    }
    if (level.video) continue;
    const own = records.filter(r => r.level === name && r.id && r.video && r.progress === 100
      && r.player === level.verifier && r.by === level.verifier)
      .sort((a, b) => (b.at || 0) - (a.at || 0))[0];
    if (own) Object.assign(level, { video: own.video, videoRecord: own.id, videoRecordAt: own.at || 0 });
  }
}

// ---- Editing your own record ----
// Saved records never change. An edit is stored beside them: the owner's attempts and
// video for one level (0 and "" mean none). It applies only to what existed when it was
// made, so a record that is removed and sent again starts fresh.
function cleanEdits(data) {
  return Object.values(data)
    .filter(e => e && typeof e.player === "string" && typeof e.level === "string" && Number.isFinite(e.at)
      && (e.attempts === 0 || validAttempts(e.attempts)) && validVideo(e.video))
    .map(e => ({ player: e.player, level: e.level, attempts: e.attempts, video: e.video, at: e.at }));
}

// Puts levels back to how they were before any verifier edit.
function undoLevelEdits(levels) {
  for (const level of Object.values(levels)) {
    if (!level.beforeEdit) continue;
    Object.assign(level, level.beforeEdit);
    delete level.beforeEdit;
  }
}

// Returns the records with edits applied. A verifier's edit changes their level itself,
// so their video becomes the verification video. Call undoLevelEdits first.
function applyEdits(levels, records, edits) {
  const latest = new Map();
  [...edits].sort((a, b) => a.at - b.at).forEach(e => latest.set(JSON.stringify([e.player, e.level]), e));
  for (const [name, level] of Object.entries(levels)) {
    const e = latest.get(JSON.stringify([level.verifier, name]));
    if (!e || e.at <= (level.videoRecordAt || 0)) continue;
    level.beforeEdit = { video: level.video, verifierAttempts: level.verifierAttempts };
    Object.assign(level, { video: e.video, verifierAttempts: e.attempts || undefined });
  }
  return records.map(r => {
    const e = latest.get(JSON.stringify([r.player, r.level]));
    return e && e.at > (r.at || 0) ? { ...r, video: e.video || undefined, attempts: e.attempts || undefined } : r;
  });
}

// Only the record holder may edit a record, or take their submitted one down; nobody can
// touch anyone else's. A verification can't be removed, and hand-added records have no id.
// database.rules.json enforces the same ownership.
const canEdit = (r, who) => !!(who && r.player === who);
const canRemove = (r, who) => !!(canEdit(r, who) && r.id && !r.verification);

// Returns an error message, or "". Blank attempts/video mean none; blank enjoyment means unchanged.
function checkEdit({ attempts, video, enjoyment }) {
  if (attempts !== 0 && !validAttempts(attempts)) return "Attempts must be a whole number from 1 to 10,000,000, or left blank.";
  if (enjoyment !== undefined && !validEnjoyment(enjoyment)) return "Enjoyment must be a whole number from 1 to 100.";
  return validVideo(video) ? "" : "The video must be a link starting with http:// or https://, or left blank.";
}

// All records for a level, verification included, one per player (best), highest first.
function levelRecords(name, levels, records) {
  const best = new Map();
  const { verifier, video, verifierAttempts, videoRecord } = levels[name];
  const all = [
    ...(verifier ? [{ player: verifier, level: name, progress: 100, video, verification: true, ...(videoRecord && { id: videoRecord }), ...(verifierAttempts && { attempts: verifierAttempts }) }] : []),
    ...records.filter(r => r.level === name),
  ];
  for (const r of all) {
    if (!best.has(r.player) || r.progress > best.get(r.player).progress) best.set(r.player, r);
  }
  return [...best.values()].sort((a, b) => b.progress - a.progress);
}

const validAttempts = n => Number.isInteger(n) && n >= 1 && n <= 10000000;

const validEnjoyment = n => Number.isInteger(n) && n >= 1 && n <= 100;

// Database rows -> records. Anything malformed or for an unknown level is dropped.
function cleanRecords(data, levels) {
  return Object.entries(data)
    .filter(([, r]) => r && typeof r.player === "string" && r.player.trim() && Object.hasOwn(levels, r.level)
      && Number.isInteger(r.progress) && r.progress >= 1 && r.progress <= 100)
    .map(([id, r]) => ({ id, player: r.player, level: r.level, progress: r.progress,
      ...(validAttempts(r.attempts) && { attempts: r.attempts }),
      ...(r.video && validVideo(r.video) && { video: r.video }),
      ...(typeof r.by === "string" && { by: r.by }),
      ...(Number.isFinite(r.at) && { at: r.at }),
      ...(validEnjoyment(r.enjoyment) && { enjoyment: r.enjoyment, at: Number(r.at) || 0 }) }));
}

// Database rows from the rating button. Malformed or unknown-level rows are dropped.
function cleanRatings(data, levels) {
  return Object.values(data)
    .filter(r => r && typeof r.player === "string" && r.player.trim() && Object.hasOwn(levels, r.level) && validEnjoyment(r.enjoyment))
    .map(r => ({ player: r.player, level: r.level, enjoyment: r.enjoyment, at: Number(r.at) || 0 }));
}

// player -> their current rating of a level. Newest wins; hand-added ones (no time) are oldest.
function ratingsFor(name, entries) {
  const latest = new Map();
  [...entries].sort((a, b) => (a.at || 0) - (b.at || 0)).forEach(r => {
    if (r.level === name && validEnjoyment(r.enjoyment)) latest.set(r.player, r.enjoyment);
  });
  return latest;
}

// A level's average rating, one rating per player.
function enjoymentFor(name, entries) {
  const ratings = [...ratingsFor(name, entries).values()];
  return { count: ratings.length, average: ratings.length ? round2(ratings.reduce((a, b) => a + b) / ratings.length) : null };
}

// ---- Verifications: new levels wait 72 hours for placement suggestions ----
const REVIEW_MS = 72 * 60 * 60 * 1000;
const LIST_TIME_ZONE = "America/Los_Angeles"; // fixed, so everyone gets the same placement date
const dateIn = ms => new Date(ms).toLocaleDateString("en-CA", { timeZone: LIST_TIME_ZONE });

const validName = s => typeof s === "string" && s.trim() === s && s.length >= 1 && s.length <= 50 && s !== "__proto__";
const validLevelId = s => typeof s === "string" && /^\d{1,12}$/.test(s);
const validPlacement = n => Number.isInteger(n) && n >= 1 && n <= 1000;
const validListPercent = n => Number.isInteger(n) && n >= 1 && n <= 100;
const validVideo = s => s === "" || (typeof s === "string" && s.length <= 300 && /^https?:\/\/\S+\.\S+$/i.test(s));

// Database rows -> verifications, oldest first. Anything malformed is dropped.
function cleanVerifications(data) {
  return Object.entries(data)
    .filter(([, v]) => v && validName(v.name) && typeof v.player === "string" && v.player && validLevelId(v.levelId)
      && validEnjoyment(v.enjoyment) && validPlacement(v.placement) && Number.isFinite(v.at))
    .map(([id, v]) => ({ id, name: v.name, player: v.player, levelId: v.levelId, enjoyment: v.enjoyment, placement: v.placement,
      at: v.at, video: validVideo(v.video ?? "") ? v.video ?? "" : "", ...(validAttempts(v.attempts) && { attempts: v.attempts }),
      ...(validListPercent(v.listPercent) && { listPercent: v.listPercent }) }))
    .sort((a, b) => a.at - b.at);
}

function cleanVotes(data) {
  return Object.values(data)
    .filter(v => v && typeof v.verification === "string" && typeof v.player === "string" && validPlacement(v.placement) && Number.isFinite(v.at));
}

// player -> latest suggestion made before the deadline. The verifier's own number is on the verification.
function votesFor(v, votes) {
  const latest = new Map();
  votes.filter(x => x.verification === v.id && x.player !== v.player && x.at < v.at + REVIEW_MS)
    .sort((a, b) => a.at - b.at).forEach(x => latest.set(x.player, x.placement));
  return latest;
}

// A suggestion sent after `since` needs its sender to have a record on that pending level.
// Records are sent at list percent or better, so any waiting record will do.
const votesWithRecords = (votes, verifications, records, since) => votes.filter(x => {
  if (x.at < since) return true;
  const v = verifications.find(p => p.id === x.verification);
  return !!v && waitingRecords(v, records).some(r => r.player === x.player);
});

// The verifier counts as two people, unless two or more others all disagree with them
// the same way (all higher or all lower): then just one, against verifier bias.
const verifierWeight = (mine, others) => others.length >= 2 && (others.every(n => n < mine) || others.every(n => n > mine)) ? 1 : 2;

// A plain average, rounded, with the verifier weighted as above.
// Nobody else suggesting = verifier's number.
function placementFor(v, votes) {
  const others = [...votesFor(v, votes).values()], w = verifierWeight(v.placement, others);
  return Math.round(others.reduce((a, b) => a + b, w * v.placement) / (w + others.length));
}

// ---- Placement opinions: record holders say where a level belongs ----
// Stored in the database's `changes` node: {player, level, to: the opinion, at}.
const OPINION_MS = 24 * 60 * 60 * 1000; // an opinion takes effect this long after it's sent
const SMALL_MOVE = 3;                   // moves this small need two people who agree

// Rows from before `since` belong to the old voting system and are ignored.
function cleanOpinions(data, since = 0) {
  return Object.values(data)
    .filter(c => c && validName(c.level) && typeof c.player === "string" && c.player && validPlacement(c.to) && Number.isFinite(c.at) && c.at >= since)
    .map(c => ({ level: c.level, player: c.player, placement: c.to, at: c.at }))
    .sort((a, b) => a.at - b.at);
}

// Where `level` should go, or null to leave it. `latest` is player -> their newest opinion.
// A rounded average with the verifier weighted like placementFor; their number is their
// newest opinion, else what they suggested when verifying (`original`), else where it is now.
// Everyone else's is their newest opinion, else what they suggested while it was pending.
// A move of SMALL_MOVE spots or fewer needs two non-verifiers who want that direction.
function opinionTarget(list, level, latest, verifier, original) {
  const now = list.indexOf(level) + 1;
  if (!now) return null;
  const mine = latest.get(verifier) ?? original ?? now;
  const others = [...latest].filter(([who]) => who !== verifier).map(([, n]) => n);
  const all = [...Array(verifierWeight(mine, others)).fill(mine), ...others];
  const to = Math.min(Math.round(all.reduce((a, b) => a + b) / all.length), list.length);
  if (to === now) return null;
  const agreeing = others.filter(n => Math.sign(n - now) === Math.sign(to - now)).length;
  return Math.abs(to - now) > SMALL_MOVE || agreeing >= 2 ? to : null;
}

// ---- Numbers follow the list ----
// A number someone sent means a spot between particular levels. When other levels are added,
// moved or removed afterwards, the number shifts so it still means that spot. A level that
// lands exactly there goes underneath. What's stored is never changed; this is recalculated.
const changeTime = c => c.at ?? Date.parse(`${c.date}T00:00:00-08:00`);
function shiftSpot(changelog, level, n, since) {
  const list = [];
  let gap = n - 1; // levels above the wanted spot, not counting `level` itself
  const where = name => list.filter(x => x !== level).indexOf(name);
  for (const c of changelog) {
    const later = c.level !== level && changeTime(c) > since;
    const from = later ? where(c.level) : -1;
    const i = list.indexOf(c.level);
    if (i !== -1) list.splice(i, 1);
    if (c.to !== null) list.splice(c.to - 1, 0, c.level);
    if (!later) continue;
    if (from !== -1 && from < gap) gap--;
    const to = where(c.level);
    if (to !== -1 && to < gap) gap++;
  }
  return gap + 1;
}
const shifted = (changelog, level, item) => ({ ...item, placement: shiftSpot(changelog, level, item.placement, item.at) });

// ---- Notifications ----
// For each section: how many items are open, and how many this player hasn't looked at yet.
// `seen` is the ids they have; their own verifications are never new. Signed out, nothing is.
function notifications(player, pending, seen) {
  const todo = player ? pending.filter(v => v.player !== player && !seen.includes(v.id)).length : 0;
  return { additions: { open: pending.length, todo } };
}

// Red with the number of new ones wins; otherwise grey with the number still open.
const badge = (...sections) => {
  const todo = sections.reduce((n, s) => n + s.todo, 0);
  return todo ? { count: todo, red: true } : { count: sections.reduce((n, s) => n + s.open, 0), red: false };
};

// Applies owner-approved SUGGESTION_FIXES (data.js) to a verification or a vote on one.
const fixSuggestion = (item, verificationId, fixes) => {
  const fix = fixes.find(f => f.verification === verificationId && f.from === item.placement && item.at < f.before);
  return fix ? { ...item, placement: fix.to } : item;
};

// The history including every verification whose 72 hours are up. There is no server:
// each visitor works this out from the same data, so they all get the same list.
// ponytail: "is it time yet" uses the visitor's clock; a wrong clock sees it early or late.
// `opinions` come from record holders; `eligible(player, level)` says who has a record,
// `verifiers` is level -> username for the levels in data.js.
// Placements that happened before `shiftFrom` used the numbers exactly as sent.
function buildList(baseChangelog, baseNames, verifications, votes, now, opinions = [], eligible = () => true, verifiers = {}, shiftFrom = 0) {
  const taken = new Set(baseNames.map(n => n.toLowerCase()));
  const pending = [], due = [];
  for (const v of [...verifications].sort((a, b) => a.at - b.at)) {
    if (taken.has(v.name.toLowerCase())) continue; // first one with a name wins
    taken.add(v.name.toLowerCase());
    (v.at + REVIEW_MS <= now ? due : pending).push(v);
  }
  // an opinion changed before it took effect never counts: the new one starts its own 24 hours
  const standing = opinions.filter(o => !opinions.some(p => p.player === o.player && p.level === o.level && p.at > o.at && p.at < o.at + OPINION_MS));
  // Oldest first by date, then time. Hand-written lines without `at` count as the start of their day.
  const events = [
    ...baseChangelog,
    ...due.map(v => ({ date: dateIn(v.at + REVIEW_MS), at: v.at + REVIEW_MS, level: v.name, auto: "add" })),
    ...standing.filter(o => o.at + OPINION_MS <= now && eligible(o.player, o.level))
      .map(o => ({ date: dateIn(o.at + OPINION_MS), at: o.at + OPINION_MS, level: o.level, sent: o.at, auto: "opinion" })),
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.at || 0) - (b.at || 0));
  const changelog = [], landed = new Map();
  // a level with no verifier number: where it sat before opinions first touched it
  const anchors = new Map();
  for (const { auto, ...c } of events) {
    // a suggestion past the bottom of the list means "put it at the bottom"
    const follow = (level, item) => c.at > shiftFrom ? shifted(changelog, level, item) : item;
    if (auto === "add") {
      const v = due.find(d => d.name === c.level);
      c.to = placementFor(follow(v.name, v), votes.filter(x => x.verification === v.id).map(x => follow(v.name, x)));
      c.to = Math.min(c.to, listAt(changelog).length + 1);
      landed.set(c.level, c.to);
    } else if (auto === "opinion") {
      const latest = new Map();
      const v = due.find(d => d.name === c.level);
      // what people suggested while it was pending counts as their opinion until they send a newer one
      if (v) votesFor(v, votes.filter(x => x.verification === v.id).map(x => follow(c.level, x))).forEach((n, who) => latest.set(who, n));
      // only opinions that have waited their full time too
      standing.filter(o => o.level === c.level && o.at <= c.sent && eligible(o.player, o.level))
        .forEach(o => latest.set(o.player, follow(c.level, o).placement));
      const list = listAt(changelog);
      // not its newest spot, or every recalculation would creep further towards the opinions
      if (!v && !anchors.has(c.level)) anchors.set(c.level, { placement: list.indexOf(c.level) + 1, at: c.at });
      const original = v ? follow(c.level, v) : shifted(changelog, c.level, anchors.get(c.level));
      c.to = opinionTarget(list, c.level, latest, v?.player ?? verifiers[c.level], original.placement);
      delete c.sent;
      if (c.to === null) continue;
    }
    changelog.push(c);
  }
  // The verifier's list percent is only kept by a level that is placed on the Main List.
  const placed = due.map(v => ({ ...v, listPercent: landed.get(v.name) <= MAIN_END ? v.listPercent ?? null : null }));
  return { changelog, placed, pending };
}

const levelFromVerification = v => ({
  creators: [v.player], publisher: v.player, verifier: v.player, id: v.levelId, requirement: v.listPercent ?? null, video: v.video,
  ...(v.attempts && { verifierAttempts: v.attempts }),
});

// Records can be sent while a level is still pending. They sit unused until it is placed.
// Ones older than the verification belong to an earlier, removed submission of the same name.
const waitingRecords = (v, records) => records.filter(r => r.level === v.name && r.at >= v.at);

// Whether a database record counts, given the placed verifications. One sent during the wait
// below 100% only counts if the level kept its list percent (landed on the Main List).
function countsWhenPlaced(r, placed) {
  const v = placed.find(p => p.name === r.level);
  return !v || (r.at >= v.at && (r.at >= v.at + REVIEW_MS || r.progress >= (v.listPercent ?? 100)));
}

// Returns an error message, or "". taken/ids = names and level IDs already used.
function checkVerification(v, taken, ids, maxPlacement) {
  if (!validName(v.name)) return "Enter the level's name (up to 50 characters).";
  if (taken.some(n => n.toLowerCase() === v.name.toLowerCase())) return "A level with that name is already listed, pending or was removed.";
  if (!validEnjoyment(v.enjoyment)) return "Enjoyment must be a whole number from 1 to 100.";
  if (!validVideo(v.video)) return "The video must be a link starting with http:// or https://, or left blank.";
  if (!validLevelId(v.levelId)) return "Enter the level ID (numbers only).";
  if (ids.includes(v.levelId)) return "That level ID is already used by another level.";
  if (v.attempts !== undefined && !validAttempts(v.attempts)) return "Attempts must be a whole number from 1 to 10,000,000, or left blank.";
  if ("listPercent" in v && !validListPercent(v.listPercent)) return "List percent must be a whole number from 1 to 100.";
  return checkPlacement(v.placement, maxPlacement);
}

const checkPlacement = (n, max) => validPlacement(n) && n <= max ? "" : `Suggested placement must be a whole number from 1 to ${max}.`;

// How many list points an accepted submission adds to its holder's score.
function pointsGained(sub, list, levels, records) {
  const pos = list.indexOf(sub.level) + 1, req = levels[sub.level].requirement;
  const old = levelRecords(sub.level, levels, records).find(r => r.player.toLowerCase() === sub.player.toLowerCase());
  return round2(points(pos, sub.progress, req) - (old ? points(pos, old.progress, req) : 0));
}

// Stats viewer: one entry per person, ranked by score.
function playerStats(list, levels, records, members = []) {
  const players = new Map();
  const get = name => {
    if (!players.has(name)) {
      players.set(name, { name, score: 0, completed: [], verified: [], progress: [], created: [], published: [] });
    }
    return players.get(name);
  };
  members.forEach(get);
  list.forEach((name, i) => {
    const level = levels[name], pos = i + 1;
    level.creators.forEach(c => get(c).created.push({ name, pos }));
    get(level.publisher).published.push({ name, pos });
    for (const r of levelRecords(name, levels, records)) {
      const p = get(r.player);
      p.score += points(pos, r.progress, level.requirement);
      const bucket = r.verification ? p.verified : r.progress === 100 ? p.completed : p.progress;
      bucket.push({ name, pos, progress: r.progress });
    }
  });
  const ranked = [...players.values()].map(p => ({ ...p, score: round2(p.score) }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  // Ties share a rank.
  ranked.forEach((p, i) => p.rank = i && p.score === ranked[i - 1].score ? ranked[i - 1].rank : i + 1);
  return ranked;
}

// ---- Milestones: a completion harder than anything the player had beaten ----
// null unless beating `level` is a new hardest. Verifications count as completions.
function newHardest(player, level, list, levels, records) {
  const pos = list.indexOf(level) + 1;
  const i = list.findIndex(name => name !== level
    && levelRecords(name, levels, records).some(r => r.player === player && r.progress === 100));
  if (!pos || (i !== -1 && i + 1 < pos)) return null;
  return { pos, previous: i === -1 ? null : { name: list[i], pos: i + 1 } };
}

// level names are typed by players: stop them turning into Discord formatting
const md = s => String(s).replace(/[\\*_~`|<>\[\]#]/g, "\\$&");

// `names` is username -> real name, kept privately (this file is public)
const milestoneText = ({ player, level, pos, previous, attempts, enjoyment, video }, names) => [
  `🏆 **${md(names?.[player] ? `${names[player]} (${player})` : player)}** completed their new hardest level: **${md(level)}**!`,
  "",
  `Current placement: #${pos}`,
  `Attempts: ${attempts ? attempts.toLocaleString("en-US") : "-"}`,
  `Enjoyment: ${enjoyment ? `${enjoyment}/100` : "-"}`,
  previous ? `This was a jump from #${previous.pos} **${md(previous.name)}**` : "This is their first completion on the list",
  "",
  video || "No video",
].join("\n");

// Returns an error message, or "" if the submission is acceptable.
function checkSubmission(sub, list, levels, records) {
  const pos = list.indexOf(sub.level) + 1;
  if (!pos) return "Pick a level that is on the list.";
  if (levels[sub.level].impossible) return "This level is impossible due to updates.";
  if (!sub.player.trim()) return "Enter the record holder's name.";
  const min = minProgress(pos, levels[sub.level].requirement);
  if (min === null) return "Legacy List levels don't accept new records.";
  if (!Number.isInteger(sub.progress) || sub.progress < min || sub.progress > 100) {
    return min === 100 ? "This level only accepts 100%." : `Progress must be a whole number from ${min} to 100.`;
  }
  if (sub.attempts !== undefined && !validAttempts(sub.attempts)) return "Attempts must be a whole number from 1 to 10,000,000, or left blank.";
  if (sub.enjoyment !== undefined && !validEnjoyment(sub.enjoyment)) return "Enjoyment must be a whole number from 1 to 100, or left blank.";
  if (sub.video && !validVideo(sub.video)) return "The video must be a link starting with http:// or https://, or left blank.";
  const old = levelRecords(sub.level, levels, records)
    .find(r => r.player.toLowerCase() === sub.player.trim().toLowerCase());
  if (old && old.progress >= sub.progress) return `${old.player} already has ${old.progress}% on this level.`;
  return "";
}

if (typeof module !== "undefined") {
  module.exports = { MAIN_END, EXTENDED_END, zone, minProgress, points, FACES, faceFor, listAt, positionHistory, attachVerificationVideos, canEdit, canRemove, cleanEdits, undoLevelEdits, applyEdits, checkEdit, cleanRecords, cleanRatings, ratingsFor, enjoymentFor, pointsGained, levelRecords, playerStats, checkSubmission,
    OPINION_MS, cleanOpinions, opinionTarget, shiftSpot, notifications, badge,
    fixSuggestion, REVIEW_MS, cleanVerifications, cleanVotes, votesFor, votesWithRecords, placementFor, buildList, levelFromVerification, waitingRecords, countsWhenPlaced, checkVerification, checkPlacement, newHardest, md, milestoneText };
}
