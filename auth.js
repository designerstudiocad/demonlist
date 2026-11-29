// Player sign-in through Firebase Authentication's REST API (no SDK).
// Firebase stores and checks the passwords; claiming a player = creating its account,
// so each player can only be claimed once, from any device.
// Forgot password: delete that user in the Firebase console and they can claim again.
// ponytail: sign-in only says who you are in this browser; it protects no data. If
// signed-in players ever get to change the list, keep the ID token and check it on a server.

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
let player = MEMBERS.includes(store.get("player")) ? store.get("player") : null;
const setPlayer = name => { player = name; store.set("player", name); };

// claim = true creates the password; false signs in. Returns "" or an error message.
async function authenticate(name, password, claim) {
  try {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${claim ? "signUp" : "signInWithPassword"}?key=${encodeURIComponent(FIREBASE_API_KEY)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // not a real address (example.com is reserved): Firebase just needs a unique one per player
      body: JSON.stringify({ email: `${name.toLowerCase()}@demonlist.example.com`, password, returnSecureToken: true }),
    });
    if (res.ok) { setPlayer(name); return ""; }
    const code = (await res.json()).error?.message?.split(" ")[0];
    return AUTH_ERRORS[code] || `Sign-in failed (${code || res.status}).`;
  } catch {
    return "Couldn't reach the sign-in service. Check your connection and try again.";
  }
}
