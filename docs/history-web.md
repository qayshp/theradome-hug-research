# Use History Web

History Web keeps an LH40 treatment archive in your browser profile on this device. Import a desktop or web CSV, or read the latest completed treatments directly from an EVO LH40 that reports revision 126.6 (application 126, bootloader 6). [Open History Web](https://qayshp.github.io/theradome-hug-research/)

## Import an existing treatment CSV

1. In the desktop LH40 History app, open **Settings → Archive folder** and find `treatments.csv`. The default on Windows is `%LOCALAPPDATA%\Theradome\LH40-history\treatments.csv`. Copy the file to the device where you want to use History Web.
2. Open History Web in the browser profile where you want to keep the records. Under **Local archive**, select **Import CSV** and choose the file. This also works with a previous **Export CSV** from History Web. The file is read locally. You can do this with the helmet disconnected and the login field empty. [Open History Web](https://qayshp.github.io/theradome-hug-research/)
3. Check the counts for **new**, **already saved**, and **archived**. Importing the same file again adds zero records. An older backup can fill gaps even after a newer USB import. A malformed file or a treatment number with conflicting data stops the whole import before any rows are saved.

Use files from the same helmet in each archive. The CSV has no device identifier. History Web preserves the helmet’s finish times, reported weekdays and measurements, and sorts by treatment number.

**Back up your archive.** Wait for imports to finish, check the count and newest treatment, then choose **Export CSV**. Check the downloaded file before clearing site data or changing browsers. The chart range and table page never limit the CSV. In the older [December 1 site build](https://github.com/qayshp/theradome-hug-research/tree/63d0a24), reload first if another tab imported records.

The updated source shows the latest treatment number and up to five missing ranges, even after a reload. For example, 50 saved rows ending at #53 can mean #1–3 are missing. You can fill gaps with an older CSV from the same helmet.

## Read the charts

**Activity range** changes the monthly and time-of-day charts. The battery range changes the plotted points and the inspection slider. Streaks, charging intervals and the estimate use the full saved history regardless of those controls.

After importing records, select **Charts** at the top of the page. The activity range includes the current calendar month and the preceding months. **Monthly consistency** shows the number of completed treatments and the number of distinct days with a completion. A zero means the archive has no saved treatments for that month. **Time of day** groups finishes into four-hour bands using the helmet’s clock.

**Streaks** use the full archive. A day or Monday–Sunday week counts once if it has at least one saved completion. A current streak can continue from today or yesterday, or from this week or the previous week. Dates ahead of the computer’s current date are flagged and excluded from the activity charts and streaks. Gaps in the archive and changes to the helmet clock can affect these counts.

**Battery voltage** plots the reading at the end of each treatment. Select a point or use **Inspect treatment** to see the reading and helmet time. A rise of at least 0.25 V between consecutive treatments is marked as a likely charge. A rise of 0.08–0.24 V is marked as a possible top-up. These cutoffs describe patterns in the original LH40 data. Missing treatment numbers and implausible single-cell readings break the plotted line and charge intervals. [Original battery analysis](treatment-analysis.md#battery-voltage-and-likely-charges)

**Between likely charges** shows the median and observed range of complete intervals, along with how many contain possible top-ups. **Estimate at the last treatment** needs a continuous run since a likely charge, with usable readings and no possible top-up. It looks for at least three completed intervals without top-ups at the same treatment count and within 0.12 V of the latest reading. The range describes how many more completed treatments preceded a likely recharge in those past runs. The log contains no direct measurements of charging events, current battery level, or idle drain.

**Data freshness** shows the helmet time at the latest saved voltage reading and the computer time at the last successful USB import. The elapsed time tells you how old the import is. It cannot account for use or charging since the last recorded finish. Import timestamps are saved starting with this version.

<a id="first-import"></a>

## First USB import

1. Open the site in desktop Chrome or Edge. Plug the charged helmet in with a USB data cable, keep it off your head and pointed away from eyes, and close any app using its serial port. If macOS asks whether to allow the accessory, choose **Allow**. [USB setup for Windows, macOS, and Linux](usb-setup.md)
2. Enter your authorized device login in **Helmet login**. This is the helmet’s diagnostics login. It is separate from your GitHub or computer password. A fresh session requires it. An already-open diagnostics session can be read with the field empty. The prototype performs the login locally without the HUG Java helper.
3. Click **Connect and import**, select the FTDI serial port, and click **Connect** in the browser chooser. If the page asks you to hold the master switch, hold it until the helmet speaks its revision, then release. Keep the cable attached and let the page finish. The spoken revision signals when the helmet is ready to listen. [Switch and USB timing](usb-clock-details.md#what-the-com7-sessions-showed)
4. Look for **USB import complete** and the new and archived counts. A second import of the same display adds zero records. If your archive started partway through the helmet’s history, older treatment numbers can be outside the archive because the helmet holds only the latest 50. **Download latest raw USB log** saves the latest successful USB treatment display, with its completed-treatment count in the filename.

If the chooser is empty, check the data cable, accessory approval and OS serial port. If the port is present but busy, close HUG, the desktop History app or another browser tab using it. If the helmet doesn't confirm the login, the prototype closes the port after one attempt. After an interrupted read, the archive keeps its previous successful import. [Driver and port troubleshooting](usb-setup.md) · [Desktop History app](laptop-history.md)

## Where the login comes from

Theradome’s HUG software performs the device login internally. We found no owner password or password-setup step in the HUG workflow we examined. If you lack the code, the desktop History app can use the official HUG login locally and write a CSV you can import in History Web. The Mac HUG download includes the vendor’s Intel Java runtime and serial library. Physical USB verification of the desktop History app was on Windows. [Desktop History setup](laptop-history.md#run-from-source) · [Official Mac HUG ZIP](https://apps.theradome.com/downloads/HugApplication-V200.zip)

For a fresh browser USB session, enter just the four characters or use a password manager. History Web clears the field when the import starts and sends the login directly to the helmet over USB when requested. Your password manager handles any copy you save there.

History Web uses Web Serial directly. Opening stock HUG to establish a session for the website can start the board self-test if diagnostics are already open. For a read-only import using HUG’s own login, use the desktop History app. [HUG discovery behavior](java.md#stock-post-transfer-communication)

<a id="what-the-prototype-reads-and-stores"></a>

## Where your data is stored

History Web reads a selected CSV locally and saves its treatment rows in the browser’s IndexedDB database. A successful USB import also saves the latest raw treatment display, count, and import time, replacing the previous capture. **Download latest raw USB log** downloads that display separately. [Archive logic](../web/history/archive.js)

In the updated source, **Export CSV** reads the saved rows again for each download. If the read fails, the page reports an error and skips the download. Tabs in the same profile send a local refresh signal after imports without including any records. The page also checks for changes when you return to it.

The archive belongs to the browser profile on this device and the site origin (`https://qayshp.github.io`). Pages on that same origin share the browser’s storage boundary. The archive persists across reloads in the same profile. Export a CSV backup before clearing site data or switching devices or profiles. Private browsing can discard the archive when the session ends. [How browsers store site data](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)

GitHub Pages serves the static app files and logs visitor IP addresses for security. History Web has no analytics or upload code. It does not send your treatment records, CSV, raw USB log, or helmet login to GitHub or another server. The page’s Content Security Policy blocks script network connections and form submissions. [GitHub Pages data collection](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection) · [Page source](../web/history/index.html)

### What a USB import reads

The app checks the diagnostics menu, reads the parameter display for the revisions and completed-treatment count, then reads the treatment log. At the end of a completed read it sends Escape to exit diagnostics and closes the port. It discards the parameter display and login. [Serial implementation](../web/history/serial.js) · [How the helmet stores treatments](../model/eeprom.md)

## Verification

For a local preview, run `python -m http.server 8000 --bind 127.0.0.1 --directory web/history` from the repository root and open [http://127.0.0.1:8000/](http://127.0.0.1:8000/). Use `python3` on systems where that names Python 3. Serve a clean checkout containing only site files. Extra files under that directory are served too. Keep captures and exports elsewhere. Stop the server with Ctrl+C.

This origin has its own browser archive, even compared with `localhost` on the same port. Use a disposable browser profile and synthetic CSVs for tests. The [Drive branch](status.md#establish-your-baseline) has its own opt-in page and origin requirements. Local preview of the base site requires no Google setup.

### Two-tab backup check

Use a new browser profile with an empty archive and the same preview URL in both tabs. Save two temporary CSVs outside the checkout. For the first, copy only the header and row 1. For the second, copy all three lines. [CSV fixtures](../tests/web-history/csv.test.mjs)

```csv
session_number,finished_at_helmet_local,helmet_weekday,battery_voltage_v,temperature_c,laser_current_ma
1,2024-02-01 12:15:00,THU,3.91,23.00,10.48
2,2024-02-02 13:15:00,FRI,3.85,23.20,10.48
```

Import the first file in A. Open B and confirm one treatment. Import the second file in A. Export from B before and after a reload. Both downloads should contain exactly two treatments. The December 1 build omitted row 2 on the first export. [Export handler](../web/history/app.js)

For an automated check, run `node tests/web-history/backup-browser.mjs` with Node 24, Playwright and installed Edge and Chrome. Set `PLAYWRIGHT_MODULE` to an external Playwright or playwright-core package path if necessary. Set `BROWSER_CHANNELS` to `chrome` or `msedge` to test one browser. The [test](../tests/web-history/backup-browser.mjs) uses isolated profiles, intercepts requests locally and checks 120 → 121 rows, a write without tab notification, gap repair, estimate explanations and a failed storage read.

### Automated tests and earlier results

Run `node --test tests/web-history/*.test.mjs` with Node 24. The USB tests use synthetic replies to check the bytes sent during a fresh login and an existing session, unexpected replies and incomplete reads. CSV tests cover Windows line endings, quoted fields, reordered records, archives longer than 50 treatments, exact export after import, conflicting rows and restoring older gaps. The chart tests cover calendar boundaries, treatment days and streaks, voltage-rise thresholds, incomplete intervals, and when historical recharge estimates are available. [Simulator and archive tests](../tests/web-history) · [Pages workflow](../.github/workflows/history-web.yml)

In an isolated Edge browser profile, a simulated fresh login through the import button added 12 treatments. The second import added zero. All 12 survived reload, both downloads matched the input data, and the page made zero network requests during import and export. Separately, a local replay of two saved LH40 treatment captures produced the same values in every field as the desktop parser. The physical MacBook-to-helmet import remains to be tested.
