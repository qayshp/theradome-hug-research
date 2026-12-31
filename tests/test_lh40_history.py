import contextlib
from datetime import datetime
from io import StringIO
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

TOOLS = Path(__file__).resolve().parents[1] / "tools"
sys.path.insert(0, str(TOOLS))

import lh40_history as cli


PORT = "COM7" if os.name == "nt" else "/dev/ttyUSB0"
CLOCK = b"\x1b[H\x1b[JDate Read - MON   2026-04-06\n\rTime Read - 07:13:00\n\r"
HOST_MS = f"{int(datetime(2026, 4, 6, 7, 12, 53).timestamp() * 1000)}\n".encode("ascii")
DISPLAY = (
    b"***** TREATMENTS COMPLETED LOG *****\r\n"
    b"# Date DOW Time Battery Temp(C) Laser Current(mA)\r\n"
    b"------------------------------------------------\r\n"
    b"1 04/06/2026 MON 07:13:00 4.05 23.00 10.49\r\n"
)


def fake_chart(rows, path):
    path.write_text(f"Chart from {len(rows)} rows", encoding="utf-8")


class HistoryCommandTests(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.archive = Path(temporary.name)
        self.log = self.archive / "log.txt"
        self.log.write_bytes(DISPLAY)
        self.output = StringIO()
        redirects = contextlib.ExitStack()
        self.addCleanup(redirects.close)
        redirects.enter_context(contextlib.redirect_stdout(self.output))
        redirects.enter_context(contextlib.redirect_stderr(self.output))

    def import_log(self):
        return cli.main(["import-log", "--archive", str(self.archive),
                         "--completed-count", "1", str(self.log)])

    def run_usb_command(self, mode):
        return cli.main([mode, "--archive", str(self.archive),
                         "--hug-dir", str(self.archive), "--port", PORT])

    def test_replay_preserves_raw_bytes_and_updates_archive_once(self):
        with patch.object(cli, "get_chart_renderer", return_value=fake_chart):
            self.assertEqual(self.import_log(), 0)
            original = (self.archive / cli.CSV_NAME).read_bytes()
            self.assertEqual(self.import_log(), 0)

        captures = list((self.archive / "captures").glob("*/treatments.txt"))
        self.assertEqual([path.read_bytes() for path in captures], [DISPLAY, DISPLAY])
        self.assertEqual((self.archive / cli.CSV_NAME).read_bytes(), original)
        self.assertEqual(len(original.splitlines()), 2)
        self.assertEqual((self.archive / cli.CHART_NAME).read_text(), "Chart from 1 rows")
        self.assertIn("0 new treatments, 1 archived", self.output.getvalue())

    def test_chart_failure_preserves_existing_csv_and_new_raw_capture(self):
        with patch.object(cli, "get_chart_renderer", return_value=fake_chart):
            self.assertEqual(self.import_log(), 0)
        before = (self.archive / cli.CSV_NAME).read_bytes()
        new_log = DISPLAY + b"2 04/07/2026 TUE 07:13:00 4.03 23.00 10.49\r\n"
        self.log.write_bytes(new_log)

        def fail_chart(rows, path):
            raise OSError("chart write failed")

        with patch.object(cli, "get_chart_renderer", return_value=fail_chart):
            self.assertEqual(cli.main(["import-log", "--archive", str(self.archive),
                                       "--completed-count", "2", str(self.log)]), 1)
        self.assertEqual((self.archive / cli.CSV_NAME).read_bytes(), before)
        captures = (self.archive / "captures").glob("*/treatments.txt")
        self.assertIn(new_log, [path.read_bytes() for path in captures])

    def simulate_import(self, clock=CLOCK, host=HOST_MS, count=1):
        def fake_usb(mode, runtime, port, capture, wake_seconds, *, progress):
            self.assertEqual((mode, port, wake_seconds, progress), ("import", PORT, 60, None))
            (capture / "treatments.txt").write_bytes(DISPLAY)
            (capture / "treatment-count.txt").write_text(f"{count}\n", encoding="ascii")
            if clock is not None:
                (capture / "clock-before.txt").write_bytes(clock)
            if host is not None:
                (capture / "clock-before-host-ms.txt").write_bytes(host)
        with (
            patch.object(cli, "get_chart_renderer", return_value=fake_chart),
            patch.object(cli, "get_hug_runtime"),
            patch.object(cli, "run_usb", side_effect=fake_usb),
        ):
            return self.run_usb_command("import")

    def test_usb_import_routes_only_to_read_mode_and_compares_clock_whitespace_equally(self):
        spaced = CLOCK.replace(b" - ", b"\t-  \t").replace(b"MON   ", b"MON\t").replace(b"\n\r", b"  \r\n")
        for reply in (CLOCK, spaced):
            self.assertEqual(self.simulate_import(clock=reply), 0)
        self.assertEqual(self.output.getvalue().count("(helmet minus laptop): +7 seconds."), 2)
        self.assertNotIn("Clock comparison unavailable", self.output.getvalue())
        self.assertEqual(len(cli.load_history(self.archive / cli.CSV_NAME)), 1)

    def test_optional_clock_failures_still_update_the_csv_and_chart(self):
        root = self.archive
        cases = (
            (None, None), (b"", HOST_MS), (CLOCK[:-4], HOST_MS),
            (CLOCK.replace(b"04-06", b"02-31"), HOST_MS),
            (CLOCK.replace(b"MON", b"TUE"), HOST_MS),
            (CLOCK.replace(b"07:13", b"24:13"), HOST_MS),
            (CLOCK, None), (CLOCK, HOST_MS[:-2]), (CLOCK, b"bad\n"),
            (CLOCK, b"\xff"), (CLOCK, b"9" * 400 + b"\n"),
        )
        for index, (clock, host) in enumerate(cases):
            with self.subTest(clock=clock, host=host):
                self.archive = root / f"archive-{index}"
                self.output.seek(0)
                self.output.truncate()
                self.assertEqual(self.simulate_import(clock, host), 0)
                self.assertIn("Clock comparison unavailable", self.output.getvalue())
                self.assertNotIn("Approximate clock offset", self.output.getvalue())
                rows = cli.load_history(self.archive / cli.CSV_NAME)
                self.assertEqual([row.finished_at_helmet_local for row in rows], [datetime(2026, 4, 6, 7, 13)])
                self.assertEqual((self.archive / cli.CHART_NAME).read_text(), "Chart from 1 rows")

    def test_missing_clock_does_not_excuse_missing_treatments(self):
        self.assertEqual(self.simulate_import(clock=None, host=None, count=2), 1)
        self.assertFalse((self.archive / cli.CSV_NAME).exists())
        self.assertFalse((self.archive / cli.CHART_NAME).exists())
        self.assertEqual(next((self.archive / "captures").glob("*/treatments.txt")).read_bytes(), DISPLAY)
        self.assertIn("reported counter", self.output.getvalue())

    def test_sync_requires_separate_command_and_leaves_history_files_alone(self):
        csv_path = self.archive / cli.CSV_NAME
        chart_path = self.archive / cli.CHART_NAME
        csv_path.write_bytes(b"original CSV")
        chart_path.write_bytes(b"original chart")
        with (
            patch.object(cli, "get_chart_renderer") as chart,
            patch.object(cli, "get_hug_runtime"),
            patch.object(cli, "run_usb") as usb,
        ):
            self.assertEqual(self.run_usb_command("sync-clock"), 0)
        chart.assert_not_called()
        usb.assert_called_once()
        self.assertEqual(usb.call_args.args[0], "sync-clock")
        self.assertEqual(csv_path.read_bytes(), b"original CSV")
        self.assertEqual(chart_path.read_bytes(), b"original chart")
