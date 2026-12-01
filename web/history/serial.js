// Only this FTDI bridge and the documented LH40 application path are supported.
const HELMET = {usbVendorId: 0x0403, usbProductId: 0x6015};
const BOARD = /THERADOME LH(?:40|80)[ \t]+-[ \t]+BOARD TEST[^\r\n]*[\r\n]+Press \[\?\] for Menu\.\.\.\[ESC\] to Exit[ \t\r\n]*$/;
const LOGIN = /(?:^|[\r\n])[ \t]*Enter Password - [ \t\r\n]*$/;
const CSI = /\x1b(?:\[[0-?]*[ -/]*[@-~]|H)/g;
const MENU_END = /\[ESC\] Exit COM Mode/;
const PARAMS_END = /(?:^|[\r\n])UPGRADE INSTALL DATE[ \t]*-[^\r\n]*[\r\n]/;
const TABLE = /\*+ TREATMENTS COMPLETED LOG \*+/;
const ROW = /^[ \t]*\d+[ \t]+\d{2}\/\d{2}\/\d{4}[ \t]+[A-Z]{3}[ \t]+\d{2}:\d{2}:\d{2}(?:[ \t]+\d{1,3}\.\d{2}){3}[ \t]*$/;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

export function chooseHelmetPort() {
  return navigator.serial.requestPort({filters: [HELMET]});
}

function completedCount(raw) {
  const field = /(?:^|[\r\n])ERROR COUNTERS\s+0[ \t]+(-?\d+)[ \t]*[\r\n]/.exec(raw);
  const count = field ? Number(field[1]) : NaN;
  if (!Number.isInteger(count) || count < -32768 || count > 65535) {
    throw new Error("The helmet returned an invalid completed-treatment count.");
  }
  if (count === -1 || count === 65535) return 0;
  return count < 0 ? count + 65536 : count;
}

function completeTable(text, expected) {
  const start = text.search(TABLE);
  if (start === -1) return false;
  const report = text.slice(start);
  if (!/Temp\(C\)[ \t]+Laser Current\(mA\)/.test(report) ||
      !/[\r\n]-{5,}[ \t]*[\r\n]/.test(report) || !/[\r\n]$/.test(report)) return false;
  return report.split(/[\r\n]+/).filter(line => ROW.test(line)).length === Math.min(expected, 50);
}

// One continuous reader prevents timeouts from leaving a read on the port that
// could silently consume the reply to the next command.
function openReader(port, signal) {
  const reader = port.readable.getReader();
  const decoder = new TextDecoder("latin1");
  let buffer = "";
  let lastByte = 0;
  let failure;
  const pump = (async () => {
    try {
      while (true) {
        const {done, value} = await reader.read();
        if (done) throw new Error("The helmet disconnected during the import.");
        if (!value.length) continue;
        buffer += decoder.decode(value);
        lastByte = performance.now();
        if (buffer.length > 65536) throw new Error("The helmet response was too large.");
      }
    } catch (error) {
      failure = error;
    }
  })();

  return {
    async receive(complete, timeout, quiet = 100) {
      const end = performance.now() + timeout;
      while (true) {
        signal?.throwIfAborted();
        if (failure) throw failure;
        const now = performance.now();
        const finished = now - lastByte >= quiet && complete(buffer);
        if (finished || now >= end) {
          const raw = buffer;
          buffer = "";
          return {raw, finished};
        }
        await delay(Math.min(20, end - now));
      }
    },
    async close() {
      try {
        await reader.cancel();
      } finally {
        await pump;
        reader.releaseLock();
        buffer = "";
      }
    },
  };
}

async function awaitBanner(input, write, login, onStatus) {
  function prompt(text) {
    const clean = text.replace(CSI, "");
    return BOARD.test(clean) || LOGIN.test(clean);
  }
  const until = performance.now() + 45000;
  let response = await input.receive(prompt, 700, 30);
  let probes = 0;
  while (!response.finished && !/\S/.test(response.raw) && performance.now() < until) {
    if (probes === 1) onStatus("Hold the plugged-in helmet’s master switch until it speaks the revision, then release.");
    probes++;
    await write("\r");
    response = await input.receive(prompt, Math.min(2000, until - performance.now()), 30);
  }
  if (!response.finished) throw new Error("The helmet did not return a recognized diagnostics or login prompt.");
  if (BOARD.test(response.raw.replace(CSI, ""))) return;
  if (!login) throw new Error("A fresh session needs your authorized helmet login. Enter it and reconnect.");
  const credential = loginFrame(login);
  await write(credential);
  const reply = await input.receive(text => BOARD.test(text.replace(CSI, "")), 3000);
  if (!reply.finished) throw new Error("The helmet did not confirm login. The import stopped.");
}

function loginFrame(login) {
  if (typeof login !== "string" || login.length !== 4 || /[^\x20-\x7e]/.test(login)) {
    throw new Error("Enter the four printable characters of your authorized helmet login.");
  }
  return login + "\r";
}

async function readSession(input, write, login, onStatus) {
  await awaitBanner(input, write, login, onStatus);
  let atMenu = false;
  async function exchange(command, condition, ms, error) {
    atMenu = false;
    await write(command);
    const reply = await input.receive(condition, ms);
    if (!reply.finished) throw new Error(error);
    return reply.raw;
  }
  try {
    const menu = await exchange("?", text => MENU_END.test(text), 3500, "The diagnostics menu was incomplete.");
    if (!/THERADOME LH(?:40|80)[ \t]+-[ \t]+COMMAND MENU/.test(menu) ||
        !/\[D\][ \t]+Display EEPROM Parameters/.test(menu) ||
        !/\[V\][ \t]+View Treatment Log/.test(menu)) {
      throw new Error("The diagnostics menu differs from the supported helmet.");
    }
    atMenu = true;
    const params = await exchange("D", text => PARAMS_END.test(text), 4500,
      "The helmet did not finish reporting its revision and treatment count.");
    atMenu = true;
    if (!/PRODUCT CODE REVISION[ \t]*-[ \t]*126[ \t]*[\r\n]/.test(params) ||
        !/BOOT LOADER REVISION[ \t]*-[ \t]*6[ \t]*[\r\n]/.test(params)) {
      throw new Error("This prototype supports application 126 and bootloader 6.");
    }
    const count = completedCount(params);
    onStatus("Connected to revision 126.6. Reading completed treatments…");
    const raw = await exchange("V", text => completeTable(text, count), 12000,
      "The treatment display was incomplete. Try the import again.");
    atMenu = true;
    // Store only the treatment table, excluding unrelated leading console traffic.
    return {completedCount: count, rawLog: raw.slice(raw.search(TABLE))};
  } finally {
    if (atMenu) await write("\x1b");
  }
}

export async function importTreatments(port, {login = "", onStatus = () => {}, signal} = {}) {
  signal?.throwIfAborted();
  const id = port.getInfo();
  if (id.usbVendorId !== HELMET.usbVendorId || id.usbProductId !== HELMET.usbProductId) {
    throw new Error("Choose the helmet’s FTDI USB serial port.");
  }
  await port.open({baudRate: 57600, dataBits: 8, parity: "none", stopBits: 1, flowControl: "none"});
  let writer, input;
  try {
    await port.setSignals({dataTerminalReady: false, requestToSend: false});
    writer = port.writable.getWriter();
    input = openReader(port, signal);
    const encoder = new TextEncoder();
    const write = text => {
      signal?.throwIfAborted();
      return writer.write(encoder.encode(text));
    };
    onStatus("USB port open. Checking for a diagnostics session…");
    return await readSession(input, write, login, onStatus);
  } finally {
    try {
      await input?.close();
    } finally {
      writer?.releaseLock();
      await port.close();
    }
  }
}
