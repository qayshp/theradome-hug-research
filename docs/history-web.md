# Use History Web

History Web keeps an LH40 treatment archive in your browser profile on this device. Import a desktop or web CSV, or read the latest completed treatments directly from an EVO LH40 that reports revision 126.6 (application 126, bootloader 6). [Open History Web](https://qayshp.github.io/theradome-hug-research/)

## Import an existing treatment CSV

1. In the desktop LH40 History app, open **Settings → Archive folder** and find `treatments.csv`. The default on Windows is `%LOCALAPPDATA%\Theradome\LH40-history\treatments.csv`. Copy the file to the device where you want to use History Web.
2. Open History Web in the browser profile where you want to keep the records. Under **Local archive**, select **Import CSV** and choose the file. This also works with a previous **Export CSV** from History Web. The file is read locally. You can do this with the helmet disconnected and the login field empty. [Open History Web](https://qayshp.github.io/theradome-hug-research/)
3. Check the counts for **new**, **already saved**, and **archived**. Importing the same file again adds zero records. An older backup can fill gaps even after a newer USB import. A malformed file or a treatment number with conflicting data stops the whole import before any rows are saved.

Use files from the same helmet in each archive. The CSV has no device identifier. History Web preserves the helmet’s finish times, reported weekdays and measurements, and sorts by treatment number. **Export CSV** downloads the full archive.

## Sync between browsers

Local storage is the default. Once the archive page has loaded, CSV imports and charts work offline. You can use a different browser or computer by importing an exported CSV, or by connecting each browser to the same Google Drive archive. The Drive prototype is on the feature branch. [Drive sync issue](https://github.com/qayshp/theradome-hug-research/issues/6)

**Before connecting**, finish any imports, reload the archive and export a CSV on each device. Check that you have the intended helmet and Google account. Choosing an account starts a two-way merge immediately, including uploads from this browser. There is no preview or undo. Opening a different profile isolates local records, but selecting the same Google account and app connects to the same Drive archive.

1. On your first computer, open **Sync with Google Drive** and choose **Load Google sign-in**. The configured preview uses its built-in test client. If you run your own copy, enter the public **Google web client ID** registered for that copy first.
2. Select **Choose Google account and sync** and choose the account for this helmet. Granting permission starts the merge immediately. The result shows how many treatments came from Drive, how many went to Drive, and the total now saved in this browser.
3. On the other computer, use the same site and **Google account**. An empty browser downloads the archive. A browser with its own imports contributes its missing treatments. Return to treatment history to see the combined archive and charts.

For example, if Windows has treatments 1 and 2 and the Mac has 2 and 3, connect Windows, then the Mac. The Mac now has all three. Choose **Sync again** on Windows to pick up treatment 3. Opening the ordinary archive or importing from USB never starts a cloud sync. When the Drive page closes or Google access expires, reconnect the next time you want to sync. Ending a session keeps both copies. To withdraw permission, use your Google account’s connections settings. [Google account connections](https://myaccount.google.com/connections)

### If a treatment conflicts

Use one helmet per archive. Identical rows count once. A number reused by another helmet or after a reset can refer to different dates or measurements. Non-overlapping numbers from different helmets can merge silently.

- If sync reports a conflict, stop and preserve the exports from both devices. Compare the reported treatment number in each file. Leave browser data intact. The local archive and charts remain usable.
- If two browsers uploaded different versions of the same treatment at once, both files can already be in Drive. Retrying from a fresh browser also fails in this case. The files are hidden, and this prototype has no way to select the right version or repair the remote archive. Keep the backups and use local history until the conflict can be resolved. [Concurrent upload test](../tests/web-history/drive-sync.test.mjs#L100-L112)

### What Google Drive stores

The prototype uses the Google Drive API with the `drive.appdata` permission. It creates private CSV files in the app’s hidden data folder in the selected account. You won’t see a Google Doc or a spreadsheet in My Drive.

Each synced row contains the treatment number, helmet finish date and time, reported weekday, battery voltage, temperature, and laser current. The browser keeps the raw USB log, USB import time, and helmet login out of the upload. **Export CSV** downloads a portable file you can inspect and keep. Google lets the owner remove the app’s stored data. [Google’s application data folder](https://developers.google.com/workspace/drive/api/guides/appdata)

Each upload adds a file containing only the new rows. This lets two computers sync at once without replacing each other’s files. The app checks overlapping rows before uploading, lists the files again afterward, and commits downloaded rows in one local transaction. A connection lost after an upload can leave a valid file in Drive. Reconnecting rereads it and safely retries. A change arriving after the final check appears on the next sync. A conflict discovered during simultaneous uploads leaves the original rows available on each side. [Sync implementation](../web/history/drive-sync.js)

### Configure Google Drive sync

The prototype includes one public Google web client ID for the registered Tailscale preview and GitHub Pages origins. The Google project is in **Testing**, with access limited to invited Google accounts. The client ID identifies the app. Google checks the origin and the user’s authorization before issuing a token. The site ships only the public ID. [Google web client setup](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid) · [Google OAuth origin rules](https://developers.google.com/identity/protocols/oauth2/javascript-implicit-flow#origin-validation)

For a local trial, check out `history-web/google-drive-sync` and serve its public site directory. Run this from the repository root on a Mac or Linux computer with Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory web/history
```

Open [the local prototype](http://localhost:8000/). On Windows the same command works with `python` in place of `python3`. Each computer can use its own localhost server. The published site and localhost have separate local archives. Start with a synthetic CSV for testing or use a CSV export to bring your records across.

1. In Google Cloud, create or select the prototype project, enable **Google Drive API**, and configure the Google Auth Platform audience. For an external app in **Testing**, add each tester’s Google account. [Google Drive API in Cloud Console](https://console.cloud.google.com/apis/library/drive.googleapis.com) · [Audience and test users](https://support.google.com/cloud/answer/15549945)
2. In **Data Access**, select `https://www.googleapis.com/auth/drive.appdata`. This permission covers only the app’s own folder. In **Clients**, create an OAuth client of type **Web application**. Register the **Authorized JavaScript origins** `http://localhost` and `http://localhost:8000` for this trial. Give testers the public client ID ending in `.apps.googleusercontent.com`. The browser only needs this ID. [Google web client setup](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid)

A public GitHub Pages release uses a separate production Google Cloud project and client. Register `https://qayshp.github.io` for that client. All Pages sites on that hostname share a browser origin, so use a dedicated hostname if you need to isolate this app from other sites. Production also requires a public homepage on a verified domain, privacy information and terms. Verify the actual origin and consent flow before publishing. [Google OAuth policies](https://developers.google.com/identity/protocols/oauth2/policies) · [Brand and domain verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification)

Google’s account chooser opens from a click. Google handles sign-in and returns a short-lived access token to the Drive page, which calls the Drive API directly. The page keeps the token in memory for the lifetime Google returns. Reloading or leaving the page ends the local session. Google may remember your account and prior consent. For an external app in Testing, Google also limits a test user’s consent to seven days for this scope. If the chooser does not open, allow pop-ups for the prototype. If Google reports an origin mismatch, compare the site’s scheme, hostname and port with the registered origins. [Browser access tokens](https://developers.google.com/identity/oauth2/web/guides/use-token-model) · [Testing limits](https://support.google.com/cloud/answer/15549945)

### Check a real sync before merging

Use the same registered preview on both devices with fresh browser profiles and a test account approved for this app. From an empty local profile, connect first to check for existing Drive records. If any appear, stop before adding synthetic records. Reserve a separate empty test archive for this exercise.

1. Import synthetic treatments 1 and 2 on Windows and 2 and 3 on the MacBook. Use exactly the same row 2 in both CSVs.
2. Sync Windows, then the MacBook, then Windows again. Reload each archive, check the chart and compare both exports with the three expected rows across all six fields.
3. Sync again and check for zero additions. End access and reload to confirm the local records remain. Test cancellation in another clean profile. Keep test notes to counts and outcomes, excluding tokens, account details and treatment records.

This live check is pending. The automated two-browser test uses simulated Google services.

## Read the charts

After importing records, select **Charts** at the top of the page. The activity range includes the current calendar month and the preceding months. **Monthly consistency** shows the number of completed treatments and the number of distinct days with a completion. A zero means the archive has no saved treatments for that month. **Time of day** groups finishes into four-hour bands using the helmet’s clock.

**Streaks** use the full archive. A day or Monday–Sunday week counts once if it has at least one saved completion. A current streak can continue from today or yesterday, or from this week or the previous week. Dates ahead of the computer’s current date are flagged and excluded from the activity charts and streaks. Gaps in the archive and changes to the helmet clock can affect these counts.

**Battery voltage** plots the reading at the end of each treatment. Select a point or use **Inspect treatment** to see the reading and helmet time. A rise of at least 0.25 V between consecutive treatments is marked as a likely charge. A rise of 0.08–0.24 V is marked as a possible top-up. These cutoffs describe patterns in the original LH40 data. Missing treatment numbers and implausible single-cell readings break the plotted line and charge intervals. [Original battery analysis](treatment-analysis.md#battery-voltage-and-likely-charges)

**Between likely charges** shows the median and observed range of complete intervals, along with how many contain possible top-ups. **Estimate at the last treatment** compares completed intervals with no marked top-ups at the same treatment count and within 0.12 V of the latest reading. At least three matches are needed before the app shows a range. The range describes how many more completed treatments preceded a likely recharge in those past runs. The log contains no direct measurements of charging events, current battery level, or idle drain.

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

History Web reads a selected CSV locally and saves its treatment rows in the browser’s IndexedDB database. A successful USB import also saves the latest raw treatment display, count, and import time, replacing the previous capture. The charts are calculated from the local archive when the page loads and after imports. **Export CSV** downloads all archived treatment rows. **Download latest raw USB log** downloads the last USB display separately. [Archive logic](../web/history/archive.js)

The archive belongs to the browser profile on this device and the site origin (`https://qayshp.github.io`). Pages on that same origin share the browser’s storage boundary. The archive persists across reloads in the same profile. Export a CSV backup before clearing site data or switching devices or profiles. Private browsing can discard the archive when the session ends. [How browsers store site data](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)

GitHub Pages serves the static app files and logs visitor IP addresses for security. The archive page has no analytics, and its Content Security Policy blocks script network connections and form submissions. The separate Drive page loads Google’s sign-in library when you choose **Load Google sign-in**. Connecting uploads structured treatment records directly to your Google account. GitHub receives none of those records. [GitHub Pages data collection](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection) · [Archive page](../web/history/index.html) · [Drive page](../web/history/drive.html)

### What a USB import reads

The app checks the diagnostics menu, reads the parameter display for the revisions and completed-treatment count, then reads the treatment log. At the end of a completed read it sends Escape to exit diagnostics and closes the port. It discards the parameter display and login. [Serial implementation](../web/history/serial.js) · [How the helmet stores treatments](../model/eeprom.md)

## Verification

Run `node --test tests/web-history/*.test.mjs` with Node 24. The USB tests use synthetic replies to check the bytes sent during a fresh login and an existing session, unexpected replies and incomplete reads. CSV tests cover Windows line endings, quoted fields, reordered records, archives longer than 50 treatments, exact export after import, conflicting rows and restoring older gaps. The chart tests cover calendar boundaries, treatment days and streaks, voltage-rise thresholds, incomplete intervals, and when historical recharge estimates are available. [Simulator and archive tests](../tests/web-history) · [Pages workflow](../.github/workflows/history-web.yml)

In an isolated Edge browser profile, a simulated fresh login through the import button added 12 treatments. The second import added zero. All 12 survived reload, both downloads matched the input data, and the page made zero network requests during import and export. Separately, a local replay of two saved LH40 treatment captures produced the same values in every field as the desktop parser. The physical MacBook-to-helmet import remains to be tested.

The Drive tests use synthetic records to exercise simultaneous uploads, conflicting rows, paginated responses, interrupted transfers, expired access and reconnects. An optional browser test runs two isolated profiles against simulated Google endpoints. Windows Edge and Chrome each ended up with all three fixture treatments, their charts updated, and a repeat sync added zero duplicates. An offline CSV import succeeded, and denial of Google permission sent no Drive requests. To repeat it with Playwright and the two browsers installed, run `node tests/web-history/drive-browser.mjs`. A separate check loaded Google’s real sign-in library and opened the Google account popup. A sync with a registered client and a consenting test account is still pending. [Browser test](../tests/web-history/drive-browser.mjs) · [Merge tests](../tests/web-history/drive-sync.test.mjs) · [Authorization tests](../tests/web-history/drive-page.test.mjs)
