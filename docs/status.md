# Project status and continuation

**Checkpoint reviewed 2026-12-13.** This page describes the evidence available at the revisions below. Start with [contributor guidance](../AGENTS.md) and use the [offline checks](verification.md#start-offline) for your task. See the [owner guide](../README.md) for downloads.

## Establish your baseline

Run from the repository root. The first three commands work offline. The fourth reads the remote branch tips without modifying your checkout.

```sh
git status --short --branch
git log -1 --format="%h %cs %s"
git branch -avv
git ls-remote --heads origin main docs/project-review history-web/google-drive-sync
```

Compare the result with the [PR list](https://github.com/qayshp/theradome-hug-research/pulls), [issues](https://github.com/qayshp/theradome-hug-research/issues), [Actions runs](https://github.com/qayshp/theradome-hug-research/actions) and [release tags](https://github.com/qayshp/theradome-hug-research/releases). A local `main` can lag. If a PR merged, use its merge result and current main. In a ZIP, record the source URL and revision, or mark the revision unknown. If offline, state which remote facts remain unchecked.

| Starting point at review | What it contains |
|---|---|
| [main at 63d0a24](https://github.com/qayshp/theradome-hug-research/tree/63d0a24) | Owner tools, firmware and local History Web with charts. The [December 1 Pages run](https://github.com/qayshp/theradome-hug-research/actions/runs/46754119431) published this revision. [Chart issue #7](https://github.com/qayshp/theradome-hug-research/issues/7) is closed. |
| [PR #9](https://github.com/qayshp/theradome-hug-research/pull/9) · `docs/project-review` | Open at `d9c64bb`. Start here for the [symbol catalogue](../model/symbols/README.md), verifier protections and review. [December 12 CI](https://github.com/qayshp/theradome-hug-research/actions/runs/49035255714) passed. These continuation notes build on that checkpoint. |
| [Draft PR #8](https://github.com/qayshp/theradome-hug-research/pull/8) · `history-web/google-drive-sync` | Separate from #9. At `ed0ff9d`, [December 12 web CI](https://github.com/qayshp/theradome-hug-research/actions/runs/49033262635) passed without deploying. [Issue #6](https://github.com/qayshp/theradome-hug-research/issues/6) tracks opt-in sync. The [real MacBook test](https://github.com/qayshp/theradome-hug-research/blob/ed0ff9d/docs/history-web.md#check-a-real-sync-before-merging) remains a merge prerequisite. |

At review, these two PRs were the only remote branches with commits outside main. Other historical branch names can be misleading. Check ancestry and file contents before reusing work. Review both guides if combining #8 and #9, as both change the README and History Web documentation.

## Evidence by component

Release dates below are UTC. Hardware dates follow the original logs. Recheck the linked runs whenever code, packaging or hardware changes.

**Desktop History.** The [November 28 Windows ARM64 session](laptop-history.md#live-windows-app-tests), recorded in [4950d79](https://github.com/qayshp/theradome-hug-research/commit/4950d79), exercised the source app, chart opening and explicit clock sync with two advancing readbacks. Packaging later changed HUG discovery and process handling in [ba5007d](https://github.com/qayshp/theradome-hug-research/commit/ba5007d). The [November 28 Windows release](https://github.com/qayshp/theradome-hug-research/releases/tag/lh40-history-v1.0.0) tags `bd68bb8`. Its [x64 and ARM64 checks](https://github.com/qayshp/theradome-hug-research/actions/runs/46129074835) used simulations and packaged self-tests. The desktop Python and USB sources match #9. The Windows shortcut inspected on December 13 still launched the source app. The portable ZIP has no separate recorded hardware run. Linux ARM64 has simulated serial evidence. Physical macOS and Linux imports remain open.

**Web.** CSV import, local storage, chart rendering and browser protocol simulation have [test evidence](history-web.md#verification). The [review](roadmap.md#review-evidence) exercised the published charts with synthetic data. Browser-to-helmet USB remains unconfirmed. The preview adds a separate Drive API page with immediate two-way sync after authorization. Two browser profiles converged against simulated endpoints. Google consent and remote persistence remain unverified. Conflicting remote batches can block retries even on a fresh browser.

**Firmware.** The [November 27 transfer](volume-settings.md#live-count-readout-update) of `cbb99db` superseded `50b1474` on the one tested EVO LH40. The loader acknowledged 797 rows. Calibration completed and the owner reported a quiet plugged-in count and one full treatment. The [November 28 volume release](https://github.com/qayshp/theradome-hug-research/releases/tag/lh40-volume-v1.0.0) tags `c52c15d`. Its [build](https://github.com/qayshp/theradome-hug-research/actions/runs/46120466532) and the #9 rebuild match the [tested HEX digest](volume-settings.md#button-requested-count-follow-up). The source changed annotations and verification without changing the image. Revision 126.6 is shared. There is no device flash readback to establish the installed bytes today. Targeted restart retention, individual alerts, other models, interrupted recovery and calibration accuracy remain unverified.

**Update Tools.** The [November 30 manual vendor check](https://github.com/qayshp/theradome-hug-research/actions/runs/46504931378) at `44753b5` exercised the source preparer. The [December 1 Windows builds](https://github.com/qayshp/theradome-hug-research/actions/runs/46736752749) at `7527542` used [synthetic packaged checks](../packaging/update-tools/launch.py). ZIPs are temporary Actions artifacts. There is no permanent preparer release. The physical transfers used HUG’s programming worker. The prepared-JAR GUI and its completion action are [static analysis](board-test-recovery.md#what-stock-hug-does), with no verified physical end-to-end run.

## Offline baseline rechecked December 13

With source at `d9c64bb` and the documentation edits, Windows ARM64 with Python 3.12.10 and Node 24.18.0 passed 25 Python tests, the simulated desktop window test, 13 simulated USB sessions and 28 web tests. The ten files served by Pages matched the local site. The [package verifier](../tools/verify_packages.py) matched the saved vendor distributions and all 629 JAR members. No vendor software was launched.

A clean Linux clone under WSL with Python 3.12.3 and gpasm 1.4.0 reproduced 50,816 stock bytes and the [2,067-record catalogue](../model/symbols/README.md). The [full comparison](volume-settings.md#reproduce-the-direct-comparison) passed 9,984 cases, including 4,608 baseline matches. The state checks and all 65,536 spoken-number inputs passed. The C comparisons and Windows packaging evidence come from the linked CI runs. On `ed0ff9d`, 46 web tests and the two-profile simulation passed using Edge and Chrome. This review did not use a helmet or a live Google account.

An independent reader used this checkout to reproduce the missing-port fallback with mocked inputs and run the offline History and firmware checks. A separate [two-tab test](history-web.md#two-tab-backup-check) exported one synthetic row before reload and both rows after reload. The updated [binary extraction](firmware.md#inspecting-and-reproducing-the-files) and [disassembly](../model/rebuild.md#provenance-and-regeneration) commands ran in fresh scratch directories. The binary matched byte for byte.

## Choose one next task

The [backlog](backlog.md) records the proposed work and acceptance tests. The outstanding desktop port-selection, preparer result and stale-tab export bugs have [reproductions](roadmap.md#review-findings). All three can be addressed offline. For research, compare the two records at `0x74EC` before attempting the [proposed decoder and AST](roadmap.md#readable-firmware-proposal). A symbol index alone cannot establish control flow or hardware identity.

## Publication boundaries

[History Web](../.github/workflows/history-web.yml) publishes on matching pushes to main and manual dispatch on main. [Firmware](../.github/workflows/firmware.yml) can prepare a release draft on a matching volume tag. The [desktop](../.github/workflows/desktop-windows.yml) and [preparer](../.github/workflows/update-tools.yml) jobs have separate path filters. A green documentation PR may skip both package builds. Use local tests for review. Coordinate releases, Pages changes, physical checks and live OAuth with the appropriate owner before acting.
