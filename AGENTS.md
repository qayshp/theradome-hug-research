# Contributing to LH40 tools and firmware research

These notes apply to developers and coding agents. All essential instructions are in the repository. No particular editor, agent, account or prior conversation is required for offline work.

## Start with one task

1. Read [current status](docs/status.md) and check your branch, revision and local changes. Confirm the relevant PR, issue or release still matches the checkpoint. Preserve other work.
2. Choose the relevant row in the [offline checks](docs/verification.md#start-offline) and run a baseline. Use the [backlog](docs/backlog.md) for acceptance criteria and the [roadmap](docs/roadmap.md) for rationale. Load only the subsystem notes you need.
3. Run the same checks after the change and inspect the diff. Use synthetic examples. State what you ran, what you only inspected and which results still need a device, maintainer or account owner.

## Keep the boundaries intact

- **History** works with existing firmware. Keep imports local and read-only on the helmet. Clock writes require a separate explicit action and advancing readbacks. Preserve the six CSV fields, helmet-local timestamps and conflict checks. Use one archive per helmet. Drive is opt-in and separate from ordinary import.
- **Update Tools** prepares a new local JAR from verified vendor inputs. Keep preparation separate from running HUG. The [Java listings](docs/java.md) are research evidence with editorial omissions. Preserve the redactions.
- **Firmware** starts with the archived application and a separate assembly overlay. Preserve [address spaces, evidence and image identity](model/symbols/README.md). Verify exact bytes, changed ranges and modeled behavior. Keep the bootloader, device EEPROM and audio storage outside claims about the HEX.
- **Physical operations** require an explicitly arranged device session. A diagnostic connection can change state. A self-test or calibration can activate lasers. Keep hardware off-head and away from eyes. Consult [recovery limits](docs/verification.md#backup-and-recovery) before contemplating any write. An offline pass grants no authority to flash, sync a clock or change calibration.
- **Publication** is separate from development. Keep captures, treatment exports, credentials, private origins, vendor packages and generated bundles outside Git. Inspect staged files. Check [workflow triggers](docs/status.md#publication-boundaries) before merging, tagging or dispatching. Get explicit authorization for live account tests, deployment and releases.

## Definition of done

Update relevant documentation in the same logical change or PR. A routine fix needs only the affected guide, test or task record. For significant changes, leave a continuation point with the revision or PR, date, evidence type, remaining uncertainty and next check.

- Change owner instructions with behavior. Record research near its subsystem with byte addresses, evidence and confidence. Refresh the [symbol index](model/symbols/README.md#extend-and-verify) when its inputs or cited lines change.
- Update [status](docs/status.md) when support, release or verification boundaries change. Preserve older results with their original scope. Record decisions and rejected alternatives in [roadmap](docs/roadmap.md) or the relevant existing technical note.
- Update the linked issue or the [backlog](docs/backlog.md) for remaining work. Keep one place responsible for each task. At milestones, use the [documentation review procedure](docs/verification.md#documentation-review).
- Before pausing an experiment, link its source revision, reproduction steps and limits from the [experiment index](docs/experiments.md). Preserve unique findings even when the raw materials must stay private. For deployment changes record the actual target, trigger, running revision and last successful check. Review metadata, packages, logs and integration data before publication.
