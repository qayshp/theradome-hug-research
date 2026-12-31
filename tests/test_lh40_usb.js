// Run from the repository root with Node or the HUG bundle's Nashorn jjs.
var LH40_USB_LIBRARY = true;
var usb;
if (typeof load === "function") {
    load("tools/lh40_usb.js");
    usb = {runSession: runSession, normalizePortName: normalizePortName};
} else {
    var fs = require("fs");
    var vm = require("vm");
    usb = vm.createContext({LH40_USB_LIBRARY: true});
    vm.runInContext(fs.readFileSync("tools/lh40_usb.js", "utf8"), usb);
}

var BANNER = "\u001b[H\r\n********** THERADOME LH80  -  BOARD TEST *********\n\r" +
    "Press [?] for Menu...[ESC] to Exit\n\r";
var MENU = "********** THERADOME LH80  -  COMMAND MENU *********\r\n" +
    "[V] View Treatment Log\n\r[t] Display Date and Time\n\r[T] Set Date and Time\n\r" +
    "[D] Display EEPROM Parameters\n\r[ESC] Exit COM Mode\n\r";
var TREATMENT_HEAD = "\r\n****** TREATMENTS COMPLETED LOG ******\n\r" +
    "\t#\tDate\tDOW\tTime\tBattery\tTemp(C)\tLaser Current(mA)\n\r--------\n\r";
var ROW = "\t1\t05/08/2031\tTHU\t09:21:00\t4.00\t22.07\t10.48\n\r";
var EXPECTED_DATE_PROMPT = "Enter Date as YYYY-MM-DD-WW  WW - 00=Sunday..06=Saturday  - ";
var EXPECTED_TIME_PROMPT = "Enter Time as HH:MM:SS - ";
var START = new Date(2031, 4, 8, 14, 0, 0).getTime();

function parameters(total) {
    return "\r\nERROR COUNTERS\n\r0  " + total + "\n\r1  0\n\rSERIAL NUMBER - \xff\n\r" +
        "PRODUCT CODE REVISION - 126\n\rBOOT LOADER REVISION - 6\n\rUPGRADE INSTALL DATE - 00/00/0000\n\r";
}

function clock(epoch) {
    var date = new Date(epoch);
    function two(num) { return ("0" + num).slice(-2); }
    var weekday = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][date.getDay()];
    return "\u001b[H\u001b[JDate Read - " + weekday + "   " + date.getFullYear() + "-" + two(date.getMonth() + 1) + "-" +
        two(date.getDate()) + "\n\rTime Read - " + two(date.getHours()) + ":" + two(date.getMinutes()) + ":" +
        two(date.getSeconds()) + "\n\r";
}

var sessionCount = 0;
function fake(responses, start) {
    sessionCount++;
    var now = start === undefined ? START : start;
    var readIndex = 0;
    var io = {
        sent: [],
        captures: {},
        logins: 0,
        messages: [],
        progress: function (message) { io.messages.push(message); },
        now: function () { return now; },
        monotonic: function () { return now - START; },
        sleep: function (ms) { now += ms; },
        login: function () { io.logins++; return true; },
        write: function (command) { io.sent.push(command); },
        save: function (filename, raw) { io.captures[filename] = raw; },
        receive: function (condition, timeout, quiet) {
            if (readIndex >= responses.length) throw new Error("Unexpected serial receive");
            var response = responses[readIndex++];
            var raw = typeof response === "function" ? response(io) : response;
            var complete = condition(raw);
            now += complete ? quiet + 20 : timeout;
            return {raw: raw, complete: complete};
        }
    };
    return io;
}

function assert(condition, message) {
    if (!condition) throw new Error(message);
}

function sent(io, expected) {
    assert(JSON.stringify(io.sent) === JSON.stringify(expected), "Unexpected outgoing USB commands " + JSON.stringify(io.sent));
}

function fails(io, mode, expected) {
    try {
        usb.runSession(io, mode, 10);
    } catch (error) {
        assert(expected.test(error.message), "Unexpected failure " + error.message);
        return;
    }
    throw new Error("Expected USB operation to fail");
}

assert(usb.normalizePortName("cOm7") === "COM7", "Windows port names should be normalized");
[
    "/dev/cu.usbserial-FT123ab",
    "/dev/ttyUSB12",
    "/dev/ttyACM0",
    "/dev/serial/by-id/usb-Theradome_FT123ab-if00-port0"
].forEach(function (name) {
    assert(usb.normalizePortName(name) === name, "Device path must be preserved: " + name);
});
["COM0", "/dev/ttyusb12", "/dev/null", "/dev/serial/by-id/../other", "COM7\n"].forEach(function (name) {
    assert(usb.normalizePortName(name) === null, "Unrecognized port must be rejected: " + name);
});

var validClock = clock(START);
var sessionStart = [BANNER, MENU, parameters(1), BANNER + validClock];
var captured = [BANNER, MENU, parameters(1), TREATMENT_HEAD + ROW];
var afterSet = function (io) { return clock(io.now()); };

var direct = fake(captured.concat(BANNER + validClock));
usb.runSession(direct, "import", 10);
sent(direct, ["?", "D", "V", "t", "\u001b"]);
assert(direct.logins === 0, "An existing Board Test session does not need another login");
assert(direct.captures["parameters.txt"] === parameters(1), "D raw bytes should be preserved");
assert(direct.captures["clock-before.txt"] === BANNER + validClock, "The raw t response should be kept");
assert(/^\d+\n$/.test(direct.captures["clock-before-host-ms.txt"]), "Missing laptop time midpoint");
assert(direct.captures["treatment-count.txt"] === "1\n", "Missing EEPROM treatment count");
assert(direct.captures["treatments.txt"] === TREATMENT_HEAD + ROW, "Missing complete raw treatment table");
assert(!direct.messages.some(function (message) { return /Hold the master switch/.test(message); }),
    "An existing session should not ask for the switch hold");

var wake = fake(["", "", "Enter Password - ", MENU, parameters(1), TREATMENT_HEAD + ROW, validClock]);
usb.runSession(wake, "import", 10);
sent(wake, ["\r", "\r", "?", "D", "V", "t", "\u001b"]);
assert(wake.messages.some(function (message) { return /Hold the master switch/.test(message); }),
    "A quiet helmet should ask for the switch hold");
assert(wake.logins === 1, "The recognized prompt should use the vendor login once");

var incomplete = fake(["", "Enter Password - ", MENU, parameters(2), TREATMENT_HEAD + ROW]);
fails(incomplete, "import", /capture was incomplete/);
sent(incomplete, ["\r", "?", "D", "V"]);
assert(incomplete.logins === 1, "Only the documented prompt should invoke vendor login");
assert(incomplete.captures["treatments.txt"] === TREATMENT_HEAD + ROW, "A partial table must be kept");

var erased = fake([BANNER, MENU, parameters(-1), TREATMENT_HEAD, validClock]);
usb.runSession(erased, "import", 10);
sent(erased, ["?", "D", "V", "t", "\u001b"]);
assert(erased.captures["treatment-count.txt"] === "0\n", "Erased counter should be zero");

function preservedImport(io) {
    assert(io.captures["treatment-count.txt"] === "1\n", "The count is required");
    assert(io.captures["treatments.txt"] === TREATMENT_HEAD + ROW, "Keep the complete log");
    assert(io.captures["clock-before-host-ms.txt"] === undefined, "No midpoint for an unusable clock");
}

var spacedClock = validClock.replace(/ - /g, "\t-  \t").replace("THU   ", "THU\t");
var spaced = fake(captured.concat(spacedClock));
usb.runSession(spaced, "import", 10);
sent(spaced, ["?", "D", "V", "t", "\u001b"]);
assert(spaced.captures["clock-before-host-ms.txt"] === direct.captures["clock-before-host-ms.txt"],
    "Extra whitespace must not affect a valid read");

["", "Date Read - THU 2031-05-08\r\nTime Read - 14:", "unrecognized\r\n"].forEach(function (reply) {
    var io = fake(captured.concat(reply));
    usb.runSession(io, "import", 10);
    sent(io, ["?", "D", "V", "t"]); // No further commands after an incomplete reply.
    preservedImport(io);
    assert(io.captures["clock-before.txt"] === reply, "Preserve even a partial clock response");
});

var disconnected = fake(captured.concat(function () { throw new Error("Clock read failed"); }));
usb.runSession(disconnected, "import", 10);
sent(disconnected, ["?", "D", "V", "t"]);
preservedImport(disconnected);

var writeFailed = fake(captured);
writeFailed.write = function (command) {
    writeFailed.sent.push(command);
    if (command === "t") throw new Error("Clock request failed");
};
usb.runSession(writeFailed, "import", 10);
sent(writeFailed, ["?", "D", "V", "t"]);
preservedImport(writeFailed);

["clock-before.txt", "clock-before-host-ms.txt", "treatments.txt"].forEach(function (file) {
    var io = fake(captured.concat(validClock));
    var save = io.save;
    io.save = function (name, raw) {
        if (name === file) throw new Error("Capture write failed");
        save(name, raw);
    };
    if (file === "treatments.txt") {
        fails(io, "import", /Capture write failed/);
        sent(io, ["?", "D", "V", "\u001b"]);
    } else {
        usb.runSession(io, "import", 10);
        sent(io, ["?", "D", "V", "t", "\u001b"]);
        preservedImport(io);
    }
});

var failedRead = fake(captured.concat(validClock));
var receive = failedRead.receive;
failedRead.receive = function (condition, timeout, quiet) {
    var result = receive(condition, timeout, quiet);
    if (result.raw === validClock) result.failed = true;
    return result;
};
usb.runSession(failedRead, "import", 10);
sent(failedRead, ["?", "D", "V", "t"]);
preservedImport(failedRead);

var invalid = fake(captured.concat(validClock.replace("THU", "FRI")));
usb.runSession(invalid, "import", 10);
sent(invalid, ["?", "D", "V", "t", "\u001b"]);
preservedImport(invalid);

var noClockMenu = MENU.replace("[t] Display Date and Time", "");
var noClock = fake([BANNER, noClockMenu, parameters(1), TREATMENT_HEAD + ROW]);
usb.runSession(noClock, "import", 10);
sent(noClock, ["?", "D", "V", "\u001b"]);
preservedImport(noClock);

var missingLog = fake([BANNER, MENU.replace("[V] View Treatment Log", "")]);
fails(missingLog, "import", /menu does not match/);
sent(missingLog, ["?"]);
var noCounter = fake([BANNER, MENU, parameters("unknown")]);
fails(noCounter, "import", /counter is missing/);
sent(noCounter, ["?", "D", "\u001b"]);

var missingBaseline = fake([BANNER, MENU, parameters(1), ""]);
fails(missingBaseline, "sync-clock", /clock response was incomplete/);
sent(missingBaseline, ["?", "D", "t"]);
var lostReadback = fake(sessionStart.concat(EXPECTED_DATE_PROMPT, EXPECTED_TIME_PROMPT,
    "\n\rDate Set\n\r", afterSet, ""));
fails(lostReadback, "sync-clock", /acknowledged.*verification failed.*incomplete/);
sent(lostReadback, ["?", "D", "t", "T", "2031-05-08-04\r", lostReadback.sent[5], "t", "t"]);
var noSyncRead = fake([BANNER, noClockMenu]);
fails(noSyncRead, "sync-clock", /menu does not match/);
sent(noSyncRead, ["?"]);

var unknown = fake(["Random serial traffic\n\r"]);
fails(unknown, "import", /No recognized Board Test/);
sent(unknown, []);
assert(unknown.logins === 0, "Unrecognized port traffic must not invoke vendor login");

var differentRevision = fake([BANNER, MENU, parameters(1).replace("REVISION - 126", "REVISION - 125")]);
fails(differentRevision, "sync-clock", /revision 126\.6/);
sent(differentRevision, ["?", "D", "\u001b"]);

var done = fake(sessionStart.concat(EXPECTED_DATE_PROMPT, EXPECTED_TIME_PROMPT, "\n\rDate Set\n\r", afterSet, afterSet));
usb.runSession(done, "sync-clock", 10);
assert(/^14:00:\d{2}\r$/.test(done.sent[5]), "Expected one local time value and one CR");
sent(done, ["?", "D", "t", "T", "2031-05-08-04\r", done.sent[5], "t", "t", "\u001b"]);
assert(done.captures["clock-after.txt"] !== done.captures["clock-verify.txt"], "Both verification reads must be collected");

var midnight = fake(sessionStart, new Date(2031, 4, 8, 23, 59, 55).getTime());
fails(midnight, "sync-clock", /too close to local midnight/);
sent(midnight, ["?", "D", "t", "\u001b"]);

var unrecognized = fake(sessionStart.concat(EXPECTED_DATE_PROMPT, "Wrong time prompt"));
fails(unrecognized, "sync-clock", /uncertain.*Expected time prompt/);
sent(unrecognized, ["?", "D", "t", "T", "2031-05-08-04\r"]);

var midnightInSetter = fake(sessionStart.concat(EXPECTED_DATE_PROMPT, function (io) {
    io.sleep(24 * 60 * 60 * 1000);
    return EXPECTED_TIME_PROMPT;
}));
fails(midnightInSetter, "sync-clock", /uncertain.*date changed/);
sent(midnightInSetter, ["?", "D", "t", "T", "2031-05-08-04\r"]);

var noAck = fake(sessionStart.concat(EXPECTED_DATE_PROMPT, EXPECTED_TIME_PROMPT, "\n\rDate S"));
fails(noAck, "sync-clock", /uncertain.*did not acknowledge/);
sent(noAck, ["?", "D", "t", "T", "2031-05-08-04\r", noAck.sent[5]]);
assert(noAck.captures["clock-set-ack.txt"] === "\n\rDate S", "Incomplete acknowledgement should be preserved");

var invalidWeekday = function (io) { return clock(io.now()).replace("THU", "FRI"); };
var badClock = fake(sessionStart.concat(EXPECTED_DATE_PROMPT, EXPECTED_TIME_PROMPT, "\n\rDate Set\n\r", invalidWeekday, afterSet));
fails(badClock, "sync-clock", /acknowledged.*verification failed.*weekday/);
sent(badClock, ["?", "D", "t", "T", "2031-05-08-04\r", badClock.sent[5], "t", "t", "\u001b"]);

var stuck = fake(sessionStart.concat(EXPECTED_DATE_PROMPT, EXPECTED_TIME_PROMPT, "\n\rDate Set\n\r", validClock, validClock));
fails(stuck, "sync-clock", /verification failed.*advance/);
sent(stuck, ["?", "D", "t", "T", "2031-05-08-04\r", stuck.sent[5], "t", "t", "\u001b"]);

var message = "LH40 USB protocol tests passed (" + sessionCount + " synthetic sessions, no USB port opened).";
if (typeof print === "function") print(message);
else console.log(message);
