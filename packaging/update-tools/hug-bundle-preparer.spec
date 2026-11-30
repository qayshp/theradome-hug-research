# -*- mode: python ; coding: utf-8 -*-
"""Build the Windows bundle preparer with its Python and Tcl/Tk runtime."""

from importlib.metadata import distribution
from pathlib import Path
import sys


if sys.platform != "win32":
    raise SystemExit("Build the Windows app on Windows.")

here = Path(SPECPATH).resolve()
tools = here.parent.parent / "tools"
python_root = Path(sys.base_prefix)
tcl_root = python_root / "tcl"
datas = [(str(python_root / "LICENSE.txt"), "notices/Python")]

for toolkit in ("Tcl", "Tk"):
    candidates = sorted(tcl_root.glob(f"{toolkit.lower()}[0-9]*/license.terms"))
    license_file = candidates[0] if candidates else here.parent / "windows" / f"{toolkit}-license.terms"
    datas.append((str(license_file), f"notices/{toolkit}"))

pyinstaller = distribution("PyInstaller")
for file in pyinstaller.files:
    if file.parts[0].endswith(".dist-info") and file.name.lower().startswith("copying"):
        relative = Path(*file.parts[1:])
        destination = Path("notices/PyInstaller") / relative.parent
        datas.append((str(pyinstaller.locate_file(file)), destination.as_posix()))

analysis = Analysis([str(here / "launch.py")], pathex=[str(tools)], datas=datas)
archive = PYZ(analysis.pure)
executable = EXE(
    archive, analysis.scripts, [], exclude_binaries=True,
    name="HUG Bundle Preparer", console=False, upx=False,
)
bundle = COLLECT(
    executable, analysis.binaries, analysis.datas,
    upx=False, name="HUG Bundle Preparer",
)
