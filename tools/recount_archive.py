"""Recount saved Common Crawl JSON Lines batches offline. See docs/research-evidence.md."""

import argparse
import json
from pathlib import Path
import re


# Preserve the original screen, including the extension and path boundaries.
HIT = re.compile(
    r"/hug(?:[/?.]|$)|firmware|hugapplication|\.(exe|zip|hex|bin|srec|dfu|uf2|ihex|elf)(?:[?#]|$)",
    re.IGNORECASE,
)


def recount(paths):
    successes = {}
    failed = set()
    for path in paths:
        with path.open(encoding="utf-8-sig") as lines:
            for number, line in enumerate(lines, 1):
                batch = json.loads(line)
                collection = batch["collection"]
                if "error" in batch:
                    failed.add(collection)
                    continue
                # Order can vary between retries. Preserve repeated captures.
                urls = sorted(row["url"] for row in batch["urls"])
                if successes.setdefault(collection, urls) != urls:
                    raise ValueError(f"{path.name}:{number}: different URL sets for {collection}")

    matches = {url for urls in successes.values() for url in urls if HIT.search(url)}
    return {
        "collections_read": len(successes),
        "unavailable": sorted(failed.difference(successes)),
        "rows": sum(map(len, successes.values())),
        "distinct_matches": len(matches),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("batches", type=Path, nargs="+")
    print(json.dumps(recount(parser.parse_args().batches), indent=2))
