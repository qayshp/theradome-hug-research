# Project status and continuation

**Desktop History updated [December 31, 2026](#clock-import-checks-on-december-31).** Full review December 29 against [upstream main at a22f13e](https://github.com/qayshp/theradome-hug-research/commit/a22f13e). [Owner downloads](../README.md) · [Contributor guidance](../AGENTS.md) · [Offline checks](verification.md#start-offline) · [Experiments](experiments.md) · [Roadmap](roadmap.md)

| Component | Available to owners | December 26 UTC builds after [PR #10](https://github.com/qayshp/theradome-hug-research/pull/10) |
|---|---|---|
| Desktop History | [Windows v1.0.0](https://github.com/qayshp/theradome-hug-research/releases/tag/lh40-history-v1.0.0) can substitute an unrelated port. Verify the selection every time. | [Temporary Windows ZIPs](https://github.com/qayshp/theradome-hug-research/actions/runs/51910458738) include the explicit port choice and gap display from `8079743`. [Guide](laptop-history.md#use-the-desktop-app) |
| History Web | [Live on Pages](https://qayshp.github.io/theradome-hug-research/). Local browser storage, no Drive. | [Deployed build](https://github.com/qayshp/theradome-hug-research/actions/runs/51910458801) includes fresh exports, tab refresh and estimate explanations from `ce56e14`. [Two-tab check](history-web.md#two-tab-backup-check) |
| Update Tools | Temporary artifacts only. Earlier builds can show obsolete results after edits. | [Windows ZIPs](https://github.com/qayshp/theradome-hug-research/actions/runs/51910458775) include result clearing and tested HEX identification from `a900bbf`. [Preparer guide](custom-firmware.md#portable-windows-preparer) |
| Firmware | [Volume v1.0.0](https://github.com/qayshp/theradome-hug-research/releases/tag/lh40-volume-v1.0.0) was exercised on one unit. | [Firmware checks](https://github.com/qayshp/theradome-hug-research/actions/runs/51910458844) passed. The History changes did not change the volume image. |

## Establish your baseline

Run from the repository root. The first three commands work offline. The fourth reads the remote branch tips without modifying your checkout.

```sh
git status --short --branch
git log -1 --format="%h %cs %s"
git branch -avv
git ls-remote --heads origin main history-web/google-drive-sync
```

Compare the result with the [PR list](https://github.com/qayshp/theradome-hug-research/pulls), [issues](https://github.com/qayshp/theradome-hug-research/issues), [Actions runs](https://github.com/qayshp/theradome-hug-research/actions) and [release tags](https://github.com/qayshp/theradome-hug-research/releases). A local `main` can lag. If a PR merged, use its merge result and current main. In a ZIP, record the source URL and revision, or mark the revision unknown. If offline, state which remote facts remain unchecked.

Start from current **main**. The [December 13 firmware checks](https://github.com/qayshp/theradome-hug-research/actions/runs/49091597473) passed after [PR #9](https://github.com/qayshp/theradome-hug-research/pull/9) merged the catalogue and verifier changes. [Chart issue #7](https://github.com/qayshp/theradome-hug-research/issues/7) is closed.

**Drive only** stays on `history-web/google-drive-sync` at `ed0ff9d`. [Draft PR #8](https://github.com/qayshp/theradome-hug-research/pull/8) and [issue #6](https://github.com/qayshp/theradome-hug-research/issues/6) track it. [Web CI](https://github.com/qayshp/theradome-hug-research/actions/runs/49033262635) passed without deploying. Both branches changed `web/history/app.js`, `web/history/index.html`, `README.md` and `docs/history-web.md`. Reconcile the privacy text and check that returning from Drive refreshes the table, charts and export. The [real MacBook test](https://github.com/qayshp/theradome-hug-research/blob/ed0ff9d/docs/history-web.md#check-a-real-sync-before-merging) remains a merge prerequisite.

## Evidence by component

Release dates below are UTC. Hardware dates follow the original logs. Recheck the linked runs whenever code, packaging or hardware changes.

**Desktop History.** The [November 28 Windows ARM64 session](laptop-history.md#live-windows-app-tests), recorded in [4950d79](https://github.com/qayshp/theradome-hug-research/commit/4950d79), exercised the source app, chart opening and explicit clock sync with two advancing readbacks. Packaging later changed HUG discovery and process handling in [ba5007d](https://github.com/qayshp/theradome-hug-research/commit/ba5007d). The November 28 Windows release tags `bd68bb8`. Its [x64 and ARM64 checks](https://github.com/qayshp/theradome-hug-research/actions/runs/46129074835) used simulations and packaged self-tests. The Windows shortcut inspected on December 13 still launched the source app. The portable ZIP has no separate recorded hardware run. Linux ARM64 has simulated serial evidence. Physical macOS and Linux imports remain open.

**Web.** CSV import, local storage, chart rendering and browser protocol simulation have [test evidence](history-web.md#verification). The [review](roadmap.md#review-evidence) exercised the published charts with synthetic data. Browser-to-helmet USB remains unconfirmed. The preview adds a separate Drive API page with immediate two-way sync after authorization. Two browser profiles converged against simulated endpoints. Google consent and remote persistence remain unverified. Conflicting remote batches can block retries even on a fresh browser.

**Firmware.** The [November 27 transfer](volume-settings.md#live-count-readout-update) of `cbb99db` superseded `50b1474` on the one tested EVO LH40. The loader acknowledged 797 rows. Calibration completed and the owner reported a quiet plugged-in count and one full treatment. The [November 28 volume release](https://github.com/qayshp/theradome-hug-research/releases/tag/lh40-volume-v1.0.0) tags `c52c15d`. Its [build](https://github.com/qayshp/theradome-hug-research/actions/runs/46120466532) and the #9 rebuild match the [tested HEX digest](volume-settings.md#button-requested-count-follow-up). The source changed annotations and verification without changing the image. Revision 126.6 is shared. There is no device flash readback to establish the installed bytes today. Targeted restart retention, individual alerts, other models, interrupted recovery and calibration accuracy remain unverified.

**Update Tools.** The [November 30 manual vendor check](https://github.com/qayshp/theradome-hug-research/actions/runs/46504931378) at `44753b5` exercised the source preparer. The [December 1 Windows builds](https://github.com/qayshp/theradome-hug-research/actions/runs/46736752749) at `7527542` used [synthetic packaged checks](../packaging/update-tools/launch.py). ZIPs are temporary Actions artifacts. There is no permanent preparer release. The physical transfers used HUG’s programming worker. The prepared-JAR GUI and its completion action are [static analysis](board-test-recovery.md#what-stock-hug-does), with no verified physical end-to-end run.

## Clock import checks on December 31

Desktop History now saves the treatment log before the optional clock read. The [owner guide](laptop-history.md#use-the-desktop-app) explains the warning and the separate sync action. Windows v1.0.0 and the December 26 ZIPs predate this fix. Check the revision and results of the [Windows builds](https://github.com/qayshp/theradome-hug-research/actions/workflows/desktop-windows.yml) before choosing an artifact.

On Windows ARM64 with the fix applied to `7cdafce`, the [offline checks](laptop-history.md#verification) passed 30 Python tests across the repository, four desktop tests and 30 simulated USB sessions under both Node and HUG’s Java 8 Nashorn. The source launcher self-test passed. The changed command order has no physical helmet test yet.

The reviewed laptop’s Start menu shortcut was changed after the handoff to launch the main source checkout. At `7cdafce` it reopened the existing archive and chart selection with unchanged file checksums. Reopen the app after updating that checkout.

## Handoff checks on December 29

All four linked runs passed at `a22f13e`. The ten live Pages files matched the workflow allowlist byte for byte against that revision. After deployment, an Edge test with synthetic records in two tabs exported all 121 rows and rendered charts. The x64 and ARM64 ZIPs for both Windows tools passed checksum, ZIP integrity and executable architecture checks. Those checks did not exercise the downloads with a helmet. CI artifacts can expire.

At the time of the review, the laptop shortcut opened the older Python source app at `ed0ff9d`, which lacked the port choice fix. To verify an installation, check the shortcut target and arguments locally and run `git rev-parse HEAD` in the source folder. For portable downloads compare the original ZIP with the checksum from its own run. The installed version on other computers is unknown. No named LH40 or Theradome scheduled task was found on that laptop.

The [experiment audit](experiments.md) used that upstream baseline plus the handoff changes. Windows ARM64 with Python 3.12.10 and Node 24.18.0 passed 28 Python tests including two recount tests, 13 simulated serial sessions and 28 main web tests. The archive recount reproduced the [saved totals](research-evidence.md#repeating-the-archive-search). The assembler was unavailable on native Windows. Linux under WSL with gpasm 1.4.0 verified all 2,067 catalogue records, the state checks and 65,536 spoken values. No new live account, hardware, installer or deployment test was performed.

A fresh reader independently reproduced the clock parser mismatch with synthetic replies. The bridge accepted both whitespace variants. Python reached the archive update with ordinary spacing but raised `ArchiveError` before that update with tabs and extra spaces. See the [subsequent fix](#clock-import-checks-on-december-31).

## Offline checks on December 25

Windows ARM64, Python 3.12.10 and Node 24.18.0, through `ce56e14`. The [verification commands](verification.md#start-offline) passed 26 Python tests, three desktop window tests, both Python launcher self-tests, 13 simulated serial sessions and 28 web tests. The preparer reference matched the published v1.0.0 checksum. A synthetic Edge test reproduced a 120-row export after treatment 121 was saved on the old build. Edge and Chrome then exported all 121 rows on the revised code, included an unannounced write and refused to export stale data on a simulated read failure.

This pass used synthetic inputs. No new Windows ZIP, vendor GUI run, hardware session, account test or deployment was performed.

## Offline baseline rechecked December 13

With source at `d9c64bb` and the documentation edits, Windows ARM64 with Python 3.12.10 and Node 24.18.0 passed 25 Python tests, the simulated desktop window test, 13 simulated USB sessions and 28 web tests. The ten files served by Pages matched the local site. The [package verifier](../tools/verify_packages.py) matched the saved vendor distributions and all 629 JAR members. No vendor software was launched.

A clean Linux clone under WSL with Python 3.12.3 and gpasm 1.4.0 reproduced 50,816 stock bytes and the [2,067-record catalogue](../model/symbols/README.md). The [full comparison](volume-settings.md#reproduce-the-direct-comparison) passed 9,984 cases, including 4,608 baseline matches. The state checks and all 65,536 spoken-number inputs passed. The C comparisons and Windows packaging evidence come from the linked CI runs. On `ed0ff9d`, 46 web tests and the two-profile simulation passed using Edge and Chrome. This review did not use a helmet or a live Google account.

An independent reader used this checkout to reproduce the missing-port fallback with mocked inputs and run the offline History and firmware checks. A separate [two-tab test](history-web.md#two-tab-backup-check) exported one synthetic row before reload and both rows after reload. The updated [binary extraction](firmware.md#inspecting-and-reproducing-the-files) and [disassembly](../model/rebuild.md#provenance-and-regeneration) commands ran in fresh scratch directories. The binary matched byte for byte.

## Choose one next task

For an offline fix, start with [rebuilding a stale chart from the CSV](backlog.md#2-archive-integrity-and-charts). For research, compare the two records at `0x74EC` before attempting the [proposed decoder and AST](roadmap.md#readable-firmware-proposal). For publication, check the workflows below and [distribution criteria](backlog.md#4-ci-distribution-and-owner-guidance).

## Publication boundaries

All four project workflows allow manual dispatch. None has a scheduled trigger. Check the current YAML and [run history](https://github.com/qayshp/theradome-hug-research/actions) before acting.

- [History Web](../.github/workflows/history-web.yml) tests matching PRs and pushes targeting main. Matching pushes and manual dispatches on main publish the allowlisted files to Pages. To recheck, compare each file served at the site root with its `web/history/` counterpart at the successful run SHA.
- [Desktop](../.github/workflows/desktop-windows.yml) and [preparer](../.github/workflows/update-tools.yml) builds use separate path filters for PRs and pushes targeting main. Only non-PR builds upload the Windows artifacts. The preparer’s real vendor integration check runs on manual dispatch.
- [Firmware](../.github/workflows/firmware.yml) checks PRs targeting main and main pushes, including docs. A push of a matching `lh40-volume-v*` tag can prepare a draft with verified assets. A build alone never updates a helmet.

Coordinate releases, Pages changes, physical checks and live OAuth with the appropriate owner before acting.
