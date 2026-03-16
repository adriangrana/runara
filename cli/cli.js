#!/usr/bin/env node
const fs = require("fs");
const os = require("os");
const path = require("path");
const net = require("net");
const { spawn } = require("child_process");
const daemonAutostart = require("../core/autostart");
const {
    C,
    colorStatus,
    colorDesired,
    colorCpu,
    colorMemory,
    printElegantTable,
    printDaemonBanner
} = require("./helpers");

const RUNARA_HOME = path.join(os.homedir(), ".runara");
const PID_FILE = path.join(RUNARA_HOME, "runara.pid");
const DASHBOARD_PID_FILE = path.join(RUNARA_HOME, "dashboard.pid");
const PORT = 43521;
const HOST = "127.0.0.1";

ensureRunaraHome();

async function waitForDaemonStop(totalMs = 5000) {
    const started = Date.now();

    while (Date.now() - started < totalMs) {
        const alive = await pingDaemon(400);
        if (!alive) {
            const pid = readPid();
            if (!pid || !isPidAlive(pid)) {
                removeStalePidFile();
                return true;
            }
        }
        await sleep(150);
    }

    return false;
}

function ensureRunaraHome() {
    if (!fs.existsSync(RUNARA_HOME)) {
        fs.mkdirSync(RUNARA_HOME, { recursive: true });
    }
}

function readPid() {
    try {
        if (!fs.existsSync(PID_FILE)) return null;
        const raw = fs.readFileSync(PID_FILE, "utf8").trim();
        const pid = Number.parseInt(raw, 10);
        return Number.isInteger(pid) ? pid : null;
    } catch {
        return null;
    }
}

function isPidAlive(pid) {
    if (!pid || !Number.isInteger(pid)) return false;
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}

function removeStalePidFile() {
    try {
        if (fs.existsSync(PID_FILE)) {
            fs.unlinkSync(PID_FILE);
        }
    } catch { }
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function pingDaemon(timeoutMs = 500) {
    return new Promise(resolve => {
        const socket = net.createConnection({ host: HOST, port: PORT });
        let settled = false;

        const finish = ok => {
            if (settled) return;
            settled = true;
            try { socket.destroy(); } catch { }
            resolve(ok);
        };

        socket.setTimeout(timeoutMs);

        socket.on("connect", () => finish(true));
        socket.on("timeout", () => finish(false));
        socket.on("error", () => finish(false));
    });
}

async function waitForDaemonReady(totalMs = 5000) {
    const started = Date.now();
    while (Date.now() - started < totalMs) {
        const ok = await pingDaemon(400);
        if (ok) return true;
        await sleep(150);
    }
    return false;
}

async function startDaemon(options = {}) {
    const { silent = false } = options;
    const pid = readPid();

    if (pid && isPidAlive(pid)) {
        const ready = await pingDaemon();
        if (ready) {
            if (!silent) {
                printDaemonBanner({
                    pid,
                    host: HOST,
                    port: PORT,
                    version: "0.1.0"
                });

                console.log(C.green(`[OK] Runara daemon already running (PID: ${pid})`));
            }
            return;
        }
        removeStalePidFile();
    }

    if (pid && !isPidAlive(pid)) {
        removeStalePidFile();
    }

    const daemonPath = path.join(__dirname, "../daemon/daemon.js");

    const daemon = spawn(process.execPath, [daemonPath], {
        detached: true,
        stdio: "ignore",
        windowsHide: true
    });

    daemon.unref();

    const ready = await waitForDaemonReady(5000);

    if (ready) {
        const newPid = readPid();

        if (!silent) {
            printDaemonBanner({
                pid: newPid,
                host: HOST,
                port: PORT,
                version: "0.1.0"
            });

            console.log(C.green(`[OK] Runara daemon started${newPid ? ` (PID: ${newPid})` : ""}`));
        }
        return;
    }

    if (!silent) {
        console.log("[ERR] Failed to start Runara daemon");
    }
    process.exit(1);
}

async function stopDaemon() {
    const pid = readPid();

    if (!pid) {
        console.log("[!!] Runara daemon not running");
        return;
    }

    if (!isPidAlive(pid)) {
        removeStalePidFile();
        console.log("[!!] Runara daemon not running");
        return;
    }

    try {
        const result = await sendMessage({ type: "shutdown" });

        if (result && result.error) {
            console.log(`[ERR] Failed to stop Runara daemon: ${result.error}`);
            return;
        }

        const stopped = await waitForDaemonStop(5000);

        if (stopped) {
            console.log("[OK] Runara daemon stopped");
        } else {
            console.log("[ERR] Daemon shutdown timed out");
        }
    } catch (err) {
        console.log(`[ERR] Failed to stop Runara daemon: ${err.message || String(err)}`);
    }
}

function daemonStatus() {
    const pid = readPid();

    if (!pid) {
        console.log("[!!] Runara daemon not running");
        return;
    }

    if (!isPidAlive(pid)) {
        removeStalePidFile();
        console.log("[!!] Runara daemon not running");
        return;
    }

    console.log(`[OK] Runara daemon running (PID: ${pid})`);
}

async function restartDaemon() {
    await stopDaemon();
    await sleep(700);
    await startDaemon();
}

function printAutostartStatus(status) {
    if (!status || status.supported === false) {
        console.log(`[!!] Daemon system autostart is not supported on platform '${process.platform}'`);
        return;
    }

    if (status.enabled) {
        console.log(`[OK] Daemon system autostart is enabled (${status.label})`);
        console.log(`     ${status.filePath}`);
    } else {
        console.log(`[!!] Daemon system autostart is disabled (${status.label})`);
        console.log(`     ${status.filePath}`);
    }
}

function ensureDaemonAutostartConfigured(options = {}) {
    const { silent = false } = options;

    try {
        const status = daemonAutostart.getStatus();
        if (!status.supported || status.enabled) {
            return;
        }

        const enabled = daemonAutostart.enable();
        if (!silent) {
            console.log(`[OK] Daemon system autostart enabled (${enabled.label})`);
            console.log(`     ${enabled.filePath}`);
        }
    } catch (err) {
        if (!silent) {
            console.log(`[!!] Could not configure daemon autostart: ${err.message || String(err)}`);
        }
    }
}

async function handleDaemonAutostartCommand() {
    const action = process.argv[4] || "status";

    if (action === "status") {
        const status = daemonAutostart.getStatus();
        printAutostartStatus(status);
        return;
    }

    if (action === "enable") {
        const status = daemonAutostart.enable();
        console.log(`[OK] Daemon system autostart enabled (${status.label})`);
        console.log(`     ${status.filePath}`);
        return;
    }

    if (action === "disable") {
        const status = daemonAutostart.disable();
        console.log(`[OK] Daemon system autostart disabled (${status.label})`);
        console.log(`     ${status.filePath}`);
        return;
    }

    console.log("[ERR] Unknown daemon autostart action. Use: enable, disable, status");
    process.exit(1);
}

function printUsage() {
    console.log(`Usage:
    runara --version, -v                Show version
    runara --help, -h                   Show this help

    runara daemon <start|stop|restart|status>
    runara daemon autostart [enable|disable|status]
    runara dashboard [start|stop|status]

    runara run <command> [--name my-app] [--cwd path]
                [--max-restarts N] [--restart-delay MS] [--min-uptime MS]
                [--no-autorestart] [--stopped] [--autostart]

    runara start <name|all>
    runara stop <name|all>
    runara restart <name|all>
    runara remove <name|all>

    runara logs <name> [--err] [--lines N]
    runara info <name>
    runara list
    runara monit <name|all>
    runara set <name> [--command cmd] [--cwd path]
                [--max-restarts N] [--restart-delay MS] [--min-uptime MS]
                [--no-autorestart|--autorestart] [--stopped|--autostart]`);
}

function parseIntegerFlag(flagName, value, min = 0) {
    const parsed = Number.parseInt(value, 10);

    if (!Number.isInteger(parsed) || parsed < min) {
        console.log(`[ERR] Invalid value for ${flagName}: ${value}`);
        process.exit(1);
    }

    return parsed;
}
function parseSetArgs() {
    const args = process.argv.slice(3);

    const name = args[0];
    if (!name) {
        console.log("[ERR] Missing process name. Example: runara set api --max-restarts 20");
        process.exit(1);
    }

    let command = null;
    let cwd = null;
    let autorestart = null;
    let maxRestarts = null;
    let restartDelayMs = null;
    let minUptimeMs = null;
    let desiredState = null;

    for (let i = 1; i < args.length; i++) {
        const arg = args[i];

        if (arg === "--command") {
            command = args[i + 1] || null;
            i++;
            continue;
        }

        if (arg === "--cwd") {
            cwd = args[i + 1] || null;
            i++;
            continue;
        }

        if (arg === "--max-restarts") {
            maxRestarts = parseIntegerFlag("--max-restarts", args[i + 1], 0);
            i++;
            continue;
        }

        if (arg === "--restart-delay") {
            restartDelayMs = parseIntegerFlag("--restart-delay", args[i + 1], 0);
            i++;
            continue;
        }

        if (arg === "--min-uptime") {
            minUptimeMs = parseIntegerFlag("--min-uptime", args[i + 1], 0);
            i++;
            continue;
        }

        if (arg === "--no-autorestart") {
            autorestart = false;
            continue;
        }

        if (arg === "--autorestart") {
            autorestart = true;
            continue;
        }

        if (arg === "--stopped") {
            desiredState = "stopped";
            continue;
        }

        if (arg === "--autostart") {
            desiredState = "started";
            continue;
        }

        console.log(`[ERR] Unknown flag: ${arg}`);
        process.exit(1);
    }

    if (
        command == null &&
        cwd == null &&
        autorestart == null &&
        maxRestarts == null &&
        restartDelayMs == null &&
        minUptimeMs == null &&
        desiredState == null
    ) {
        console.log("[ERR] No changes specified");
        process.exit(1);
    }

    return {
        name,
        command,
        cwd,
        autorestart,
        maxRestarts,
        restartDelayMs,
        minUptimeMs,
        desiredState
    };
}
function parseRunArgs() {
    const args = process.argv.slice(3);

    let name = null;
    let cwd = process.cwd();
    let autorestart = true;
    let maxRestarts = null;
    let restartDelayMs = null;
    let minUptimeMs = null;
    let desiredState = "started";

    const commandParts = [];

    for (let i = 0; i < args.length; i++) {
        const arg = args[i];

        if (arg === "--name") {
            name = args[i + 1] || null;
            i++;
            continue;
        }

        if (arg === "--cwd") {
            cwd = args[i + 1] || null;
            i++;
            continue;
        }

        if (arg === "--max-restarts") {
            maxRestarts = parseIntegerFlag("--max-restarts", args[i + 1], 0);
            i++;
            continue;
        }

        if (arg === "--restart-delay") {
            restartDelayMs = parseIntegerFlag("--restart-delay", args[i + 1], 0);
            i++;
            continue;
        }

        if (arg === "--min-uptime") {
            minUptimeMs = parseIntegerFlag("--min-uptime", args[i + 1], 0);
            i++;
            continue;
        }

        if (arg === "--no-autorestart") {
            autorestart = false;
            continue;
        }

        if (arg === "--autorestart") {
            autorestart = true;
            continue;
        }

        if (arg === "--stopped") {
            desiredState = "stopped";
            continue;
        }

        if (arg === "--autostart") {
            desiredState = "started";
            continue;
        }

        commandParts.push(arg);
    }

    const command = commandParts.join(" ").trim();

    if (!command) {
        console.log("[ERR] Missing command. Example: runara run \"node app.js\" --name api");
        process.exit(1);
    }

    if (!name) {
        name = commandParts[0];
    }

    if (!cwd) {
        console.log("[ERR] Missing value for --cwd");
        process.exit(1);
    }

    return {
        command,
        name,
        cwd,
        autorestart,
        maxRestarts,
        restartDelayMs,
        minUptimeMs,
        desiredState
    };
}

function parseLogsArgs() {
    const args = process.argv.slice(3);

    if (!args[0]) {
        console.log("[ERR] Missing process name. Example: runara logs api --lines 100");
        process.exit(1);
    }

    const name = args[0];
    let logType = "out";
    let lines = 50;

    for (let i = 1; i < args.length; i++) {
        if (args[i] === "--err") {
            logType = "err";
        } else if (args[i] === "--lines") {
            const parsed = Number.parseInt(args[i + 1], 10);
            if (Number.isInteger(parsed) && parsed > 0) {
                lines = parsed;
            }
            i++;
        }
    }

    return { name, logType, lines };
}

function printKeyValue(label, value) {
    console.log(`  ${label}: ${value}`);
}
function printSetResult(parsed) {
    if (parsed.error) {
        console.log(`[ERR] Failed to update process: ${parsed.error}`);
        return;
    }

    console.log(`[OK] Updated '${parsed.name}'`);
    printKeyValue("Command", parsed.command ?? "-");
    printKeyValue("CWD", parsed.cwd ?? "-");
    printKeyValue("Desired", parsed.desiredState ?? "-");
    printKeyValue("Autorestart", parsed.autorestart ?? "-");
    printKeyValue("Max Restarts", parsed.maxRestarts ?? "-");
    printKeyValue("Restart Delay", parsed.restartDelayMs != null ? `${parsed.restartDelayMs} ms` : "-");
    printKeyValue("Min Uptime", parsed.minUptimeMs != null ? `${parsed.minUptimeMs} ms` : "-");

    if (parsed.restartNeeded) {
        console.log("  Note: restart required for command/cwd changes to affect the running process");
    }
}
function printRunResult(parsed) {
    if (parsed.error) {
        console.log(`[ERR] Failed to run process: ${parsed.error}`);
        return;
    }

    if (parsed.status === "registered") {
        console.log(`[OK] Registered '${parsed.name}' without starting it`);
    } else {
        console.log(`[OK] Started '${parsed.name}' (PID: ${parsed.pid ?? "-"})`);
    }

    printKeyValue("Command", parsed.command ?? "-");
    printKeyValue("CWD", parsed.cwd ?? "-");
    printKeyValue("Desired", parsed.desiredState ?? "-");
    printKeyValue("Autorestart", parsed.autorestart ?? "-");
    printKeyValue("Max Restarts", parsed.maxRestarts ?? "-");
    printKeyValue("Restart Delay", parsed.restartDelayMs != null ? `${parsed.restartDelayMs} ms` : "-");
    printKeyValue("Min Uptime", parsed.minUptimeMs != null ? `${parsed.minUptimeMs} ms` : "-");
}

function printStartResult(parsed) {
    if (parsed.error) {
        console.log(`[ERR] Failed to start process: ${parsed.error}`);
        return;
    }

    if (parsed.status === "started_all") {
        console.log("[OK] Start all executed");

        if (Array.isArray(parsed.results) && parsed.results.length > 0) {
            for (const item of parsed.results) {
                if (item.status === "skipped") {
                    console.log(`  - ${item.name}: skipped (${item.reason})`);
                } else if (item.error) {
                    console.log(`  - ${item.name || "unknown"}: error (${item.error})`);
                } else {
                    console.log(`  - ${item.name}: started`);
                }
            }
        }
        return;
    }

    console.log(`[OK] Started '${parsed.name}' (PID: ${parsed.pid ?? "-"})`);
}

function printStopResult(parsed) {
    if (parsed.error) {
        console.log(`[ERR] Failed to stop process: ${parsed.error}`);
        return;
    }

    if (parsed.status === "stopped_all") {
        console.log("[OK] Stop all executed");

        if (Array.isArray(parsed.results) && parsed.results.length > 0) {
            for (const item of parsed.results) {
                if (item.error) {
                    console.log(`  - ${item.name || "unknown"}: error (${item.error})`);
                } else {
                    console.log(`  - ${item.name}: stopped`);
                }
            }
        }
        return;
    }

    console.log(`[OK] Stopped '${parsed.name}'`);
}

function printRestartResult(parsed) {
    if (parsed.error) {
        console.log(`[ERR] Failed to restart process: ${parsed.error}`);
        return;
    }

    if (parsed.status === "restarted_all") {
        console.log("[OK] Restart all executed");

        if (Array.isArray(parsed.results) && parsed.results.length > 0) {
            for (const item of parsed.results) {
                if (item.error) {
                    console.log(`  - ${item.name || "unknown"}: error (${item.error})`);
                } else {
                    console.log(`  - ${item.name}: restarted`);
                }
            }
        }
        return;
    }

    console.log(`[OK] Restarted '${parsed.name}' (PID: ${parsed.pid ?? "-"})`);
}

function printRemoveResult(parsed) {
    if (parsed.error) {
        console.log(`[ERR] Failed to remove process: ${parsed.error}`);
        return;
    }

    if (parsed.status === "removed_all") {
        console.log("[OK] Remove all executed");

        if (Array.isArray(parsed.results) && parsed.results.length > 0) {
            for (const item of parsed.results) {
                if (item.error) {
                    console.log(`  - ${item.name || "unknown"}: error (${item.error})`);
                } else {
                    console.log(`  - ${item.name}: removed`);
                }
            }
        }
        return;
    }

    console.log(`[OK] Removed '${parsed.name}'`);
}

function printInfoResult(parsed) {
    if (parsed.error) {
        console.log(`[ERR] ${parsed.error}`);
        return;
    }

    console.log(`Name: ${parsed.name}`);
    printKeyValue("Command", parsed.command ?? "-");
    printKeyValue("CWD", parsed.cwd ?? "-");
    printKeyValue("Desired", parsed.desiredState ?? "-");
    printKeyValue("Status", parsed.status ?? "-");
    printKeyValue("PID", parsed.pid ?? "-");
    printKeyValue("Autorestart", parsed.autorestart ?? "-");
    printKeyValue("Max Restarts", parsed.maxRestarts ?? "-");
    printKeyValue("Restart Delay", parsed.restartDelayMs != null ? `${parsed.restartDelayMs} ms` : "-");
    printKeyValue("Min Uptime", parsed.minUptimeMs != null ? `${parsed.minUptimeMs} ms` : "-");
    printKeyValue("Restarts", parsed.restartCount ?? 0);
    printKeyValue("Uptime", parsed.uptime ?? "-");
    printKeyValue("CPU", parsed.cpuText ?? "-");
    printKeyValue("Memory", parsed.memoryText ?? "-");
    printKeyValue("Last Exit Code", parsed.lastExitCode ?? "-");
    printKeyValue("Last Exit Signal", parsed.lastExitSignal ?? "-");
}

function printListResult(parsed) {
    if (parsed.error) {
        console.log(C.red(`[ERR] ${parsed.error}`));
        return;
    }

    const items = Array.isArray(parsed.items) ? parsed.items : [];

    if (!items.length) {
        console.log(C.gray("No processes registered"));
        return;
    }

    const headers = ["Name", "PID", "Status", "Desired", "CPU", "Memory", "Restarts"];
    const rows = items.map(item => [
        C.cyan(item.name ?? "-"),
        String(item.pid ?? "-"),
        colorStatus(item.status ?? "-"),
        colorDesired(item.desiredState ?? "-"),
        colorCpu(item.cpuText ?? "-"),
        colorMemory(item.memoryText ?? "-"),
        String(item.restartCount ?? 0)
    ]);

    printElegantTable(headers, rows, {
        maxWidths: {
            0: 30,
            1: 8,
            2: 12,
            3: 10,
            4: 12,
            5: 12,
            6: 8
        },
        aligns: {
            1: "right",
            6: "right"
        }
    });
}

function printLogsResult(parsed) {
    if (parsed.error) {
        console.log(`[ERR] ${parsed.error}`);
        return;
    }

    const content = typeof parsed.content === "string" ? parsed.content : "";
    if (!content) {
        console.log("(no logs)");
        return;
    }

    console.log(content);
}

function printMonitSnapshot(parsed) {
    if (parsed.error) {
        console.log(C.red(`[ERR] ${parsed.error}`));
        return false;
    }

    console.clear();

    const items = Array.isArray(parsed.items) ? parsed.items : [];
    const now = new Date().toLocaleString();

    console.log(C.bold(C.cyan("Runara Monitor")));
    console.log(C.dim(now));
    console.log("");

    if (!items.length) {
        console.log(C.gray("No processes"));
        return true;
    }

    const headers = ["Name", "PID", "Status", "Desired", "CPU", "Memory", "Uptime", "Restarts"];
    const rows = items.map(item => [
        C.cyan(item.name ?? "-"),
        String(item.pid ?? "-"),
        colorStatus(item.status ?? "-"),
        colorDesired(item.desiredState ?? "-"),
        colorCpu(item.cpuText ?? "-"),
        colorMemory(item.memoryText ?? "-"),
        item.uptime ?? "-",
        String(item.restartCount ?? 0)
    ]);

    printElegantTable(headers, rows, {
        maxWidths: {
            0: 30,
            1: 8,
            2: 12,
            3: 10,
            4: 12,
            5: 12,
            6: 14,
            7: 8
        },
        aligns: {
            1: "right",
            7: "right"
        }
    });

    console.log("");
    console.log(C.dim("Press Ctrl+C to exit monitor"));
    return true;
}

function sendMessage(payload) {
    return new Promise((resolve, reject) => {
        const socket = net.createConnection({ host: HOST, port: PORT });
        let buffer = "";

        socket.on("connect", () => {
            socket.write(JSON.stringify(payload) + "\n");
        });

        socket.on("data", chunk => {
            buffer += chunk.toString("utf8");
        });

        socket.on("end", () => {
            try {
                const parsed = JSON.parse(buffer || "{}");
                resolve(parsed);
            } catch (err) {
                reject(err);
            }
        });

        socket.on("error", err => reject(err));
    });
}

async function sendMessageEnsuringDaemon(payload) {
    try {
        return await sendMessage(payload);
    } catch (err) {
        if (err && (err.code === "ECONNREFUSED" || err.code === "ENOENT")) {
            await startDaemon();
            return await sendMessage(payload);
        }
        throw err;
    }
}

async function handleDaemonCommand() {
    const action = process.argv[3];
    const flags = process.argv.slice(4);

    if (!action) {
        printUsage();
        process.exit(1);
    }

    if (action === "autostart") {
        await handleDaemonAutostartCommand();
        process.exit(0);
    }

    if (action === "start") {
        const silentAutostart = flags.includes("--silent-autostart");
        const skipAutostartSetup = flags.includes("--no-autostart-setup");

        if (!skipAutostartSetup) {
            ensureDaemonAutostartConfigured({ silent: silentAutostart });
        }

        await startDaemon({ silent: silentAutostart });
        process.exit(0);
    }

    if (action === "stop") {
        await stopDaemon();
        process.exit(0);
    }

    if (action === "status") {
        daemonStatus();
        process.exit(0);
    }

    if (action === "restart") {
        await restartDaemon();
        process.exit(0);
    }

    printUsage();
    process.exit(1);
}

function readDashboardPid() {
    try {
        if (!fs.existsSync(DASHBOARD_PID_FILE)) return null;
        const raw = fs.readFileSync(DASHBOARD_PID_FILE, "utf8").trim();
        const pid = Number.parseInt(raw, 10);
        return Number.isInteger(pid) ? pid : null;
    } catch {
        return null;
    }
}

function removeStaleDashboardPidFile() {
    try {
        if (fs.existsSync(DASHBOARD_PID_FILE)) {
            fs.unlinkSync(DASHBOARD_PID_FILE);
        }
    } catch { }
}

async function isDashboardRunning() {
    const pid = readDashboardPid();
    
    if (!pid) return false;
    
    if (!isPidAlive(pid)) {
        removeStaleDashboardPidFile();
        return false;
    }
    
    // Verificar que también responda en el puerto
    return new Promise(resolve => {
        const socket = net.createConnection({ host: "127.0.0.1", port: 43522 });
        let settled = false;

        const finish = (running) => {
            if (settled) return;
            settled = true;
            try { socket.destroy(); } catch { }
            resolve(running);
        };

        socket.setTimeout(1000);
        socket.on("connect", () => finish(true));
        socket.on("timeout", () => finish(false));
        socket.on("error", () => finish(false));
    });
}

async function stopDashboard() {
    const pid = readDashboardPid();

    if (!pid) {
        console.log("[!!] Dashboard server not running");
        return;
    }

    if (!isPidAlive(pid)) {
        removeStaleDashboardPidFile();
        console.log("[!!] Dashboard server not running");
        return;
    }

    try {
        // Intentar parar vía API primero
        const http = require("http");
        const options = {
            hostname: "127.0.0.1",
            port: 43522,
            path: "/api/dashboard/stop",
            method: "POST"
        };

        const req = http.request(options, (res) => {
            console.log("[OK] Dashboard server stopped");
        });

        req.on("error", () => {
            // Si no responde por API, matar proceso directamente
            try {
                process.kill(pid, "SIGTERM");
                console.log("[OK] Dashboard server stopped");
            } catch {
                console.log("[OK] Dashboard server stopped");
            }
        });

        req.setTimeout(2000);
        req.end();

        // Esperar un momento para que se pare
        await sleep(500);
        removeStaleDashboardPidFile();

    } catch (err) {
        console.log("[OK] Dashboard server stopped");
    }
}

async function startDashboard() {
    const running = await isDashboardRunning();
    if (running) {
        const pid = readDashboardPid();
        console.log(`[OK] Dashboard server already running (PID: ${pid || "unknown"})`);
        console.log("[OK] Dashboard available at http://127.0.0.1:43522");
        return;
    }

    // Asegurar que el daemon esté corriendo
    const daemonAlive = await pingDaemon();
    if (!daemonAlive) {
        console.log("[OK] Starting Runara daemon...");
        await startDaemon();
    }

    console.log("[OK] Starting dashboard server...");

    const dashboardPath = path.join(__dirname, "../dashboard/server.js");

    const dashboard = spawn(process.execPath, [dashboardPath, "--daemon"], {
        detached: true,
        stdio: "ignore",
        windowsHide: true
    });

    dashboard.unref();

    // Esperar a que el dashboard esté listo
    let attempts = 0;
    const maxAttempts = 20; // 10 segundos max
    
    while (attempts < maxAttempts) {
        await sleep(500);
        const ready = await isDashboardRunning();
        if (ready) {
            const pid = readDashboardPid();
            console.log(`[OK] Dashboard server started (PID: ${pid || "unknown"})`);
            console.log("[OK] Dashboard available at http://127.0.0.1:43522");
            
            // Intentar abrir el navegador automáticamente
            try {
                const { exec } = require("child_process");
                const command = process.platform === "win32" ? `start http://127.0.0.1:43522` :
                               process.platform === "darwin" ? `open http://127.0.0.1:43522` :
                               `xdg-open http://127.0.0.1:43522`;
                exec(command);
                console.log("[OK] Opening browser...");
            } catch (err) {
                console.log("[!!] Could not open browser automatically. Please visit http://127.0.0.1:43522");
            }
            
            return;
        }
        attempts++;
    }

    console.log("[ERR] Failed to start dashboard server");
    process.exit(1);
}

async function handleDashboardCommand() {
    const action = process.argv[3] || "start";

    if (action === "status") {
        const running = await isDashboardRunning();
        const pid = readDashboardPid();
        
        if (running && pid) {
            console.log(`[OK] Dashboard server running (PID: ${pid})`);
            console.log("[OK] Dashboard available at http://127.0.0.1:43522");
        } else {
            console.log("[!!] Dashboard server not running");
        }
        return;
    }

    if (action === "stop") {
        await stopDashboard();
        return;
    }

    if (action === "start" || !action || action === "") {
        await startDashboard();
        return;
    }

    console.log("[ERR] Unknown dashboard action. Use: start, stop, status");
    process.exit(1);
}

async function main() {
    const cmd = process.argv[2];

    // Handle version flags
    if (cmd === '--version' || cmd === '-v') {
        const packageJson = require('../package.json');
        console.log(packageJson.version);
        process.exit(0);
    }

    // Handle help flags
    if (cmd === '--help' || cmd === '-h') {
        printUsage();
        process.exit(0);
    }

    if (!cmd) {
        printUsage();
        process.exit(1);
    }

    if (cmd === "daemon") {
        await handleDaemonCommand();
        return;
    }

    if (cmd === "dashboard") {
        await handleDashboardCommand();
        return;
    }
    if (cmd === "set") {
        const parsed = parseSetArgs();

        const result = await sendMessageEnsuringDaemon({
            type: "set",
            name: parsed.name,
            command: parsed.command,
            cwd: parsed.cwd,
            desiredState: parsed.desiredState,
            autorestart: parsed.autorestart,
            maxRestarts: parsed.maxRestarts,
            restartDelayMs: parsed.restartDelayMs,
            minUptimeMs: parsed.minUptimeMs
        });

        printSetResult(result);
        return;
    }
    if (cmd === "run") {
        const parsed = parseRunArgs();

        const result = await sendMessageEnsuringDaemon({
            type: "run",
            command: parsed.command,
            name: parsed.name,
            cwd: parsed.cwd,
            desiredState: parsed.desiredState,
            autorestart: parsed.autorestart,
            maxRestarts: parsed.maxRestarts,
            restartDelayMs: parsed.restartDelayMs,
            minUptimeMs: parsed.minUptimeMs
        });

        printRunResult(result);
        return;
    }

    if (cmd === "start") {
        const name = process.argv[3];
        if (!name) {
            printUsage();
            process.exit(1);
        }

        const result = await sendMessageEnsuringDaemon({
            type: name === "all" ? "start_saved_all" : "start_saved",
            name
        });

        printStartResult(result);
        return;
    }

    if (cmd === "stop") {
        const name = process.argv[3];
        if (!name) {
            printUsage();
            process.exit(1);
        }

        const result = await sendMessageEnsuringDaemon({
            type: "stop",
            name
        });

        printStopResult(result);
        return;
    }

    if (cmd === "restart") {
        const name = process.argv[3];
        if (!name) {
            printUsage();
            process.exit(1);
        }

        const result = await sendMessageEnsuringDaemon({
            type: "restart",
            name
        });

        printRestartResult(result);
        return;
    }

    if (cmd === "remove") {
        const name = process.argv[3];
        if (!name) {
            printUsage();
            process.exit(1);
        }

        const result = await sendMessageEnsuringDaemon({
            type: "remove",
            name
        });

        printRemoveResult(result);
        return;
    }

    if (cmd === "logs") {
        const { name, logType, lines } = parseLogsArgs();
        const result = await sendMessageEnsuringDaemon({
            type: "logs",
            name,
            logType,
            lines
        });
        printLogsResult(result);
        return;
    }

    if (cmd === "info") {
        const name = process.argv[3];
        if (!name) {
            printUsage();
            process.exit(1);
        }

        const result = await sendMessageEnsuringDaemon({
            type: "info",
            name
        });

        printInfoResult(result);
        return;
    }

    if (cmd === "list") {
        const result = await sendMessageEnsuringDaemon({
            type: "list"
        });

        printListResult(result);
        return;
    }

    if (cmd === "monit") {
        const name = process.argv[3];
        if (!name) {
            printUsage();
            process.exit(1);
        }

        while (true) {
            const result = await sendMessageEnsuringDaemon({
                type: "monit",
                name
            });

            const ok = printMonitSnapshot(result);
            if (!ok) break;
            await sleep(1500);
        }
        return;
    }

    printUsage();
    process.exit(1);
}

main().catch(err => {
    console.log(`[ERR] ${err.message || String(err)}`);
    process.exit(1);
});