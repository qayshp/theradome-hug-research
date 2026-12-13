"""Catalogue coverage and identity checks that also run without an assembler."""
from hashlib import sha256
import re
import unittest

from model.tools.build_volume_settings import HOOKS
from model.tools.symbols import (ORIGINAL, OVERLAY, SOURCE, check_evidence,
                                 find, lines, read, stock_records, validate)


class SymbolCatalogue(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = read("index.json")
        cls.rows = cls.data["symbols"]

    def one(self, query, **options):
        rows = list(find(self.rows, query, **options))
        self.assertEqual(len(rows), 1, query)
        return rows[0]

    def test_authored_records_and_evidence(self):
        validate(read("program.json") + read("memory.json"))
        check_evidence(self.data["level_evidence"])
        for row in self.rows:
            self.assertTrue(row.get("source") or row.get("evidence"))
            self.assertIn(row["confidence"], {"observed", "inferred", "unknown"})

    def test_image_identity_and_coverage(self):
        self.assertEqual(self.data["hex_sha256"]["stock"], sha256(ORIGINAL.read_bytes()).hexdigest())
        self.assertEqual(self.data["hex_sha256"]["volume"],
                         "f8b3a0e4828560ea2ca38e48c1a8ebf2de6105dc551f8d9a9d3378a58bf03396")
        for path, image in ((SOURCE, "stock"), (OVERLAY, "volume")):
            labels = re.findall(r"^(\w+):", path.read_text(encoding="utf-8"), re.M)
            catalogued = [row["label"] for row in self.rows if row["image"] == image and "label" in row]
            self.assertCountEqual(catalogued, labels)
        equates = re.findall(r"^(\w+)\s+equ\s+", OVERLAY.read_text(encoding="utf-8"), re.M)
        self.assertCountEqual([r["overlay_equ"]["name"] for r in self.rows if "overlay_equ" in r], equates)
        hooks = [(int(r["address"], 16), r["hook_bytes"]) for r in self.rows if "hook_bytes" in r]
        self.assertCountEqual(hooks, HOOKS)

    def test_all_stock_sources_point_to_their_actual_byte_address(self):
        text = lines(SOURCE)
        for row in self.rows:
            if row["image"] == "stock":
                line = int(row["source"].split("#L")[1])
                self.assertEqual(text[line - 1].split(";")[-1].strip(), row["address"][2:])
        self.assertEqual(self.one("dispatch_periodic_state")["address"], "0x5FD4")

    def test_same_address_different_images(self):
        stock = self.one("0x74ec", image="stock")
        volume = self.one("0x74ec", image="volume")
        self.assertEqual(stock["name"], "select_loud")
        self.assertEqual(volume["name"], "volume_index_gain")
        self.assertEqual(stock, self.one("loc_74ec"))
        self.assertIn("bz@0x7504", stock["incoming"])
        self.assertIn("rcall@0x750A", volume["incoming"])
        self.assertEqual(self.one("0x860A", image="stock")["confidence"], "unknown")

    def test_address_spaces_and_operand_units(self):
        self.assertEqual(self.one("0xC0", space="ram")["name"], "eeprom_write_slot")
        pref = self.one("0xC0", space="eeprom")
        self.assertEqual((pref["name"], pref["size"]), ("volume_preference", 1))
        self.assertEqual(pref["overlay_equ"]["value"], "0x60")
        self.assertEqual(self.one("preference_word"), pref)
        self.assertFalse(list(find(self.rows, "0xC0", space="eeprom", image="stock")))
        self.assertEqual(self.one("0x0C9", space="eeprom")["name"], "treatment_ring")
        self.assertEqual(self.one("eecon1_access")["address"], "0xF7F")
        self.assertEqual(self.one("selected_volume")["address"], "0x044")
        self.assertEqual(self.one("playback_gain")["address"], "0x2B9")

    def test_shift_direction_and_persistent_codes(self):
        levels = self.data["volume_levels"]
        self.assertEqual([(r["index"], r["name"], r["right_shifts"]) for r in levels],
                         [(0, "Loud", 0), (1, "Medium", 1), (2, "Soft", 3), (3, "Silent", 14)])
        for row in levels:
            i = row["index"]
            code = 0xC3 ^ (5 if i & 1 else 0) ^ (10 if i & 2 else 0)
            self.assertEqual(int(row["preference_byte"], 16), code)

    def test_reject_conflicting_or_misaligned_evidence(self):
        row = read("memory.json")[0]
        with self.assertRaisesRegex(ValueError, "overlapping"):
            validate([row, dict(row, name="overlap", aliases=[])])
        with self.assertRaisesRegex(ValueError, "invalid evidence line"):
            validate([dict(row, evidence=["model/rebuild.asm#L999999"])])
        with self.assertRaisesRegex(ValueError, "first evidence"):
            list(stock_records(({}, {0x1900: (9, "goto")}, {}, {}), [read("program.json")[0]]))
