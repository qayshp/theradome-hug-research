"""Verify HUG bundle preparation without downloading or running the launcher."""

from contextlib import redirect_stdout
import hashlib
from io import BytesIO, StringIO
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

import prepare_hug_update as updater


STOCK_RESOURCE = b"stock firmware fixture"
REPLACEMENT_RESOURCE = b"replacement firmware fixture"


def fixture_launcher(*extra_members):
    jar = BytesIO()
    with ZipFile(jar, "w") as archive:
        archive.writestr(updater.MANIFEST, b"Main-Class: com.screens.Splash\r\n")
        archive.writestr(updater.RESOURCE, STOCK_RESOURCE)
        archive.writestr("data/example.bin", b"\x01\x02\x03")
        for member, data in extra_members:
            archive.writestr(member, data)
    return b"synthetic launcher header\n" + jar.getvalue()


def prepare_fixture(launcher, approved_launcher=None):
    approved = launcher if approved_launcher is None else approved_launcher
    with ZipFile(BytesIO(approved)) as archive:
        count = len(archive.infolist())
    # Supply fixture fingerprints without bypassing the real hash checks.
    with (
        patch.object(updater, "WINDOWS_LAUNCHER", hashlib.sha256(approved).hexdigest()),
        patch.object(updater, "FIRMWARE", hashlib.sha256(STOCK_RESOURCE).hexdigest()),
        patch.object(updater, "VENDOR_MEMBER_COUNT", count),
        redirect_stdout(StringIO()),
    ):
        return updater.prepare_bundle(launcher, REPLACEMENT_RESOURCE)


class ImageValidationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.stock = (ROOT / "outputs" / "myTheradome-LH80-labeled.hex").read_bytes()

    def test_stock_archive_has_the_expected_end_address(self):
        self.assertEqual(updater.validate_image(self.stock), 0xDF80)

    def test_only_an_exact_digest_match_identifies_the_tested_volume_release(self):
        # Published v1.0.0 SHA256SUMS, independent of any future local builds.
        digest = "f8b3a0e4828560ea2ca38e48c1a8ebf2de6105dc551f8d9a9d3378a58bf03396"
        self.assertIn("matches the tested LH40 volume fix v1.0.0", updater.describe_image(digest))
        changed = digest[:-1] + ("1" if digest[-1] == "0" else "0")
        self.assertIn("differs", updater.describe_image(changed))

    def test_invalid_stock_records_are_rejected(self):
        rows = self.stock.splitlines(keepends=True)
        first = rows[0]
        other_digit = b"1" if first[-3:-2] == b"0" else b"0"
        bad_checksum = first[:-3] + other_digit + first[-2:]
        cases = {
            "checksum": bad_checksum + b"".join(rows[1:]),
            "address order": b"".join([rows[1], rows[0], *rows[2:]]),
            "missing data row": b"".join(rows[1:]),
            "line endings": self.stock.replace(b"\r\n", b"\n"),
        }
        for description, firmware in cases.items():
            with self.subTest(description=description), self.assertRaises(ValueError):
                updater.validate_image(firmware)


class BundlePreparationTests(unittest.TestCase):
    def test_preserves_all_members_except_the_firmware(self):
        launcher = fixture_launcher()
        prepared = prepare_fixture(launcher)
        with ZipFile(BytesIO(launcher)) as original, ZipFile(BytesIO(prepared)) as bundle:
            self.assertEqual(bundle.namelist(), original.namelist())
            for name in original.namelist():
                with self.subTest(name=name):
                    data = REPLACEMENT_RESOURCE if name == updater.RESOURCE else original.read(name)
                    self.assertEqual(bundle.read(name), data)

    def test_rejects_a_changed_launcher(self):
        launcher = fixture_launcher()
        with self.assertRaisesRegex(ValueError, "Windows launcher differs"):
            prepare_fixture(launcher + b"changed", approved_launcher=launcher)

    def test_rejects_a_signed_archive(self):
        launcher = fixture_launcher(("META-INF/EXAMPLE.SF", b"signature fixture"))
        with self.assertRaisesRegex(ValueError, "signed JAR"):
            prepare_fixture(launcher)
