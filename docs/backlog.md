# Development backlog

Start here to resume work. The [project review](roadmap.md) gives the evidence behind these tasks. Keep one repository with independent firmware, Update Tools, desktop and web builds.

Pick one unchecked item, check the current branch and linked PRs for work already done, and reproduce the case before editing. When it passes, check the box and link the commit or PR with the test result. Keep any remaining live test separate. The list records proposals and grants no permission to flash a device, publish a release or change a production site.

## Resume from GitHub

- [PR #9](https://github.com/qayshp/theradome-hug-research/pull/9) on `docs/project-review` carries this checklist, the [owner guide review](https://github.com/qayshp/theradome-hug-research/commit/bf45128), [verification fixes](https://github.com/qayshp/theradome-hug-research/commit/4147cba) and [symbol catalogue](https://github.com/qayshp/theradome-hug-research/commit/66653cc). Use `main` once merged. The stock rebuild matched all 50,816 bytes and the volume build matched the [v1.0.0 release](https://github.com/qayshp/theradome-hug-research/releases/tag/lh40-volume-v1.0.0). No flash was needed.
- [PR #8](https://github.com/qayshp/theradome-hug-research/pull/8) on `history-web/google-drive-sync` contains the opt-in Drive prototype and its separate test guide. Check the PR before assuming the website includes it.
- **For the desktop app**, fix the port selector and add the missing-port regression test. **For firmware research**, start with `python -B -m model.tools.symbols find 0x74EC` and trace how the two implementations differ. The typed decoder and AST are still proposals.

## 1. Reliability first

- [x] **Volume verifier.** Reject optimized execution in the [volume checks](../model/check_volume_settings.py). Test a changed byte outside the allowed hooks with a repaired record checksum. The unchanged release must pass normally.
- [ ] **Other verifiers.** Audit remaining entry points for assertions that can disappear under `-O`, `-OO` and `PYTHONOPTIMIZE=1`. Require explicit failures on invalid fixtures with and without optimization.
- [ ] **Serial selection.** In [desktop History](../tools/lh40_desktop.py), require an explicit choice on first use and when the saved port disappears. Show descriptions and prefer the expected FTDI identifiers. Simulate COM7 disappearing while COM1 remains. Neither import nor clock sync should open COM1 automatically. Retain separate clock confirmation, revision checks and readback.
- [ ] **Bundle identity.** Clear the [preparer](../tools/hug_update_desktop.py) result whenever any path changes. Show the output path, HEX and JAR digests, and whether the HEX matches a published release. Test changing each field after success, a pre-existing output and a structurally valid custom image.
- [ ] **Fresh backups.** Read a new IndexedDB snapshot on [web export](../web/history/app.js). Refresh counts and charts across tabs, on return from sync and after backgrounding. With 120 rows in two tabs, add 121 in one and export all 121 in the other without reloading.

## 2. Archive integrity and charts

- [ ] **Archive health.** Show saved count, latest number and missing ranges on desktop and web. Show clock offset, last USB import, last export and Drive connection where known. Distinguish unknown information from zero. Import 4–53 twice and keep 1–3 visible as missing. Accept equivalent clock whitespace across parsers. Preserve valid treatment imports with a warning when offset calculation fails.
- [ ] **Restore and repair.** Preview counts and conflicts before adding an earlier backup. Test restoring 1–50 into 51–100 while preserving live counter-reset protection. Lock the PNG during import, detect the stale chart and rebuild it from the CSV without USB. [Desktop guide](laptop-history.md)
- [ ] **Shared fixtures.** Round-trip synthetic six-column CSVs through desktop, web and Drive. Compare every field for overlap, disjoint ranges, gaps, counter resets, conflicting measurements and clock changes. Store a user-chosen helmet label separately. Keep raw captures, credentials and owner timestamps local.
- [ ] **Explain the graphs.** Label each panel’s date or treatment range and flag missing rows. Show likely charge intervals with start and end numbers, voltages, treatment counts, possible top-ups and reasons for exclusion. Explain why an estimate is absent. Verify against the [existing battery rules](history-web.md#read-the-charts), including gaps, partial charges and the latest 50 of 121 records.
- [ ] **Explore additional views.** Consider a calendar heatmap, rolling 7/30/90-day counts, typical gaps between treatments, weekday patterns, optional owner-defined goals and temperature/current trends. Test empty and partial months, future dates, keyboard inspection and narrow layouts. Preserve local use and the existing point inspector.

## 3. Drive testing and recovery

- [ ] **Before merging [PR #8](https://github.com/qayshp/theradome-hug-research/pull/8), complete the [live MacBook check](https://github.com/qayshp/theradome-hug-research/blob/ed0ff9d/docs/history-web.md#check-a-real-sync-before-merging).** Simulated sync passed. Real consent and storage remain pending. Use an approved empty test archive, preserve backups and stop on unexpected remote data. Overlapping synthetic records must converge on both machines, repeat with zero additions and remain available locally after disconnect. Record outcomes without identifiers.
- [ ] **Resolve conflicts.** Show both conflicting records and allow export before an explicit decision. Persist the decision so interrupted sync, repeated sync and a third clean browser all converge. Retain both originals for recovery. [Drive issue #6](https://github.com/qayshp/theradome-hug-research/issues/6)
- [ ] **Separate accounts and helmets.** Confirm the archive before the first upload and on account changes. Test two helmets with disjoint numbers, denial, expiry and reconnect. Keep Google optional, narrow access to `drive.appdata`, and keep tokens in memory.
- [ ] **Plan broader use.** Separate testing and production Google projects, evaluate an isolated hostname and test CSV migration across origins and projects. Check consent, privacy and domain requirements before rollout. Measure requests and latency over hundreds of batches before choosing caching or compaction. [Drive review](roadmap.md)

## 4. CI, distribution and owner guidance

- [x] **Expand guide checks.** Include model notes in [relative link verification](../tools/check_doc_links.py).
- [ ] **Automate coverage.** Add the isolated two-browser simulation to [web CI](../.github/workflows/history-web.yml). Check that linked source lines still contain the expected addresses. Separate packaged startup, simulated USB, vendor bridge and physical test results.
- [ ] **Release the bundle preparer.** Test extracted x64 and ARM64 executables with fingerprinted vendor HUG and a verified release HEX. Reopen the JAR, compare its firmware byte for byte and verify all other members. Gate permanent ZIPs and checksums on these tests. Keep HUG separate. Suggested tag series `lh40-update-tools-v*`. [Update Tools CI](../.github/workflows/update-tools.yml)
- [ ] **Record release provenance.** Retain `lh40-history-v*` and `lh40-volume-v*` releases. For firmware, include source commit, stock and output hashes, hook and row counts, comparison baseline, offline results and exact hardware coverage. In any updater UI, distinguish preparation, loader success, application response, calibration and treatment. Preserve the [GUI cautions](custom-firmware.md) and [recovery limits](verification.md#backup-and-recovery).

## 5. Firmware understanding

- [x] **Establish a [machine-readable symbol catalogue](../model/symbols/README.md).** Use the documented evidence and confidence fields when extending it. Preserve unknowns.
- [x] **Protect hand annotations.** Require explicit scratch output for [regeneration](../model/tools/rebuild.py) and guard the annotated source against replacement.
- [ ] **Decode and map control flow.** Preserve raw words, byte addresses, instruction widths, typed operands, registers, flags, bank selection, indirect accesses and table data. Model both skip paths, including two-word instructions, calls, interrupts and unresolved transfers. Require byte-identical stock and volume rebuilds.
- [ ] **Pilot a read-only AST.** Follow the [firmware proposal](roadmap.md#readable-firmware-proposal). Link pseudocode to contributing bytes. Compare all 256 inputs for each volume helper including memory writes and register effects, then all 65,536 spoken numbers. Check [playback attenuation](../model/volume.md#selection-and-playback) in the correct direction (0 Loud, 1 Medium, 3 Soft, 14 Silent). Keep assembly authoritative.
- [ ] **Explore a static firmware viewer.** Generate searchable stock and patched views with assembly, pseudocode, bytes, callers, branches, reads, writes, tests and confidence. Trace every known use of playback gain as the first demonstration. Extend to speech, buttons, charging, startup, calibration, diagnostics and storage. Test offline without a helmet before proposing Pages publication.
- [ ] **Research higher-level edits.** Only after the read-only pilot, evaluate a restricted source language against instruction execution. Check branch destinations, table pointers, timing, scratch memory and calling conventions. Require explicit handling of unknown regions. Keep this experiment offline.

## Offline checks

Run the relevant tests from the repository root with normal Python and Node 24. The desktop smoke test needs Tk and Matplotlib. The [firmware workflow](../.github/workflows/firmware.yml) also exercises the assembler, C models and comparison build.

```text
python -B tools/check_doc_links.py
python -B -m model.tools.symbols stats
python -B -m unittest discover -s tests -p "test_*.py"
python -B tests/desktop_smoke.py
node tests/test_lh40_usb.js
node --test tests/web-history/*.test.mjs
```

With gpasm available, run `python3 -B -m model.tools.symbols check` to reproduce the machine-readable index from both builds. The firmware workflow supplies a newly built HEX for the negative verifier test. Without it, the test uses a local structural fixture. Neither case opens a serial port.
