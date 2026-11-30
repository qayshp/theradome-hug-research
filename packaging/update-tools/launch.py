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
        output = folder / "test-bundle.jar"
        launcher_path.write_bytes(launcher)
        firmware_path.write_bytes(firmware)

        root = tkinter.Tk()
        try:
            root.withdraw()
            app = BundlePreparerApp(root)
            app.launcher.set(str(launcher_path))
            app.firmware.set(str(firmware_path))
            app.output.set(str(output))
            root.update_idletasks()
            with (
                patch.object(updater, "WINDOWS_LAUNCHER", hashlib.sha256(launcher).hexdigest()),
                patch.object(updater, "FIRMWARE", hashlib.sha256(original[updater.RESOURCE]).hexdigest()),
                patch.object(updater, "VENDOR_MEMBER_COUNT", len(original)),
            ):
                app.prepare_button.invoke()
            if not app.status.get().startswith("Prepared"):
                raise RuntimeError(f"The bundled app could not prepare the fixture: {app.status.get()}")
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
