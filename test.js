// Run with: node test.js  (also checks data.js for typos)
const assert = require("assert");
const fs = require("fs");
const L = require("./logic.js");

assert.strictEqual(L.points(1, 100, 50), 250);
assert.strictEqual(L.points(1, 50, 50), 25);       // 10% at list percent
assert.strictEqual(L.points(1, 49, 50), 0);
assert.strictEqual(L.points(51, 99, 50), 0);       // extended: 100% only
assert.ok(L.points(51, 100, 50) > 0);
assert.ok(L.points(50, 50, 50) > 0);
assert.deepStrictEqual([50, 51, 100, 101].map(L.zone), ["main", "extended", "extended", "legacy"]);
assert.strictEqual(L.points(101, 100, 50), 0);     // legacy
assert.ok(L.points(2, 100, 50) < 250);

const log = [
  { date: "2026-01-01", level: "A", to: 1 },
  { date: "2026-02-01", level: "B", to: 1 },
  { date: "2026-03-01", level: "A", to: 1 },
  { date: "2026-04-01", level: "B", to: null },
];
assert.deepStrictEqual(L.listAt(log, "2025-12-31"), []);
assert.deepStrictEqual(L.listAt(log, "2026-02-01"), ["B", "A"]);
assert.deepStrictEqual(L.listAt(log, "2026-03-15"), ["A", "B"]);
assert.deepStrictEqual(L.listAt(log), ["A"]);

const brief = h => h.map(e => [e.date.slice(5, 7), e.from, e.to, e.cause, e.by].join(" "));
assert.deepStrictEqual(brief(L.positionHistory(log, "A")), ["01  1 added A", "02 1 2 added B", "03 2 1 moved A"]);
assert.deepStrictEqual(brief(L.positionHistory(log, "B")), ["02  1 added B", "03 1 2 moved A", "04 2  removed B"]);
assert.deepStrictEqual(L.positionHistory(log, "Z"), []);

const tiers = Array.from({ length: 63 }, (_, i) => L.faceFor(i + 1)[1]);
const bands = tiers.reduce((out, t, i) => { out.at(-1)?.[0] === t ? out.at(-1)[2] = i + 1 : out.push([t, i + 1, i + 1]); return out; }, []);
assert.deepStrictEqual(bands.map(b => b.join(" ")), ["Extreme Demon 1 9", "Insane Demon 10 17", "Hard Demon 18 26",
  "Medium Demon 27 32", "Easy Demon 33 38", "Insane 39 44", "Harder 45 49", "Hard 50 60", "Normal 61 62", "Easy 63 63"]);
assert.strictEqual(L.faceFor(500)[1], "Easy");
assert.strictEqual(L.faceFor(0)[1], "N/A");
for (const [file] of [...L.FACES.map(f => f.slice(1)), ["unrated"]]) assert.ok(fs.existsSync(`${__dirname}/faces/${file}.png`), file);

const levels = { A: { creators: ["x"], publisher: "x", verifier: "v", requirement: 50 } };
const recs = [{ player: "p", level: "A", progress: 100 }, { player: "p", level: "A", progress: 60 }];
const stats = L.playerStats(["A"], levels, recs);
assert.strictEqual(stats.find(s => s.name === "p").score, 250); // best record only
assert.strictEqual(stats.find(s => s.name === "v").rank, 1);    // verifier scores, ties share rank
assert.strictEqual(stats.find(s => s.name === "x").score, 0);   // creating gives no points

const sub = { level: "A", player: "new", progress: 50 };
assert.strictEqual(L.checkSubmission(sub, ["A"], levels, recs), "");
for (const bad of [{ progress: 49 }, { progress: 101 }, { progress: NaN }, { player: " " }, { player: "P" }, { level: "Z" }]) {
  assert.ok(L.checkSubmission({ ...sub, ...bad }, ["A"], levels, recs), JSON.stringify(bad));
}

// unknown list percent = 100% only; unknown verifier = no verification record
assert.strictEqual(L.points(1, 99, null), 0);
assert.strictEqual(L.points(1, 100, null), 250);
const tba = { A: { ...levels.A, verifier: null, requirement: null } };
assert.deepStrictEqual(L.levelRecords("A", tba, []), []);
assert.ok(L.checkSubmission(sub, ["A"], tba, []));
assert.ok(L.checkSubmission(sub, ["A"], { A: { ...levels.A, impossible: true } }, []));
assert.strictEqual(L.playerStats(["A"], tba, [], ["idle"]).find(s => s.name === "idle").score, 0);

const rows = {
  ok: { player: "p", level: "A", progress: 80 }, badLevel: { player: "p", level: "constructor", progress: 80 },
  badProgress: { player: "p", level: "A", progress: "100" }, over: { player: "p", level: "A", progress: 101 },
  noName: { player: " ", level: "A", progress: 80 }, empty: null,
};
assert.deepStrictEqual(L.cleanRecords(rows, levels), [{ id: "ok", player: "p", level: "A", progress: 80 }]);
const run = { level: "A", player: "n", progress: 100 };
assert.strictEqual(L.pointsGained(run, ["A"], levels, []), 250);
assert.strictEqual(L.pointsGained(run, ["A"], levels, [{ player: "n", level: "A", progress: 50 }]), 225);

assert.strictEqual(L.cleanRecords({ a: { ...rows.ok, attempts: 512 } }, levels)[0].attempts, 512);
assert.ok(!("attempts" in L.cleanRecords({ a: { ...rows.ok, attempts: "<b>" } }, levels)[0]));
assert.strictEqual(L.checkSubmission({ ...sub, attempts: 3 }, ["A"], levels, recs), "");
for (const attempts of [0, -1, 1.5, NaN, 1e8]) assert.ok(L.checkSubmission({ ...sub, attempts }, ["A"], levels, recs), String(attempts));

const rated = [{ player: "p", level: "A", enjoyment: 40 }, { player: "q", level: "A", enjoyment: 1 },
  { player: "p", level: "A", enjoyment: 81 }, { player: "r", level: "A" }, { player: "s", level: "B", enjoyment: 100 }];
assert.deepStrictEqual(L.enjoymentFor("A", rated), { count: 2, average: 41 });
assert.deepStrictEqual(L.enjoymentFor("Z", rated), { count: 0, average: null });
assert.strictEqual(L.cleanRecords({ a: { ...rows.ok, enjoyment: 1 } }, levels)[0].enjoyment, 1);
assert.ok(!("enjoyment" in L.cleanRecords({ a: { ...rows.ok, enjoyment: "<b>" } }, levels)[0]));
assert.strictEqual(L.checkSubmission({ ...sub, enjoyment: 1 }, ["A"], levels, recs), "");
for (const enjoyment of [0, -1, 101, 50.5, NaN]) assert.ok(L.checkSubmission({ ...sub, enjoyment }, ["A"], levels, recs), String(enjoyment));

// newest rating wins whatever order they arrive in; a hand rating (no time) loses to any site one
const mixed = [{ player: "p", level: "A", enjoyment: 90, at: 20 }, { player: "p", level: "A", enjoyment: 10, at: 10 }, { player: "p", level: "A", enjoyment: 55 }];
assert.strictEqual(L.ratingsFor("A", mixed).get("p"), 90);
assert.deepStrictEqual(L.cleanRatings({ a: { player: "p", level: "A", enjoyment: 7, at: 5 }, b: { player: "p", level: "Z", enjoyment: 7 }, c: { player: "p", level: "A", enjoyment: "7" }, d: null }, levels),
  [{ player: "p", level: "A", enjoyment: 7, at: 5 }]);

// ---- verifications
const H = 3600000, T0 = Date.parse("2026-12-01T20:00:00Z");
const ver = { id: "v1", name: "New One", player: "ver", levelId: "123", enjoyment: 60, placement: 10, video: "", at: T0 };
const vote = (player, placement, at = T0 + H, verification = "v1") => ({ verification, player, placement, at });
assert.strictEqual(L.placementFor(ver, []), 10);                                  // nobody else: verifier's number
assert.strictEqual(L.placementFor(ver, [vote("b", 40)]), 20);                     // the group's example
assert.strictEqual(L.placementFor(ver, [vote("b", 15), vote("c", 17)]), 14);      // both higher: verifier counts once, (10+15+17)/3
assert.strictEqual(L.placementFor(ver, [vote("b", 5), vote("c", 17)]), 11);       // opposite ways: twice, (10+10+5+17)/4
assert.strictEqual(L.placementFor(ver, [vote("b", 40), vote("c", 10)]), 18);      // 2 others = half and half, 17.5 rounds up
assert.strictEqual(L.placementFor(ver, [vote("b", 20), vote("c", 20), vote("d", 20)]), 18); // all higher: (10+60)/4
assert.strictEqual(L.placementFor(ver, [vote("b", 20), vote("c", 20), vote("d", 5)]), 13);  // 2 vs 1: twice, (20+45)/5
assert.strictEqual(L.placementFor(ver, [vote("b", 90, T0 + H), vote("b", 40, T0 + 2 * H)]), 20); // latest per player
assert.strictEqual(L.placementFor(ver, [vote("ver", 90), vote("b", 90, T0 + L.REVIEW_MS), vote("c", 90, T0 + H, "other")]), 10); // own, late and other votes ignored
const base = ["A", "B", "C"].map((level, i) => ({ date: "2026-11-01", level, to: i + 1 }));
let built = L.buildList(base, ["A", "B", "C"], [{ ...ver, placement: 2 }], [], T0 + L.REVIEW_MS - 1);
assert.deepStrictEqual([L.listAt(built.changelog), built.pending.length], [["A", "B", "C"], 1]); // 1ms early
built = L.buildList(base, ["A", "B", "C"], [{ ...ver, placement: 2 }], [], T0 + L.REVIEW_MS);
assert.deepStrictEqual([L.listAt(built.changelog), built.pending.length], [["A", "New One", "B", "C"], 0]);
assert.strictEqual(built.changelog.at(-1).date, "2026-12-04");
assert.strictEqual(L.listAt(L.buildList(base, ["A", "B", "C"], [{ ...ver, placement: 500 }], [], T0 + L.REVIEW_MS).changelog)[3], "New One"); // past the end = bottom
// placed in deadline order; a duplicate name is ignored; later hand edits (with `at`) apply on top
const two = [{ ...ver, id: "v2", name: "Second", placement: 1, at: T0 + H }, { ...ver, placement: 1 }, { ...ver, id: "v3", name: "a", at: T0 + 2 * H }];
built = L.buildList([...base, { date: "2026-12-10", at: T0 + 200 * H, level: "Second", to: null }], ["A", "B", "C"], two, [], T0 + 500 * H);
assert.deepStrictEqual(L.listAt(built.changelog, "2026-12-09"), ["Second", "New One", "A", "B", "C"]);
assert.deepStrictEqual(L.listAt(built.changelog), ["New One", "A", "B", "C"]);
assert.deepStrictEqual(L.cleanVerifications({ ok: { ...ver, id: undefined }, bad: { ...ver, name: "__proto__" }, worse: { ...ver, levelId: "<b>" } }).map(v => v.id), ["ok"]);
assert.strictEqual(L.cleanVerifications({ x: { ...ver, video: "javascript:alert(1)" } })[0].video, "");
const placedLevel = { "New One": L.levelFromVerification({ ...ver, attempts: 9 }) };
assert.strictEqual(L.levelRecords("New One", placedLevel, [])[0].attempts, 9);
assert.strictEqual(L.checkVerification(ver, ["A"], ["999"], 4), "Suggested placement must be a whole number from 1 to 4.");
const good = { ...ver, placement: 4 };
assert.strictEqual(L.checkVerification(good, ["A"], ["999"], 4), "");
for (const bad of [{ name: "" }, { name: "a" }, { enjoyment: NaN }, { video: "nope" }, { levelId: "12a" }, { levelId: "999" }, { attempts: 0 }, { placement: 0 }]) {
  assert.ok(L.checkVerification({ ...good, ...bad }, ["A"], ["999"], 4), JSON.stringify(bad));
}

assert.strictEqual(L.cleanRecords({ a: { ...rows.ok, video: "https://youtu.be/x" } }, levels)[0].video, "https://youtu.be/x");
for (const video of ["javascript:alert(1)", "", 7]) assert.ok(!("video" in L.cleanRecords({ a: { ...rows.ok, video } }, levels)[0]), String(video));
assert.strictEqual(L.checkSubmission({ ...sub, video: "" }, ["A"], levels, recs), "");
assert.strictEqual(L.checkSubmission({ ...sub, video: "https://youtu.be/x" }, ["A"], levels, recs), "");
assert.ok(L.checkSubmission({ ...sub, video: "javascript:alert(1)" }, ["A"], levels, recs));

// list percent: kept only when placed on the Main List (#1-50); Extended needs 100%
const many = Array.from({ length: 60 }, (_, i) => `L${i}`), manyLog = many.map((level, i) => ({ date: "2026-11-01", level, to: i + 1 }));
const placedAt = placement => {
  const b = L.buildList(manyLog, many, [{ ...ver, placement, listPercent: 54 }], [], T0 + L.REVIEW_MS);
  return L.levelFromVerification(b.placed[0]).requirement;
};
assert.deepStrictEqual([placedAt(1), placedAt(50), placedAt(51), placedAt(61)], [54, 54, null, null]);
assert.strictEqual(L.cleanVerifications({ x: { ...ver, listPercent: 54 } })[0].listPercent, 54);
assert.ok(!("listPercent" in L.cleanVerifications({ x: { ...ver, listPercent: 101 } })[0]));
assert.strictEqual(L.checkVerification({ ...good, listPercent: 54 }, ["A"], [], 4), "");
for (const listPercent of [0, 101, 5.5, NaN, undefined]) assert.ok(L.checkVerification({ ...good, listPercent }, ["A"], [], 4), String(listPercent));

// verifier adds a video later: only their own signed-in 100% with a link counts
const vl = { A: { creators: ["x"], publisher: "x", verifier: "v", requirement: null, video: "" } };
const row = { id: "r1", player: "v", by: "v", level: "A", progress: 100, video: "https://youtu.be/x" };
for (const bad of [{ by: "x" }, { player: "x" }, { progress: 99 }, { video: undefined }, { level: "B" }]) {
  L.attachVerificationVideos(vl, [{ ...row, ...bad }]);
  assert.strictEqual(vl.A.video, "", JSON.stringify(bad));
}
L.attachVerificationVideos(vl, [row]);
assert.strictEqual(vl.A.video, row.video);
assert.deepStrictEqual(L.levelRecords("A", vl, [row]).map(r => [r.player, r.id, r.video, !!r.verification]), [["v", "r1", row.video, true]]);
const vrow = L.levelRecords("A", vl, [row])[0];
assert.deepStrictEqual([L.canEdit(vrow, "v"), L.canRemove(vrow, "v")], [true, false]); // verifiers edit, never remove
L.attachVerificationVideos(vl, []); // removed again
assert.deepStrictEqual([vl.A.video, "videoRecord" in vl.A], ["", false]);
const fixed = { A: { ...vl.A, video: "https://youtu.be/original" } };
L.attachVerificationVideos(fixed, [row]);
assert.strictEqual(fixed.A.video, "https://youtu.be/original");
assert.strictEqual(L.cleanRecords({ a: { ...rows.ok, video: row.video, by: "p" } }, levels)[0].by, "p");

const mine = { id: "r", player: "holder", by: "sender" };
assert.deepStrictEqual(["holder", "sender", "KingPenguin108", "other", null].map(who => L.canRemove(mine, who)), [true, false, false, false, false]);
assert.ok(!L.canRemove({ player: "holder" }, "holder")); // hand-added: no id
assert.strictEqual(L.cleanRecords({ a: { ...rows.ok, by: "z" } }, levels)[0].by, "z");

// ---- placement opinions
const spots = Array.from({ length: 50 }, (_, i) => i === 37 ? "X" : `L${i + 1}`); // X is #38
const target = (ops, original) => L.opinionTarget(spots, "X", new Map(Object.entries(ops)), "v", original);
assert.strictEqual(target({ a: 33 }, 38), null);               // the group's example: 36, only one person
assert.strictEqual(target({ a: 33, b: 33 }, 38), 35);          // two agree against the verifier: (38+33+33)/3
assert.strictEqual(target({ a: 33, b: 33, c: 43 }, 38), 37);   // 2 vs 1: verifier twice, (38+38+33+33+43)/5
assert.strictEqual(target({ a: 33, b: 43 }, 38), null);        // they pull opposite ways
assert.strictEqual(target({ a: 20 }, 38), 32);                 // big enough on one person's word
assert.strictEqual(target({ a: 20 }), 32);                     // no verifier number: current spot counts twice
assert.strictEqual(target({ a: 35 }), null);                   // 3 spots, one person
assert.strictEqual(target({ a: 26 }), 34);                     // 4 spots
assert.strictEqual(target({ a: 20, v: 20 }, 38), 20);          // verifier's newest beats their original
assert.strictEqual(target({ a: 500 }), 50);                    // past the end = bottom
assert.strictEqual(target({}, 38), null);
assert.strictEqual(L.opinionTarget(spots, "gone", new Map([["a", 1]]), "v"), null);
const op = (player, placement, at = T0, level = "A") => ({ player, placement, at, level });
const after = (ops, now, ok) => L.listAt(L.buildList(base, ["A", "B", "C"], [], [], now, ops, ok).changelog);
const pair = [op("a", 3), op("b", 3)];
assert.deepStrictEqual(after(pair, T0 + L.OPINION_MS), ["B", "A", "C"]);
assert.deepStrictEqual(after(pair, T0 + L.OPINION_MS - 1), ["A", "B", "C"]);          // not for 24 hours
assert.deepStrictEqual(after([op("a", 3)], T0 + L.OPINION_MS), ["A", "B", "C"]);     // 2 spots, one person
assert.deepStrictEqual(after(pair, T0 + L.OPINION_MS, () => false), ["A", "B", "C"]); // no record
assert.deepStrictEqual(L.cleanOpinions({ ok: { level: "A", player: "p", to: 2, at: 10 }, old: { level: "A", player: "p", to: 2, at: 4 }, bad: { level: "A", player: "p", to: 0, at: 10 } }, 5), [{ level: "A", player: "p", placement: 2, at: 10 }]);

// what someone suggested while it was pending counts as their opinion afterwards
{
  const placedAt = T0 + L.REVIEW_MS, later = [op("c", 4, placedAt + 1, "New One")];
  const run = votes => L.listAt(L.buildList(base, ["A", "B", "C"], [{ ...ver, placement: 1 }], votes, placedAt + 1 + L.OPINION_MS, later).changelog);
  assert.deepStrictEqual(run([vote("b", 4)]), ["A", "B", "New One", "C"]); // placed #2 by (1+1+4)/3, then (1+1+4+4)/4 = #3, b and c agree
  assert.deepStrictEqual(run([]), ["New One", "A", "B", "C"]);           // without it: placed #1, then (1+1+4)/3 = #2 needs two people
}

// editing an opinion before it applies replaces it and restarts the 24 hours
const redone = [op("a", 3), op("b", 3), op("a", 1, T0 + 1000), op("b", 1, T0 + 1000)];
assert.deepStrictEqual(after(redone, T0 + 2 * L.OPINION_MS), ["A", "B", "C"]);

// numbers follow the list: "below cahla, above walk" survives a level moving above them
const order = ["x", "y", "cahla", "walk", "B"];
const was = order.map((level, i) => ({ date: "2026-01-01", at: 1, level, to: i + 1 }));
const then = (level, to, n = 4, mine = "A") => L.shiftSpot([...was, { date: "2026-01-02", at: 20, level, to }], mine, n, 10);
assert.strictEqual(then("B", 1), 5);       // moved above: shift down
assert.strictEqual(then("x", null), 3);    // removed above: shift up
assert.strictEqual(then("x", 5), 3);       // moved from above to below
assert.strictEqual(then("B", 4), 4);       // lands exactly there: goes underneath
assert.strictEqual(then("walk", 1), 5);    // a neighbour moves away: the spot doesn't follow it
assert.strictEqual(then("B", 1, 4, "x"), 5); // for a level already on the list
assert.strictEqual(then("x", 5, 4, "x"), 4); // its own moves change nothing
const early = { ...ver, placement: 2 }; // "between A and B", then a level is added above
const above = { date: "2026-11-02", at: T0 + 1000, level: "N", to: 1 };
const spotOf = from => L.listAt(L.buildList([...base, above], ["A", "B", "C", "N"], [early], [], T0 + L.REVIEW_MS, [], undefined, {}, from).changelog);
assert.deepStrictEqual(spotOf(0), ["N", "A", "New One", "B", "C"]);
assert.deepStrictEqual(spotOf(Infinity), ["N", "New One", "A", "B", "C"]); // already decided: left alone

// pending suggestions need a record on the level (older ones are kept)
const counted = (records, at) => L.votesWithRecords([vote("b", 4, at)], [ver], records, T0 + 2 * H).length;
const mineRec = { player: "b", level: "New One", at: T0 + H };
assert.deepStrictEqual([counted([], T0 + H), counted([], T0 + 3 * H), counted([mineRec], T0 + 3 * H), counted([{ ...mineRec, at: T0 - 1 }], T0 + 3 * H)], [1, 0, 1, 0]);

// ---- notification circles
const adds = [ver]; // verified by "ver"
const N = (who, seen = []) => L.badge(L.notifications(who, adds, seen).additions);
assert.deepStrictEqual(N("b"), { count: 1, red: true });          // new, never opened
assert.deepStrictEqual(N("b", ["v1"]), { count: 1, red: false }); // opened: grey
assert.deepStrictEqual(N("ver"), { count: 1, red: false });       // their own
assert.deepStrictEqual(N(null), { count: 1, red: false });        // signed out

const fixes = [{ verification: "v1", from: 60, to: 59, before: 100 }];
const fixed60 = (item, id = "v1") => L.fixSuggestion({ placement: 60, at: 50, ...item }, id, fixes).placement;
assert.deepStrictEqual([fixed60({}), fixed60({ at: 100 }), fixed60({ placement: 58 }), fixed60({}, "v2")], [59, 60, 58, 60]);

// ---- editing your own record
const edit = (player, extra) => ({ player, level: "A", attempts: 12, video: "https://youtu.be/new", at: 500, ...extra });
const el = { A: { creators: ["x"], publisher: "x", verifier: "v", requirement: null, video: "" } };
const recs2 = [{ id: "r", player: "p", level: "A", progress: 100, at: 100 }, { player: "hand", level: "A", progress: 100 }];
const redo = (edits, records = recs2) => { L.undoLevelEdits(el); L.attachVerificationVideos(el, records); return L.applyEdits(el, records, edits); };
let out = redo([edit("p"), edit("hand", { video: "" })]);
assert.deepStrictEqual(out.map(r => [r.player, r.attempts, r.video]), [["p", 12, "https://youtu.be/new"], ["hand", 12, undefined]]);
assert.strictEqual(recs2[0].attempts, undefined); // originals untouched
assert.strictEqual(redo([edit("p", { at: 50 })])[0].attempts, undefined); // older than the record: ignored (resubmitted)
assert.strictEqual(redo([edit("p", { at: 600, attempts: 7 }), edit("p")])[0].attempts, 7); // newest edit wins
redo([edit("v")]); // the verifier's video becomes the verification video
assert.deepStrictEqual([el.A.video, L.levelRecords("A", el, [])[0].attempts], ["https://youtu.be/new", 12]);
redo([]); // and goes away cleanly
assert.deepStrictEqual([el.A.video, el.A.verifierAttempts], ["", undefined]);
const vvideo = { id: "vv", player: "v", by: "v", level: "A", progress: 100, video: "https://youtu.be/old", at: 100 };
redo([edit("v", { video: "" })], [vvideo]);
assert.strictEqual(el.A.video, ""); // verifier clears a video they added earlier
redo([edit("v", { video: "", at: 50 })], [vvideo]);
assert.strictEqual(el.A.video, "https://youtu.be/old"); // a video sent after that edit wins
redo([edit("p")], [vvideo]);
assert.strictEqual(el.A.video, "https://youtu.be/old");
assert.deepStrictEqual(L.cleanEdits({ a: edit("p"), b: edit("p", { video: "javascript:x" }), c: edit("p", { attempts: -1 }), d: edit("p", { attempts: 0, video: "" }) }).length, 2);
assert.strictEqual(L.checkEdit({ attempts: 0, video: "" }), "");
for (const bad of [{ attempts: NaN }, { attempts: 1.5 }, { enjoyment: 0 }, { video: "nope" }]) assert.ok(L.checkEdit({ attempts: 0, video: "", ...bad }), JSON.stringify(bad));

// ---- records sent while a level is pending
const pv = { id: "v", name: "New", player: "v", at: 1000, listPercent: 60 };
const rec = (progress, at, level = "New") => ({ player: "p", level, progress, at });
assert.deepStrictEqual(L.waitingRecords(pv, [rec(100, 1500), rec(100, 500), rec(100, 1500, "Other")]), [rec(100, 1500)]);
const asPending = (sub) => L.checkSubmission({ player: "p", level: "New", ...sub }, ["New"], { New: L.levelFromVerification(pv) }, []);
assert.deepStrictEqual([!!asPending({ progress: 59 }), asPending({ progress: 60 }), !!asPending({ player: "v", progress: 100 })], [true, "", true]);
const kept = (r, listPercent) => L.countsWhenPlaced(r, [{ ...pv, listPercent }]);
assert.deepStrictEqual([kept(rec(70, 1500), 60), kept(rec(70, 1500), null), kept(rec(100, 1500), null), kept(rec(100, 500), 60), kept(rec(100, 500, "Other"), 60)],
  [true, false, true, false, true]);
assert.ok(kept(rec(100, 1000 + L.REVIEW_MS + 1), null));

// ---- Discord messages
const N2 = require("./notify.js");
const names = Array.from({ length: 101 }, (_, i) => `L${i + 1}`);
const insert = (list, n, pos) => { const a = list.filter(x => x !== n); a.splice(pos - 1, 0, n); return a; };
const hundred = names.slice(0, 100);
assert.strictEqual(N2.describeMove(hundred, insert(hundred, "New", 10), "New", 60),
  "**New** has been placed at #10, above **L10** and below **L9**, with a list requirement of 60%. This pushes **L50** into the Extended List, and **L100** into the Legacy List.");
assert.strictEqual(N2.describeMove(hundred, insert(hundred, "L20", 1), "L20"), "**L20** has been raised from #20 to #1, above **L1**.");
assert.strictEqual(N2.describeMove(hundred, insert(hundred, "L60", 50), "L60"), "**L60** has been raised from #60 to #50, above **L50** and below **L49**. This pushes **L50** into the Extended List.");
assert.ok(N2.describeMove(hundred, insert(hundred, "L2", 3), "L2").startsWith("**L2** has been lowered from #2 to #3, above **L4** and below **L3**."));
assert.strictEqual(N2.describeMove(hundred, hundred, "L2"), null);
const site = { LEVELS: {}, LIST: ["B", "A"], PLACED: [], PENDING: [], VOTES: [],
  CHANGELOG: [{ date: "1969-01-01", level: "A", to: 1 }, { date: "2030-01-01", at: 5000, level: "B", to: 1 }] };
const posts = sent => N2.messages(site, { since: 1000, sent }, 10000);
assert.deepStrictEqual(posts([]).map(m => m.key), ["log:B|5000"]); // nothing from before the bot
assert.deepStrictEqual(posts(["log:B|5000"]), []);
// a change dated before news already posted: told from where the list last showed it
{
  const log = [{ date: "2030-01-01", at: 2000, level: "A", to: 1 }, { date: "2030-01-01", at: 2000, level: "B", to: 2 }, { date: "2030-01-01", at: 2000, level: "C", to: 3 },
    { date: "2030-01-01", at: 3000, level: "C", to: 2 }, { date: "2030-01-01", at: 3500, level: "C", to: 1 }, { date: "2030-01-01", at: 4000, level: "D", to: 4 }];
  const sent = ["log:A|2000", "log:B|2000", "log:C|2000", "log:D|4000"];
  const late = N2.messages({ ...site, CHANGELOG: log, LIST: ["C", "A", "B", "D"] }, { since: 1000, sent, list: ["A", "B", "C", "D"] }, 10000);
  assert.deepStrictEqual(late.map(m => [m.keys, m.text]), [[["log:C|3000", "log:C|3500"], "📋 **C** has been raised from #3 to #1, above **A**."]]);
  // a posted change that now lands somewhere else
  const all = [...sent, "log:C|3000", "log:C|3500"], tos = { "log:C|3000": 2, "log:C|3500": 2 };
  const moved = st => N2.messages({ ...site, CHANGELOG: log, LIST: ["C", "A", "B", "D"] }, { since: 1000, sent: all, list: ["A", "C", "B", "D"], tos: st }, 10000);
  assert.deepStrictEqual(moved(tos).map(m => [m.keys, m.tos, m.text]), [[["log:C|3500"], { "log:C|3500": 1 }, "📋 **C** has been raised from #2 to #1, above **A**."]]);
  assert.deepStrictEqual(moved({ ...tos, "log:C|3500": 1 }), []); // nothing changed
}
// a reminder 12 hours before a pending level places, once
const pv2 = { id: "x", name: "P", player: "v", at: 0, levelId: "1", enjoyment: 50 };
const remind = (now, sent = ["log:B|5000", "pending:x"]) => N2.messages({ ...site, PENDING: [pv2] }, { since: 1000, sent }, now).map(m => m.key);
assert.deepStrictEqual(remind(L.REVIEW_MS - 13 * 3600e3), []);
assert.deepStrictEqual(remind(L.REVIEW_MS - 12 * 3600e3), ["reminder:x"]);
assert.deepStrictEqual(remind(L.REVIEW_MS - 3600e3, ["log:B|5000", "pending:x", "reminder:x"]), []);
// at 9 PM Pacific, everything since the last 9 PM goes out together, once
const ups = [["1", "2026-11-30T23:30:00-08:00", "a"], ["2", "2026-12-01T20:59:00-08:00", "b"], ["3", "2026-12-01T21:30:00-08:00", "c"]]
  .map(([id, at, text]) => ({ id, at, text }));
const digest = (iso, sent = []) => N2.updateDigests(ups, sent, Date.parse(iso));
assert.deepStrictEqual(digest("2026-11-30T23:59:00-08:00"), []);
assert.strictEqual(digest("2026-12-01T21:00:00-08:00")[0].text, "🛠️ **Website updates · Tuesday, December 1**\n• a\n• b");
assert.deepStrictEqual(digest("2026-12-01T22:00:00-08:00", ["update:1", "update:2"]), []); // shipped after 9: waits
assert.deepStrictEqual(digest("2026-12-02T08:00:00-08:00").map(m => m.keys), [["update:1", "update:2"]]); // missed 9 PM: still sent
assert.deepStrictEqual(digest("2026-12-02T21:00:00-08:00", ["update:1", "update:2"]).map(m => m.keys), [["update:3"]]);
assert.deepStrictEqual(digest("2026-12-03T21:00:00-08:00", ["update:1", "update:2", "update:3"]), []); // nothing new, no message
assert.strictEqual(N2.updateDigests([{ id: "s", at: "2027-06-01T20:30:00-07:00", text: "x" }], [], Date.parse("2027-06-01T21:00:00-07:00")).length, 1); // summer time

// every 1,000 points and every list beaten: again only after 10 / 30 days without it
{
  const lv = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`S${i + 1}`, { creators: [], publisher: "v", verifier: "v", video: "", requirement: null }]));
  const all = Object.keys(lv);
  const st = (beaten, list = all) => ({ LEVELS: lv, LIST: list, RECORDS: beaten.map(level => ({ player: "p", level, progress: 100 })) });
  const day = 864e5, state = {};
  const run = (s, t) => N2.standingMilestones(s, state, t, {}).map(m => (m.hold.forEach(k => state.held[k] = 0), m.key.split("@")[0])).filter(k => k.includes("|p|"));
  const more = ["N", ...all];
  lv.N = lv.S1;
  assert.deepStrictEqual(run(st(all.slice(0, 4)), 0), []); // first run: nothing old is news
  assert.deepStrictEqual(run(st(all.slice(0, 50)), 1), ["points|p|6000", "done|p|main"]); // only the biggest
  assert.deepStrictEqual(run(st(all), 2), ["points|p|7000", "done|p|all"]); // not the Extended List as well
  assert.deepStrictEqual(run(st(all, more), 3), []); // a new level: no longer all beaten
  assert.deepStrictEqual(run(st(more, more), 3 + 25 * day), []); // beaten again 25 days later: no message
  assert.deepStrictEqual(run(st(all, more), 4 + 25 * day), []);
  assert.deepStrictEqual(run(st(more, more), 5 + 56 * day), ["done|p|all"]); // 31 days later: message
  assert.deepStrictEqual(run(st(all.slice(0, 1)), 6 + 56 * day), []); // points lost
  assert.deepStrictEqual(run(st(all), 6 + 64 * day), []); // back after 8 days
  assert.deepStrictEqual(run(st(all.slice(0, 1)), 7 + 64 * day), []);
  assert.deepStrictEqual(run(st(all), 8 + 75 * day), ["points|p|7000"]); // back after 11 days
  // the Extended List only counts once all 50 of its spots are filled
  const short = { held: {} }, part = all.slice(0, 99);
  const runShort = (list, t) => N2.standingMilestones({ LEVELS: lv, LIST: list, RECORDS: all.map(level => ({ player: "p", level, progress: 100 })) }, short, t, {})
    .map(m => (m.hold.forEach(k => short.held[k] = 0), m.key.split("@")[0])).filter(k => k.startsWith("done|p|"));
  assert.deepStrictEqual(runShort(part, 0), ["done|p|main"]); // 49 extended levels: not yet
  assert.deepStrictEqual(runShort(all, 1), ["done|p|all"]); // the 50th placed, already beaten: right away
  // the level that finished a list, if it's from the last day
  const fin = at => N2.standingMilestones({ LEVELS: lv, LIST: all, RECORDS: all.map((level, i) => ({ player: "p", level, progress: 100, at: i === 7 ? at : 1 })) },
    { held: {} }, 2 * day, {}).find(m => m.key.startsWith("done|p|all")).text.split("\n")[0];
  assert.strictEqual(fin(1.5 * day), "🏆 **p** has beaten every level on the **entire list** with their completion of **S8**!");
  assert.strictEqual(fin(0.5 * day), "🏆 **p** has beaten every level on the **entire list**!"); // old record: a list move finished it
  // which record took them over
  const over = recs => N2.standingMilestones({ LEVELS: lv, LIST: all, RECORDS: recs }, { held: {} }, 0, {}).find(m => m.key.startsWith("points|p|1000")).text.split("\n")[0];
  const rec = (level, progress, at) => ({ player: "p", level, progress, at });
  assert.strictEqual(over([rec("S1", 100, 1), rec("S2", 100, 1), rec("S3", 100, 1), rec("S4", 100, 1), rec("S5", 100, 2)]), "🏆 **p** passed **1,000 list points** with their completion of **S5**!");
  assert.strictEqual(over([1, 2, 3, 4, 5, 6].map(i => rec(`S${i}`, 100, i === 6 ? 2 : 1))), "🏆 **p** passed **1,000 list points**!"); // already over without the newest one: a list move did it
}

// ---- milestones
const mlv = Object.fromEntries(["A", "B", "C"].map(n => [n, { creators: [], publisher: "v", verifier: "v", video: "", requirement: null }]));
const done = level => ({ player: "p", level, progress: 100 });
assert.deepStrictEqual(L.newHardest("p", "A", ["A", "B", "C"], mlv, [done("C")]), { pos: 1, previous: { name: "C", pos: 3 } });
assert.deepStrictEqual(L.newHardest("p", "B", ["A", "B", "C"], mlv, [{ player: "p", level: "A", progress: 99 }]), { pos: 2, previous: null });
assert.strictEqual(L.newHardest("p", "C", ["A", "B", "C"], mlv, [done("B")]), null); // already beat harder
assert.strictEqual(L.newHardest("v", "B", ["A", "B", "C"], mlv, []), null); // verified A, which is harder
assert.strictEqual(L.milestoneText({ player: "p", level: "A_1", pos: 1, previous: { name: "C", pos: 3 }, attempts: 1200, video: "https://youtu.be/x" }),
  "🏆 **p** completed their new hardest level: **A\\_1**!\n\nCurrent placement: #1\nAttempts: 1,200\nEnjoyment: -\nThis was a jump from #3 **C**\n\nhttps://youtu.be/x");
assert.ok(L.milestoneText({ player: "p", level: "A", pos: 1 }, { p: "Sam" }).startsWith("🏆 **Sam (p)** completed"));
assert.ok(L.milestoneText({ player: "p", level: "A", pos: 1 }, { q: "Sam" }).startsWith("🏆 **p** completed"));
const T = Date.parse("2026-12-05T00:00:00Z"), pl = { id: "n", name: "A", at: T - L.REVIEW_MS, enjoyment: 80 };
const placedSite = { LEVELS: mlv, PLACED: [pl], RATINGS_ALL: [], CHANGELOG: [{ level: "C", to: 1 }, { level: "A", to: 1, at: T }],
  RECORDS: [{ ...done("A"), at: T - 1000 }, { player: "late", level: "A", progress: 100, at: T + 1000 }] };
assert.deepStrictEqual(N2.placementMilestones(placedSite, 0).map(m => m.key), ["milestone:v|n", "milestone:p|n"]);
assert.deepStrictEqual(N2.placementMilestones(placedSite, T + 1), []);

// data.js sanity
const data = new Function(fs.readFileSync(__dirname + "/data.js", "utf8") + "return { LEVELS, CHANGELOG, RECORDS, RATINGS, MEMBERS, LAST_ADDED };")();
data.CHANGELOG.forEach((c, i) => {
  assert.ok(data.LEVELS[c.level], `CHANGELOG: unknown level "${c.level}"`);
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(c.date), `CHANGELOG: bad date "${c.date}"`);
  assert.ok(!i || c.date >= data.CHANGELOG[i - 1].date, `CHANGELOG: not oldest-first at ${c.date}`);
  assert.ok(c.to === null || (Number.isInteger(c.to) && c.to >= 1 && c.to <= L.listAt(data.CHANGELOG.slice(0, i)).filter(n => n !== c.level).length + 1),
    `CHANGELOG: bad position ${c.to} for "${c.level}"`);
});
for (const [name, l] of Object.entries(data.LEVELS)) {
  assert.ok(l.requirement === null || Number.isInteger(l.requirement) && l.requirement >= 1 && l.requirement <= 100, `${name}: bad requirement`);
}
for (const n of Object.values(data.LAST_ADDED)) assert.ok(n === null || data.LEVELS[n], `LAST_ADDED: unknown level "${n}"`);
const current = L.listAt(data.CHANGELOG);
// every level is either on the list or removed through the CHANGELOG
for (const name of Object.keys(data.LEVELS)) {
  const removed = !current.includes(name) && data.CHANGELOG.some(c => c.level === name && c.to === null);
  assert.ok(current.includes(name) || removed, `${name}: must be ranked or removed`);
}
for (const r of data.RATINGS) {
  assert.ok(data.LEVELS[r.level], `RATINGS: unknown level "${r.level}"`);
  assert.ok(data.MEMBERS.includes(r.player) && Number.isInteger(r.enjoyment) && r.enjoyment >= 1 && r.enjoyment <= 100, `RATINGS: bad entry for ${r.level}`);
}
for (const r of data.RECORDS) assert.ok(data.LEVELS[r.level], `RECORDS: unknown level "${r.level}"`);
console.log("All checks passed.");
