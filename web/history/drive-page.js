import {loadHistory, saveCsvHistory} from "./archive.js";
import {createDriveStore, syncDriveHistory} from "./drive-sync.js";

const appDataScope = "https://www.googleapis.com/auth/drive.appdata";
const clientIdKey = "lh40-history.drive-web-client-id";
const clientIdPattern = /^\d+(?:-[\w-]+)?\.apps\.googleusercontent\.com$/;
// Browser OAuth client IDs are public. This client is limited to the test audience.
const testingClientId = "85858003565-1ac9e4hma7fp47n7u36n7hg18v10gv5l.apps.googleusercontent.com";
const testingOrigins = new Set([
  "https://qhp-msft-2036.albacore-dinosaur.ts.net",
  "https://qayshp.github.io",
]);

function loadGoogleIdentity(doc, win) {
  if (win.google?.accounts?.oauth2) return Promise.resolve(win.google.accounts.oauth2);
  return new Promise((resolve, reject) => {
    const script = doc.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    const fail = () => {
      win.clearTimeout(timer);
      script.remove();
      reject(new Error("Google sign-in could not load. Check the connection and try again."));
    };
    const timer = win.setTimeout(fail, 20000);
    script.onerror = fail;
    script.onload = () => {
      const api = win.google?.accounts?.oauth2;
      if (!api) return fail();
      win.clearTimeout(timer);
      resolve(api);
    };
    doc.head.append(script);
  });
}

function syncArchive(token, signal) {
  const store = createDriveStore(token, (url, options) => fetch(url, {...options, signal}));
  return syncDriveHistory({store, loadLocal: loadHistory, mergeLocal: rows => {
    signal.throwIfAborted();
    return saveCsvHistory(rows);
  }});
}

export function installDrivePage(doc, win, {loadIdentity = loadGoogleIdentity, reconcile = syncArchive} = {}) {
  const byId = id => doc.getElementById(id);
  const input = byId("drive-client-id");
  const hosted = testingOrigins.has(win.location.origin);
  byId("site-origin").textContent = win.location.origin;
  byId("drive-client-setup").hidden = hosted;
  byId("drive-testing").hidden = !hosted;
  if (!hosted) {
    try { input.value = win.localStorage.getItem(clientIdKey) || input.value; } catch { /* Site storage may be blocked. */ }
  }
  let state = "setup";
  let client, token, expiresAt, expirationTimer, activeSync;
  let generation = 0;

  function show(next, message, error = false) {
    state = next;
    const setup = next === "setup" || next === "loading";
    const choosing = next === "ready" || next === "choosing";
    byId("drive-setup").hidden = !setup;
    input.disabled = next === "loading";
    byId("load-sign-in").disabled = next === "loading";
    byId("drive-connect").hidden = !choosing;
    byId("drive-connect").disabled = next !== "ready";
    byId("drive-edit").hidden = hosted || next !== "ready";
    byId("drive-sync").hidden = setup || choosing;
    byId("drive-sync").disabled = next !== "connected";
    byId("drive-end").hidden = setup || choosing;
    byId("drive-end").disabled = next !== "connected";
    byId("status").textContent = message;
    byId("status").dataset.error = String(error);
  }

  function forgetToken() {
    win.clearTimeout(expirationTimer);
    activeSync?.abort();
    token = undefined;
    expiresAt = 0;
  }

  function expire(message = "Google access expired. Choose your account again to sync.") {
    forgetToken();
    show("ready", message);
  }

  async function sync() {
    if (state !== "connected") return;
    if (Date.now() >= expiresAt) return expire();
    const controller = new AbortController();
    activeSync = controller;
    show("syncing", "Combining treatment records with Google Drive…");
    try {
      const {uploaded, downloaded, total, pending} = await reconcile(token, controller.signal);
      if (controller.signal.aborted) return;
      let message = `Sync complete. Added ${downloaded} from Drive and sent ${uploaded} to Drive. ${total} in this browser.`;
      if (pending) message += ` Sync again to send ${pending} newly imported treatments.`;
      show("connected", message);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error.status === 401) return expire("Google access has ended. Choose your account again to retry.");
      show("connected", "Sync stopped. " + (error.message || "Check your connection and try again."), true);
    } finally {
      if (activeSync === controller) activeSync = undefined;
    }
  }

  async function prepare() {
    if (state !== "setup") return;
    const id = hosted ? testingClientId : input.value.trim();
    if (!clientIdPattern.test(id)) {
      show("setup", "Enter the public Google web client ID ending in .apps.googleusercontent.com.", true);
      input.focus();
      return;
    }
    const current = ++generation;
    show("loading", "Loading Google sign-in…");
    try {
      const api = await loadIdentity(doc, win);
      if (current !== generation) return;
      client = api.initTokenClient({
        client_id: id, scope: appDataScope, include_granted_scopes: false,
        callback: response => {
          if (current !== generation || state !== "choosing") return;
          if (response?.error || !response?.access_token || !api.hasGrantedAllScopes(response, appDataScope)) {
            show("ready", "Drive permission was not granted. You can keep using the local archive.", true);
            return;
          }
          const lifetime = Number(response.expires_in);
          if (!Number.isFinite(lifetime) || lifetime <= 0 || lifetime * 1000 > 2147483647) {
            show("ready", "Google returned an invalid token lifetime. Choose your account again.", true);
            return;
          }
          token = response.access_token;
          expiresAt = Date.now() + lifetime * 1000;
          expirationTimer = win.setTimeout(() => expire(), lifetime * 1000);
          state = "connected";
          return sync();
        },
        error_callback: error => {
          if (current !== generation || state !== "choosing") return;
          const message = error.type === "popup_failed_to_open"
            ? "Allow pop-ups for this site, then choose your account again."
            : "Google sign-in did not finish. Choose your account again when ready.";
          show("ready", message, true);
        },
      });
      if (!hosted) {
        try { win.localStorage.setItem(clientIdKey, id); } catch { /* The session works without saving the ID. */ }
      }
      show("ready", "Choose the Google account you use for this helmet.");
    } catch (error) {
      if (current === generation) show("setup", error.message || "Could not prepare Google sign-in.", true);
    }
  }

  byId("load-sign-in").addEventListener("click", prepare);
  byId("drive-connect").addEventListener("click", () => {
    if (state !== "ready") return;
    show("choosing", "Choose your account in the Google window…");
    // Keep the popup request in the original click handler for browser popup rules.
    try { client.requestAccessToken({prompt: "select_account"}); }
    catch { show("ready", "Google sign-in could not open. Check popup permissions and the registered website address.", true); }
  });
  byId("drive-sync").addEventListener("click", sync);
  byId("drive-end").addEventListener("click", () => {
    if (state !== "connected") return;
    forgetToken();
    show("ready", "Session ended. Both archives are saved.");
  });
  function reset() {
    ++generation;
    client = undefined;
    forgetToken();
    show("setup", "Google is contacted when you load sign-in.");
  }
  byId("drive-edit").addEventListener("click", reset);
  win.addEventListener("pagehide", reset);
}

if (typeof document !== "undefined") installDrivePage(document, window);
