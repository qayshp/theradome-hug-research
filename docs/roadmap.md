# Project review and roadmap

Reviewed on 2026-12-12 against [main at 63d0a24](https://github.com/qayshp/theradome-hug-research/tree/63d0a24) and the separate [Drive draft at d0da2e2](https://github.com/qayshp/theradome-hug-research/tree/d0da2e2). This page preserves the original observations. Use the [development checklist](backlog.md) for current status, next actions and verification commands.

Since that review, the [machine-readable catalogue](../model/symbols/README.md) has landed on the review branch. The volume verifier now exits when Python disables assertions. Regeneration requires a fresh output file. The link checker includes model guides. These changes leave application bytes unchanged.

Keep one repository. History, Update Tools and firmware benefit from independent builds and releases. They share the device evidence, USB setup, HUG provenance and test fixtures. The first priority is to make failures visible before adding features.

## 1. Stop misleading successes and unintended connections

| Observed behavior | Proposed change and acceptance test |
|---|---|
| A deliberately altered HEX passed under optimized Python. The [verifier](../model/check_volume_settings.py#L514-L556) uses assertions for coverage, allowed edits and behavior. | Implemented for the volume verifier. [Tests](../tests/test_firmware_guards.py) change one byte outside the hooks and repair the checksum. Normal Python rejects the change. The verifier refuses `-O`, `-OO` and `PYTHONOPTIMIZE=1`. The unmodified release still passes normally. |
| The [desktop port picker](../tools/lh40_desktop.py#L198-L206) replaced a missing COM7 with COM1 in a simulated refresh. The [bridge](../tools/lh40_usb.js#L75-L95) can send a wake request before identification. | Require a deliberate selection on first use or when the saved port disappears. Display the device description and prefer the expected USB identifiers. Verify that neither import nor clock sync opens an unrelated port. Keep the separate confirmation and revision checks for clock writes. |
| Editing the [preparer’s paths](../tools/hug_update_desktop.py#L59-L115) left the previous success message and input digest visible in a simulated run. [Preparation](../tools/prepare_hug_update.py#L96-L104) accepts a custom HEX with a valid layout. | Invalidate the result on any input change. Show the exact output path, input digest, bundle digest and whether the input matches a published release. Test changed inputs, stale output names and custom images. |
| A second browser tab exported 120 rows after another tab imported row 121. [Export](../web/history/app.js#L144) serializes the tab’s cached rows. Reloading restored the missing row. | Read a fresh snapshot from IndexedDB for every export and refresh counts and charts on archive changes. Test two simultaneous tabs, backgrounding and returning from sync. Confirm a backup contains the rows committed before export began. |

The [installation](custom-firmware.md) and [recovery](board-test-recovery.md) guides distinguish a prepared bundle, an actual loader reply, a responsive application and a completed calibration. Each answers a different question. Preserve those distinctions in any future updater UI. The [archived Java behavior](java.md) makes a download error or a completion screen alone unreliable evidence of transfer status.

## 2. Make history portable and gaps visible

- **Archive health.** On desktop, repeating a synthetic read of treatments 4–53 showed “Archive is up to date” while the [archive logic](../tools/lh40_archive.py#L141-L160) reported 1–3 missing. Show total rows, newest number, gaps and clock offset in the [window](../tools/lh40_desktop.py#L350-L373). Keep a successful capture even if its clock line cannot be parsed. Test extra spacing consistently in JavaScript and Python. Keep strict verification for an explicit clock write.
- **Restore and repair.** Live counter checks can reject a saved display of 1–50 when desktop already holds 51–100. Provide a separate restore preview with before/after counts and conflicts. Preserve the live reset guard. A locked PNG can leave an updated CSV alongside an old chart. Offer a local rebuild from CSV and flag stale charts. [Desktop save order](../tools/lh40_history.py#L67-L86) · [Web merge rules](../web/history/archive.js#L77-L104)
- **Shared examples.** Run the same small synthetic CSV fixtures through desktop, browser and Drive. Include gaps, identical overlap, disjoint ranges, a reset, conflicting measurements and clock changes. Compare every field after export and reimport. Keep raw USB replies, login values and real timestamps out of fixtures. A separately stored archive label can help owners distinguish helmets without changing the existing six columns.
- **Charts.** Label the time window on each panel, show missing treatment ranges and distinguish a possible top-up from too few comparable runs when an estimate is unavailable. Retain the [battery rules](history-web.md#read-the-charts) and accessible point inspector. Include a table of likely charge intervals with the treatment numbers and any exclusions so owners can audit the estimate. Test a narrow screen, keyboard inspection, dates ahead of the computer, gaps and partial charges. [Chart rendering](../web/history/insights.js) · [Estimate logic](../web/history/battery.js)

## 3. Prove and recover Drive sync before rollout

[Draft PR #8](https://github.com/qayshp/theradome-hug-research/pull/8) uses Google Drive’s [private application data folder](https://developers.google.com/workspace/drive/api/guides/appdata) with `drive.appdata`. It stores batches of six-column CSV rows. There is no Google Docs or Sheets integration. The published archive at the reviewed main commit works locally. The draft loads sign-in separately and starts syncing when the user grants access. [Authorization](https://github.com/qayshp/theradome-hug-research/blob/d0da2e2/web/history/drive-page.js#L110-L141) · [Batch reconciliation](https://github.com/qayshp/theradome-hug-research/blob/d0da2e2/web/history/drive-sync.js#L88-L138)

1. **Before merge, complete a real MacBook round trip.** Use isolated profiles, an approved test account and an empty test archive. Export any existing data first and stop if the remote archive already contains unrelated data. Start with synthetic rows 1–2 on Windows and 2–3 on the Mac. Sync Windows, then Mac, then Windows. Compare both exports field by field against 1–3. Repeat with zero additions. End the session and verify local access after reload. Deny permission and confirm the local archive is unchanged. Record counts and errors only.
2. **Give conflicts a way out.** [Concurrent conflicting uploads](https://github.com/qayshp/theradome-hug-research/blob/d0da2e2/tests/web-history/drive-sync.test.mjs#L100-L112) preserve both originals. Replaying those two batches failed again in both an existing and an empty profile. The files are hidden in Drive and the prototype has no repair control. Offer a read-only conflict report and export of both versions, followed by an explicit resolution that every client can replay. Test interruption, repeated sync and a third clean browser. Never silently pick the newest timestamp.
3. **Protect account boundaries.** Confirm the intended archive on first use or when switching accounts before sending data. Two helmets with disjoint treatment numbers can merge without any conflict. Keep local-only use independent of Google. Test expiry and reconnect using the [browser token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model).
4. **Before broader access**, follow [Google’s separation of test and production projects](https://developers.google.com/identity/protocols/oauth2/policies). Plan an explicit CSV transfer between projects. A dedicated hostname isolates the browser archive from unrelated Pages sites sharing the [same origin](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy). Keep a CSV backup before moving origins. Measure repeat-sync requests with hundreds of batches before adding a cache or compaction.

## 4. Make releases reproducible for owners

- Keep [firmware](../.github/workflows/firmware.yml), [desktop](../.github/workflows/desktop-windows.yml), [web](../.github/workflows/history-web.yml) and [Update Tools](../.github/workflows/update-tools.yml) checks independent. Add the isolated browser exercise to web CI. Check links in the model guides as well as the root and owner guides. Verify source references by address when possible. A line number can stay valid after its meaning moves.
- Release the Windows bundle preparer as checksummed x64 and ARM64 ZIPs after both packaged builds and vendor integration pass. Today the ZIPs are expiring Actions artifacts. The [packaged test](../packaging/update-tools/launch.py) uses synthetic inputs. Manual vendor integration exercises the source preparer. Test the extracted executable against a fingerprinted HUG launcher and the release HEX, then reopen its JAR and compare the embedded image and every other member. Keep HUG a separate vendor download.
- For each firmware release, record the source commit, stock image digest, exact output digest, hook and row counts, baseline, offline results and hardware evidence. Keep [transfer, readback and recovery limits](verification.md#backup-and-recovery) visible. A matching revision cannot distinguish two volume builds.

## Readable firmware proposal

The [annotated stock assembly](../model/rebuild.asm) already rebuilds **all 50,816 application bytes**. It represents 19,367 instructions and preserves 1,384 literal words. Those words can contain data, padding or unresolved code. Of 1,833 labels, 1,826 still use generated address names. The [address index](../model/firmware-index.md) and [behavior models](../model/voice.c) supply evidence for names. The HUG image excludes the bootloader and device EEPROM. The assembler profile alone does not identify the chip.

**First deliverable.** A reader selects a routine and sees a description, callers, outgoing branches, register effects, annotated assembly, original bytes and a link to its tests. Provide stock and patched views. Keep the stock assembly and [volume overlay](../model/volume-settings.asm) as build inputs while proving each generated view.

1. **Preserve the research.** The [regenerator](../model/tools/rebuild.py#L174-L205) now requires a new scratch output. The [symbol index](../model/symbols/index.json) maps images, address spaces and byte addresses to names, evidence and confidence. Extend the existing assembler listing parser to cover the byte range and source line for every instruction.
2. **Decode to a typed intermediate representation.** Extend the [existing decoder](../model/tools/rebuild.py#L98-L143) with instruction width, raw words, typed operands, reads, writes and flag effects. Preserve literal spans exactly. Distinguish banked and access addressing, bank selection, WREG, indirect memory and program-memory tables.
3. **Build a control-flow graph.** Group straight-line instructions into blocks. Represent both paths of a skip, including a skipped two-word instruction. Show calls, returns, interrupts and unresolved computed transfers explicitly. Keep raw jumps wherever a structured interpretation is uncertain.
4. **Generate a read-only abstract syntax tree (AST)** for understood blocks. Render conditions, expressions and calls as pseudocode. Every statement should link back to the contributing bytes. This is an interpretation of the binary. The original source language, variable names and types cannot be recovered reliably from this evidence.

### Pilot and acceptance criteria

Start with [`volume_index_gain` at 0x74EC](../model/volume-settings.asm#L86-L104) and [`volume_encode`](../model/volume-settings.asm#L186-L192). A compact human view of the first routine’s **gain write** could read as follows.

```text
if selected_index <= 3:
    live_gain = [0, 1, 3, 14][selected_index]
```

That view omits machine effects. For an invalid byte the routine returns with WREG equal to 3 and leaves the live gain alone. A valid byte sets WREG to the gain, selects bank 2 and writes RAM at `0x2B9`. The encoder uses the low two bits to produce `C3`, `C6`, `C9` or `CC`. A useful inspector lets a reader expand the simplified view to check these details.

Compare all 256 input bytes for each helper against instruction execution, including unchanged registers, flags and memory writes. Require byte-identical stock and release rebuilds and rerun the existing volume tests. Then try the [spoken-number renderer](../model/check_voice_numbers.py) with its 65,536 input cases. Defer compiling edits from the AST until branch destinations, table references, scratch memory and calling conventions can be checked. Keep unresolved regions visible.

## Review evidence

| Area | Verified in this review | Remaining boundary |
|---|---|---|
| Firmware | Stock rebuild matched every populated byte. Rebuilt volume HEX matched the public v1.0.0 file and checksum. 9,984 cases passed with the `a99c969` comparison, including 4,608 matches at modeled boundaries. State and number checks also passed. | On the reviewed commit, a negative fixture with one extra edit failed normally but reported 9,728 passes with `-O` and no comparison. [Regression checks](../tests/test_firmware_guards.py) now cover this case. No device was queried for this review. |
| HUG and update tools | Windows and Mac archives matched across 629 members. The source preparer embedded the downloaded release HEX byte for byte in a temporary JAR. | No GUI programming, hardware readback or recovery test. |
| Desktop | 16 Python tests, 13 simulated USB sessions and the desktop window smoke test passed. | Physical test history is recorded [separately](laptop-history.md). |
| History Web | 28 tests passed on main. A clean Chrome profile on the published site rendered 121 synthetic treatments at 1,280 and 375 pixels wide. Selecting the latest 50 began at 72. Import and chart interaction generated no requests in this run. | The two-tab export issue above remains. |
| Drive prototype | 46 tests passed on the draft, including the shared web cases. Separate Edge and Chrome profiles merged three synthetic records with simulated Google endpoints, then repeated the sync without duplicates. | Live MacBook consent and Drive reconciliation remain unverified. |
