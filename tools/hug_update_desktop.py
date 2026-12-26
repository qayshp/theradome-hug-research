"""Windowed Windows launcher for the HUG bundle preparer."""

import os
from pathlib import Path
import tkinter as tk
from tkinter import filedialog, font, ttk
import webbrowser
from zipfile import BadZipFile

from prepare_hug_update import APPLICATION_START, describe_image, prepare_file


APP_NAME = "HUG Bundle Preparer"
HUG_DOWNLOAD = "https://apps.theradome.com/downloads/HugApplication.exe"
PROMPT = "Select the original HUG launcher, firmware HEX, and a new JAR path."


def installed_hug_launcher():
    for variable, folder in (
        ("ProgramFiles(x86)", "HugApplication"),
        ("ProgramFiles", "HugApplication"),
        ("LOCALAPPDATA", "Programs/HugApplication"),
    ):
        base = os.environ.get(variable)
        if base:
            launcher = Path(base) / folder / "HugUpgrade.exe"
            if launcher.is_file():
                return str(launcher)
    return ""


class BundlePreparerApp:
    def __init__(self, root):
        self.root = root
        self.launcher = tk.StringVar(root, value=installed_hug_launcher())
        self.firmware = tk.StringVar(root)
        self.output = tk.StringVar(root)
        self.status = tk.StringVar(root, value=PROMPT)

        root.title(APP_NAME)
        root.minsize(590, 405)
        family = font.nametofont("TkDefaultFont", root=root).actual("family")
        ttk.Style(root).configure("Heading.TLabel", font=(family, 20, "bold"))
        page = ttk.Frame(root, padding=(22, 18))
        page.pack(fill="both", expand=True)
        page.columnconfigure(1, weight=1)

        ttk.Label(page, text=APP_NAME, style="Heading.TLabel").grid(
            row=0, column=0, columnspan=3, sticky="w", pady=(0, 9))
        ttk.Button(page, text="Download official HUG", command=lambda: webbrowser.open(HUG_DOWNLOAD)).grid(
            row=1, column=0, columnspan=3, sticky="w", pady=(0, 12))

        fields = (
            ("Original HUG launcher", self.launcher, self.choose_launcher),
            ("Firmware HEX", self.firmware, self.choose_firmware),
            ("Save prepared JAR", self.output, self.choose_output),
        )
        for row, (label, value, browse) in enumerate(fields, start=2):
            value.trace_add("write", lambda *_: self.status.set(PROMPT))
            ttk.Label(page, text=label).grid(row=row, column=0, sticky="w", pady=5, padx=(0, 12))
            ttk.Entry(page, textvariable=value).grid(row=row, column=1, sticky="ew", padx=(0, 8))
            ttk.Button(page, text="Browse…", command=browse).grid(row=row, column=2, sticky="e")

        self.prepare_button = ttk.Button(page, text="Prepare bundle", command=self.prepare)
        self.prepare_button.grid(row=5, column=0, columnspan=3, sticky="w", pady=(13, 10))
        ttk.Separator(page).grid(row=6, column=0, columnspan=3, sticky="ew")
        status_label = ttk.Label(page, textvariable=self.status, justify="left", wraplength=540)
        status_label.grid(row=7, column=0, columnspan=3, sticky="ew", pady=(9, 0))
        page.bind("<Configure>", lambda event: status_label.configure(wraplength=max(300, event.width - 44)))

    def choose_launcher(self):
        path = filedialog.askopenfilename(
            parent=self.root, title="Select the original HugUpgrade.exe",
            filetypes=(("HUG launcher", "HugUpgrade.exe"), ("Windows executables", "*.exe")),
        )
        if path:
            self.launcher.set(path)

    def choose_firmware(self):
        path = filedialog.askopenfilename(
            parent=self.root, title="Select a firmware HEX",
            filetypes=(("Intel HEX", "*.hex"),),
        )
        if path:
            self.firmware.set(path)
            if not self.output.get():
                self.output.set(str(Path(path).with_name("HugLocal.jar")))

    def choose_output(self):
        path = filedialog.asksaveasfilename(
            parent=self.root, title="Save the prepared HUG bundle",
            initialfile="HugLocal.jar", defaultextension=".jar",
            filetypes=(("HUG JAR", "*.jar"),),
        )
        if path:
            self.output.set(path)

    def prepare(self):
        values = tuple(value.get().strip() for value in (self.launcher, self.firmware, self.output))
        if not all(values):
            self.status.set(PROMPT)
            return
        self.status.set("Preparing the HUG bundle…")
        self.root.update_idletasks()
        try:
            launcher, firmware, output = (Path(value).expanduser() for value in values)
            output = output.absolute()
            end, firmware_hash, bundle_hash = prepare_file(launcher, firmware, output)
        except FileExistsError:
            self.status.set("That JAR already exists. Choose a new output filename.")
        except (BadZipFile, KeyError, OSError, RuntimeError, ValueError) as error:
            self.status.set(f"Bundle preparation failed. {error}")
        else:
            self.status.set(
                f"Prepared {output}\n"
                f"{describe_image(firmware_hash)}\n"
                f"Application records 0x{APPLICATION_START:04X} through 0x{end - 1:04X}\n"
                f"Input HEX SHA-256 {firmware_hash}\n"
                f"JAR SHA-256 {bundle_hash}"
            )


def main():
    root = tk.Tk()
    BundlePreparerApp(root)
    root.mainloop()
    return 0


if __name__ == "__main__":
    main()
