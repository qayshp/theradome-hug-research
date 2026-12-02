import assert from "node:assert/strict";
import test from "node:test";
import {installDrivePage} from "../../web/history/drive-page.js";

const id = "12345-prototype.apps.googleusercontent.com";
const scope = "https://www.googleapis.com/auth/drive.appdata";
const result = {uploaded: 1, downloaded: 2, total: 3, pending: 0};
const granted = {access_token: "test-session-token", expires_in: "3600", scope};

function page(reconcile = async () => result, libraryFailure = false, {origin = "http://localhost:8000", storedId} = {}) {
  const elements = new Map(), saved = new Map(), timers = new Map(), calls = [];
  if (storedId) saved.set("lh40-history.drive-web-client-id", storedId);
  const events = new Map();
  let config, loaded = 0, chooser;
  function element(name) {
    if (!elements.has(name)) elements.set(name, {
      value: "", dataset: {}, focus() {}, addEventListener(type, fn) { this[type] = fn; },
    });
    return elements.get(name);
  }
  const win = {
    location: {origin},
    localStorage: {getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value)},
    addEventListener: (name, fn) => events.set(name, fn),
    setTimeout(fn, delay) { timers.set(fn, delay); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  };
  const api = {
    initTokenClient(settings) {
      config = settings;
      return {requestAccessToken(options) { chooser = options; }};
    },
    hasGrantedAllScopes: (reply, needed) => reply.scope === needed,
  };
  installDrivePage({getElementById: element}, win, {
    async loadIdentity() {
      loaded++;
      if (libraryFailure) throw new Error("Offline");
      return api;
    },
    reconcile(token, signal) { calls.push({token, signal}); return reconcile(token, signal); },
  });
  const click = name => element(name).click();
  async function prepare() {
    element("drive-client-id").value = id;
    await click("load-sign-in");
  }
  return {
    element, click, saved, timers, calls, prepare, get config() { return config; },
    get chooser() { return chooser; }, get loaded() { return loaded; },
    status: () => element("status").textContent, leave: () => events.get("pagehide")(),
  };
}

test("opening the page and entering a malformed client ID make no Google requests", async () => {
  const ui = page();
  assert.equal(ui.element("drive-client-setup").hidden, false);
  assert.equal(ui.loaded, 0);
  await ui.click("load-sign-in");
  assert.match(ui.status(), /public Google web client ID/);
  assert.equal(ui.loaded, 0);
  assert.equal(ui.saved.size, 0);
});

test("the two hosted origins use the built-in test client after a click and ignore saved IDs", async () => {
  const origins = ["https://qhp-msft-2036.albacore-dinosaur.ts.net", "https://qayshp.github.io"];
  const loadedIds = [];
  for (const origin of origins) {
    const ui = page(undefined, false, {origin, storedId: id});
    assert.equal(ui.element("drive-client-setup").hidden, true);
    assert.equal(ui.element("drive-testing").hidden, false);
    assert.equal(ui.loaded, 0);
    await ui.click("load-sign-in");
    assert.equal(ui.loaded, 1);
    assert.equal(ui.config.scope, scope);
    assert.equal(ui.element("drive-edit").hidden, true);
    assert.equal(ui.chooser, undefined);
    assert.deepEqual([...ui.saved.values()], [id]);
    loadedIds.push(ui.config.client_id);
  }
  assert.match(loadedIds[0], /^85858003565-.+\.apps\.googleusercontent\.com$/);
  assert.equal(loadedIds[0], loadedIds[1]);

  const selfHosted = page(undefined, false, {origin: "https://qayshp.github.io:8443", storedId: id});
  assert.equal(selfHosted.element("drive-client-setup").hidden, false);
  assert.equal(selfHosted.element("drive-testing").hidden, true);
  await selfHosted.click("load-sign-in");
  assert.equal(selfHosted.config.client_id, id);
});

test("user-driven account choice, least privilege, automatic first sync, and manual resync", async () => {
  const ui = page(async () => ({...result, pending: 1}));
  await ui.prepare();
  assert.equal(ui.loaded, 1);
  assert.equal(ui.config.client_id, id);
  assert.equal(ui.config.scope, scope);
  assert.equal(ui.config.include_granted_scopes, false);
  assert.equal(ui.chooser, undefined);
  ui.click("drive-connect");
  assert.deepEqual(ui.chooser, {prompt: "select_account"});
  await ui.config.callback(granted);
  assert.match(ui.status(), /Added 2 from Drive and sent 1 to Drive. 3 in this browser/);
  assert.match(ui.status(), /send 1 newly imported/);
  assert.equal(ui.calls[0].token, granted.access_token);
  await ui.click("drive-sync");
  assert.equal(ui.calls.length, 2);
  assert.deepEqual([...ui.saved.values()], [id]);
  assert.deepEqual([...ui.timers.values()], [3600000]);
  ui.click("drive-end");
  assert.equal(ui.timers.size, 0);
  await ui.click("drive-sync");
  assert.equal(ui.calls.length, 2);
  assert.match(ui.status(), /Session ended/);
});

test("library failures, closed or blocked popups, missing scope, and invalid tokens leave sync untouched", async () => {
  const offline = page(undefined, true);
  await offline.prepare();
  assert.match(offline.status(), /Offline/);
  assert.equal(offline.calls.length, 0);
  const ui = page();
  await ui.prepare();
  for (const type of ["popup_failed_to_open", "popup_closed"]) {
    ui.click("drive-connect");
    ui.config.error_callback({type});
    assert.equal(ui.element("drive-connect").disabled, false);
  }
  for (const response of [{error: "access_denied"}, {...granted, scope: ""}, {...granted, expires_in: "0"}]) {
    ui.click("drive-connect");
    await ui.config.callback(response);
    assert.equal(ui.element("drive-connect").disabled, false);
  }
  assert.equal(ui.calls.length, 0);
});

test("expiry and a 401 require a click to reconnect; other failures keep manual retry available", async () => {
  const ui = page();
  await ui.prepare();
  ui.click("drive-connect");
  await ui.config.callback(granted);
  [...ui.timers.keys()][0]();
  await ui.click("drive-sync");
  assert.equal(ui.calls.length, 1);
  assert.match(ui.status(), /expired/);
  for (const status of [401, 503]) {
    const failing = page(async () => { throw Object.assign(new Error("Synthetic API error"), {status}); });
    await failing.prepare();
    failing.click("drive-connect");
    await failing.config.callback(granted);
    assert.equal(failing.element("drive-connect").hidden, status !== 401);
    assert.equal(failing.element("drive-sync").disabled, status === 401);
  }
});

test("leaving mid-sync cancels further requests and ignores completions or stale authorization callbacks", async () => {
  let finish;
  const ui = page(() => new Promise(resolve => { finish = resolve; }));
  await ui.prepare();
  ui.click("drive-connect");
  const started = ui.config.callback(granted);
  assert.equal(ui.element("drive-sync").disabled, true);
  await ui.click("drive-sync");
  assert.equal(ui.calls.length, 1);
  ui.leave();
  assert.equal(ui.calls[0].signal.aborted, true);
  finish(result);
  await started;
  await ui.config.callback(granted);
  assert.equal(ui.calls.length, 1);
  assert.equal(ui.timers.size, 0);
  assert.equal(ui.element("drive-setup").hidden, false);
  assert.doesNotMatch(ui.status(), /Sync complete/);
});
