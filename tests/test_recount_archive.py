"""Synthetic inputs for the offline Common Crawl recount."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from tools.recount_archive import recount


class ArchiveRecountTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.directory = Path(temp.name)

    def batch(self, name, *rows):
        path = self.directory / name
        path.write_text("".join(json.dumps(row) + "\n" for row in rows), encoding="utf-8-sig")
        return path

    def test_retries_are_order_independent_and_capture_duplicates_count(self):
        landing = {"url": "https://example.org/hug"}
        unrelated = {"url": "https://example.org/hugging"}
        earlier = self.batch("early.jsonl", {"collection": "A", "error": "timeout"},
                             {"collection": "B", "urls": [landing, unrelated, landing]},
                             {"collection": "C", "error": "timeout"})
        retry = self.batch("retry.jsonl", {"collection": "B", "urls": [landing, landing, unrelated]},
                           {"collection": "A", "urls": [{"url": "https://example.org/F.HEX?v=2"}]})
        expected = {"collections_read": 2, "unavailable": ["C"], "rows": 4, "distinct_matches": 2}
        self.assertEqual(recount([earlier, retry]), expected)
        self.assertEqual(recount([retry, earlier]), expected)

    def test_conflicting_successes_cannot_silently_replace_each_other(self):
        path = self.batch("mixed.jsonl", {"collection": "A", "urls": []},
                          {"collection": "A", "urls": [{"url": "https://example.org/hug"}]})
        with self.assertRaisesRegex(ValueError, "different URL sets"):
            recount([path])
