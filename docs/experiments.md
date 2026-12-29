# Experiment index

Start with [current status](status.md) for supported workflows. This index preserves the research paths and explains what remains outside the main working tree. Use a full clone for earlier commits. A source ZIP contains only one snapshot.

## Branch coverage

On December 29, 2026, upstream [main at a22f13e](https://github.com/qayshp/theradome-hug-research/tree/a22f13e) contained the history of both release tags and every inspected local and remote branch except **History Web with Google Drive**. Across 14 local branches, 11 advertised heads and 10 registered worktrees, only the Drive branch had unique commits. The separate reader-review clone was already an ancestor. No stash contained additional work.

To refresh, check `git remote` and compare `git ls-remote --heads --tags origin` with `git branch -avv` and `git show-ref --tags`. Fetch missing or changed heads into remote-tracking refs and check missing tags. Investigate any moved tags separately. Confirm `git rev-parse origin/main` matches the advertised tip. A local `main` may be ahead or behind. Repeat for additional remotes and clones. If offline, label the comparison local only.

```sh
git worktree list
git stash list
git branch -a --no-merged origin/main
git tag --no-merged origin/main
git log --oneline origin/main..origin/history-web/google-drive-sync
```

Inspect each worktree’s status separately and keep personal filenames out of public logs. For a remaining branch, compare the commits and changed paths on both sides before deciding what to integrate. Omit the last command if the prototype branch no longer exists.

### Resume the Drive prototype

[Draft PR #8](https://github.com/qayshp/theradome-hug-research/pull/8) adds optional sync (`0453633`), public client configuration (`d0da2e2`) and a test plan (`ed0ff9d`) from base `63d0a24`. Keep it isolated until the [merge checks](status.md#establish-your-baseline) are met. To review the pinned web code without changing branches, choose an unused output filename and run from the repository root.

```sh
git archive --format=zip --output=../drive-preview.zip ed0ff9d44e7bdb26076ef199c34f902ed42de792 web/history tests/web-history docs/history-web.md
```

Extract to a new directory. From that directory run `node --test tests/web-history/*.test.mjs` with Node 24. This snapshot passed 46 tests on December 29. The [browser simulation](verification.md#drive-branch-only) and the [real round trip](https://github.com/qayshp/theradome-hug-research/blob/ed0ff9d/docs/history-web.md#check-a-real-sync-before-merging) are separate. For previews serve only the reviewed static assets from a clean export. A development tree can contain untracked private files even if the Pages workflow excludes them.

## Saved volume builds

These seven distinct volume images were identified by SHA-256 during the December 29 review. Each link gives the full digest or source record. The two local copies labeled session and treatment prompts were byte-identical. Use the instructions **at the indicated revision** for historical builds. Only the final row corresponds to the public volume release.

| Experiment | Source and digest prefix | Evidence |
|---|---|---|
| Requested time only | [Preserved experiment](../model/experiments/requested-volume/README.md) · [43cc538c](research-evidence.md#distinguishing-the-two-builds) | Offline |
| Persistent setting and countdowns | [9945182 · 5ce52a11](research-evidence.md#distinguishing-the-two-builds) | First physical transfer |
| Ready prompt | [2736cd7 · 3c0a575a](https://github.com/qayshp/theradome-hug-research/blob/2736cd7/docs/volume-settings.md) | Offline |
| Routine treatment prompts | [35f7ac3 · 20acb2e1](volume-settings.md#results-for-the-installed-treatment-prompt-build) | Transferred |
| Warning and fault behavior, 798 rows | [a99c969 · aef971a1](volume-settings.md#results-for-the-offline-warning-and-fault-build) | Offline comparison baseline |
| Same behavior, 797 rows | [50b1474 · d0064635](volume-settings.md#797-row-volume-refactor) | Transferred |
| Plugged-in treatment count | [cbb99db · f8b3a0e4](volume-settings.md#button-requested-count-follow-up) | Transferred, owner reported a full cycle |

The [live record](volume-settings.md#live-count-readout-update) distinguishes transfer, restart, calibration and observed behavior. No flash readback confirmed the installed bytes. The [intermediate capacity trial](../model/volume.md#intermediate-capacity-trial) survives as a report only.

## Other work recovered or superseded

| Local material | Where to continue |
|---|---|
| Edited formatter and packed example | [Reproduce the one-byte change](custom-firmware.md#offline-formatter-example) from a patch against current annotations. The packed output matched the saved example on December 29 with gpasm 1.4.0. |
| Five archive search probes and their responses | [Search trail](discovery.md#the-search-trail) and [offline recount](research-evidence.md#recount-saved-batches-offline). The old scripts perform network requests on import. |
| Early disassembly, model copies and generators | [Reconstruction and discarded assumptions](../model/rebuild.md#earlier-disassembly-experiment). Prefer the checked-in generator with separate scratch output. Earlier assembly and voice-check snapshots are in [2b76fc5](https://github.com/qayshp/theradome-hug-research/tree/2b76fc5/model). |
| Eleven machine-specific scripts for history, diagnostics and transfer | Use [History](../tools/lh40_history.py), [simulated serial tests](../tests/test_lh40_usb.js), [transfer evidence](research-evidence.md#what-the-original-transfer-records-establish) and [post-update observations](board-test-recovery.md). The local runners depend on a particular setup and can affect hardware. The preparer builds a JAR only. |
| Raw captures, dated CSV, charts, vendor packages, generated HEX and old review bundles | Keep local. See [private inputs](verification.md#external-and-private-artifacts), [redacted measurements](treatment-analysis.md) and [package fingerprints](discovery.md). Request only the minimum authorized evidence needed. |

For a handoff, add a link to the maintained source or pinned revision, the smallest reproducible check, its result and any missing evidence. Keep experimental code out of deployed directories and preserve prior results at their original level of confidence.
