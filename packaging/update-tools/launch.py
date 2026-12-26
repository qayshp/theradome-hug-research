"""Entry point for the frozen Windows app and its packaging smoke check."""

import hashlib
from io import BytesIO
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import tkinter
from traceback import print_exc
from unittest.mock import patch
from zipfile import ZipFile

from hug_update_desktop import BundlePreparerApp, main
import prepare_hug_update as updater


def firmware_fixture():
    """Generate complete HUG records using synthetic data and valid checksums."""
    rows = []
    for address in range(updater.APPLICATION_START, updater.STOCK_END, updater.ROW_SIZE):
        header = bytes([updater.ROW_SIZE]) + address.to_bytes(2, "big") + b"\x00"
        data = header + bytes(updater.ROW_SIZE)
        row = data + bytes([-sum(data) & 0xFF])
        rows.append(b":" + row.hex().upper().encode("ascii"))
    rows.extend((b":00000001FF", b""))
    return b"\r\n".join(rows)


def self_test():
    """Exercise the bundled GUI and confirm the resulting JAR without vendor files."""
    original = {
        updater.MANIFEST: b"Main-Class: com.screens.Splash\r\n",
        updater.RESOURCE: b"synthetic stock resource",
        "data/example.bin": b"unchanged",
    }
    buffer = BytesIO()
    with ZipFile(buffer, "w") as archive:
        for name, data in original.items():
            archive.writestr(name, data)
    launcher = b"synthetic launcher header\n" + buffer.getvalue()
    firmware = firmware_fixture()

    with TemporaryDirectory(prefix="hug-preparer-smoke-") as directory:
        folder = Path(directory)
        launcher_path = folder / "HugUpgrade.exe"
        firmware_path = folder / "test-firmware.hex"
        launcher_path.write_bytes(launcher)
        firmware_path.write_bytes(firmware)

        root = tkinter.Tk()
        try:
            root.withdraw()
            app = BundlePreparerApp(root)
            app.launcher.set(str(launcher_path))
            app.firmware.set(str(firmware_path))
            root.update_idletasks()
            with (
                patch.object(updater, "WINDOWS_LAUNCHER", hashlib.sha256(launcher).hexdigest()),
                patch.object(updater, "FIRMWARE", hashlib.sha256(original[updater.RESOURCE]).hexdigest()),
                patch.object(updater, "VENDOR_MEMBER_COUNT", len(original)),
            ):
                for index, field in enumerate((app.launcher, app.firmware, app.output)):
                    output = folder / f"test-bundle-{index}.jar"
                    app.output.set(str(output))
                    app.prepare_button.invoke()
                    result = app.status.get()
                    details = (
                        f"Prepared {output.absolute()}", "HEX differs",
                        hashlib.sha256(firmware).hexdigest(),
                        hashlib.sha256(output.read_bytes()).hexdigest(),
                    )
                    if not all(detail in result for detail in details):
                        raise RuntimeError(f"Incorrect bundle details: {result}")
                    original_path = field.get()
                    field.set(original_path + ".changed")
                    if "Prepared" in app.status.get() or "SHA-256" in app.status.get():
                        raise RuntimeError("Editing a path left stale preparation details")
                    field.set(original_path)
                app.prepare_button.invoke()
                if "already exists" not in app.status.get():
                    raise RuntimeError("The preparer did not refuse an existing output")
        finally:
            root.destroy()

        expected = dict(original)
        expected[updater.RESOURCE] = firmware
        with ZipFile(output) as prepared:
            if prepared.namelist() != list(expected) or any(
                prepared.read(name) != data for name, data in expected.items()
            ):
                raise RuntimeError("The prepared fixture did not preserve the expected contents.")


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        try:
            self_test()
        except Exception:
            if sys.stderr is not None:
                print_exc()
            sys.exit(1)
    else:
        sys.exit(main())
