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
  [10, "demon-extreme", "Extreme Demon"], [18, "demon-insane", "Insane Demon"], [27, "demon-hard", "Hard Demon"],
  [33, "demon-medium", "Medium Demon"], [39, "demon-easy", "Easy Demon"], [45, "insane", "Insane"],
  [51, "harder", "Harder"], [63, "hard", "Hard"], [65, "normal", "Normal"], [Infinity, "easy", "Easy"],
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

// All records for a level, verification included, one per player (best), highest first.
function levelRecords(name, levels, records) {
  const best = new Map();
  const { verifier, video } = levels[name];
  const all = [
    ...(verifier ? [{ player: verifier, level: name, progress: 100, video, verification: true }] : []),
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
  const old = levelRecords(sub.level, levels, records)
    .find(r => r.player.toLowerCase() === sub.player.trim().toLowerCase());
  if (old && old.progress >= sub.progress) return `${old.player} already has ${old.progress}% on this level.`;
  return "";
}

if (typeof module !== "undefined") {
  module.exports = { zone, minProgress, points, FACES, faceFor, listAt, positionHistory, cleanRecords, cleanRatings, ratingsFor, enjoymentFor, pointsGained, levelRecords, playerStats, checkSubmission };
}
