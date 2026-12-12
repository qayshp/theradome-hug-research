import {mergeHistory, serializeHistory} from "./archive.js";
import {parseHistoryCsv} from "./csv.js";

const filesUrl = "https://www.googleapis.com/drive/v3/files";
const uploadUrl = "https://www.googleapis.com/upload/drive/v3/files";
const batchName = "theradome-history-v1.csv";
// Even the largest possible six-column archive (65,534 treatments) fits.
const maxBatchBytes = 4 * 1024 * 1024;

function fileId(id) {
  if (typeof id !== "string" || !/^[a-zA-Z0-9_-]+$/.test(id)) {
    throw new Error("Drive returned an invalid archive file ID.");
  }
  return id;
}

export function createDriveStore(accessToken, fetchImpl = fetch) {
  async function request(url, options = {}) {
    const response = await fetchImpl(url, {
      ...options, credentials: "omit", redirect: "error", cache: "no-store",
      referrerPolicy: "no-referrer",
      headers: {...options.headers, Authorization: `Bearer ${accessToken}`},
    });
    if (!response.ok) {
      const message = response.status === 401
        ? "Google Drive authorization expired. Connect again to sync."
        : `Google Drive returned HTTP ${response.status}. Check Drive access and try again.`;
      const error = new Error(message);
      error.status = response.status;
      throw error;
    }
    return response;
  }

  return {
    async list() {
      const url = new URL(filesUrl);
      url.search = new URLSearchParams({
        spaces: "appDataFolder", q: `trashed = false and name = '${batchName}'`,
        fields: "nextPageToken,incompleteSearch,files(id,size)", pageSize: "1000",
      });
      const ids = new Set();
      const pageTokens = new Set();
      do {
        const page = await (await request(url)).json();
        if (page.incompleteSearch || !Array.isArray(page.files)) {
          throw new Error("Drive returned an incomplete archive listing. Try syncing again.");
        }
        for (const file of page.files) {
          if (!/^\d+$/.test(file.size) || Number(file.size) > maxBatchBytes) {
            throw new Error("A Drive archive file has an unexpected size.");
          }
          ids.add(fileId(file.id));
        }
        if (!page.nextPageToken) break;
        if (typeof page.nextPageToken !== "string" || pageTokens.has(page.nextPageToken)) {
          throw new Error("Drive returned an invalid archive page token.");
        }
        pageTokens.add(page.nextPageToken);
        url.searchParams.set("pageToken", page.nextPageToken);
      } while (true);
      return [...ids];
    },

    async read(id) {
      const response = await request(`${filesUrl}/${fileId(id)}?alt=media`);
      const csv = await response.text();
      if (csv.length > maxBatchBytes) throw new Error("A Drive archive file is too large.");
      return csv;
    },

    async append(csv) {
      // Neither the fixed metadata nor the validated CSV can contain this delimiter.
      const boundary = "history-web-batch-boundary";
      const metadata = {name: batchName, parents: ["appDataFolder"], mimeType: "text/csv"};
      const body = [
        `--${boundary}`, "Content-Type: application/json; charset=UTF-8", "", JSON.stringify(metadata),
        `--${boundary}`, "Content-Type: text/csv; charset=UTF-8", "", csv, `--${boundary}--`, "",
      ].join("\r\n");
      const response = await request(`${uploadUrl}?uploadType=multipart&fields=id`, {
        method: "POST", headers: {"Content-Type": `multipart/related; boundary=${boundary}`}, body,
      });
      return fileId((await response.json()).id);
    },
  };
}

export async function syncDriveHistory({store, loadLocal, mergeLocal}) {
  const seenFiles = new Set();
  const remote = new Map();
  async function readBatches() {
    const ids = new Set(await store.list());
    for (const id of seenFiles) {
      if (!ids.has(id)) throw new Error("A Drive archive file disappeared during sync. Sync again.");
    }
    const unread = [...ids].filter(id => !seenFiles.has(id));
    // Limit simultaneous downloads, and read each immutable file once per sync.
    for (let i = 0; i < unread.length; i += 6) {
      const group = unread.slice(i, i + 6);
      const texts = await Promise.all(group.map(id => store.read(id)));
      for (const csv of texts) {
        for (const row of parseHistoryCsv(csv)) {
          const existing = remote.get(row.session_number);
          if (existing) mergeHistory([existing], [row], {source: "csv"});
          remote.set(row.session_number, row);
        }
      }
      for (const id of group) seenFiles.add(id);
    }
    return [...remote.values()].sort((a, b) => a.session_number - b.session_number);
  }

  const before = await readBatches();
  const local = await loadLocal();
  // Check overlapping rows on both sides before sending any local-only records.
  mergeHistory(local, before, {source: "csv"});
  const missing = local.filter(row => !remote.has(row.session_number));
  let appendedId;
  if (missing.length) {
    const csv = serializeHistory(missing);
    const checked = parseHistoryCsv(csv);
    if (checked.length !== missing.length) throw new Error("Unexpected local CSV record count.");
    mergeHistory(missing, checked, {source: "csv"});
    appendedId = await store.append(csv);
  }

  // Each device appends its own new file. A concurrent writer never replaces
  // our rows. Changes that arrive after this listing will merge on the next sync.
  const after = await readBatches();
  if ((appendedId && !seenFiles.has(appendedId)) || missing.some(row => !remote.has(row.session_number))) {
    throw new Error("Drive has not confirmed the uploaded treatments yet. Sync again.");
  }
  mergeHistory(local, after, {source: "csv"});
  // The IndexedDB transaction re-reads local rows in case another tab imported.
  const saved = await mergeLocal(after);
  const pending = saved.rows.filter(row => !remote.has(row.session_number)).length;
  return {uploaded: missing.length, downloaded: saved.addedCount, total: saved.rows.length, pending};
}
