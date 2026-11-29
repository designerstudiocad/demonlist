// Submitted records, kept in Firebase Realtime Database (REST API, no SDK).
const HAND_RECORDS = [...RECORDS]; // the ones typed into data.js
let recordsSnapshot = "";
let ONLINE_RATINGS = []; // from the rating button
// every enjoyment rating: hand-added, sent with a record, or sent with the rating button
const ratingEntries = () => [...RATINGS, ...RECORDS, ...ONLINE_RATINGS];

async function readNode(node) {
  const res = await fetch(`${DATABASE_URL}/${node}.json`, { cache: "no-store" });
  if (!res.ok) throw new Error("Couldn't load the latest records. Try again.");
  return (await res.json()) ?? {};
}

// Re-reads records (and ratings). Returns true if anything changed. Throws if unreachable.
async function loadRecords() {
  const [data, ratings] = await Promise.all([readNode("records"), RATING_BUTTON_ENABLED ? readNode("ratings") : {}]);
  const snapshot = JSON.stringify([data, ratings]);
  if (snapshot === recordsSnapshot) return false;
  recordsSnapshot = snapshot;
  RECORDS.splice(0, RECORDS.length, ...HAND_RECORDS, ...cleanRecords(data, LEVELS));
  ONLINE_RATINGS = cleanRatings(ratings, LEVELS);
  return true;
}

async function writeRecord(path, options) {
  const token = await idToken();
  const res = await fetch(`${DATABASE_URL}/${path}.json?auth=${encodeURIComponent(token)}`, options);
  if (!res.ok) throw new Error(res.status === 401 ? "The database refused that. Tell " + ADMIN + "." : "Couldn't save. Try again.");
}

const saveRecord = ({ player: holder, level, progress, attempts, enjoyment }) => writeRecord("records", {
  method: "POST",
  body: JSON.stringify({ player: holder, level, progress, attempts, enjoyment, by: player, at: { ".sv": "timestamp" } }),
});

const deleteRecord = id => writeRecord(`records/${encodeURIComponent(id)}`, { method: "DELETE" });

// Ratings are only ever added; the newest one per player counts.
const saveRating = (level, enjoyment) => writeRecord("ratings", {
  method: "POST",
  body: JSON.stringify({ player, level, enjoyment, at: { ".sv": "timestamp" } }),
});
