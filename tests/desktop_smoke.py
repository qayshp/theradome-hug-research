"""Exercise the desktop buttons with a temporary archive and simulated USB."""

import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from threading import Event
from time import monotonic, sleep
import tkinter as tk
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))

import lh40_desktop as desktop
import lh40_history as history


PORT = "COM7" if os.name == "nt" else "/dev/ttyUSB0"
OTHER_PORT = "COM1" if os.name == "nt" else "/dev/ttyUSB1"


class DesktopSmokeTest(unittest.TestCase):
    def test_clock_warning_survives_import_summary_and_clears_on_retry(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        archive = Path(temporary.name)
        settings = archive / "settings.json"
        desktop.save_settings(settings, desktop.Settings(str(archive), "example HUG", port=PORT))
        root = tk.Tk()
        root.withdraw()
        self.addCleanup(root.destroy)
        with patch.object(desktop, "available_ports", return_value=[PORT]):
            app = desktop.DesktopApp(root, settings)

        def helmet(mode, runtime, port, capture, wake_seconds, *, progress):
            self.assertEqual(mode, "import")
            (capture / "treatment-count.txt").write_bytes(b"1\n")
            (capture / "treatments.txt").write_bytes(
                b"***** TREATMENTS COMPLETED LOG *****\n"
                b"# Date DOW Time Battery Temp(C) Laser Current(mA)\n-----\n"
                b"1 04/06/2026 MON 07:13:00 4.05 23.00 10.49\n")
            if clock_available:
                (capture / "clock-before.txt").write_bytes(
                    b"Date Read\t-  MON\t2026-04-06\n\rTime Read  -\t07:13:00\n\r")
                (capture / "clock-before-host-ms.txt").write_bytes(b"1775459580000\n")

        with (
            patch.object(history, "run_usb", side_effect=helmet),
            patch.object(history, "get_hug_runtime"),
            patch.object(history, "get_chart_renderer", return_value=lambda _, path: path.touch()),
        ):
            for attempt, clock_available in enumerate((False, False, True)):
                app.import_button.invoke()
                deadline = monotonic() + 10
                while app.busy and monotonic() < deadline:
                    root.update()
                    sleep(0.02)
                self.assertFalse(app.busy)
                self.assertEqual(app.archive_text.get(), "1 treatment archived")
                self.assertTrue(app.chart_button.instate(["!disabled"]))
                self.assertIn("No new treatments" if attempt else "Imported 1 new treatment", app.status.get())
                self.assertEqual("Clock comparison unavailable" in app.status.get(), not clock_available)

    def test_archive_gaps_remain_visible_after_repeat_import(self):
        with TemporaryDirectory() as folder:
            directory = Path(folder)
            settings = directory / "settings.json"
            desktop.save_settings(settings, desktop.Settings(folder, "example HUG", port=PORT))
            source = "***** TREATMENTS COMPLETED LOG *****\n# Date DOW Time Battery Temp(C) Laser Current(mA)\n---\n"
            source += "".join(f"{n} 04/06/2026 MON 07:13:00 4.05 23.00 10.49\n" for n in range(4, 54))
            capture = directory / "test.txt"
            capture.write_text(source, encoding="ascii")
            def simulate_import():
                return history.update_history(directory, capture, 53, lambda _, p: p.touch(), progress=lambda _: None)

            simulate_import()
            root = tk.Tk()
            root.withdraw()
            self.addCleanup(root.destroy)
            with patch.object(desktop, "available_ports", return_value=[PORT]):
                app = desktop.DesktopApp(root, settings)
            self.assertIn("Latest #53", app.latest_text.get())
            self.assertIn("Missing treatment numbers: 1–3", app.latest_text.get())
            app.events.put(("done", simulate_import()))
            app.poll_operation()
            self.assertEqual(app.archive_text.get(), "50 treatments archived")
            self.assertIn("No new treatments", app.status.get())
            self.assertIn("Missing treatment numbers: 1–3", app.latest_text.get())

    def test_port_choice_is_explicit_and_never_substituted(self):
        with TemporaryDirectory() as folder:
            settings = Path(folder) / "settings.json"
            desktop.save_settings(settings, desktop.Settings(folder, "example HUG"))
            root = tk.Tk()
            root.withdraw()
            self.addCleanup(root.destroy)
            with patch.object(desktop, "available_ports", return_value=[OTHER_PORT]) as ports:
                app = desktop.DesktopApp(root, settings)
                self.assertEqual(app.port.get(), "")
                self.assertIn("Select or type", app.port_hint.get())
                self.assertTrue(app.import_button.instate(["disabled"]))
                self.assertTrue(app.sync_button.instate(["disabled"]))

                # Manual input remains possible even when discovery misses a port.
                app.port_box.set(PORT)
                self.assertTrue(app.import_button.instate(["!disabled"]))
                self.assertTrue(app.sync_button.instate(["!disabled"]))
                ports.return_value = [OTHER_PORT, PORT]
                app.refresh_button.invoke()
                self.assertEqual(app.port.get(), PORT)
                ports.return_value = [OTHER_PORT]
                app.refresh_button.invoke()
                self.assertEqual(app.port.get(), "")
                self.assertIn("missing", app.port_hint.get())
                with patch.object(desktop, "Thread") as worker, patch.object(desktop.messagebox, "askyesno") as ask:
                    app.import_button.invoke()
                    app.sync_button.invoke()
                    worker.assert_not_called()
                    ask.assert_not_called()

                app.port_box.current(0)
                self.assertEqual(app.port.get(), OTHER_PORT)
                ports.side_effect = OSError("Unavailable")
                app.refresh_button.invoke()
                self.assertEqual(app.port.get(), "")
                self.assertIn("Could not list", app.port_hint.get())
                self.assertTrue(app.sync_button.instate(["disabled"]))

    def test_import_chart_and_explicit_sync(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        directory = Path(temporary.name).resolve()
        archive = directory / "archive"
        settings = directory / "settings.json"
        desktop.save_settings(settings, desktop.Settings(str(archive), "example HUG", port=PORT))
        root = tk.Tk()
        root.withdraw()
        self.addCleanup(root.destroy)
        with patch.object(desktop, "available_ports", return_value=[PORT]):
            app = desktop.DesktopApp(root, settings)
        self.assertEqual(app.port.get(), PORT)
        sent = []
        release = Event()
        self.addCleanup(release.set)

        def await_status(condition):
            deadline = monotonic() + 10
            while not condition() and monotonic() < deadline:
                root.update()
                sleep(0.02)
            self.assertTrue(condition(), app.status.get())

        def helmet(mode, runtime, port, capture, wake_seconds, *, progress):
            sent.append(mode)
            progress("Hold the master switch until the helmet speaks its revision, then release.")
            if mode == "sync-clock":
                return
            if not release.wait(10):
                raise TimeoutError("The simulated button hold timed out.")
            (capture / "clock-before.txt").write_text(
                "Date Read - MON   2026-04-06\nTime Read - 07:13:00\n", encoding="ascii")
            (capture / "clock-before-host-ms.txt").write_text("1775459580000\n", encoding="ascii")
            (capture / "treatment-count.txt").write_text("1\n", encoding="ascii")
            (capture / "treatments.txt").write_text(
                "***** TREATMENTS COMPLETED LOG *****\n"
                "# Date DOW Time Battery Temp(C) Laser Current(mA)\n"
                "------------------------------------------------\n"
                "1 04/06/2026 MON 07:13:00 4.05 23.00 10.49\n",
                encoding="ascii",
            )

        with patch.object(history, "run_usb", side_effect=helmet), patch.object(history, "get_hug_runtime"):
            self.assertTrue(app.chart_button.instate(["disabled"]))
            app.import_button.invoke()
            self.assertTrue(app.busy)
            self.assertTrue(app.sync_button.instate(["disabled"]))
            await_status(lambda: "hold the master switch" in app.status.get())
            release.set()
            await_status(lambda: not app.busy)

            self.assertEqual(sent, ["import"])
            self.assertEqual(app.archive_text.get(), "1 treatment archived")
            self.assertEqual(app.status.get(), "Imported 1 new treatment. Chart updated.")
            csv, png = archive / history.CSV_NAME, archive / history.CHART_NAME
            saved = (csv.read_bytes(), png.read_bytes())
            self.assertTrue(saved[1].startswith(b"\x89PNG"))
            self.assertEqual(len(list((archive / "captures").glob("*/treatments.txt"))), 1)
            with patch.object(desktop, "open_chart_file") as opener:
                app.chart_button.invoke()
                opener.assert_called_once_with(png)

            with patch.object(desktop.messagebox, "askyesno", return_value=False):
                app.sync_button.invoke()
                self.assertEqual(sent, ["import"])
            with patch.object(desktop.messagebox, "askyesno", return_value=True):
                app.sync_button.invoke()
                await_status(lambda: not app.busy)
            self.assertEqual(sent, ["import", "sync-clock"])
            self.assertEqual(app.status.get(), "Clock synced and verified against the laptop.")
            self.assertEqual((csv.read_bytes(), png.read_bytes()), saved)


if __name__ == "__main__":
    unittest.main()
