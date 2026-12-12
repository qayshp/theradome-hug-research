"""Run the assembled volume settings overlay against modeled PIC18 peripherals."""
import argparse
from copy import deepcopy
from hashlib import sha256
from itertools import product
from pathlib import Path

from tools.build_volume_settings import APPLICATION_END, APPLICATION_START, HOOKS, archive_layout
from tools.rebuild import ORIGINAL, load_hex
from voice_check import Runner, Voice


PREFERENCE = 0xC0
CODES = (0xC3, 0xC6, 0xC9, 0xCC)
GAINS = (0, 1, 3, 14)
REPORT_TICKS = (0, 1, 29, 30, 148, 149, 150, 298, 299, 300, 448, 449, 450, 599, 600, 65535)
STOCK_AUTOMATIC_TICKS = {149, 299, 449}
WARNING_BUILD_SHA256 = "aef971a11b97101bdeee421517cab60e516df8bf0b1ff65c81ff054c8e2f2cfd"
CYCLE_MODES = (0, 4, 5, 7, 8, 9, 0x12, 0x19)
COUNT_READOUT_MODES = (0, 1, 2, 3, 6, 0x0A, 0x0B, 0x0C, 0x0D, 0x0F, 0x10, 0x14, 0x15, 0x1A)


class Trace(Runner):
    """Model EEPROM at the archived helper boundaries and capture speech requests."""

    def __init__(self, image, eeprom, mode=7, index=0, gain=0, baseline=None):
        super().__init__(image, Voice(index, gain, mode, 123))
        self.eeprom = eeprom
        self.baseline = baseline
        self.writes = []
        self.reads = []
        self.speech = []
        self.player_registers = []
        self.eeprom_busy_reads = 0
        self.ram[0xFF2] = 0x80
        self.ram[0x2A0] = gain  # set by the subsystem check before ordinary speech

    def run(self, pc, stop=None):
        if self.baseline is None:
            return super().run(pc, stop)

        # Replay this segment from identical RAM, registers and peripheral state.
        reference = deepcopy(self, {id(self.image): self.baseline, id(self.baseline): self.baseline})
        Runner.run(reference, pc, stop)
        super().run(pc, stop)
        for field, value in vars(self).items():
            if field in ("image", "baseline"):
                continue
            reference_value = vars(reference)[field]
            if value != reference_value:
                if field == "ram":
                    offsets = [hex(i) for i, (a, b) in enumerate(zip(reference_value, value)) if a != b]
                    raise AssertionError(f"a99c969 mismatch at 0x{pc:04X}: RAM differs at {offsets}")
                raise AssertionError(
                    f"a99c969 mismatch at 0x{pc:04X}: {field}: {reference_value!r} != {value!r}"
                )

    def record_playback(self):
        enabled = bool(self.ram[0x27C] & 4)
        self.speech.append(("clip", self.pair(0x81), self.ram[0x2B9]))
        self.player_registers.append((self.w, self.bank, self.status, enabled))
        return enabled

    def read(self, address):
        if address == 0xF7F and self.eeprom_busy_reads:
            self.eeprom_busy_reads -= 1
            if not self.eeprom_busy_reads:
                self.ram[address] &= ~0x02
        return super().read(address)

    def peripheral(self, pc):
        if pc == 0xD3F8 and self.pair(0x66) == PREFERENCE // 2:
            self.reads.append(PREFERENCE)
            low = self.eeprom.get(PREFERENCE, 0xFF)
            high = self.eeprom.get(PREFERENCE + 1, 0xFF)
            self.putpair(0x66, low | high << 8)
            self.w, self.bank = high, 2
            return True
        if pc == 0xD6CE and self.pair(0xC0) == 0x1F4:
            self.write_word(0x3E8, self.pair(0xC2))
            self.w, self.bank = self.ram[0xC3], 0
            self.ram[0xFF2] |= 0x80  # original startup revision writer
            return True
        if pc == 0xD80A:
            assert self.pair(0xF62) == PREFERENCE
            assert self.ram[0xF7F] & 0xC6 == 0x04
            assert self.ram[0xFF2] & 0x80 == 0
            value = self.ram[0xF61]
            self.eeprom[PREFERENCE] = value
            self.writes.append((PREFERENCE, value))
            self.ram[0xF7F] |= 0x02
            self.eeprom_busy_reads = 2
            self.w = 0xAA
            return True
        if pc == 0xC8DE:  # idle-hold peripheral boundary
            return True
        if pc == 0xA4C0:
            self.speech.append(("number", self.pair(0xC8), self.ram[0x2B9]))
        if pc == 0x94F2:
            self.record_playback()
        return super().peripheral(pc)

    def write_word(self, start, word):
        for offset, value in enumerate(word.to_bytes(2, "little")):
            self.eeprom[start + offset] = value
            self.writes.append((start + offset, value))

    def restart(self):
        # Stock startup has cleared selection/gain and prepared this write.
        self.putpair(0xC0, 0x1F4)
        self.putpair(0xC2, 126)
        self.run(0x5358, 0x535C)

    def press(self, mode, event):
        self.ram[0xF3], self.w = event, mode
        self.run(0x7082)


class PromptTrace(Trace):
    """Capture speech arguments while running the stock counted-message logic."""

    def __init__(self, image, mode, index, gain, audio_enabled, completed=0, baseline=None):
        super().__init__(image, dict(enumerate(completed.to_bytes(2, "little"))),
                         mode=mode, index=index, gain=gain, baseline=baseline)
        self.ram[0x27C] = 4 if audio_enabled else 0

    def peripheral(self, pc):
        if pc == 0xD3F8 and self.pair(0x66) == 0:
            self.reads.append(0)
            low, high = self.eeprom[0], self.eeprom[1]
            self.putpair(0x66, low | high << 8)
            self.w, self.bank = high, 2
            return True
        if pc == 0xD6CE and self.pair(0xC0) == 0:
            self.write_word(0, self.pair(0xC2))
            self.w, self.bank = self.ram[0xC3], 0
            return True
        if pc != 0x94F2:
            return super().peripheral(pc)
        if not self.record_playback():
            return False  # execute the player's disabled-audio return
        Runner.peripheral(self, pc)
        # Exercise preservation of the result registers at the playback boundary.
        self.w, self.bank, self.status = 0xA6, 1, 5
        return True


def linear(image):
    program = bytearray(65536)
    for address, value in image.items():
        program[address] = value
    return program


def check_restart(candidate, baseline=None):
    for code in range(256):
        eeprom = {PREFERENCE: code, PREFERENCE + 1: 0x57}
        pic = Trace(candidate, eeprom, baseline=baseline)
        pic.restart()
        index = CODES.index(code) if code in CODES else 0
        assert (pic.ram[0x44], pic.ram[0x2B9]) == (index, GAINS[index]), code
        assert pic.reads == [PREFERENCE]
        assert pic.writes == [(0x3E8, 126), (0x3E9, 0)]
        assert (eeprom[PREFERENCE], eeprom[PREFERENCE + 1]) == (code, 0x57)
    return 256


def check_cycle(candidate, baseline=None):
    eeprom = {PREFERENCE + 1: 0x57}
    count = 0
    for mode in CYCLE_MODES:
        for step in range(8):
            pic = Trace(candidate, eeprom, mode=mode, baseline=baseline)
            pic.restart()
            assert pic.ram[0x44] == step % 4
            pic.writes.clear()
            pic.press(mode, 5)
            index = (step + 1) % 4
            assert (pic.ram[0x44], pic.ram[0x2B9]) == (index, GAINS[index])
            assert pic.speech == [("clip", 0x31, GAINS[index])]
            assert pic.writes == [(PREFERENCE, CODES[index])]
            assert pic.ram[0xFF2] & 0x80
            assert not pic.ram[0xF7F] & 0x06
            count += 1
    assert eeprom[PREFERENCE + 1] == 0x57
    return count


def check_announcements(original, candidate, baseline=None):
    count = 0
    for mode, index, gain, ticks in product((7, 8), range(4), GAINS, REPORT_TICKS):
        for automatic in (False, True):
            if automatic and mode != 7:
                continue
            stock = Trace(original, {}, mode=mode, index=index, gain=gain)
            patched = Trace(candidate, {}, mode=mode, index=index, gain=gain, baseline=baseline)
            for pic in (stock, patched):
                pic.putpair(0x26F, ticks)
                if automatic:
                    pic.run(0x5E24, 0x5E2A)
                else:
                    pic.press(mode, 2)
            if not automatic or ticks in STOCK_AUTOMATIC_TICKS:
                number = ticks // 30 + 1
                stock_gain = gain if automatic else 0
                assert stock.speech == [("number", number, stock_gain), ("clip", 0x2D, stock_gain)]
                assert patched.speech == [("number", number, GAINS[index]), ("clip", 0x2D, GAINS[index])]
            else:
                assert stock.speech == patched.speech == []
            assert patched.ram == stock.ram, (mode, index, gain, ticks, automatic)
            assert not patched.reads and not patched.writes
            count += 1
    return count


def check_holds(original, candidate, baseline=None):
    count = 0
    for mode, index, gain in product((5, 7, 8), range(4), GAINS):
        stock = Trace(original, {}, mode=mode, index=index, gain=gain)
        patched = Trace(candidate, {}, mode=mode, index=index, gain=gain, baseline=baseline)
        stock.press(mode, 3)
        patched.press(mode, 3)
        assert patched.ram[0x44] == index
        if mode == 5:
            assert stock.ram[0x44] == 0
            stock.ram[0x44] = index
        assert patched.ram == stock.ram and patched.speech == stock.speech
        assert patched.slot7 == stock.slot7
        assert not patched.reads and not patched.writes
        count += 1
    return count


def check_prompt_result(stock, patched, sequence, gain, expected):
    assert stock.speech == [(kind, value, gain) for kind, value in sequence]
    assert patched.speech == [(kind, value, expected) for kind, value in sequence]
    assert patched.player_registers == stock.player_registers
    assert patched.ram == stock.ram
    assert (patched.w, patched.bank, patched.status) == (stock.w, stock.bank, stock.status)
    assert patched.reads == stock.reads and patched.writes == stock.writes
    assert patched.eeprom == stock.eeprom


def check_ready_prompts(original, candidate, baseline=None):
    # The three clips are split between the first two waiting-for-treatment passes.
    paths = ((0x5DB6, (0x2E, 0x27)), (0x5DDA, (0x20,)))
    count = 0
    for (address, clips), index, gain, enabled in product(paths, (0, 1, 2, 3, 4, 255), GAINS, (False, True)):
        stock = PromptTrace(original, 4, index, gain, enabled)
        patched = PromptTrace(candidate, 4, index, gain, enabled, baseline=baseline)
        for pic in (stock, patched):
            pic.run(address, 0x5DCE)
        expected = GAINS[index] if index < len(GAINS) else gain
        check_prompt_result(stock, patched, [("clip", clip) for clip in clips], gain, expected)
        assert not patched.reads and not patched.writes
        count += 1
    return count


def check_pause_prompts(original, candidate, baseline=None):
    paths = ((0x5EAC, 0x5D4C, (0x20,)), (0x5E8E, 0x5DAE, (0x27, 0x2A)))
    count = 0
    for (address, stop, clips), index, gain, enabled in product(
            paths, (0, 1, 2, 3, 4, 255), GAINS, (False, True)):
        stock = PromptTrace(original, 8, index, gain, enabled)
        patched = PromptTrace(candidate, 8, index, gain, enabled, baseline=baseline)
        for pic in (stock, patched):
            pic.bank = 2
            pic.run(address, stop)
        expected = GAINS[index] if index < len(GAINS) else gain
        check_prompt_result(stock, patched, [("clip", clip) for clip in clips], gain, expected)
        assert not patched.reads and not patched.writes
        count += 1
    return count


def check_count_prompts(original, candidate, baseline=None):
    # Enter after the readiness check or after completion logging and shutdown.
    paths = ((0x5D84, 0x5D9E, 4, 0x24), (0x5F14, 0x5F2E, 0x0C, 0x23))
    count = 0
    for (address, stop, mode, phrase), variant, index, gain, enabled, completed in product(
            paths, (0, 2), (0, 1, 2, 3, 4, 255), GAINS, (False, True), (0, 12, 255, 65535)):
        stock = PromptTrace(original, mode, index, gain, enabled, completed)
        patched = PromptTrace(candidate, mode, index, gain, enabled, completed, baseline=baseline)
        for pic in (stock, patched):
            pic.ram[0x2B8] = variant
            pic.bank = 2
            pic.run(address, stop)
        number = 0 if completed == 65535 else completed
        if phrase == 0x24:
            number += 1
        sequence = [("clip", 0x27), ("number", number), ("clip", phrase)]
        if variant == 2:
            if phrase == 0x24:
                sequence.append(("clip", 0x35))
            else:
                sequence.insert(0, ("clip", 0x34))
        expected = GAINS[index] if index < len(GAINS) else gain
        check_prompt_result(stock, patched, sequence, gain, expected)
        assert patched.reads == [0]
        assert patched.writes == ([(0, 0), (1, 0)] if completed == 65535 else [])
        count += 1
    return count



class StatusTrace(PromptTrace):
    """Exercise archived status and stop dispatch with modeled device boundaries."""

    def __init__(self, image, mode, index, gain, enabled, sensors=None, baseline=None):
        super().__init__(image, mode, index, gain, enabled, baseline=baseline)
        self.ram[0x2B5] = mode
        self.sensor_results = {0x9302: 4, 0xADB6: 9, 0x7D4C: 0x0C, 0x8F06: 0x0E}
        self.sensor_results.update(sensors or {})
        self.device_calls = []
        for slot in range(1, 9):
            self.eeprom[slot * 2] = 0x34
            self.eeprom[slot * 2 + 1] = 0x12

    def peripheral(self, pc):
        if pc in self.sensor_results:
            self.device_calls.append((pc, self.w))
            self.w, self.bank = self.sensor_results[pc], 2
            self.z(self.w)
            return True
        if pc == 0xD358:  # timer expired while waiting
            self.carry(True)
            return True
        if pc in (0x9C4C, 0x9FD2, 0xBF0E, 0xC5B8, 0xC8DE, 0xD1B0, 0xD9F8, 0xDD94):
            self.device_calls.append((pc, self.w))
            return True
        if pc == 0xD3F8 and 1 <= self.pair(0x66) <= 8:
            address = self.pair(0x66) * 2
            self.reads.append(address)
            low, high = self.eeprom[address], self.eeprom[address + 1]
            self.putpair(0x66, low | high << 8)
            self.w, self.bank = high, 2
            return True
        if pc == 0xD6CE and 1 <= self.pair(0xC0) <= 8:
            self.write_word(self.pair(0xC0) * 2, self.pair(0xC2))
            self.w, self.bank = self.ram[0xC3], 0
            return True
        return super().peripheral(pc)


def check_status_outcome(stock, patched, stock_clips, patched_clips):
    assert stock.speech == stock_clips
    assert patched.speech == patched_clips
    assert patched.player_registers == stock.player_registers
    assert patched.ram == stock.ram
    assert (patched.w, patched.bank, patched.status) == (stock.w, stock.bank, stock.status)
    assert patched.reads == stock.reads and patched.writes == stock.writes
    assert patched.eeprom == stock.eeprom and patched.device_calls == stock.device_calls


def check_status_announcements(original, candidate, baseline=None):
    # Explicit stock clip order at both voice layouts, including shared fragments.
    battery_low = ((0x2C, 0x21), (0x36, 0x2C, 0x32, 0x33))
    battery_fault = ((0x1F, 0x21), (0x1F, 0x32, 0x33))
    battery_high = ((0x21, 0x22, 0x1F), (0x32, 0x22, 0x1F))
    temp_low = ((0x1E, 0x2C), (0x36, 0x1E, 0x2C))
    temp_high = ((0x2C, 0x1E, 0x22), (0x36, 0x2C, 0x1E, 0x22))
    core_fault = (0x26, 0x1F)
    temperature_stop = (0x1F, 0x1E, 0x22)
    laser_fault = (0x25, 0x1F)
    # name, sensor statuses, continuation permitted, initial warning flags,
    # advisory clips by variant, fault clips, and fault-counter slot.
    cases = (
        ("nominal", {}, False, 0, ((), ()), ((), ()), None),
        ("battery depleted", {0x9302: 1}, True, 0, ((), ()), ((0x26, 0xFF),) * 2, 2),
        ("battery low cutoff", {0x9302: 2}, True, 0, ((), ()), battery_fault, 2),
        ("battery low blocks readiness", {0x9302: 3}, False, 0, ((), ()), battery_fault, 3),
        ("battery low advisory", {0x9302: 3}, True, 0, battery_low, ((), ()), None),
        ("battery low already announced", {0x9302: 3}, True, 0x20, ((), ()), ((), ()), None),
        ("battery high cutoff", {0x9302: 6}, True, 0, ((), ()), battery_high, 1),
        ("core undervoltage", {0xADB6: 7}, True, 0, ((), ()), (core_fault,) * 2, 4),
        ("core overvoltage", {0xADB6: 8}, True, 0, ((), ()), (core_fault,) * 2, 4),
        ("temperature low advisory", {0x7D4C: 0x0D}, True, 0, temp_low, ((), ()), None),
        ("temperature high advisory", {0x7D4C: 0x0B}, True, 0, temp_high, ((), ()), None),
        ("temperature already announced", {0x7D4C: 0x0B}, True, 0x10, ((), ()), ((), ()), None),
        ("temperature blocks readiness", {0x7D4C: 0x0B}, False, 0, ((), ()), (temperature_stop,) * 2, 5),
        ("temperature stop", {0x7D4C: 0x0A}, True, 0, ((), ()), (temperature_stop,) * 2, 5),
        ("temperature low cutoff", {0x7D4C: 0x0E}, True, 0, ((), ()), ((0x1E, 0x1F),) * 2, 5),
        ("laser feedback", {0x8F06: 0x0F}, True, 0, ((), ()), (laser_fault,) * 2, 6),
        ("battery advisory then core fault", {0x9302: 3, 0xADB6: 7}, True, 0, battery_low, (core_fault,) * 2, 4),
        ("battery advisory then laser fault", {0x9302: 3, 0x8F06: 0x0F}, True, 0, battery_low, (laser_fault,) * 2, 6),
        ("battery advisory then temperature stop", {0x9302: 3, 0x7D4C: 0x0A},
         True, 0, battery_low, (temperature_stop,) * 2, 5),
    )
    count = 0
    for case, variant, index, gain, enabled in product(cases, (0, 2), (0, 1, 2, 3, 4, 255), GAINS, (False, True)):
        name, sensors, allow, flags, advisory, faults, counter = case
        advisory, faults = advisory[variant == 2], faults[variant == 2]
        mode = 7 if allow else 4
        stock = StatusTrace(original, mode, index, gain, enabled, sensors)
        patched = StatusTrace(candidate, mode, index, gain, enabled, sensors, baseline=baseline)
        for pic in (stock, patched):
            pic.ram[0x2B8] = variant
            pic.ram[0x27C] |= allow
            pic.ram[0x27B] = flags
            pic.run(0x80BA)
        selected = GAINS[index] if index < len(GAINS) else 0
        stock_clips = [("clip", clip, 0) for clip in advisory + faults]
        patched_clips = (
            [("clip", clip, selected) for clip in advisory]
            + [("clip", clip, min(selected, GAINS[2])) for clip in faults]
        )
        try:
            check_status_outcome(stock, patched, stock_clips, patched_clips)
            assert patched.status & 1 == (counter is None)
            assert patched.ram[0x44] == index and patched.ram[0x2B9] == gain
            assert patched.ram[0x2B4] == (0x0B if sensors.get(0x9302) == 1 else mode)
            assert patched.reads == ([] if counter is None else [counter * 2])
            expected_write = [] if counter is None else [(counter * 2, 0x35), (counter * 2 + 1, 0x12)]
            assert patched.writes == expected_write
        except AssertionError as error:
            raise AssertionError((name, variant, index, gain, enabled,
                                  stock.speech, patched.speech, patched_clips)) from error
        count += 1
    return count


def check_stop_prompts(original, candidate, baseline=None):
    # Verify the dispatch for a real long hold and for the three stock timeout paths.
    paths = ((4, None), (7, None), (8, None), (9, None),
             (4, 0x5D60), (8, 0x5E6C), (9, 0x5ECC))
    count = 0
    for (mode, timeout), index, gain, enabled in product(paths, (0, 1, 2, 3, 4, 255), GAINS, (False, True)):
        stock = StatusTrace(original, mode, index, gain, enabled)
        patched = StatusTrace(candidate, mode, index, gain, enabled, baseline=baseline)
        for pic in (stock, patched):
            if timeout is None:
                pic.press(mode, 3)
            else:
                pic.bank = 2
                pic.run(timeout, 0x6056)
            assert pic.ram[0x2B4] == 0x0A
            pic.run(0x610C, 0x6504)
            assert pic.ram[0x2B5] == 0x0A and pic.ram[0x2B9] == 0
            pic.run(0x5F32, 0x5550)
        selected = GAINS[index] if index < len(GAINS) else 0
        stock.ram[0x2A0] = 0  # candidate reused the saved-gain scratch during playback
        check_status_outcome(
            stock, patched,
            [("clip", 0x27, 0), ("clip", 0x28, 0)],
            [("clip", 0x27, selected), ("clip", 0x28, selected)],
        )
        address = (7 if timeout is None else 8) * 2
        assert patched.reads == [address] and patched.writes == [(address, 0x35), (address + 1, 0x12)]
        count += 1
    return count


def check_failed_state_prompt(original, candidate, baseline=None):
    count = 0
    for variant, index, gain, enabled in product((0, 2), (0, 1, 2, 3, 4, 255), GAINS, (False, True)):
        stock = StatusTrace(original, 9, index, gain, enabled)
        patched = StatusTrace(candidate, 9, index, gain, enabled, baseline=baseline)
        for pic in (stock, patched):
            pic.ram[0x2B8] = variant
            pic.bank = 2
            pic.run(0x62DA, 0x6504)
        selected = GAINS[index] if index < len(GAINS) else 0
        if variant == 2:
            stock.ram[0x2A0] = 0  # candidate reused the saved-gain scratch during playback
            check_status_outcome(
                stock, patched, [("clip", 0x37, 0)],
                [("clip", 0x37, min(selected, GAINS[2]))],
            )
        else:
            check_status_outcome(stock, patched, [], [])
        assert not patched.reads and not patched.writes
        count += 1
    return count


def check_count_readout(original, candidate):
    # The default short-press route includes charged and charging states 1 and 2.
    count = 0
    for mode, variant, index, gain, enabled, completed in product(
            COUNT_READOUT_MODES, (0, 2), (0, 1, 2, 3, 4, 255), GAINS, (False, True), (0, 12, 255, 65535)):
        stock = PromptTrace(original, mode, index, gain, enabled, completed)
        patched = PromptTrace(candidate, mode, index, gain, enabled, completed)
        for pic in (stock, patched):
            pic.ram[0x2B8] = variant
            pic.press(mode, 2)
        number = 0 if completed == 65535 else completed
        selected = GAINS[index] if index < len(GAINS) else 0
        sequence = [("clip", 0x27), ("number", number), ("clip", 0x23)]
        # The overlay reuses this scratch byte while the button override is active.
        stock.ram[0x2A0] = 0
        check_prompt_result(stock, patched, sequence, 0, selected)
        assert (patched.ram[0x44], patched.ram[0x2B9]) == (index, gain)
        assert patched.reads == [0]
        assert patched.writes == ([(0, 0), (1, 0)] if completed == 65535 else [])
        count += 1
    return count


def check_feedback_gate(candidate, baseline):
    count = 0
    for mode, index, gain, enabled in product(CYCLE_MODES, range(4), GAINS, (False, True)):
        pic = PromptTrace(candidate, mode, index, gain, enabled, baseline=baseline)
        pic.press(mode, 5)
        selected = (index + 1) % 4
        assert pic.speech == [("clip", 0x31, GAINS[selected])]
        assert pic.player_registers[0][3] == enabled
        assert (pic.ram[0x44], pic.ram[0x2B9]) == (selected, GAINS[selected])
        assert pic.writes == [(PREFERENCE, CODES[selected])]
        count += 1
    return count


def main():
    if not __debug__:
        raise SystemExit("Volume checks require Python assertions. Remove -O, -OO and PYTHONOPTIMIZE.")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", type=Path)
    parser.add_argument("--compare-to", type=Path, help="verified HEX built from commit a99c969")
    args = parser.parse_args()
    baseline = None
    if args.compare_to:
        if sha256(args.compare_to.read_bytes()).hexdigest() != WARNING_BUILD_SHA256:
            parser.error("--compare-to must be the exact a99c969 warning build")
        baseline = linear(load_hex(args.compare_to))
    original, candidate = load_hex(ORIGINAL), load_hex(args.image)
    assert candidate.keys() == set(range(APPLICATION_START, APPLICATION_END))
    hooks = {a for start, size in HOOKS for a in range(start, start + size)}
    changed = {a for a in original if original[a] != candidate[a]}
    assert changed <= hooks
    assert all(changed.intersection(range(start, start + size)) for start, size in HOOKS)
    assert archive_layout(candidate) == args.image.read_bytes()
    before, after = linear(original), linear(candidate)
    checks = [
        ("restart value", check_restart(after, baseline)),
        ("double press and restart", check_cycle(after, baseline)),
        ("countdown and timing", check_announcements(before, after, baseline)),
        ("long press", check_holds(before, after, baseline)),
        ("ready prompt", check_ready_prompts(before, after, baseline)),
        ("pause reminder and resume prompts", check_pause_prompts(before, after, baseline)),
        ("numbered treatment start and completion prompts", check_count_prompts(before, after, baseline)),
        ("advisory and blocking status announcements", check_status_announcements(before, after, baseline)),
        ("manual and timeout stop prompts", check_stop_prompts(before, after, baseline)),
        ("supplemental failed-check prompt", check_failed_state_prompt(before, after, baseline)),
    ]
    if baseline is not None:
        checks.append(("double press with audio enabled and disabled", check_feedback_gate(after, baseline)))
    prior_checks = sum(count for _, count in checks)
    checks.append(("short-press completed-count readout", check_count_readout(before, after)))
    for name, count in checks:
        print(f"{name}: {count} passed")
    total = sum(count for _, count in checks)
    print(f"{total} instruction-level cases passed")
    if baseline is not None:
        print(f"{prior_checks} cases matched a99c969 at the modeled boundaries")
    print(f"{len(changed)} changed stock bytes across {len(HOOKS)} hooks")


if __name__ == "__main__":
    main()
