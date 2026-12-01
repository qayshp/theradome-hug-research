# Read treatment history on a MacBook

History Web is a GitHub Pages prototype for the EVO LH40 reporting application revision 126 and bootloader revision 6. It reads the completed-treatment display over Web Serial. GitHub serves the page and its static assets. The helmet login, treatment records, and exports are processed on the computer running the browser. [Open History Web](https://qayshp.github.io/theradome-hug-research/)

## Where the login comes from

Theradome’s HUG software performs the device login internally. We found no owner password or password-setup step in the HUG workflow we examined. The desktop History app can invoke that routine from an official HUG download on your computer. The Mac download includes the vendor's Intel Java runtime and serial library. Physical USB verification of the desktop History app was on Windows. [Official Mac HUG ZIP](https://apps.theradome.com/downloads/HugApplication-V200.zip) · [Desktop History setup](laptop-history.md#run-from-source)

For a fresh browser session you need the four-character device login from an authorized source. If you already have it, you can enter it or use a password manager to fill the field. Enter just the four characters. The browser app adds the carriage return when the helmet asks for the login. History Web stores treatment data locally and clears the login field when the import starts. A password manager you choose controls its own saved copy.

Stock HUG expects Java and a native serial library to perform its login. The website uses Web Serial directly and has no HUG runtime. Opening stock HUG to establish a session for the website can start the board self-test if diagnostics are already open. For a read-only import using HUG’s own login, use the desktop History app. [HUG discovery behavior](java.md#stock-post-transfer-communication)

## Import an existing treatment CSV

1. On Windows, open LH40 History and look in **Settings → Archive folder** for `treatments.csv`. The default file is `%LOCALAPPDATA%\Theradome\LH40-history\treatments.csv`. If you want the records on a MacBook, copy that file to the Mac.
2. Open History Web in the browser profile where you want to keep the records. Under **Local archive**, select **Import CSV** and choose the file. This also works with a previous **Export CSV** from History Web. The file is read locally. You can do this with the helmet disconnected and the login field empty. [Open History Web](https://qayshp.github.io/theradome-hug-research/)
3. Check the counts for **new**, **already saved**, and **archived**. Importing the same file again adds zero records. An older backup can fill gaps even after a newer USB import. A malformed file or a treatment number with conflicting data stops the whole import before any rows are saved.

Use files from the same helmet in each archive. The CSV has no device identifier. The import preserves the helmet’s dates, local times, reported weekdays and measurements. Your desktop file and latest raw USB log stay as they were. To transfer later changes to another computer or browser profile, use **Export CSV** and import the resulting file there.

<a id="first-import"></a>

## First USB import

1. On the MacBook, open the site in desktop Chrome or Edge. Plug the charged helmet in with a USB data cable, keep it off your head and pointed away from eyes, and close any app using its serial port. If macOS asks whether to allow the accessory, choose **Allow**. [USB setup for macOS, Windows, and Linux](usb-setup.md)
2. Enter your authorized device login in **Helmet login**. This is the helmet’s diagnostics login. It is separate from your GitHub or computer password. A fresh session requires it. An already-open diagnostics session can be read with the field empty. The prototype performs the login locally without the HUG Java helper.
3. Click **Connect and import**, select the FTDI serial port, and click **Connect** in the browser chooser. If the page asks you to hold the master switch, hold it until the helmet speaks its revision, then release. Keep the cable attached and let the page finish. The spoken revision signals when the helmet is ready to listen. [Switch and USB timing](usb-clock-details.md#what-the-com7-sessions-showed)
4. Look for **Import complete** and the new and archived counts. A second import of the same display should add zero records. Reopening the site in the same browser profile should show the archive. **Export CSV** saves all archived rows. **Save latest raw log** saves the most recent complete treatment display, with its completed-treatment count in the filename.

If the chooser is empty, check the data cable, accessory approval and OS serial port. If the port is present but busy, close HUG, the desktop History app or another browser tab using it. If the helmet doesn't confirm the login, the prototype closes the port after one attempt. After an interrupted read, the archive keeps its previous successful import. [Driver and port troubleshooting](usb-setup.md) · [Desktop History app](laptop-history.md)

## What the prototype reads and stores

After a recognized diagnostics banner, the app checks the menu, reads the parameter display for the revisions and completed-treatment count, then requests the treatment log. At the end of a completed read it sends Escape to exit diagnostics and closes the port. The clock and firmware operations are absent from this importer. The parameter display and login are discarded. [Serial implementation](../web/history/serial.js)

The helmet keeps the latest 50 completed treatments. Each successful read merges into a single-helmet archive by treatment number. Missing numbers are reported, and conflicting records stop the import. One local IndexedDB transaction saves the treatment rows and the latest raw treatment display. Use one helmet per browser profile. Browser storage belongs to the site origin (`https://qayshp.github.io`) and the profile on this computer. Other projects served from that same origin share the browser's storage boundary. Clearing site data or closing a private browsing session can remove your archive. Export the CSV to keep a backup. [Archive logic](../web/history/archive.js) · [How the helmet stores treatments](../model/eeprom.md)

## Verification

Run `node --test tests/web-history/*.test.mjs` with Node 24. The USB tests use synthetic replies to check the bytes sent during a fresh login and an existing session, unexpected replies and incomplete reads. CSV tests cover Windows line endings, quoted fields, reordered records, archives longer than 50 treatments, exact export after import, conflicting rows and restoring older gaps. [Simulator and archive tests](../tests/web-history) · [Pages workflow](../.github/workflows/history-web.yml)

In an isolated Edge browser profile, a simulated fresh login through the import button added 12 treatments. The second import added zero. All 12 survived reload, both downloads matched the input data, and the page made zero network requests during import and export. Separately, a local replay of two saved LH40 treatment captures produced the same values in every field as the desktop parser. The physical MacBook-to-helmet import remains to be tested.
