import assert from "node:assert/strict";
import test from "node:test";
import { importTreatments } from "../../web/history/serial.js";

const BANNER = "THERADOME LH80  -  BOARD TEST ******\n\rPress [?] for Menu...[ESC] to Exit\n\r";
const MENU = "THERADOME LH80  -  COMMAND MENU\n\r[D] Display EEPROM Parameters\n\r[V] View Treatment Log\n\r[ESC] Exit COM Mode\n\r";
const PARAMETERS = "\n\rERROR COUNTERS\n\r0 1\n\rPRODUCT CODE REVISION - 126\n\rBOOT LOADER REVISION - 6\n\rUPGRADE INSTALL DATE - 00/00/0000\n\r";
const TABLE = "****** TREATMENTS COMPLETED LOG ******\n\r# Date DOW Time Battery Temp(C) Laser Current(mA)\n\r------\n\r";
const ROW = "\t1\t05/08/2031\tTHU\t09:21:00\t4.00\t22.07\t10.48\n\r";

function simulatedPort(initial, responses) {
  let incoming;
  const encoder = new TextEncoder();
  function respond(text) {
    if (text === null) return incoming.close();
    // Split every response across reads to exercise serial chunk boundaries.
    const cut = Math.floor(text.length / 2);
    incoming.enqueue(encoder.encode(text.slice(0, cut)));
    incoming.enqueue(encoder.encode(text.slice(cut)));
  }
  return {
    sent: [],
    getInfo: () => ({usbVendorId: 0x0403, usbProductId: 0x6015}),
    async open(settings) {
      assert.deepEqual(settings, {baudRate: 57600, dataBits: 8, parity: "none", stopBits: 1, flowControl: "none"});
      this.readable = new ReadableStream({start(controller) { incoming = controller; if (initial) respond(initial); }});
      this.writable = new WritableStream({write: bytes => {
        const command = new TextDecoder().decode(bytes);
        this.sent.push(command);
        assert.ok(Object.hasOwn(responses, command), "unexpected serial transmission");
        if (responses[command] !== undefined) respond(responses[command]);
      }});
    },
    async setSignals(signals) {
      assert.deepEqual(signals, {dataTerminalReady: false, requestToSend: false});
    },
    async close() {
      assert.equal(this.readable.locked, false);
      assert.equal(this.writable.locked, false);
      this.closed = true;
    },
  };
}

const replies = {"?": MENU, D: PARAMETERS, V: TABLE + ROW, "\x1b": undefined};

test("fresh authorized import wakes, authenticates once and reads only history", async () => {
  const dummy = "TEST"; // Synthetic simulator value.
  const port = simulatedPort("", {...replies, "\r": "\x1b[HEnter Password - ", [dummy + "\r"]: BANNER});
  assert.deepEqual(await importTreatments(port, {login: dummy}), {completedCount: 1, rawLog: TABLE + ROW});
  assert.deepEqual(port.sent, ["\r", dummy + "\r", "?", "D", "V", "\x1b"]);
  assert.ok(port.closed);
});

test("an open session reads the zero-record ring without requesting login", async () => {
  const port = simulatedPort(BANNER, {...replies, D: PARAMETERS.replace("0 1", "0 -1"), V: TABLE});
  assert.deepEqual(await importTreatments(port), {completedCount: 0, rawLog: TABLE});
  assert.deepEqual(port.sent, ["?", "D", "V", "\x1b"]);
  assert.ok(port.closed);
});

test("a fresh session without a login transmits nothing after the prompt", async () => {
  const port = simulatedPort("Enter Password - ", {});
  await assert.rejects(importTreatments(port), /authorized helmet login/);
  assert.deepEqual(port.sent, []);
  assert.ok(port.closed);
});

test("partial or unrelated initial prompts never trigger a login or wake", async () => {
  for (const text of ["other terminal", "Enter Password -", "unexpected Enter Password - ", BANNER + "unrecognized prompt"]) {
    const port = simulatedPort(text, {});
    await assert.rejects(importTreatments(port, {login: "TEST"}), /recognized/);
    assert.deepEqual(port.sent, []);
    assert.ok(port.closed);
  }
});

test("an invalid or preterminated login never reaches the port", async () => {
  for (const login of ["ABCDE", "TES\n", "T\rST", "TEST\r", "\x1bEST", "abçd", "T"]) {
    const port = simulatedPort("\x1b[H\r\nEnter Password - ", {});
    await assert.rejects(importTreatments(port, {login}), /four printable/);
    assert.deepEqual(port.sent, []);
    assert.ok(port.closed);
  }
});

test("unsupported revision exits the recognized menu without reading history", async () => {
  const port = simulatedPort(BANNER, {...replies, D: PARAMETERS.replace("126", "125")});
  await assert.rejects(importTreatments(port), /supports application 126/);
  assert.deepEqual(port.sent, ["?", "D", "\x1b"]);
  assert.ok(port.closed);
});

test("disconnect in an incomplete history capture closes without sending Escape", async () => {
  const port = simulatedPort(BANNER, {...replies, V: null});
  await assert.rejects(importTreatments(port), /disconnected/);
  assert.deepEqual(port.sent, ["?", "D", "V"]);
  assert.ok(port.closed);
});

test("cancelling during the wake window closes streams without sending a login", async () => {
  const port = simulatedPort("", {});
  const cancellation = new AbortController();
  const result = importTreatments(port, {signal: cancellation.signal, login: "TEST", onStatus() { cancellation.abort(); }});
  await assert.rejects(result, {name: "AbortError"});
  assert.deepEqual(port.sent, []);
  assert.ok(port.closed);
});

test("a rejected login stops after the single supplied frame", async () => {
  const port = simulatedPort("Enter Password - ", {"TEST\r": "Enter Password - "});
  await assert.rejects(importTreatments(port, {login: "TEST"}), /did not confirm login/);
  assert.deepEqual(port.sent, ["TEST\r"]);
  assert.ok(port.closed);
});

test("refuses unknown USB IDs without opening the port", async () => {
  const port = simulatedPort(BANNER, replies);
  port.getInfo = () => ({});
  await assert.rejects(importTreatments(port), /FTDI/);
  assert.equal(port.readable, undefined);
});
