// Submitted records, kept in Firebase Realtime Database (REST API, no SDK).
const HAND_RECORDS = [...RECORDS]; // the ones typed into data.js
let recordsSnapshot = "";
let ONLINE_RATINGS = []; // from the rating button
// every enjoyment rating: hand-added, a verifier's, sent with a record, or from the rating button
const ratingEntries = () => [...RATINGS, ...PLACED.map(v => ({ player: v.player, level: v.name, enjoyment: v.enjoyment, at: v.at })), ...RECORDS, ...ONLINE_RATINGS];

// What data.js says, before any verifications are placed on top of it
const BASE_NAMES = Object.keys(LEVELS), BASE_CHANGELOG = [...CHANGELOG], BASE_LAST_ADDED = { ...LAST_ADDED };
let VERIFICATIONS = [], VOTES = [], PENDING = [], PLACED = [];
let RAW_VOTES = [], RAW_OPINIONS = []; // as sent; the ones above follow the list
let OPINIONS = [], NEXT_OPINION = Infinity; // when the next opinion takes effect
const BASE_VERIFIERS = Object.fromEntries(Object.entries(LEVELS).map(([n, l]) => [n, l.verifier]));

// Rebuilds LEVELS, CHANGELOG and LIST, placing every verification whose 72 hours are up.
function rebuildList() {
  // you need a record on a level for your opinion on it to count (verifying is one)
  const holders = new Set([...HAND_RECORDS, ...Object.values(rawData[0]).filter(Boolean)].map(r => JSON.stringify([r.player, r.level])));
  VERIFICATIONS.forEach(v => holders.add(JSON.stringify([v.player, v.name])));
  Object.entries(BASE_VERIFIERS).forEach(([level, who]) => holders.add(JSON.stringify([who, level])));
  const now = Date.now();
  const state = buildList(BASE_CHANGELOG, BASE_NAMES, VERIFICATIONS, RAW_VOTES, now, RAW_OPINIONS,
    (who, level) => holders.has(JSON.stringify([who, level])), BASE_VERIFIERS, SHIFT_FROM);
  NEXT_OPINION = Math.min(...RAW_OPINIONS.map(o => o.at + OPINION_MS).filter(t => t > now));
  // what's still waiting is shown with numbers that match today's list
  const today = (level, item) => shifted(state.changelog, level, item);
  PENDING = state.pending.map(v => today(v.name, v));
  VOTES = RAW_VOTES.map(x => {
    const v = state.pending.find(p => p.id === x.verification);
    return v ? today(v.name, x) : x;
  });
  OPINIONS = RAW_OPINIONS.map(o => today(o.level, o));
  PLACED = state.placed;
  Object.keys(LEVELS).filter(n => !BASE_NAMES.includes(n)).forEach(n => delete LEVELS[n]);
  PLACED.forEach(v => LEVELS[v.name] = levelFromVerification(v));
  CHANGELOG.splice(0, CHANGELOG.length, ...state.changelog);
  LIST.splice(0, LIST.length, ...listAt(CHANGELOG));
  Object.assign(LAST_ADDED, BASE_LAST_ADDED);
  PLACED.filter(v => LIST.includes(v.name)).forEach(v => LAST_ADDED[v.player] = v.name);
}

async function readNode(node) {
  const res = await fetch(`${DATABASE_URL}/${node}.json`, { cache: "no-store" });
  if (!res.ok) throw new Error("Couldn't load the latest records. Try again.");
  return (await res.json()) ?? {};
}

let rawData = [{}, {}, {}, {}, {}, {}]; // records, ratings, verifications, votes, opinions, edits as last read
function applyData() {
  const [records, ratings, verifications, votes, opinions, edits] = rawData;
  RAW_OPINIONS = cleanOpinions(opinions, OPINIONS_FROM);
  VERIFICATIONS = cleanVerifications(verifications).map(v => fixSuggestion(v, v.id, SUGGESTION_FIXES));
  RAW_VOTES = votesWithRecords(cleanVotes(votes), VERIFICATIONS,
    Object.values(records).filter(Boolean), VOTE_NEEDS_RECORD_FROM).map(v => fixSuggestion(v, v.verification, SUGGESTION_FIXES));
  rebuildList(); // first: records can only attach to levels that exist
  const all = [...HAND_RECORDS, ...cleanRecords(records, LEVELS).filter(r => countsWhenPlaced(r, PLACED))];
  undoLevelEdits(LEVELS);
  attachVerificationVideos(LEVELS, all);
  RECORDS.splice(0, RECORDS.length, ...applyEdits(LEVELS, all, cleanEdits(edits)));
  ONLINE_RATINGS = cleanRatings(ratings, LEVELS);
}

// Records already sent for a pending verification.
const pendingRecords = v => waitingRecords(v, cleanRecords(rawData[0], { [v.name]: true }));

// Re-reads everything from the database. Returns true if anything changed. Throws if unreachable.
async function loadRecords() {
  const data = await Promise.all([
    readNode("records"),
    RATING_BUTTON_ENABLED ? readNode("ratings") : {},
    VERIFICATIONS_ENABLED ? readNode("verifications") : {},
    VERIFICATIONS_ENABLED ? readNode("votes") : {},
    OPINIONS_ENABLED ? readNode("changes") : {},
    EDITS_ENABLED ? readNode("edits") : {},
  ]);
  const snapshot = JSON.stringify(data);
  if (snapshot === recordsSnapshot) return false;
  recordsSnapshot = snapshot;
  rawData = data;
  applyData();
  return true;
}

async function writeRecord(path, options) {
  const token = await idToken();
  const res = await fetch(`${DATABASE_URL}/${path}.json?auth=${encodeURIComponent(token)}`, options);
  if (!res.ok) throw new Error(res.status === 401 ? "The database refused that. Tell " + ADMIN + "." : "Couldn't save. Try again.");
}

const saveRecord = ({ player: holder, level, progress, video, attempts, enjoyment }) => writeRecord("records", {
  method: "POST",
  body: JSON.stringify({ player: holder, level, progress, video, attempts, enjoyment, by: player, at: { ".sv": "timestamp" } }),
});

const deleteRecord = id => writeRecord(`records/${encodeURIComponent(id)}`, { method: "DELETE" });

// Sent straight from the browser so it's instant. The Discord link lives in the database where
// only signed-in members can read it (typed in by hand in the Firebase console).
// ponytail: a failed send isn't retried; it takes a real server to guarantee delivery.
async function celebrate(milestone) {
  try {
    const auth = encodeURIComponent(await idToken());
    // the link, plus real names if they've been added: both readable by members only
    const res = await fetch(`${DATABASE_URL}/secrets.json?auth=${auth}`, { cache: "no-store" });
    const { milestones: url, names } = (res.ok && await res.json()) || {};
    if (!/^https:\/\/(ptb\.|canary\.)?discord(app)?\.com\/api\/webhooks\//.test(url)) return console.warn("Milestones isn't set up yet.");
    const sent = await fetch(url, {
      method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ content: `@everyone\n${milestoneText(milestone, names)}`, allowed_mentions: { parse: ["everyone"] } }),
    });
    if (!sent.ok) console.warn(`Milestone message refused (${sent.status}).`);
  } catch {
    console.warn("Couldn't send the milestone message.");
  }
}

// Ratings are only ever added; the newest one per player counts.
const saveRating = (level, enjoyment) => writeRecord("ratings", {
  method: "POST",
  body: JSON.stringify({ player, level, enjoyment, at: { ".sv": "timestamp" } }),
});

const serverTime = { ".sv": "timestamp" };
const saveVerification = ({ name, enjoyment, video, levelId, attempts, placement, listPercent }) => writeRecord("verifications", {
  method: "POST",
  body: JSON.stringify({ name, player, enjoyment, video, levelId, attempts, placement, listPercent, at: serverTime }),
});
// Suggestions are only ever added; the newest one per player counts.
const saveVote = (verification, placement) => writeRecord("votes", {
  method: "POST",
  body: JSON.stringify({ verification, player, placement, at: serverTime }),
});
const deleteVerification = id => writeRecord(`verifications/${encodeURIComponent(id)}`, { method: "DELETE" });
// Opinions are only ever added; the newest one per player and level counts. They live in
// `changes`, whose database rules already fit (`from` is where the level was).
const saveOpinion = (level, to, from) => writeRecord("changes", {
  method: "POST",
  body: JSON.stringify({ level, player, to, from, at: serverTime }),
});
// Edits are only ever added; the newest one per player and level counts.
const saveEdit = (level, { attempts, video }) => writeRecord("edits", {
  method: "POST",
  body: JSON.stringify({ player, level, attempts, video, at: serverTime }),
});
