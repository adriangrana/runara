const fs = require("fs");
const os = require("os");
const path = require("path");
const net = require("net");
const pm = require("../core/processManager");

const RUNARA_HOME = path.join(os.homedir(), ".runara");
const PID_FILE = path.join(RUNARA_HOME, "runara.pid");
const PORT = 43521;
const HOST = "127.0.0.1";

let server = null;
let shuttingDown = false;

ensureRunaraHome();
checkExistingDaemon();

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

function checkExistingDaemon() {
    const pid = readPid();
    if (!pid) return;

    if (isPidAlive(pid)) {
        console.log(`Runara daemon already running (PID: ${pid})`);
        process.exit(0);
    }

    try {
        fs.unlinkSync(PID_FILE);
    } catch { }
}

function writePid() {
    fs.writeFileSync(PID_FILE, String(process.pid), "utf8");
}

function cleanupPid() {
    try {
        if (fs.existsSync(PID_FILE)) {
            fs.unlinkSync(PID_FILE);
        }
    } catch { }
}

async function restoreProcesses() {
    try {
        await pm.restoreDesiredProcesses();
    } catch (err) {
        console.error("Restore failed:", err.message);
    }
}

async function handleMessage(msg) {
    if (!msg || typeof msg !== "object") {
        return { error: "Invalid message" };
    }
    if (msg.type === "set") {
        return await pm.setDefinition(msg.name, {
            command: msg.command,
            cwd: msg.cwd,
            desiredState: msg.desiredState,
            autorestart: msg.autorestart,
            maxRestarts: msg.maxRestarts,
            restartDelayMs: msg.restartDelayMs,
            minUptimeMs: msg.minUptimeMs
        });
    }
    if (msg.type === "ping") {
        return { ok: true, pid: process.pid, shuttingDown };
    }

    if (msg.type === "shutdown") {
        shutdown("remote");
        return { ok: true, message: "Daemon shutdown started" };
    }

    if (shuttingDown) {
        return { error: "Daemon is shutting down" };
    }

    if (msg.type === "run") {
        return await pm.run(msg.command, msg.name, {
            cwd: msg.cwd,
            desiredState: "started"
        });
    }

    if (msg.type === "start_saved") {
        return await pm.startSaved(msg.name);
    }

    if (msg.type === "start_saved_all") {
        return await pm.startAll();
    }

    if (msg.type === "stop") {
        if (msg.name === "all") {
            return await pm.stopAll();
        }
        return await pm.stop(msg.name);
    }

    if (msg.type === "restart") {
        if (msg.name === "all") {
            return await pm.restartAll();
        }
        return await pm.restart(msg.name);
    }

    if (msg.type === "remove") {
        if (msg.name === "all") {
            return await pm.removeAll();
        }
        return await pm.remove(msg.name);
    }

    if (msg.type === "logs") {
        return pm.logs(msg.name, msg.logType || "out", msg.lines || 50);
    }

    if (msg.type === "info") {
        return await pm.info(msg.name);
    }

    if (msg.type === "list") {
        return await pm.list();
    }

    if (msg.type === "monit") {
        return await pm.monit(msg.name);
    }

    return { error: `Unknown message type: ${msg.type}` };
}

function closeServer(serverInstance) {
    return new Promise(resolve => {
        if (!serverInstance) {
            resolve();
            return;
        }

        serverInstance.close(() => resolve());
        setTimeout(resolve, 1500);
    });
}

async function shutdown(signal = "SIGTERM") {
    if (shuttingDown) return;
    shuttingDown = true;

    console.log(`Runara daemon shutting down (${signal})...`);

    try {
        await closeServer(server);
    } catch { }

    try {
        await pm.stopAllForDaemonShutdown();
    } catch (err) {
        console.error("Stop all failed:", err.message);
    }

    cleanupPid();

    setTimeout(() => {
        process.exit(0);
    }, 400);
}

function startServer() {
    server = net.createServer(socket => {
        let buffer = "";

        socket.on("data", async chunk => {
            buffer += chunk.toString("utf8");

            let newlineIndex;
            while ((newlineIndex = buffer.indexOf("\n")) >= 0) {
                const raw = buffer.slice(0, newlineIndex).trim();
                buffer = buffer.slice(newlineIndex + 1);

                if (!raw) continue;

                let response;
                try {
                    const msg = JSON.parse(raw);
                    response = await handleMessage(msg);
                } catch (err) {
                    response = { error: err.message || String(err) };
                }

                socket.end(JSON.stringify(response));
                return;
            }
        });

        socket.on("error", () => { });
    });

    server.on("error", err => {
        console.error("Daemon server error:", err.message);
        cleanupPid();
        process.exit(1);
    });

    server.listen(PORT, HOST, async () => {
        writePid();
        console.log(`Runara daemon listening on ${HOST}:${PORT}`);
        await restoreProcesses();
    });

    process.on("SIGINT", () => {
        shutdown("SIGINT");
    });

    process.on("SIGTERM", () => {
        shutdown("SIGTERM");
    });

    process.on("exit", cleanupPid);
}

startServer();