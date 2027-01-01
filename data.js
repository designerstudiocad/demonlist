// =====================================================================
// THE ONLY FILE YOU EDIT. Run `node test.js` after editing.
// =====================================================================

// Sign-in: paste the Web API key from your Firebase project here (it is meant to be
// public). While this is "", the site has no sign-in.
const FIREBASE_API_KEY = "AIzaSyAh9PvfFrlxrdpolgq305xGSGPgBoWE_kM";

// Realtime Database address from the Firebase console (no slash at the end).
// Submitted records are saved there. Its rules are in database.rules.json.
const DATABASE_URL = "https://demonlist-52361-default-rtdb.firebaseio.com";

// Optional attempt counts on submissions. The database must have the current
// database.rules.json published, or it refuses submissions that include them.
const ATTEMPTS_ENABLED = true;

// Optional enjoyment rating (/100) on submissions. Same rule as above: publish
// database.rules.json first, then set this to true.
const ENJOYMENT_ENABLED = true;

// "Submit a rating" button on level pages. Same rule: publish database.rules.json first.
const RATING_BUTTON_ENABLED = true;

// Verifications (new levels with 72 hours of placement suggestions). Publish
// database.rules.json first, then set this to true.
const VERIFICATIONS_ENABLED = true;

// Optional completion video link on record submissions. Publish database.rules.json
// first, then set this to true.
const RECORD_VIDEO_ENABLED = true;

// List percent on verifications (set by the verifier only). Publish database.rules.json
// first, then set this to true.
const LIST_PERCENT_ENABLED = true;

// Players removing their own submissions (nobody can remove anyone else's). Publish
// database.rules.json first, then set this to true. Until then only ADMIN's own buttons
// show, because the old database rules refuse everyone else.
const OWN_REMOVE_ENABLED = true;

// Placement opinions from record holders, which move levels 24 hours after being sent.
const OPINIONS_ENABLED = true;
// Placements decided after this moment shift sent numbers to follow the list.
const SHIFT_FROM = 1796344651689;
// Suggestions on pending levels sent after this moment only count with a record on the level.
const VOTE_NEEDS_RECORD_FROM = 1796345163239;
// Rows older than this belong to the old voting system.
const OPINIONS_FROM = 1796343754943;

// The database doesn't let anyone edit a suggestion, so owner-approved fixes go here.
// Each moves suggestions of `from` on one pending level to `to`, but only ones sent
// before `before`: anything suggested after the fix is left exactly as typed.
const SUGGESTION_FIXES = [
  // Walk: removing Mini Processing shifted the list up, so #60 became #59 (2026-11-29)
  { verification: "-P7dAnBBbMb7CVCZRETp", from: 60, to: 59, before: 1796003242845 },
];

// Editing your own record's attempts and video. Publish database.rules.json first,
// then set this to true.
const EDITS_ENABLED = true;

// The name in the "contact ... to fix a mistake" messages.
const ADMIN = "KingPenguin108";

// The four members. They show in the Stats Viewer even with 0 points.
const MEMBERS = ["Beastness09", "IGotSkillz", "KingPenguin108", "Xriv2o"];

const LAST_ADDED = { Beastness09: "Smoosh", IGotSkillz: "Unnamed 0", KingPenguin108: null, Xriv2o: null };

// The publisher is also the verifier (gets verifier points) unless you set verifier.
// null = not known yet (shows as TBA). To fill one in, add it to the level:
//   "Cove": level("Beastness09", { requirement: 55, verifier: "Xriv2o", id: "123", video: "https://youtu.be/..." }),
// requirement = list percent. Until it is set, only 100% records count.
// More than one creator: { creators: ["A", "B"] }
const level = (publisher, extra) => ({
  creators: [publisher], publisher, verifier: publisher, id: null, requirement: null, video: "", ...extra,
});

const LEVELS = {
  "Titan Travel": level("IGotSkillz"),
  "Kysf Challenge": level("IGotSkillz"),
  "Terrible Challenge": level("Beastness09"),
  "Drippy Dub": level("IGotSkillz", { id: "59631008" }),
  "Very Maybe Challenge": level("IGotSkillz"),
  "Wave Challenge 1": level("Beastness09"),
  "50K": level("IGotSkillz", { impossible: true }),
  "Penguin Journey": level("Beastness09"),
  "Challenger": level("IGotSkillz"),
  "Smoosh": level("Beastness09"),
  "Unoriginal Tride Cha": level("Beastness09"),
  "Invis Challenge": level("Beastness09"),
  "EDGE": level("Beastness09"),
  "titansfan challenge": level("IGotSkillz"),
  "Unnamed 0": level("IGotSkillz"),
  "Cove": level("Beastness09"),
  "Robot Challenge": level("Beastness09"),
  "EVW Challenge": level("IGotSkillz"),
  "Crystallize Layout": level("IGotSkillz"),
  "A C E R": level("IGotSkillz"),
  "shipcube": level("Beastness09", { verifier: "IGotSkillz" }),
  "Ez Wave Challenge": level("IGotSkillz"),
  "Landy Windscape": level("Beastness09"),
  "Challenge af": level("IGotSkillz"),
  "MEMRY": level("Beastness09"),
  "bad news larry": level("Beastness09"),
  "Gabriel": level("IGotSkillz"),
  "Anshhorn 1": level("Beastness09"),
  "Battl": level("IGotSkillz", { id: "69587442" }),
  "Intrusive Thoughts": level("Beastness09"),
  "Acer Challenge": level("IGotSkillz"),
  "Challenge III": level("IGotSkillz"),
  "Waver Gamer 2": level("Beastness09"),
  "a": level("Beastness09"),
  "Skillz Challenge 1": level("Beastness09"),
  "Acer Has Cancer": level("IGotSkillz", { id: "60456072" }),
  "Easy Peasy SubV": level("IGotSkillz", { id: "57584758" }),
  "Leap Through Time": level("IGotSkillz", { id: "42274182" }),
  "Spikelandy Windscape": level("Beastness09"),
  "Spikeland": level("Beastness09", { id: "87498872" }),
  "Oscar McClelin": level("Beastness09", { id: "89981826" }),
  "Problemcubic": level("Beastness09", { verifier: "IGotSkillz", id: "89637972" }),
  "speedGEIST": level("Beastness09", { id: "89389994" }),
  "Challenge II": level("IGotSkillz", { id: "41721406" }),
  "TURUESU": level("Beastness09", { id: "90258441" }),
  "wave": level("IGotSkillz", { id: "61434027" }),
  "JA": level("Beastness09"),
  "Waver Gamer 3": level("Beastness09", { id: "87646902" }),
  "Spider Challenge": level("IGotSkillz", { id: "58870451" }),
  "EVW impossible": level("Beastness09", { id: "85596922" }),
  "owie": level("Beastness09", { id: "84455753" }),
  "Mini Processing": level("Beastness09"),
  "id search 1": level("Beastness09", { id: "90333770" }),
  "Moi Challenge 2": level("Beastness09", { id: "91238745" }),
  "3 Click Challenge": level("IGotSkillz"),
  "ball cahla for xgavi": level("Beastness09", { id: "87074888" }),
  "IAYGOSYAOIYA": level("Beastness09", { id: "86907038" }),
  "chal swap w skilazzz": level("Beastness09", { impossible: true }),
  "Crimson Chaos": level("IGotSkillz", { id: "41385262" }),
  "BLADK NUTS": level("Beastness09", { id: "90008899" }),
  "DeCode UFO x20": level("IGotSkillz"),
  "Skillz Challenge 2": level("Beastness09", { id: "84430752" }),
  "Cancer": level("Beastness09", { id: "72272386" }),
  "RIP Michigun 2": level("IGotSkillz", { id: "68007024" }),
  "EEEEEK spooder": level("Beastness09", { id: "85876627" }),
  "Moi Challenge 1": level("Beastness09", { id: "80916245" }),
  "Destructo Challer": level("Beastness09", { id: "90381755" }),
  "waver gamer": level("Beastness09", { id: "85876233" }),
};

// The ranking as imported, hardest first. Don't edit this once history has
// started: add changes to CHANGELOG below instead.
const START_DATE = "2026-11-27"; // import date; real add dates are unknown
// The list was complete (100 levels) on Dec 10, so its timeline begins the next day. Position History
// and the Time Machine show nothing earlier; the full history above is still used to work out the list.
const HISTORY_START = "2026-12-11";
const START = [
  "Titan Travel",
  "Kysf Challenge",
  "Terrible Challenge",
  "Drippy Dub",
  "Very Maybe Challenge",
  "Wave Challenge 1",
  "50K",
  "Penguin Journey",
  "Challenger",
  "Smoosh",
  "Unoriginal Tride Cha",
  "Invis Challenge",
  "EDGE",
  "titansfan challenge",
  "Unnamed 0",
  "Cove",
  "Robot Challenge",
  "EVW Challenge",
  "Crystallize Layout",
  "A C E R",
  "shipcube",
  "Ez Wave Challenge",
  "Landy Windscape",
  "Challenge af",
  "MEMRY",
  "bad news larry",
  "Gabriel",
  "Anshhorn 1",
  "Battl",
  "Intrusive Thoughts",
  "Acer Challenge",
  "Challenge III",
  "Waver Gamer 2",
  "a",
  "Skillz Challenge 1",
  "Acer Has Cancer",
  "Easy Peasy SubV",
  "Leap Through Time",
  "Spikelandy Windscape",
  "Spikeland",
  "Oscar McClelin",
  "Problemcubic",
  "speedGEIST",
  "Challenge II",
  "TURUESU",
  "wave",
  "JA",
  "Waver Gamer 3",
  "Spider Challenge",
  "EVW impossible",
  "owie",
  "Mini Processing",
  "id search 1",
  "Moi Challenge 2",
  "3 Click Challenge",
  "ball cahla for xgavi",
  "IAYGOSYAOIYA",
  "chal swap w skilazzz",
  "Crimson Chaos",
  "BLADK NUTS",
  "DeCode UFO x20",
  "Skillz Challenge 2",
  "Cancer",
  "RIP Michigun 2",
  "EEEEEK spooder",
  "Moi Challenge 1",
  "Destructo Challer",
  "waver gamer",
];

// List history, OLDEST FIRST. The current list and the Time Machine come from this.
// Add new lines at the bottom (and add new levels to LEVELS above):
//   place a new level:  { date: "2026-12-01", level: "Name", to: 2 },
//   move a level:       same line, with its new position
//   remove a level:     { date: "2026-12-01", level: "Name", to: null },
// Levels sent in through Verifications are added automatically. A hand change made after
// one has been placed also needs  at: <Date.now()>  so it applies after the placement
// (and  online: true  if it is about that level), so that test.js knows.
const CHANGELOG = [
  ...START.map((name, i) => ({ date: START_DATE, level: name, to: i + 1 })),
  { date: "2026-11-28", level: "DeCode UFO x20", to: null },
  { date: "2026-11-28", level: "Unoriginal Tride Cha", to: null },
  { date: "2026-11-29", level: "50K", to: null },
  { date: "2026-11-29", level: "chal swap w skilazzz", to: null },
  { date: "2026-11-29", at: 1796002712598, level: "Mini Processing", to: null }, // unoriginal level
  // the last four votes under the old placement-change system
  { date: "2026-12-03", at: 1796343754943, level: "speedGEIST", to: 57 },
  { date: "2026-12-03", at: 1796343754944, level: "ball cahla for xgavi", to: 58 },
  { date: "2026-12-03", at: 1796343754945, level: "Wave Challenge 1", to: 9 },
  { date: "2026-12-03", at: 1796343754946, level: "Skillz Challenge 1", to: 8 },
  // placed before opinions could be gathered; the owner moved it by hand to the spot its victors agree on
  { date: "2026-12-07", at: 1796687550744, level: "Spider Challenge", to: 32 },
];

// Records submitted on the site are saved in the database, not here. This is only for
// records you want to add by hand, e.g. { player: "Xriv2o", level: "Cove", progress: 100 },
// optionally with  video: "https://youtu.be/..."
// A level's verifier is counted as 100% automatically.
const RECORDS = [
  { player: "Xriv2o", level: "Waver Gamer 3", progress: 100 },
  { player: "Beastness09", level: "shipcube", progress: 100 },
];

// Enjoyment ratings added by hand. Anything the same player submits on the site later replaces theirs.
const RATINGS = [
  { player: "KingPenguin108", level: "Battl", enjoyment: 37 },
  { player: "KingPenguin108", level: "Waver Gamer 3", enjoyment: 71 },
  { player: "KingPenguin108", level: "Crimson Chaos", enjoyment: 53 },
  { player: "KingPenguin108", level: "BLADK NUTS", enjoyment: 41 },
  { player: "KingPenguin108", level: "Skillz Challenge 2", enjoyment: 61 },
  { player: "KingPenguin108", level: "Cancer", enjoyment: 45 },
  { player: "KingPenguin108", level: "EEEEEK spooder", enjoyment: 15 },
  { player: "KingPenguin108", level: "Moi Challenge 1", enjoyment: 50 },
  { player: "KingPenguin108", level: "Destructo Challer", enjoyment: 51 },
  { player: "KingPenguin108", level: "waver gamer", enjoyment: 55 },
];
