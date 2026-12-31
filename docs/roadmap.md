# Project roadmap

Use [status](status.md) to check which changes have shipped. The [backlog](backlog.md) holds the acceptance tests. These are suggested next steps within each area, without a committed release order.

| Area | Next step | Dependency or limit |
|---|---|---|
| History | [Make chart repair possible from the CSV alone](backlog.md#2-archive-integrity-and-charts). | Can proceed offline. Preserve live counter checks and separate clock confirmation. |
| Distribution | [Test extracted packages](backlog.md#4-ci-distribution-and-owner-guidance) and verify the new owner instructions against them. | Desktop releases, Update Tools artifacts and Pages publish separately. |
| Google Drive | [Test two profiles and a real MacBook sync](backlog.md#3-drive-testing-and-recovery) before deciding whether to merge #8. | Needs the test account owner. Keep local import independent of Google. |
| Firmware | Use the [existing catalogue](../model/symbols/README.md) for a [read-only decoder pilot](#pilot-and-acceptance-criteria). | Prove each view against the bytes and simulations before considering editable pseudocode. |

## Design decisions

- **One repository, separate builds.** History, Update Tools and firmware share the USB evidence, HUG provenance, setup instructions and fixtures. Keeping them together permits a single reviewed change across those boundaries. Separate [workflows](../.github/workflows) allow a chart change or Windows packaging fix to travel independently of a firmware release. Keep HUG a separate vendor download.
- **Offline use first.** History works without modifying the helmet. Desktop retains raw replies and can set the clock explicitly. Browser imports and charts need no backend. The [six-column CSV](history-web.md#import-an-existing-treatment-csv) preserves the helmet’s local timestamps. Use the treatment counter for order even if the clock moves. A counter alone cannot identify a helmet. A future archive label should remain separate from the portable rows.
- **Verified images.** Keep the archived application as the byte reference, the editable stock reconstruction separate from the overlay and the published release digest separate from any new experiment. [Release, application and bootloader identities](status.md#evidence-by-component) answer different questions. A valid HEX layout cannot establish release identity.
- **Firmware understanding.** The evidence-backed symbol catalogue is in main. Further decoding, a viewer and compiling higher-level edits are proposals. Keep the existing assembly build authoritative while validating any new representation.

## Review findings

The December 12 review compared [main at 63d0a24](https://github.com/qayshp/theradome-hug-research/tree/63d0a24) and [the Drive prototype at d0da2e2](https://github.com/qayshp/theradome-hug-research/tree/d0da2e2). These findings used synthetic records or disposable files. The second column tracks subsequent source changes. See [status](status.md) for build availability.

| Original observation | Resolution or remaining risk |
|---|---|
| Optimized Python accepted a changed byte outside the permitted volume hooks. | [4147cba](https://github.com/qayshp/theradome-hug-research/commit/4147cba) now rejects optimized execution and protects the annotated assembly. [Regression tests](../tests/test_firmware_guards.py) exercise both. |
| The [old picker](https://github.com/qayshp/theradome-hug-research/blob/fd4591d/tools/lh40_desktop.py#L198-L206) substituted COM1 for a missing COM7. The [bridge](../tools/lh40_usb.js#L75-L95) can send a wake request before identification. | The [desktop window](../tools/lh40_desktop.py) now requires a choice on first use and clears missing ports on refresh. A different device can still reuse a port name. |
| Editing [preparer paths](https://github.com/qayshp/theradome-hug-research/blob/fd4591d/tools/hug_update_desktop.py#L59-L115) left an earlier success visible. | The [preparer](../tools/hug_update_desktop.py) clears results on edit and distinguishes the tested HEX from custom inputs. The [GUI completion and recovery paths](board-test-recovery.md#what-stock-hug-does) need independent evidence. |
| [Web export](https://github.com/qayshp/theradome-hug-research/blob/fd4591d/web/history/app.js#L144) in a second tab omitted row 121 until reload. | Exports read IndexedDB again even if tab notifications fail. [Two-tab regression test](history-web.md#two-tab-backup-check) |
| The [desktop window](https://github.com/qayshp/theradome-hug-research/blob/fd4591d/tools/lh40_desktop.py#L350-L373) called a repeat import of 4–53 current while 1–3 were missing. | Both History interfaces now show missing ranges independently of the last import. [Desktop tests](../tests/desktop_smoke.py) |
| The bridge accepted tabs that [Python at 7cdafce](https://github.com/qayshp/theradome-hug-research/blob/7cdafce/tools/lh40_history.py#L173-L178) rejected before archiving. A clock timeout could also prevent log collection. | The [bridge](../tools/lh40_usb.js) now requests the log first. Both parsers accept tabs and spaces. The app warns on an unavailable comparison and keeps valid imports. Explicit sync still requires verified readbacks. [Regression checks](laptop-history.md#verification) |
| Restoring 1–50 into 51–100 tripped desktop reset protection. [Web CSV restore](../web/history/archive.js#L77-L104) permits it. A locked PNG can leave the CSV ahead of the chart given the [save order](../tools/lh40_history.py#L67-L86). | Separate restore from live counter checks. Treat CSV as durable history and charts as derived views. |

For the underlying archive searches, see [successful and unsuccessful sources](discovery.md) and [search reproducibility](research-evidence.md#repeating-the-archive-search). Multiple version strings pointed to identical firmware bytes. A label or an absent search hit is insufficient evidence for a newer LH40-specific image.

## Drive prototype and unresolved choices

[Draft PR #8](https://github.com/qayshp/theradome-hug-research/pull/8) uses Google Drive’s [private application data folder](https://developers.google.com/workspace/drive/api/guides/appdata) with `drive.appdata`. It stores batches of six-column CSV rows. There is no Google Docs or Sheets integration. The published archive at the reviewed main commit works locally. The draft loads sign-in separately and starts syncing when the user grants access. [Authorization](https://github.com/qayshp/theradome-hug-research/blob/d0da2e2/web/history/drive-page.js#L110-L141) · [Batch reconciliation](https://github.com/qayshp/theradome-hug-research/blob/d0da2e2/web/history/drive-sync.js#L88-L138)

Append-only batches let two browsers contribute without replacing each other's uploads. [Concurrent conflicts](https://github.com/qayshp/theradome-hug-research/blob/d0da2e2/tests/web-history/drive-sync.test.mjs#L100-L112) preserve both originals. With two contradictory batches, retries failed in an existing and an empty profile. An interrupted upload with matching records is a different case. Retrying can reconcile those. The [Drive backlog](backlog.md#3-drive-testing-and-recovery) proposes explicit recovery and account confirmation.

The public client ID identifies the application. Access still requires an approved origin and account consent. Keep access tokens in the page session and plan for [expiry and reconnect](https://developers.google.com/identity/oauth2/web/guides/use-token-model). Production project, hostname and migration remain open. Follow [Google’s project separation guidance](https://developers.google.com/identity/protocols/oauth2/policies). A dedicated hostname could isolate the archive from unrelated Pages sites sharing the [same origin](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy). Export before migrating and measure request growth before adding a batch cache.


## Readable firmware proposal

The [annotated stock assembly](../model/rebuild.asm) already rebuilds **all 50,816 application bytes**. It represents 19,367 instructions and preserves 1,384 literal words. Those words can contain data, padding or unresolved code. Of 1,833 labels, 1,826 still use generated address names. The [address index](../model/firmware-index.md) and [behavior models](../model/voice.c) supply evidence for names. The HUG image excludes the bootloader and device EEPROM. The assembler profile alone does not identify the chip.

**Proposed first deliverable.** A reader selects a routine and sees a description, callers, outgoing branches, register effects, annotated assembly, original bytes and a link to its tests. Provide stock and patched views. Keep the stock assembly and [volume overlay](../model/volume-settings.asm) as build inputs while proving each generated view.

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

These results describe the December 12 baseline. See [usability checks](status.md#offline-checks-on-december-25) and [the deployed and packaged builds](status.md#handoff-checks-on-december-29) for later evidence.

| Area | Verified in this review | Remaining boundary |
|---|---|---|
| Firmware | Stock rebuild matched every populated byte. Rebuilt volume HEX matched the public v1.0.0 file and checksum. 9,984 cases passed with the `a99c969` comparison, including 4,608 matches at modeled boundaries. State and number checks also passed. | On the reviewed commit, a negative fixture with one extra edit failed normally but reported 9,728 passes with `-O` and no comparison. [Regression checks](../tests/test_firmware_guards.py) now cover this case. No device was queried for this review. |
| HUG and update tools | Windows and Mac archives matched across 629 members. The source preparer embedded the downloaded release HEX byte for byte in a temporary JAR. | No GUI programming, hardware readback or recovery test. |
| Desktop | 16 Python tests, 13 simulated USB sessions and the desktop window smoke test passed. | Physical test history is recorded [separately](laptop-history.md). |
| History Web | 28 tests passed on main. A clean Chrome profile on the published site rendered 121 synthetic treatments at 1,280 and 375 pixels wide. Selecting the latest 50 began at 72. Import and chart interaction generated no requests in this run. | Single-tab chart checks missed the backup problem described above. |
| Drive prototype | 46 tests passed on the draft, including the shared web cases. Separate Edge and Chrome profiles merged three synthetic records with simulated Google endpoints, then repeated the sync without duplicates. | Live MacBook consent and Drive reconciliation remain unverified. |
