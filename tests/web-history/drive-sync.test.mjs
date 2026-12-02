import assert from "node:assert/strict";
import test from "node:test";
import {mergeHistory, serializeHistory} from "../../web/history/archive.js";
import {parseHistoryCsv} from "../../web/history/csv.js";
import {createDriveStore, syncDriveHistory} from "../../web/history/drive-sync.js";

function record(session_number, battery_voltage_v = 4.05) {
  return {
    session_number, finished_at_helmet_local: "2024-02-29 09:01:02", helmet_weekday: "THU",
    battery_voltage_v, temperature_c: 21.11, laser_current_ma: 10.05,
  };
}

function localArchive(...initial) {
  let rows = initial;
  return {
    loadLocal: async () => rows,
    async mergeLocal(batch) {
      const result = mergeHistory(rows, batch, {source: "csv"});
      rows = result.rows;
      return result;
    },
  };
}

function batchStore(...initial) {
  const files = new Map(initial.map((rows, i) => [String(i), serializeHistory(rows)]));
  return {
    files,
    list: async () => [...files.keys()],
    read: async id => files.get(id),
    async append(csv) {
      const id = String(files.size);
      files.set(id, csv);
      return id;
    },
  };
}

test("empty Drive and empty local archive remain empty without creating a batch", async () => {
  const store = batchStore();
  assert.deepEqual(await syncDriveHistory({store, ...localArchive()}),
    {uploaded: 0, downloaded: 0, total: 0, pending: 0});
  assert.equal(store.files.size, 0);
});

test("sync merges gaps and overlaps, includes only structured fields and is idempotent", async () => {
  const store = batchStore([record(1), record(3)], [record(3)]);
  const local = localArchive({...record(2), rawLog: "PRIVATE_CAPTURE"}, record(3));
  assert.deepEqual(await syncDriveHistory({store, ...local}),
    {uploaded: 1, downloaded: 1, total: 3, pending: 0});
  assert.deepEqual(parseHistoryCsv(store.files.get("2")), [record(2)]);
  assert.doesNotMatch(store.files.get("2"), /PRIVATE_CAPTURE|rawLog/);
  assert.deepEqual(await syncDriveHistory({store, ...local}),
    {uploaded: 0, downloaded: 0, total: 3, pending: 0});
  assert.equal(store.files.size, 3);
  const newBrowser = localArchive();
  assert.deepEqual(await syncDriveHistory({store, ...newBrowser}),
    {uploaded: 0, downloaded: 3, total: 3, pending: 0});
  assert.deepEqual(await newBrowser.loadLocal(), [record(1), record(2), record(3)]);
});

test("conflicts and corrupt files halt before uploading or merging anything", async () => {
  for (const [store, error] of [
    [batchStore([record(1, 3.8)]), /Treatment 1 conflicts/],
    [batchStore([record(2)], [record(2, 3.8)]), /Treatment 2 conflicts/],
    [batchStore([record(2)]), /header/],
  ]) {
    if (error.source === "header") store.files.set("extra", "invalid file");
    const local = localArchive(record(1), record(3));
    const before = [...store.files];
    await assert.rejects(syncDriveHistory({store, ...local}), error);
    assert.deepEqual([...store.files], before);
    assert.deepEqual(await local.loadLocal(), [record(1), record(3)]);
  }
});

test("two browsers syncing first imports concurrently do not overwrite one another", async () => {
  const store = batchStore();
  const first = localArchive(record(1));
  const second = localArchive(record(2));
  let arrivals = 0;
  let bothHaveListed;
  const both = new Promise(resolve => { bothHaveListed = resolve; });
  const list = store.list;
  store.list = async () => {
    const snapshot = await list();
    if (++arrivals === 2) bothHaveListed();
    await both;
    return snapshot;
  };
  await Promise.all([first, second].map(local => syncDriveHistory({store, ...local})));
  assert.equal(store.files.size, 2);
  for (const local of [first, second]) {
    await syncDriveHistory({store, ...local});
    assert.deepEqual(await local.loadLocal(), [record(1), record(2)]);
  }
});

test("conflicting concurrent batches retain both originals and are reported on re-list", async () => {
  const store = batchStore();
  const local = localArchive(record(1));
  const append = store.append;
  store.append = async csv => {
    const id = await append(csv);
    await append(serializeHistory([record(1, 3.8)]));
    return id;
  };
  await assert.rejects(syncDriveHistory({store, ...local}), /Treatment 1 conflicts/);
  assert.deepEqual(await local.loadLocal(), [record(1)]);
  assert.equal(store.files.size, 2);
});

test("a lost upload acknowledgement can be retried without sending a second batch", async () => {
  const store = batchStore([record(1)]);
  const local = localArchive(record(2));
  const append = store.append;
  store.append = async csv => {
    await append(csv);
    throw new Error("Connection interrupted.");
  };
  await assert.rejects(syncDriveHistory({store, ...local}), /interrupted/);
  assert.deepEqual(await local.loadLocal(), [record(2)]);
  assert.deepEqual(await syncDriveHistory({store, ...local}),
    {uploaded: 0, downloaded: 1, total: 2, pending: 0});
  assert.equal(store.files.size, 2);
});

test("waits for a visible upload and a local commit before reporting success", async () => {
  const store = batchStore([record(3)]);
  const local = localArchive(record(1));
  store.append = async () => "invisible";
  await assert.rejects(syncDriveHistory({store, ...local}), /has not confirmed/);
  assert.deepEqual(await local.loadLocal(), [record(1)]);
  await assert.rejects(syncDriveHistory({
    store: batchStore([record(1)]), ...local,
    mergeLocal: async () => { throw new Error("Storage quota exceeded."); },
  }), /quota/);
});

test("a malformed local record cannot put unvalidated text on Drive", async () => {
  const store = batchStore();
  const local = localArchive({...record(1), helmet_weekday: "PRIVATE_CAPTURE"});
  await assert.rejects(syncDriveHistory({store, ...local}), /weekday/);
  assert.equal(store.files.size, 0);
});

test("stops if a previous Drive batch disappears between listings", async () => {
  const store = batchStore([record(1)]);
  const local = localArchive(record(2));
  const append = store.append;
  store.append = async csv => {
    const id = await append(csv);
    store.files.delete("0");
    return id;
  };
  await assert.rejects(syncDriveHistory({store, ...local}), /disappeared/);
  assert.deepEqual(await local.loadLocal(), [record(2)]);
});

test("preserves a local import arriving during sync and reports the outstanding upload", async () => {
  const store = batchStore([record(1)]);
  const local = localArchive(record(2));
  const append = store.append;
  store.append = async csv => {
    await local.mergeLocal([record(3)]);
    return append(csv);
  };
  assert.deepEqual(await syncDriveHistory({store, ...local}),
    {uploaded: 1, downloaded: 1, total: 3, pending: 1});
  assert.deepEqual(await local.loadLocal(), [record(1), record(2), record(3)]);
});

test("Drive adapter lists all pages in appDataFolder, downloads and creates immutable CSVs", async () => {
  const requests = [];
  const csv = serializeHistory([record(1)]);
  const responses = [
    {files: [], nextPageToken: "more/+"},
    {files: [{id: "abc_12-3", size: String(csv.length)}]},
    csv, {id: "batch-4"},
  ];
  const store = createDriveStore("synthetic-test-token", async (url, options) => {
    requests.push({url: new URL(url), options});
    const next = responses.shift();
    return typeof next === "string" ? new Response(next) : Response.json(next);
  });
  assert.deepEqual(await store.list(), ["abc_12-3"]);
  assert.equal(await store.read("abc_12-3"), csv);
  assert.equal(await store.append(csv), "batch-4");
  const [list, page2, read, upload] = requests;
  for (const {url, options} of requests) {
    assert.equal(url.origin, "https://www.googleapis.com");
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(options.headers.Authorization, "Bearer synthetic-test-token");
    assert.doesNotMatch(url.href, /synthetic-test-token/);
  }
  assert.equal(list.url.searchParams.get("spaces"), "appDataFolder");
  assert.match(list.url.searchParams.get("q"), /trashed = false and name = '/);
  assert.equal(page2.url.searchParams.get("pageToken"), "more/+");
  assert.equal(read.url.pathname, "/drive/v3/files/abc_12-3");
  assert.equal(read.url.searchParams.get("alt"), "media");
  assert.equal(upload.url.pathname, "/upload/drive/v3/files");
  assert.equal(upload.url.searchParams.get("uploadType"), "multipart");
  assert.equal(upload.options.method, "POST");
  assert.match(upload.options.body, /"parents":\["appDataFolder"\]/);
  assert.ok(upload.options.body.includes(csv));
  assert.equal(responses.length, 0);
});

test("Drive adapter rejects expired authorization, incomplete listings and invalid IDs", async () => {
  const expired = createDriveStore("test", async () => new Response("", {status: 401}));
  await assert.rejects(expired.list(), err => err.status === 401 && /Connect again/.test(err.message));
  for (const bad of [
    {incompleteSearch: true, files: []}, {},
    {files: [], nextPageToken: "repeat"},
    {files: [{id: "bad/path", size: "10"}]}, {files: [{id: "ok", size: String(5e6)}]},
  ]) {
    const store = createDriveStore("test", async () => Response.json(bad));
    await assert.rejects(store.list(), /incomplete|invalid|unexpected/);
  }
  await assert.rejects(expired.read("outside/#path"), /invalid archive file ID/);
});
