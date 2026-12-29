# Install or build the Theradome volume fix

The Windows steps below start with a downloaded firmware HEX. Get a data-capable USB cable and install HUG if needed. [Theradome’s official Windows HUG installer](https://apps.theradome.com/downloads/HugApplication.exe) · [Build the HEX from source](#rebuild-a-reference-image)

## Check your helmet

The tested unit was one **Theradome EVO LH40** with application revision **126** and bootloader revision **6**, spoken together as **126.6**. It completed calibration, played the short-press treatment count quietly on USB, and later completed a full treatment without issues reported by its owner. The LH80 diagnostic label can appear on an LH40. Use the physical model label, and treat other hardware or revisions as untested. Even a matching revision is only one compatibility check. [Live results](volume-settings.md#live-count-readout-update) · [Device evidence](device.md)

Charge the helmet and connect it to Windows with the USB data cable. Look for its **USB Serial Port** in Device Manager. If the port is missing, check the FTDI driver before proceeding. With the charged helmet connected, off your head, and pointed away from eyes, hold the switch until it speaks the revision, then release it. If you already have Board Test open, you can read both revisions and save a settings baseline with `D` before [exiting the menu](board-test-recovery.md#exit-board-test). Keep the stock HUG installation for a possible application reinstall. [Windows USB setup and driver downloads](usb-setup.md#windows) · [Backup and recovery limits](verification.md#backup-and-recovery)

## Download and verify the HEX

1. Open the [LH40 volume fix release](https://github.com/qayshp/theradome-hug-research/releases/tag/lh40-volume-v1.0.0). Under **Assets**, download `volume-settings.hex` and `SHA256SUMS` into the same folder. The public release downloads are available without a GitHub account.
2. In File Explorer, open `SHA256SUMS` with Notepad. Before launching the prepared JAR, compare the input HEX SHA-256 reported by the preparer with the value in `SHA256SUMS` and the tested digest in the build notes. [Tested build and digest](volume-settings.md#button-requested-count-follow-up) · [Build that produced the release HEX](https://github.com/qayshp/theradome-hug-research/actions/runs/46120466532)

### PowerShell checksum check

To verify the HEX before preparation in PowerShell, set `$buildDir` to the folder holding the HEX and checksum. This checks both the downloaded checksum and the hash of the exact HEX tested on the helmet. Keep the window open if you plan to use the command-line preparer.

```powershell
$buildDir = 'C:\path\to\downloaded\firmware'
$hex = Join-Path $buildDir 'volume-settings.hex'
$expected = ((Get-Content -LiteralPath (Join-Path $buildDir 'SHA256SUMS') -TotalCount 1) -split '\s+')[0]
$actual = (Get-FileHash -LiteralPath $hex -Algorithm SHA256).Hash
if ($actual -ne $expected) { throw 'The HEX does not match SHA256SUMS.' }
$tested = 'f8b3a0e4828560ea2ca38e48c1a8ebf2de6105dc551f8d9a9d3378a58bf03396'
if ($actual -ne $tested) { throw 'This HEX differs from the image tested on the LH40.' }
$actual
```

For a local rebuild, compare the hash printed by the builder directly with `$tested` above, then continue to HUG preparation. The hardware results apply to that exact image.

## Prepare HUG on Windows

Find the folder containing the installed **`HugUpgrade.exe`** and its adjacent **`jre`** folder. The preparer verifies the original launcher and firmware record layout, then writes a separate local JAR. It reports the input HEX SHA-256 and application address range. For the tested volume image, expect `0x1900–0xE03F`. Choose a fresh JAR filename each time. [Installer fingerprints](discovery.md) · [Record coverage](volume-settings.md#button-requested-count-follow-up)

### Portable Windows preparer

1. Sign in to GitHub, open a successful **Firmware Update Tools** run on `main` or a manual run, and download the **hug-bundle-preparer-windows-x64** or **hug-bundle-preparer-windows-arm64** artifact under **Artifacts**. Choose the build that matches your Windows system type. [Workflow runs](https://github.com/qayshp/theradome-hug-research/actions/workflows/update-tools.yml) · [Download help](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)
2. Extract the Actions download. In File Explorer, choose **Extract All** on the portable ZIP inside it, then open **HUG Bundle Preparer.exe**. The app includes Python and has a link to Theradome’s separate HUG installer.
3. Select the installed **HugUpgrade.exe**, the downloaded HEX, and the path to a new `.jar` file such as `HugLocal.jar`. Choose **Prepare bundle**. Match the output path to the file you intend to open and compare **Input HEX SHA-256** with the [tested digest](volume-settings.md#button-requested-count-follow-up). The JAR checksum identifies a different file.

**If you change any field, prepare again with a fresh output name.** Older builds can leave the previous result visible. The updated source clears it on edits, shows both checksums and compares the HEX with v1.0.0. A structurally valid custom HEX can still pass preparation. Stop if you cannot match the output to the intended input.

The preparer only creates a file. [Launching the prepared JAR](#flash-from-the-prepared-hug-bundle) still requires HUG’s Java runtime and a console to check the loader response.

### Command-line preparer

Install Python 3 for Windows and extract **Source code (zip)** from the firmware release. Replace the example paths with your HUG and extracted source folders. For a locally built image, set `$buildDir` to that build folder and `$hex` to its verified HEX. If your system runs Python 3 with `py -3`, use that in place of `python`. [Python 3 for Windows](https://www.python.org/downloads/windows/) · [Preparation script](../tools/prepare_hug_update.py)

```powershell
$hugDir = 'C:\path\to\installed\HUG'
Set-Location -LiteralPath 'C:\path\to\extracted\repository'
$bundle = Join-Path $buildDir 'HugLocal.jar'
if (Test-Path -LiteralPath $bundle) { throw 'Choose a new JAR filename before preparing.' }
python tools/prepare_hug_update.py (Join-Path $hugDir 'HugUpgrade.exe') $hex $bundle
if ($LASTEXITCODE -ne 0) { throw 'Preparation failed. Stop here.' }
```

Continue only after a fresh **Prepared** message for the intended file and a matching input HEX digest. Never substitute a JAR left over from a previous attempt.

**Optional maintainer check.** A manual [Firmware Update Tools workflow](../.github/workflows/update-tools.yml) run checks the SHA-256 of Theradome’s installer and the published `lh40-volume-v1.0.0` HEX against pinned values before preparing a temporary JAR on the runner.

## Flash from the prepared HUG bundle

**Read before launching.** The transfer tested on one helmet used HUG’s Windows programming worker through a checked runner. The prepared JAR was checked offline. The GUI sequence below comes from the [archived Java code](java.md) and has yet to be exercised end to end on a helmet. [Physical transfer results](volume-settings.md#live-count-readout-update)

- **Download failed** can still lead to programming. A failed HTTP fetch can return the same status as a successful one. Keep USB connected while transfer status is uncertain. [Fetch handling](../java/com/screens/FirmwareUpdateFetch.java#L105-L160)
- **Completed** can appear without a loader success reply. Check the console for the evidence in step 3. If it is missing, see the [recovery limits](verification.md#backup-and-recovery) before doing anything else.
- **Close** on the completion screen can start a board self-test that may activate the lasers and change saved setup values. Keep the helmet off your head, pointed away from eyes, throughout the process. [What Close sends](board-test-recovery.md#what-stock-hug-does)

Close other programs using the serial port. Use HUG’s bundled Java runtime to launch the prepared JAR from PowerShell. If you prepared the bundle in the portable app, set `$hugDir` to the installed HUG folder and `$bundle` to the JAR you saved. Leave the window open for the loader's response.

```powershell
$hugDir = 'C:\path\to\installed\HUG'
$bundle = 'C:\path\to\HugLocal.jar'
```

```powershell
& (Join-Path $hugDir 'jre\bin\java.exe') -jar $bundle
```

1. **Connect in HUG.** Follow the [cable and button sequence](board-test-recovery.md#recognize-and-enter-board-test). When HUG says **Theradome connected**, click **Next** again to read the device version and open the upgrade menu. [Version read](../java/com/screens/Connected.java#L46-L63)
2. **Confirm the upgrade.** Open **Helmet Upgrade**. Check that you are using the prepared JAR for the intended unit before choosing **Yes**. The GUI needs the vendor's online version response and can offer **Yes** even when it says the firmware is up to date. The writer uses the HEX inside the prepared JAR. The patch keeps the spoken revision at **126.6**. [Version prompt](../java/com/screens/FirmwareUpdateMenu.java#L196-L262) · [Image selection](../java/com/screens/FirmwareUpdateProgram.java#L116-L128)
3. **Wait for the loader result.** Leave USB connected during programming. The verified result was `resp rcvdSuccess` followed by `completed write 3` in the console. The GUI completion screen also opens for status `5`, an end-of-transfer fallback based on progress. Check the console for the loader's actual reply. A missing success reply leaves the result uncertain. See the [failed-transfer limits](verification.md#backup-and-recovery) in that case. [Worker fallback](../java/SerialCommunication/Communication.java#L873-L881) · [Completion screen conditions](../java/com/screens/FirmwareUpdateProgram.java#L78-L89)
4. **Finish startup after confirmed success.** Follow the [post-flash checks](board-test-recovery.md#recover-after-a-successful-transfer) for the GUI or worker path you used. Once the helmet is operating normally, a short press while plugged in can check the treatment-count volume.

The stock image remains available for an application-level reinstall if the helmet can still enter HUG's normal update flow. There is no verified flash readback, stock rollback, or interrupted-update recovery procedure for the tested helmet. The archived application also omits the bootloader, device-specific EEPROM, and voice data. [Backup and recovery](verification.md#backup-and-recovery)

## Rebuild a reference image

For a source build, use Python 3.10+ and gputils in Linux or WSL. The reference tests used `gpasm` 1.4.0. From the repository root, run the stock check first.

Run all firmware checks with Python assertions enabled. Avoid `-O` and `-OO` and unset `PYTHONOPTIMIZE`. A printed case count can survive skipped checks. [Verification caveat](volume-settings.md#offline-build-and-test)

```sh
sh model/rebuild.sh
```

A passing result reports all **50,816** application bytes matching the archived HUG image. The source uses the `18f66k22` assembler profile. [Stock rebuild and digests](../model/rebuild.md) · [Address index and hardware assumptions](../model/firmware-index.md)

## Build the volume change or make a small edit

Build the volume overlay in a separate directory. For a checkout on a Windows-mounted drive under WSL, this example produces a HEX that the Windows tools can access.

```sh
build_dir=$(mktemp -d "$PWD/../theradome-build.XXXXXX")
python3 -B -m model.tools.build_volume_settings "$build_dir/volume-settings.hex"
python3 -B model/check_volume_settings.py "$build_dir/volume-settings.hex"
```

The tested volume image was built from `cbb99db` and contains **797 data rows** through `0xE03F`. A full comparison with the earlier warning build passed 9,984 modeled cases. Commit `a99c969` reproduces the earlier 798-row image, which extends one row past the preparer's supported range. Commit `35f7ac3` reproduces the expanded treatment-prompt image. Commit `9945182` reproduces the first installed volume image. [Count build and checks](volume-settings.md#button-requested-count-follow-up) · [Reproduce the comparison](volume-settings.md#reproduce-the-direct-comparison)

### Offline formatter example

The [one-instruction patch](../model/experiments/lowercase-hex.patch) preserves the original offline example. It changes the formatter’s letter offset from `0x37` to `0x57` at `0xDED8` to use lowercase hexadecimal letters. In a Unix shell with Python 3.10+, gputils and `patch`, apply it to a temporary copy. Keep the annotated source intact.

```sh
build_dir=$(mktemp -d) || exit 1
patch --batch --fuzz=0 -o "$build_dir/edited.asm" model/rebuild.asm < model/experiments/lowercase-hex.patch &&
gpasm -o "$build_dir/edited.hex" "$build_dir/edited.asm" &&
python3 -B model/experiments/requested-volume/pack-hex.py . \
  "$build_dir/edited.hex" "$build_dir/custom.hex" &&
python3 -B model/tools/rebuild.py diff "$build_dir/custom.hex"
```

Expect exactly one changed byte at `0xDED8`, zero added and zero missing. The packer requires the original populated address map. This is an offline layout check. The hardware results above cover only the specified volume image. [Example packer](../model/experiments/requested-volume/README.md) · [Annotated formatter](../model/rebuild.asm#L22490)

## Prepare a tagged release

This is a publication workflow for an authorized maintainer. For local verification, stop after the build checks. A tag can create a release draft. Verify the intended commit, [symbol index](../model/symbols/README.md#extend-and-verify), output digest and hardware evidence before starting.

From a checkout at the commit you intend to release, push one new `lh40-volume-v*` tag. Use a commit that includes the tag workflow. For example, for version `1.0.1` run the following commands.

```sh
git tag lh40-volume-v1.0.1
git push origin refs/tags/lh40-volume-v1.0.1
```

The tag run builds the HEX and runs the offline checks. Once those pass, a second job downloads that exact build artifact, checks its SHA-256, and attaches `volume-settings.hex` and `SHA256SUMS` to a release draft. Review the notes and hardware coverage before publishing the draft. A rerun can finish a partial draft and will stop on a conflicting existing asset. [Firmware workflow](../.github/workflows/firmware.yml) · [Firmware runs](https://github.com/qayshp/theradome-hug-research/actions/workflows/firmware.yml)
