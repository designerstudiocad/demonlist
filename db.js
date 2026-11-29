// Submitted records, kept in Firebase Realtime Database (REST API, no SDK).
const HAND_RECORDS = [...RECORDS]; // the ones typed into data.js
let recordsSnapshot = "{}";

// Re-reads all records into RECORDS. Returns true if they changed. Throws if unreachable.
async function loadRecords() {
  const res = await fetch(`${DATABASE_URL}/records.json`, { cache: "no-store" });
  if (!res.ok) throw new Error("Couldn't load the latest records. Try again.");
  const data = (await res.json()) ?? {};
  const snapshot = JSON.stringify(data);
  if (snapshot === recordsSnapshot) return false;
  recordsSnapshot = snapshot;
  RECORDS.splice(0, RECORDS.length, ...HAND_RECORDS, ...cleanRecords(data, LEVELS));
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
