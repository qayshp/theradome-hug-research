# Project review and roadmap

Use [status](status.md) for what shipped and [backlog](backlog.md) for tasks and acceptance tests. This page records decisions, alternatives and the evidence that motivated them. The review compared [main at 63d0a24](https://github.com/qayshp/theradome-hug-research/tree/63d0a24) and [the Drive prototype at d0da2e2](https://github.com/qayshp/theradome-hug-research/tree/d0da2e2) on 2026-12-12. Later changes are identified separately.

## Design decisions

- **One repository, separate builds.** History, Update Tools and firmware share the USB evidence, HUG provenance, setup instructions and fixtures. Keeping them together permits a single reviewed change across those boundaries. Separate [workflows](../.github/workflows) allow a chart change or Windows packaging fix to travel independently of a firmware release. Keep HUG a separate vendor download.
- **Offline use first.** History works without modifying the helmet. Desktop retains raw replies and can set the clock explicitly. Browser imports and charts need no backend. The [six-column CSV](history-web.md#import-an-existing-treatment-csv) preserves the helmet’s local timestamps. Use the treatment counter for order even if the clock moves. A counter alone cannot identify a helmet. A future archive label should remain separate from the portable rows.
- **Verified images.** Keep the archived application as the byte reference, the editable stock reconstruction separate from the overlay and the published release digest separate from any new experiment. [Release, application and bootloader identities](status.md#evidence-by-component) answer different questions. A valid HEX layout cannot establish release identity.
- **Firmware understanding.** The agreed first step is an evidence-backed [symbol catalogue](../model/symbols/README.md). Further decoding, a viewer and compiling higher-level edits are proposals. Keep the existing assembly build authoritative while validating any new representation.

## Review findings

The following findings explain the [reliability work](backlog.md#1-reliability-first). Tests used synthetic records or disposable files. Compare to current source before assuming an issue persists.

| Observed on the reviewed code | Consequence |
|---|---|
| Optimized Python accepted a changed byte outside the permitted volume hooks. | [4147cba](https://github.com/qayshp/theradome-hug-research/commit/4147cba) now rejects optimized execution and protects the annotated assembly. [Regression tests](../tests/test_firmware_guards.py) exercise both. |
| The [port picker](../tools/lh40_desktop.py#L198-L206) substituted COM1 for a missing COM7. The [bridge](../tools/lh40_usb.js#L75-L95) can send a wake request before identification. | The wrong device can receive a request even though a clock write has separate gates. |
| Editing [preparer paths](../tools/hug_update_desktop.py#L59-L115) left the previous success and digest visible. [Preparation](../tools/prepare_hug_update.py#L96-L104) accepts structurally valid custom inputs. | Owners must match the specific output and HEX digest. The [GUI completion and recovery paths](board-test-recovery.md#what-stock-hug-does) need independent evidence. |
| [Web export](../web/history/app.js#L144) in a second tab omitted row 121 until reload. | A cached view can produce an incomplete backup. |
| The [desktop window](../tools/lh40_desktop.py#L350-L373) reported a repeat import of 4–53 as current while [archive logic](../tools/lh40_archive.py#L141-L160) detected 1–3 missing. The [bridge](../tools/lh40_usb.js#L55-L58) and [Python](../tools/lh40_history.py#L173-L178) also accepted different clock whitespace. | No new rows does not establish completeness. A valid capture can be stranded by clock parsing. |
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

| Area | Verified in this review | Remaining boundary |
|---|---|---|
| Firmware | Stock rebuild matched every populated byte. Rebuilt volume HEX matched the public v1.0.0 file and checksum. 9,984 cases passed with the `a99c969` comparison, including 4,608 matches at modeled boundaries. State and number checks also passed. | On the reviewed commit, a negative fixture with one extra edit failed normally but reported 9,728 passes with `-O` and no comparison. [Regression checks](../tests/test_firmware_guards.py) now cover this case. No device was queried for this review. |
| HUG and update tools | Windows and Mac archives matched across 629 members. The source preparer embedded the downloaded release HEX byte for byte in a temporary JAR. | No GUI programming, hardware readback or recovery test. |
| Desktop | 16 Python tests, 13 simulated USB sessions and the desktop window smoke test passed. | Physical test history is recorded [separately](laptop-history.md). |
| History Web | 28 tests passed on main. A clean Chrome profile on the published site rendered 121 synthetic treatments at 1,280 and 375 pixels wide. Selecting the latest 50 began at 72. Import and chart interaction generated no requests in this run. | The two-tab export issue above remains. |
| Drive prototype | 46 tests passed on the draft, including the shared web cases. Separate Edge and Chrome profiles merged three synthetic records with simulated Google endpoints, then repeated the sync without duplicates. | Live MacBook consent and Drive reconciliation remain unverified. |
