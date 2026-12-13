"""Offline command-line regressions. Never launch an updater or touch a device."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from model.tools.build_volume_settings import APPLICATION_END, EXTENSION_START, HOOKS, archive_layout
from model.tools.rebuild import ORIGINAL, ROOT, SOURCE, load_hex


def run_python(*args, optimize=""):
    env = dict(os.environ, PYTHONOPTIMIZE=optimize)
    return subprocess.run([sys.executable, "-B", *args], cwd=ROOT, env=env,
                          capture_output=True, text=True)


class FirmwareGuards(unittest.TestCase):
    def test_annotations_and_scratch_files_are_protected(self):
        with tempfile.TemporaryDirectory() as directory:
            # A regression must never put the actual annotated source at risk.
            tool = Path(directory) / "model/tools/rebuild.py"
            tool.parent.mkdir(parents=True)
            tool.write_bytes((ROOT / "model/tools/rebuild.py").read_bytes())
            source = tool.parents[1] / SOURCE.name
            source.write_bytes(b"annotations")
            stock = Path(directory) / ORIGINAL.relative_to(ROOT)
            stock.parent.mkdir()
            stock.write_bytes(ORIGINAL.read_bytes())
            existing = Path(directory) / "existing"
            existing.write_bytes(b"keep")
            for command in ("generate", "extract"):
                missing = run_python(tool, command)
                self.assertNotEqual(missing.returncode, 0)
                self.assertIn("--output", missing.stderr)
                for target in (existing, source):
                    result = run_python(tool, command, "--output", target)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn("new scratch file", result.stderr)
            self.assertEqual(existing.read_bytes(), b"keep")
            self.assertEqual(source.read_bytes(), b"annotations")
            fresh = Path(directory) / "fresh.bin"
            result = run_python(tool, "extract", "--output", fresh)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(fresh.read_bytes(), ORIGINAL.with_suffix(".bin").read_bytes())

    def test_volume_verifier_rejects_unapproved_edit(self):
        # CI uses the freshly built release. Without gpasm, make a layout fixture
        # with every hook touched and the same extent. No bytes leave this test.
        release = os.environ.get("LH40_TEST_VOLUME_HEX")
        if release:
            image = load_hex(Path(release))
        else:
            image = load_hex(ORIGINAL)
            for start, _ in HOOKS:
                image[start] ^= 1
            image.update(dict.fromkeys(range(EXTENSION_START, APPLICATION_END), 0xFF))
        target = 0xDF40
        self.assertFalse(any(start <= target < start + size for start, size in HOOKS))
        image[target] ^= 1
        with tempfile.TemporaryDirectory() as directory:
            altered = Path(directory) / "invalid.hex"
            altered.write_bytes(archive_layout(image))
            self.assertEqual(load_hex(altered), image)
            tool = ROOT / "model/check_volume_settings.py"
            normal = run_python(tool, altered)
            self.assertNotEqual(normal.returncode, 0)
            self.assertIn("assert changed <= hooks", normal.stderr)
            for flags, env in [(["-O"], ""), (["-OO"], ""), ([], "1")]:
                result = run_python(*flags, tool, altered, optimize=env)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("require Python assertions", result.stderr)
                self.assertNotIn("cases passed", result.stdout)
