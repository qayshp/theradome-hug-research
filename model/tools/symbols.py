"""Build and query the read-only LH40 firmware symbol catalogue."""
import argparse
from collections import Counter, defaultdict
from functools import lru_cache
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile

from .build_volume_settings import HOOKS, SOURCE as OVERLAY, STOCK_SHA256, archive_layout, merge
from .rebuild import ORIGINAL, ROOT, SOURCE, TARGETS, load_hex

DIRECTORY = ROOT / "model/symbols"
INDEX = DIRECTORY / "index.json"
SPACES = ("program", "ram", "sfr", "eeprom")
IMAGES = ("stock", "volume")
# gpasm 1.4 lists byte addresses in columns 1–6 and source lines in 23–27.
ADDRESS_LINE = re.compile(r"^([0-9A-F]{6}) .{15}([0-9]{5}) ")
ANCHOR = re.compile(r"([\w./-]+)#L([1-9]\d*)(?:-L([1-9]\d*))?")
SYMBOL = re.compile(r"[a-z_][a-z0-9_]*")


def read(name):
    return json.loads((DIRECTORY / name).read_text(encoding="utf-8"))


@lru_cache(maxsize=None)
def lines(path):
    return path.read_text(encoding="utf-8").splitlines()


def reference(path, line):
    return f"{path.relative_to(ROOT).as_posix()}#L{line}"


def check_evidence(links):
    if not isinstance(links, list) or not links:
        raise ValueError("missing evidence")
    for link in links:
        match = ANCHOR.fullmatch(link)
        if not match:
            raise ValueError(f"invalid evidence link {link}")
        file, start, end = match.groups()
        path = ROOT / file
        if not path.resolve().is_relative_to(ROOT) or not path.is_file():
            raise ValueError(f"missing evidence file {file}")
        if not int(start) <= int(end or start) <= len(lines(path)):
            raise ValueError(f"invalid evidence line {link}")


def validate(entries):
    """Check authored records independently of the PIC toolchain."""
    names, occupied = set(), set()
    for entry in entries:
        space, name = entry["space"], entry["name"]
        image = entry.get("image", "stock" if space == "program" else "both")
        aliases = entry.get("aliases", [])
        if space not in SPACES or image not in (*IMAGES, "both"):
            raise ValueError(f"invalid space or image for {name}")
        if not isinstance(aliases, list) or not all(SYMBOL.fullmatch(n) for n in [name, *aliases]):
            raise ValueError(f"invalid name or aliases for {name}")
        if not entry["description"].strip() or entry["confidence"] not in ("observed", "inferred", "unknown"):
            raise ValueError(f"invalid description or confidence for {name}")
        check_evidence(entry["evidence"])
        address = int(entry["address"], 16)
        if entry["address"] != (f"0x{address:04X}" if space == "program" else f"0x{address:03X}"):
            raise ValueError(f"invalid byte address spelling at {name}")
        size = entry.get("size", 1)
        if not isinstance(size, int) or size < 1:
            raise ValueError(f"invalid byte width for {name}")
        if space == "program" and (address % 2 or image != "stock"):
            raise ValueError(f"invalid stock program address for {name}")
        if not 0 <= address < address + size <= (0x10000 if space == "program" else 0x1000):
            raise ValueError(f"out of range for {name}")
        for variant in (IMAGES if image == "both" else (image,)):
            for alias in [name, *aliases]:
                key = variant, space, alias
                if key in names:
                    raise ValueError(f"duplicate symbol {key}")
                names.add(key)
            for byte in range(address, address + size):
                key = variant, space, byte
                if key in occupied:
                    raise ValueError(f"overlapping address at {name}")
                occupied.add(key)


def assemble(gpasm, path, directory):
    """Use actual gpasm addresses, including operands of two-word instructions."""
    output = directory / (path.stem + ".hex")
    subprocess.run([gpasm, "-o", str(output), str(path)], check=True, cwd=directory)
    locations = {}
    for line in output.with_suffix(".lst").read_text(encoding="utf-8").splitlines():
        match = ADDRESS_LINE.match(line)
        if match:
            locations[int(match[2])] = int(match[1], 16)
    if not locations:
        raise ValueError("unrecognized gpasm listing format")
    return load_hex(output), locations


def listing(path, locations):
    labels, instructions, constants = {}, {}, {}
    incoming = defaultdict(list)
    for number, raw in enumerate(lines(path), 1):
        text, _, note = raw.partition(";")
        code = text.strip()
        if not code:
            continue
        op, *args = code.split()
        if args and args[0] == "equ":
            name, _, value = code.split()
            constants[name] = (int(value, 0), number)
            continue
        if op in {"org", "processor", "radix", "end"}:
            continue
        if number not in locations:
            raise ValueError(f"no listing address for {reference(path, number)}")
        pc = locations[number]
        if code.endswith(":"):
            labels[pc] = (code[:-1], number, note.strip())
            continue
        if path == SOURCE and int(note.strip(), 16) != pc:
            raise ValueError(f"stock address comment drift at {reference(path, number)}")
        if op in TARGETS:
            target = args[0].rstrip(",")
            incoming[target].append(f"{op}@0x{pc:04X}")
        instructions[pc] = (number, code)
    targets = {name for name, _, _ in labels.values()} | set(constants)
    if set(incoming) - targets:
        raise ValueError(f"unknown branch targets {set(incoming) - targets}")
    return labels, instructions, constants, incoming


def stock_records(stock_listing, authored):
    labels, words, _, incoming = stock_listing
    notes = {int(record["address"], 16): record for record in authored}
    for pc in sorted(labels.keys() | notes.keys()):
        if pc not in words:
            raise ValueError(f"stock symbol is not at an instruction or literal boundary {pc:#x}")
        line, _ = words[pc]
        source = reference(SOURCE, line)
        record = {"space": "program", "image": "stock", "address": f"0x{pc:04X}", "source": source}
        if pc in notes:
            record.update(notes[pc])
            if record["evidence"][0].split("-L")[0] != source:
                raise ValueError(f"first evidence must start at {source} for {record['name']}")
        if pc in labels:
            label, _, note = labels[pc]
            record["label"] = label
            if pc not in notes:
                if note:
                    raise ValueError(f"catalogue the annotated label {label} in program.json")
                record.update(name=label, confidence="unknown")
            if incoming[label]:
                record["incoming"] = incoming[label]
        yield record


def equate(name, value):
    # Keep encoded operands distinct from absolute addresses.
    if name == "preference_word":
        return "eeprom", value * 2
    if name.endswith("_access"):
        return "sfr", 0xF00 + value
    if name == "wreg_address":
        return "sfr", value
    if value < 0x1000:
        return "ram", value
    return "program", value


def overlay_records(locations, volume, memory, stock_words):
    labels, words, constants, incoming = listing(OVERLAY, locations)
    if set(volume["labels"]) != {name for name, _, _ in labels.values()}:
        raise ValueError("volume label metadata and assembly disagree")
    hooks = dict(HOOKS)
    for pc in sorted(labels.keys() | hooks.keys()):
        line, code = words[pc]
        record = {"space": "program", "image": "volume", "address": f"0x{pc:04X}",
                  "source": reference(OVERLAY, line), "confidence": "observed"}
        if pc in hooks:
            record["hook_bytes"] = hooks[pc]
        if pc in labels:
            name, label_line, _ = labels[pc]
            record.update(name=name, label=name, description=volume["labels"][name],
                          evidence=[reference(OVERLAY, label_line)])
            if incoming[name]:
                record["incoming"] = incoming[name]
        else:
            record.update(name=f"hook_{pc:04x}", description=" ".join(code.split()))
        yield record
    data = {(item["space"], int(item["address"], 16)): item for item in memory
            if item.get("image") != "stock"}
    for name, (value, line) in constants.items():
        space, pc = equate(name, value)
        if space == "program":
            if pc not in stock_words or pc in words:
                raise ValueError(f"expected an unchanged stock code target for {name}")
            record = {"space": space, "image": "volume", "address": f"0x{pc:04X}",
                      "source": reference(SOURCE, stock_words[pc][0]),
                      "name": name, "confidence": "observed"}
            if incoming[name]:
                record["incoming"] = incoming[name]
        else:
            record = data[space, pc]
        record["overlay_equ"] = {"name": name, "value": f"0x{value:X}", "source": reference(OVERLAY, line)}
        if space == "program":
            yield record


def build(gpasm):
    program, memory, volume = read("program.json"), read("memory.json"), read("volume.json")
    validate(program + memory)
    check_evidence(volume["evidence"])
    if hashlib.sha256(ORIGINAL.read_bytes()).hexdigest() != STOCK_SHA256:
        raise ValueError("unknown stock HEX")
    with tempfile.TemporaryDirectory() as tmp:
        stock, stock_lines = assemble(gpasm, SOURCE, Path(tmp))
        overlay, overlay_lines = assemble(gpasm, OVERLAY, Path(tmp))
    if stock != load_hex(ORIGINAL):
        raise ValueError("stock build differs from archived application")
    updated = archive_layout(merge(stock, overlay))
    fingerprints = {"stock": STOCK_SHA256, "volume": hashlib.sha256(updated).hexdigest()}
    stock_listing = listing(SOURCE, stock_lines)
    records = list(stock_records(stock_listing, program))
    records.extend(overlay_records(overlay_lines, volume, memory, stock_listing[1]))
    for item in memory:
        item.setdefault("image", "both")
    records.extend(memory)
    keys = [(item["image"], item["space"], item["address"]) for item in records]
    if len(set(keys)) != len(records):
        raise ValueError("duplicate symbol location in assembled catalogue")
    records.sort(key=lambda item: (item["space"], int(item["address"], 16), item["image"]))
    return {"schema_version": 1, "hex_sha256": fingerprints, "volume_levels": volume["levels"],
            "level_evidence": volume["evidence"], "symbols": records}


def encode(data):
    # One searchable line per record for meaningful diffs, without gpasm timestamps.
    header = json.dumps({k: v for k, v in data.items() if k != "symbols"}, indent=2)
    body = ",\n".join("    " + json.dumps(entry, ensure_ascii=False) for entry in data["symbols"])
    return (header[:-2] + ',\n  "symbols": [\n' + body + "\n  ]\n}\n").encode("utf-8")


def find(entries, query, space=None, image=None):
    needle = query.casefold()
    for record in entries:
        if space and space != record["space"]:
            continue
        if image and record["image"] not in (image, "both"):
            continue
        start = int(record["address"], 16)
        if needle.startswith("0x"):
            if start <= int(needle, 16) < start + record.get("size", 1):
                yield record
        else:
            keys = [record["name"], record.get("label", ""), *record.get("aliases", []),
                    record.get("overlay_equ", {}).get("name", "")]
            if any(needle in key.casefold() for key in keys):
                yield record


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_subparsers(dest="action", required=True)
    for action in ("check", "build"):
        command = actions.add_parser(action, help="verify or regenerate index.json using gpasm")
        command.add_argument("--gpasm", default="gpasm")
    search = actions.add_parser("find", help="search the checked-in index by name or 0x byte address")
    search.add_argument("query")
    search.add_argument("--space", choices=SPACES)
    search.add_argument("--image", choices=IMAGES)
    actions.add_parser("stats")
    args = parser.parse_args()
    if args.action == "find":
        if args.query.lower().startswith("0x") and not re.fullmatch("0[xX][0-9A-Fa-f]+", args.query):
            parser.error("use a hexadecimal byte address such as 0x74EC")
        records = list(find(read("index.json")["symbols"], args.query, args.space, args.image))
        print(json.dumps(records, indent=2, ensure_ascii=False))
        return 0 if records else 1
    if args.action == "stats":
        data = read("index.json")
    else:
        data = build(args.gpasm)
        payload = encode(data)
        if args.action == "build":
            INDEX.write_bytes(payload)
        elif INDEX.read_bytes() != payload:
            raise SystemExit("Stale symbol index. Run python -B -m model.tools.symbols build and review the diff.")
    print(json.dumps(Counter(item["space"] for item in data["symbols"]), sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
