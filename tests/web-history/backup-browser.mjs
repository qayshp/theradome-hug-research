// Optional Playwright check. Serve only app assets from disk in an isolated profile.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {columns} from "../../web/history/archive.js";

const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = "http://127.0.0.1:8000";
const row = n => n + ",2024-02-01 12:15:00,THU," + (n === 120 ? "3.50" : n === 123 ? "4.01" : "3.91") + ",23.00,10.48";
const csv = numbers => [columns.join(","), ...numbers.map(row), ""].join("\r\n");

async function add(page, numbers, total) {
  await page.locator("#import-csv:enabled").waitFor();
  await page.locator("#csv-file").setInputFiles({
    name: "treatments.csv", mimeType: "text/csv", buffer: Buffer.from(csv(numbers)),
  });
  await page.locator("#csv-status").getByText(total + " archived.").waitFor();
}

async function checkBackup(page, expected) {
  const pending = page.waitForEvent("download");
  await page.locator("#export").click();
  const file = await pending;
  assert.equal(file.suggestedFilename(), "treatments.csv");
  const content = await readFile(await file.path(), "utf8");
  assert.equal(content.trimEnd().split("\r\n").length - 1, expected.length);
  assert.equal(content, csv(expected));
}

async function run(channel) {
  const browser = await chromium.launch({channel});
  try {
    const context = await browser.newContext({serviceWorkers: "block"});
    context.setDefaultTimeout(6000);
    const errors = [];
    context.on("page", page => page.on("pageerror", error => errors.push(error.message)));
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      const file = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
      if (url.origin !== origin || !/^[a-z-]+\.(js|css|html)$/.test(file)) {
        errors.push("Unexpected request: " + url.href);
        return route.abort();
      }
      return route.fulfill({body: await readFile(new URL("../../web/history/" + file, import.meta.url)),
        contentType: file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html"});
    });

    const a = await context.newPage();
    await a.goto(origin);
    const rows = Array.from({length: 120}, (_, i) => i + 1);
    await add(a, rows, 120);
    const b = await context.newPage();
    await b.goto(origin);
    await b.getByText("120 treatments saved in this browser.").waitFor();
    await b.getByText("No likely charge detected yet").waitFor();
    await b.locator("#older").click();
    await add(a, [121], 121);
    rows.push(121);
    await checkBackup(b, rows);
    await b.getByText("121 treatments saved in this browser.").waitFor();
    await b.locator("#battery-latest").getByText("at treatment 121 ").waitFor();
    await b.getByText("An estimate needs at least three past runs").waitFor();

    // A write without notifying the second tab must also appear in its backup.
    await a.evaluate(async text => {
      const {saveCsvHistory} = await import("./archive.js");
      const {parseHistoryCsv} = await import("./csv.js");
      await saveCsvHistory(parseHistoryCsv(text));
    }, csv([123]));
    rows.push(123);
    await checkBackup(b, rows);
    await b.reload();
    await b.locator("#gaps").getByText("122").waitFor();
    await b.getByText("A missing treatment or unusable voltage").waitFor();
    await add(a, [122], 123);
    await b.getByText("123 treatments saved in this browser.").waitFor();
    await b.getByText("A possible top-up makes this run").waitFor();
    assert.equal(await b.locator("#gaps").isVisible(), false);
    await b.setViewportSize({width: 375, height: 800});
    assert.ok(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    // Restoring the same number of rows after clearing this test profile can change values.
    await a.evaluate(() => new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase("theradome-lh40-history");
      request.onsuccess = resolve;
      request.onerror = () => reject(request.error);
    }));
    await add(a, Array.from({length: 123}, (_, i) => i + 2), 123);
    await b.getByText("Latest #124.").waitFor();
    await b.getByText("Missing treatment numbers: 1.").waitFor();

    // Failed storage reads must never fall back to the cached table.
    b.on("download", () => errors.push("Unexpected stale download"));
    await b.evaluate(() => { indexedDB.open = () => { throw Error("Simulated storage failure"); }; });
    await b.locator("#export").click();
    await b.getByText("CSV export failed").waitFor();
    assert.deepEqual(errors, []);
    console.log(channel + ": two-tab CSV, unannounced write, gaps, narrow view and read failure passed.");
  } finally {
    await browser.close();
  }
}

for (const channel of (process.env.BROWSER_CHANNELS || "msedge,chrome").split(",")) await run(channel);
