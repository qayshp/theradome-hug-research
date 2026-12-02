/* Optional browser smoke test. Run with Playwright or playwright-core installed,
 * e.g. PLAYWRIGHT_MODULE=playwright-core node tests/web-history/drive-browser.mjs.
 * The comma-separated BROWSER_CHANNELS defaults to msedge,chrome. This test
 * uses fresh browser profiles, a loopback server, and only simulated Google endpoints. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import http from "node:http";
import {createRequire} from "node:module";
import {extname} from "node:path";

const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const channels = (process.env.BROWSER_CHANNELS || "msedge,chrome").split(",");
const mime = {".html": "text/html", ".js": "text/javascript", ".css": "text/css"};
const csvHeader = "session_number,finished_at_helmet_local,helmet_weekday,battery_voltage_v,temperature_c,laser_current_ma";
const csvRows = ["1,2024-02-01 12:15:00,THU,3.91,23.00,10.48",
  "2,2024-02-02 13:15:00,FRI,3.85,23.20,10.48", "3,2024-02-03 14:15:00,SAT,3.81,23.40,10.48"];
const csv = rows => [csvHeader, ...rows, ""].join("\r\n");
const scope = "https://www.googleapis.com/auth/drive.appdata";
const clientId = "123456789-fixture.apps.googleusercontent.com";
const fakeToken = "synthetic-token-for-browser-test";
const requests = [], errors = [], batches = new Map();
const api = "https://www.googleapis.com";
const gis = "https://accounts.google.com/gsi/client";

const server = http.createServer(async (req, res) => {
  const file = req.url === "/" ? "index.html" : req.url.slice(1);
  if (!/^[a-z-]+\.(html|js|css)$/.test(file)) return res.writeHead(404).end();
  try {
    const data = await readFile(new URL("../../web/history/" + file, import.meta.url));
    res.writeHead(200, {"Content-Type": mime[extname(file)] + "; charset=utf-8"}).end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const cors = {"Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS"};
const browsers = [];

async function openBrowser(channel, denyFirst) {
  const browser = await chromium.launch({channel, headless: true});
  browsers.push(browser);
  const context = await browser.newContext({serviceWorkers: "block"});
  await context.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin === origin) return route.continue();
    requests.push({channel, url: url.href, method: req.method()});
    // Fulfill or reject every external request without contacting the internet.
    try {
      if (url.href === gis) return route.fulfill({contentType: "text/javascript", body: `
        (() => {
          let deny = ${denyFirst};
          window.google = {accounts: {oauth2: {
            initTokenClient(options) {
              if (options.client_id !== "${clientId}" || options.scope !== "${scope}") throw Error("unexpected OAuth configuration");
              return {requestAccessToken() {
                if (!navigator.userActivation.isActive) throw Error("request requires a user gesture");
                if (deny) { deny = false; return options.callback({error: "access_denied"}); }
                options.callback({access_token: "${fakeToken}", scope: "${scope}", expires_in: 3200});
              }};
            },
            hasGrantedAllScopes(response, requested) { return response.scope === requested; }
          }}};
        })();`});
      assert.equal(url.origin, api);
      if (req.method() === "OPTIONS") return route.fulfill({status: 204, headers: cors});
      assert.equal(req.headers().authorization, "Bearer " + fakeToken);
      let response;
      if (url.pathname === "/drive/v3/files" && req.method() === "GET") {
        assert.equal(url.searchParams.get("spaces"), "appDataFolder");
        assert.match(url.searchParams.get("q") || "", /theradome-history-v1\.csv/);
        response = {files: [...batches].map(([id, data]) => ({id, size: String(Buffer.byteLength(data))}))};
      } else if (url.pathname === "/upload/drive/v3/files" && req.method() === "POST") {
        assert.equal(url.searchParams.get("uploadType"), "multipart");
        const boundary = req.headers()["content-type"].match(/boundary=([^; ]+)/)[1];
        const [, meta, data] = req.postData().split("--" + boundary);
        const payload = data.slice(data.indexOf("\r\n\r\n") + 4, -2);
        const metadata = JSON.parse(meta.split("\r\n\r\n")[1]);
        assert.deepEqual(metadata.parents, ["appDataFolder"]);
        assert.equal(metadata.name, "theradome-history-v1.csv");
        // Only the expected six measurement fields may leave the local browser.
        const [header, ...rows] = payload.trimEnd().split("\r\n");
        assert.equal(header, csvHeader);
        assert(rows.length && rows.every(row => csvRows.includes(row)));
        const id = "batch-" + (batches.size + 1);
        batches.set(id, payload);
        response = {id};
      } else {
        assert.equal(req.method(), "GET");
        assert.equal(url.searchParams.get("alt"), "media");
        const data = batches.get(url.pathname.replace(/^\/drive\/v3\/files\//, ""));
        assert(data);
        return route.fulfill({headers: cors, contentType: "text/csv", body: data});
      }
      return route.fulfill({headers: cors, json: response});
    } catch (error) {
      errors.push(error.message);
      return route.abort();
    }
  });
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  page.setDefaultTimeout(8000);
  await page.goto(origin);
  return page;
}

async function importRows(page, rows) {
  await page.waitForFunction(() => !document.querySelector("#import-csv").disabled);
  await page.locator("#csv-file").setInputFiles({name: "treatments.csv", mimeType: "text/csv", buffer: Buffer.from(csv(rows))});
  await page.getByText(/CSV import complete/).waitFor();
}
async function openDrive(page) {
  await page.getByRole("link", {name: "Sync with Google Drive"}).click();
  await page.getByRole("heading", {name: "Google Drive sync"}).waitFor();
}
async function prepare(page) {
  await page.locator("#drive-client-id").fill(clientId);
  await page.locator("#load-sign-in").click();
  await page.locator("#drive-connect").waitFor();
}
async function completed(page, downloaded, uploaded, total) {
  const msg = `Sync complete. Added ${downloaded} from Drive and sent ${uploaded} to Drive. ${total} in this browser.`;
  await page.getByText(msg, {exact: true}).waitFor();
}
async function historyHasAllThree(page) {
  await page.getByRole("link", {name: "Back to treatment history"}).click();
  await page.getByText("3 treatments saved in this browser.").waitFor();
  assert.deepEqual(await page.locator("#rows tr td:first-child").allTextContents(), ["3","2","1"]);
  await page.locator("#activity-range").selectOption("all");
  await page.locator("#monthly-chart").getByText("3 · 3 days").waitFor();
  assert.equal(await page.locator("#voltage-treatment").getAttribute("max"), "2");
}

try {
  const a = await openBrowser(channels[0], true);
  const b = await openBrowser(channels[1] || channels[0], false);
  await a.context().setOffline(true);
  await importRows(a, csvRows.slice(0, 2));
  await a.getByText("2 treatments saved in this browser.").waitFor();
  await a.context().setOffline(false);
  await importRows(b, csvRows.slice(1));
  await openDrive(a);
  await openDrive(b);
  assert.equal(requests.length, 0, "Offline imports, charts, and opening setup never contact Google");

  await prepare(a);
  await a.locator("#drive-connect").click();
  await a.getByText(/Drive permission was not granted/).waitFor();
  assert.equal(requests.filter(x => x.url.startsWith(api)).length, 0);
  await a.locator("#drive-connect").click();
  await completed(a, 0, 2, 2);

  await prepare(b);
  await b.locator("#drive-connect").click();
  await completed(b, 1, 1, 3);
  await b.locator("#drive-sync").click();
  await completed(b, 0, 0, 3);
  await a.locator("#drive-sync").click();
  await completed(a, 1, 0, 3);
  assert.equal(batches.size, 2);
  const finishedRequests = requests.length;
  await b.reload();
  await b.locator("#load-sign-in").waitFor();
  assert.equal(await b.locator("#drive-client-id").inputValue(), clientId);
  assert.equal(await b.locator("#drive-sync").isVisible(), false);
  assert.equal(requests.length, finishedRequests);
  assert(!await b.evaluate(token => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)].some(s => s.includes(token)), fakeToken));
  await prepare(b);
  await b.locator("#drive-connect").click();
  await completed(b, 0, 0, 3);
  assert.equal(batches.size, 2, "Reconnecting a browser cannot duplicate a batch");
  await historyHasAllThree(a);
  await historyHasAllThree(b);
  assert.deepEqual(errors, []);
  console.log(`PASS: ${channels.join(" and ")}, separate profiles. After offline import, denied/granted consent, two-way merge and repeat sync, both charts show 3 treatments. Two schema-checked uploads; no third-party request before opt-in or on reload. No runtime or CSP errors.`);
} finally {
  await Promise.all(browsers.map(browser => browser.close()));
  server.close();
}
