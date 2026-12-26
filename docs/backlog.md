# Development backlog

Start with [current status](status.md) and the [offline checks](verification.md#start-offline). These are proposed tasks unless a linked issue or PR records a decision. Section numbers group related work. The [roadmap](roadmap.md) explains dependencies.

Reproduce the issue on your target revision. Keep GitHub tasks in the linked issue or PR. For repository-only work, move resolved findings to [review findings](roadmap.md#review-findings) or the relevant subsystem guide. Leave outstanding checks here. Update [status](status.md) when the verification or release boundary changes.

## 1. Reliability first

- [ ] **Other verifiers.** Audit remaining entry points for assertions that can disappear under `-O`, `-OO` and `PYTHONOPTIMIZE=1`. Require explicit failures on invalid fixtures with and without optimization.
- [ ] **Recognize reused port names.** Show descriptions and expected FTDI identifiers in the [desktop picker](../tools/lh40_desktop.py) where available. Simulate a different device reusing COM7 and two identical bridges. Require the owner to confirm ambiguous choices. Keep manual entry, revision checks and separate clock confirmation.

## 2. Archive integrity and charts

- [ ] **Clock parsing.** Replay a [bridge](../tools/lh40_usb.js) clock response with tabs and extra spaces through [Python](../tools/lh40_history.py). Require the same offset as the normal display. If comparison fails, preserve valid treatment imports with a visible warning. Keep clock writes and readbacks strict.
- [ ] **Archive freshness.** Show clock offset, last USB import, last export and Drive connection where known. Distinguish unknown information from zero and a requested download from a verified backup.
- [ ] **Restore and repair.** Preview counts and conflicts before adding an earlier backup. Test restoring 1–50 into 51–100 while preserving live counter-reset protection. Lock the PNG during import, detect the stale chart and rebuild it from the CSV without USB. [Desktop guide](laptop-history.md)
- [ ] **Shared fixtures.** Round-trip synthetic six-column CSVs through desktop, web and Drive. Compare every field for overlap, disjoint ranges, gaps, counter resets, conflicting measurements and clock changes. Store a user-chosen helmet label separately. Keep raw captures, credentials and owner timestamps local.
- [ ] **Explain the graphs.** Label each panel’s date or treatment range and flag missing rows. Show likely charge intervals with start and end numbers, voltages, treatment counts, possible top-ups and reasons for exclusion. Verify against the [existing battery rules](history-web.md#read-the-charts), including gaps, partial charges and the latest 50 of 121 records.
- [ ] **Explore additional views.** Consider a calendar heatmap, rolling 7/30/90-day counts, typical gaps between treatments, weekday patterns, optional owner-defined goals and temperature/current trends. Test empty and partial months, future dates, keyboard inspection and narrow layouts. Preserve local use and the existing point inspector.

## 3. Drive testing and recovery

[Issue #6](https://github.com/qayshp/theradome-hug-research/issues/6) owns the prototype scope. [Draft PR #8](https://github.com/qayshp/theradome-hug-research/pull/8) owns the implementation and current test record. Keep it in draft pending the [MacBook round trip](https://github.com/qayshp/theradome-hug-research/blob/ed0ff9d/docs/history-web.md#check-a-real-sync-before-merging). The following are proposed follow-ups from the review.

- [ ] **Resolve conflicts.** Show both conflicting records and allow export before an explicit decision. Persist the decision so interrupted sync, repeated sync and a third clean browser all converge. Retain both originals for recovery.
- [ ] **Separate accounts and helmets.** Confirm the archive before the first upload and on account changes. Test two helmets with disjoint numbers, denial, expiry and reconnect. Keep Google optional, narrow access to `drive.appdata`, and keep tokens in memory.
- [ ] **Plan broader use.** Separate testing and production Google projects, evaluate an isolated hostname and test CSV migration across origins and projects. Check consent, privacy and domain requirements before rollout. Measure requests and latency over hundreds of batches before choosing caching or compaction. [Drive review](roadmap.md)

## 4. CI, distribution and owner guidance

- [ ] **Automate coverage.** Add the [two-tab backup test](history-web.md#two-tab-backup-check) to [web CI](../.github/workflows/history-web.yml). On the Drive branch, check two-profile sync and a fresh export on return. Verify linked source lines still contain the expected addresses. Separate packaged startup, simulated USB, vendor bridge and physical test results.
- [ ] **Release the bundle preparer.** Test extracted x64 and ARM64 executables with fingerprinted vendor HUG and a verified release HEX. Reopen the JAR, compare its firmware byte for byte and verify all other members. Gate permanent ZIPs and checksums on these tests. Keep HUG separate. Suggested tag series `lh40-update-tools-v*`. [Update Tools CI](../.github/workflows/update-tools.yml)
- [ ] **Record release provenance.** Retain `lh40-history-v*` and `lh40-volume-v*` releases. For firmware, include source commit, stock and output hashes, hook and row counts, comparison baseline, offline results and exact hardware coverage. In any updater UI, distinguish preparation, loader success, application response, calibration and treatment. Preserve the [GUI cautions](custom-firmware.md) and [recovery limits](verification.md#backup-and-recovery).

## 5. Firmware understanding

Build on the [machine-readable symbol catalogue](../model/symbols/README.md) and its evidence fields. Keep unknowns explicit. Preserve the [scratch output requirement](../model/tools/rebuild.py) for regenerating assembly.

- [ ] **Decode and map control flow.** Preserve raw words, byte addresses, instruction widths, typed operands, registers, flags, bank selection, indirect accesses and table data. Model both skip paths, including two-word instructions, calls, interrupts and unresolved transfers. Require byte-identical stock and volume rebuilds.
- [ ] **Pilot a read-only AST.** Follow the [firmware proposal](roadmap.md#readable-firmware-proposal). Link pseudocode to contributing bytes. Compare all 256 inputs for each volume helper including memory writes and register effects, then all 65,536 spoken numbers. Check [playback attenuation](../model/volume.md#selection-and-playback) in the correct direction (0 Loud, 1 Medium, 3 Soft, 14 Silent). Keep assembly authoritative.
- [ ] **Explore a static firmware viewer.** Generate searchable stock and patched views with assembly, pseudocode, bytes, callers, branches, reads, writes, tests and confidence. Trace every known use of playback gain as the first demonstration. Extend to speech, buttons, charging, startup, calibration, diagnostics and storage. Test offline without a helmet before proposing Pages publication.
- [ ] **Research higher-level edits.** Only after the read-only pilot, evaluate a restricted source language against instruction execution. Check branch destinations, table pointers, timing, scratch memory and calling conventions. Require explicit handling of unknown regions. Keep this experiment offline.

## Offline checks

Use the [verification matrix](verification.md#start-offline) for prerequisites, commands and the distinction between synthetic and live tests. For firmware research, start with `python -B -m model.tools.symbols find 0x74EC` and compare both source locations before implementing the decoder.
