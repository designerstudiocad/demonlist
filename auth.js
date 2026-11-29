// Player sign-in through Firebase Authentication's REST API (no SDK).
// Firebase stores and checks the passwords; claiming a player = creating its account,
// so each player can only be claimed once, from any device.
// Forgot password: delete that user in the Firebase console and they can claim again.
// The saved refresh token proves who is writing to the database; database.rules.json checks it.

const AUTH_ERRORS = {
  EMAIL_EXISTS: "That player is already claimed. Use Sign in. If it wasn't you, tell the list owner.",
  INVALID_LOGIN_CREDENTIALS: "Wrong password, or this player hasn't been claimed yet.",
  INVALID_PASSWORD: "Wrong password.",
  EMAIL_NOT_FOUND: "This player hasn't been claimed yet. Use Claim player.",
  WEAK_PASSWORD: "Use at least 6 characters.",
  TOO_MANY_ATTEMPTS_TRY_LATER: "Too many tries. Wait a few minutes and try again.",
  OPERATION_NOT_ALLOWED: "Sign-in isn't switched on yet. Tell the list owner.",
  PASSWORD_LOGIN_DISABLED: "Sign-in isn't switched on yet. Tell the list owner.",
};

// localStorage can be blocked (private windows); then you just sign in again next visit.
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
};
let player = store.get("token") && MEMBERS.includes(store.get("player")) ? store.get("player") : null;
let refreshToken = store.get("token");
function setPlayer(name, token = null) {
  player = name;
  refreshToken = token;
  store.set("player", name);
  store.set("token", token);
}

// A fresh one-hour ID token for a database write. Throws with a message to show.
async function idToken() {
  const res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(FIREBASE_API_KEY)}`, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
  });
  if (res.status === 400) { // account removed or password changed
    setPlayer(null);
    throw new Error("Your sign-in expired. Sign in again.");
  }
  if (!res.ok) throw new Error("Couldn't check your sign-in. Try again.");
  const data = await res.json();
  setPlayer(player, data.refresh_token);
  return data.id_token;
}

// claim = true creates the password; false signs in. Returns "" or an error message.
async function authenticate(name, password, claim) {
  try {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${claim ? "signUp" : "signInWithPassword"}?key=${encodeURIComponent(FIREBASE_API_KEY)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // not a real address (example.com is reserved): Firebase just needs a unique one per player
      body: JSON.stringify({ email: `${name.toLowerCase()}@demonlist.example.com`, password, returnSecureToken: true }),
    });
    if (res.ok) { setPlayer(name, (await res.json()).refreshToken); return ""; }
    const code = (await res.json()).error?.message?.split(" ")[0];
    return AUTH_ERRORS[code] || `Sign-in failed (${code || res.status}).`;
  } catch {
    return "Couldn't reach the sign-in service. Check your connection and try again.";
  }
}
