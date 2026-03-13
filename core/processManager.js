const os = require("os");
const { spawn } = require("child_process");
const registry = require("./registry");
const logger = require("./logger");
const monitor = require("./monitor");

const processes = Object.create(null);

function getShell() {
    if (os.platform() === "win32") {
        return process.env.ComSpec || "cmd.exe";
    }
    return process.env.SHELL || "/bin/sh";
}

function getShellArgs(command) {
    if (os.platform() === "win32") {
        return ["/d", "/s", "/c", command];
    }
    return ["-c", command];
}

function isRuntimeActive(record) {
    return !!record && ["starting", "running", "restarting", "stopping"].includes(record.status);
}

function getRuntime(name) {
    return processes[name] || null;
}

function ensureDefinition(name, command, cwd, overrides = {}) {
    const existing = registry.get(name);

    return registry.upsert({
        name,
        command: command ?? existing?.command,
        cwd: cwd ?? existing?.cwd,
        desiredState: overrides.desiredState ?? existing?.desiredState ?? "stopped",
        autorestart: overrides.autorestart ?? existing?.autorestart ?? true,
        maxRestarts: overrides.maxRestarts ?? existing?.maxRestarts ?? registry.DEFAULTS.maxRestarts,
        restartDelayMs: overrides.restartDelayMs ?? existing?.restartDelayMs ?? registry.DEFAULTS.restartDelayMs,
        minUptimeMs: overrides.minUptimeMs ?? existing?.minUptimeMs ?? registry.DEFAULTS.minUptimeMs
    });
}

async function killProcessTree(pid) {
    if (!pid || !Number.isInteger(pid)) return;

    await new Promise(resolve => {
        if (os.platform() === "win32") {
            const child = spawn("taskkill", ["/PID", String(pid), "/T", "/F"], {
                stdio: "ignore",
                windowsHide: true
            });

            let done = false;
            const finish = () => {
                if (done) return;
                done = true;
                resolve();
            };

            child.on("exit", finish);
            child.on("error", finish);
            setTimeout(finish, 3000);
            return;
        }

        try {
            process.kill(pid, "SIGTERM");
        } catch {}

        setTimeout(() => {
            try {
                process.kill(pid, 0);
                try { process.kill(pid, "SIGKILL"); } catch {}
            } catch {}
            resolve();
        }, 1200);
    });
}

function waitForProcessExit(record, timeoutMs = 3000) {
    return new Promise(resolve => {
        if (!record || !record.proc) {
            resolve();
            return;
        }

        let done = false;

        const finish = () => {
            if (done) return;
            done = true;
            resolve();
        };

        record.proc.once("exit", finish);
        record.proc.once("close", finish);

        setTimeout(finish, timeoutMs);
    });
}

function cleanupRuntime(name) {
    const record = processes[name];
    if (!record) return;

    if (record.restartTimer) {
        clearTimeout(record.restartTimer);
        record.restartTimer = null;
    }

    delete processes[name];
}

function attachLogging(name, child) {
    if (child.stdout) {
        child.stdout.on("data", chunk => logger.writeOut(name, chunk));
    }

    if (child.stderr) {
        child.stderr.on("data", chunk => logger.writeErr(name, chunk));
    }
}

function spawnManagedProcess(definition, options = {}) {
    const {
        name,
        command,
        cwd,
        desiredState,
        autorestart,
        maxRestarts,
        restartDelayMs,
        minUptimeMs
    } = definition;

    const shell = getShell();
    const shellArgs = getShellArgs(command);

    const child = spawn(shell, shellArgs, {
        cwd,
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true
    });

    const record = {
        name,
        command,
        cwd,
        desiredState,
        autorestart,
        maxRestarts,
        restartDelayMs,
        minUptimeMs,
        proc: child,
        pid: child.pid || null,
        status: "starting",
        startedAt: Date.now(),
        restartCount: options.restartCount || 0,
        restartTimer: null,
        stopRequested: false,
        lastExitCode: null,
        lastExitSignal: null
    };

    processes[name] = record;
    attachLogging(name, child);

    child.on("spawn", () => {
        record.status = "running";
        record.startedAt = Date.now();
        record.pid = child.pid || null;
    });

    child.on("error", err => {
        logger.writeErr(name, `Runara spawn error: ${err.message}`);
    });

    child.on("exit", (code, signal) => {
        record.lastExitCode = code;
        record.lastExitSignal = signal;
        record.pid = null;
        record.proc = null;

        const runtimeMs = Date.now() - (record.startedAt || Date.now());
        const consideredHealthy = runtimeMs >= record.minUptimeMs;
        if (consideredHealthy) {
            record.restartCount = 0;
        }

        if (record.stopRequested || record.desiredState !== "started") {
            record.status = "stopped";
            cleanupRuntime(name);
            return;
        }

        if (!record.autorestart) {
            record.status = "crashed";
            cleanupRuntime(name);
            return;
        }

        record.restartCount += 1;

        if (record.restartCount > record.maxRestarts) {
            record.status = "failed";
            logger.writeErr(name, `Exceeded max restarts (${record.maxRestarts})`);
            cleanupRuntime(name);
            return;
        }

        record.status = "restarting";
        record.restartTimer = setTimeout(() => {
            const latestDef = registry.get(name);
            if (!latestDef || latestDef.desiredState !== "started") {
                cleanupRuntime(name);
                return;
            }

            spawnManagedProcess(latestDef, {
                restartCount: record.restartCount
            });
        }, record.restartDelayMs);
    });

    return record;
}

async function run(command, name, options = {}) {
    const finalName = String(name || "").trim();
    const finalCommand = String(command || "").trim();
    const finalCwd = options.cwd || process.cwd();
    const desiredState = options.desiredState === "stopped" ? "stopped" : "started";

    if (!finalName) {
        return { error: "Missing process name" };
    }

    if (!finalCommand) {
        return { error: "Missing command" };
    }

    const current = getRuntime(finalName);
    if (current && isRuntimeActive(current)) {
        return { error: `Process "${finalName}" is already running` };
    }

    const definition = ensureDefinition(finalName, finalCommand, finalCwd, {
        desiredState,
        autorestart: options.autorestart,
        maxRestarts: options.maxRestarts,
        restartDelayMs: options.restartDelayMs,
        minUptimeMs: options.minUptimeMs
    });

    if (!definition) {
        return { error: "Failed to persist process definition" };
    }

    if (definition.desiredState === "stopped") {
        return {
            status: "registered",
            name: definition.name,
            command: definition.command,
            cwd: definition.cwd,
            desiredState: definition.desiredState,
            autorestart: definition.autorestart,
            maxRestarts: definition.maxRestarts,
            restartDelayMs: definition.restartDelayMs,
            minUptimeMs: definition.minUptimeMs,
            pid: null
        };
    }

    const record = spawnManagedProcess(definition);

    return {
        status: "started",
        name: definition.name,
        command: definition.command,
        cwd: definition.cwd,
        desiredState: definition.desiredState,
        autorestart: definition.autorestart,
        maxRestarts: definition.maxRestarts,
        restartDelayMs: definition.restartDelayMs,
        minUptimeMs: definition.minUptimeMs,
        pid: record.pid
    };
}

async function startSaved(name) {
    const definition = registry.get(name);

    if (!definition) {
        return { error: `Process "${name}" not found` };
    }

    const current = getRuntime(name);
    if (current && isRuntimeActive(current)) {
        return { error: `Process "${name}" is already running` };
    }

    registry.setDesiredState(name, "started");
    const updated = registry.get(name);

    return await run(updated.command, updated.name, {
        cwd: updated.cwd,
        desiredState: "started",
        autorestart: updated.autorestart,
        maxRestarts: updated.maxRestarts,
        restartDelayMs: updated.restartDelayMs,
        minUptimeMs: updated.minUptimeMs
    });
}

async function stop(name, options = {}) {
    const preserveDesiredState = options.preserveDesiredState === true;

    const definition = registry.get(name);
    const record = getRuntime(name);

    if (!definition && !record) {
        return { error: `Process "${name}" not found` };
    }

    if (definition && !preserveDesiredState) {
        registry.setDesiredState(name, "stopped");
    }

    if (!record) {
        return {
            status: "stopped",
            name
        };
    }

    record.stopRequested = true;

    if (!preserveDesiredState) {
        record.desiredState = "stopped";
    }

    record.status = "stopping";

    if (record.restartTimer) {
        clearTimeout(record.restartTimer);
        record.restartTimer = null;
    }

    const pidToKill = record.pid;
    await killProcessTree(pidToKill);
    await waitForProcessExit(record, 3000);

    record.proc = null;
    record.pid = null;
    record.status = "stopped";
    cleanupRuntime(name);

    return {
        status: "stopped",
        name
    };
}

async function remove(name) {
    const definition = registry.get(name);
    const record = getRuntime(name);

    if (!definition && !record) {
        return { error: `Process "${name}" not found` };
    }

    if (record) {
        record.stopRequested = true;
        record.desiredState = "stopped";
        record.status = "stopping";

        if (record.restartTimer) {
            clearTimeout(record.restartTimer);
            record.restartTimer = null;
        }

        await killProcessTree(record.pid);
        cleanupRuntime(name);
    }

    registry.remove(name);

    return {
        status: "removed",
        name
    };
}

async function restart(name) {
    const definition = registry.get(name);
    const record = getRuntime(name);

    if (!definition && !record) {
        return { error: `Process "${name}" not found` };
    }

    const base = definition || {
        name: record.name,
        command: record.command,
        cwd: record.cwd,
        autorestart: record.autorestart,
        maxRestarts: record.maxRestarts,
        restartDelayMs: record.restartDelayMs,
        minUptimeMs: record.minUptimeMs
    };

    if (record) {
        await stop(name);
    }

    registry.upsert({
        ...base,
        desiredState: "started"
    });

    return await run(base.command, base.name, {
        cwd: base.cwd,
        desiredState: "started",
        autorestart: base.autorestart,
        maxRestarts: base.maxRestarts,
        restartDelayMs: base.restartDelayMs,
        minUptimeMs: base.minUptimeMs
    });
}

async function startAll() {
    const defs = registry.read();
    const results = [];

    for (const entry of defs) {
        const current = getRuntime(entry.name);
        if (current && isRuntimeActive(current)) {
            results.push({
                name: entry.name,
                status: "skipped",
                reason: "already running"
            });
            continue;
        }

        const result = await startSaved(entry.name);
        results.push(result);
    }

    return {
        status: "started_all",
        results
    };
}

async function stopAllForDaemonShutdown() {
    const names = new Set([
        ...registry.read().map(p => p.name),
        ...Object.keys(processes)
    ]);

    const results = [];
    for (const name of names) {
        try {
            results.push(await stop(name, { preserveDesiredState: true }));
        } catch (err) {
            results.push({
                name,
                error: err.message || String(err)
            });
        }
    }

    return {
        status: "stopped_all_for_shutdown",
        results
    };
}

async function stopAll() {
    const names = new Set([
        ...registry.read().map(p => p.name),
        ...Object.keys(processes)
    ]);

    const results = [];
    for (const name of names) {
        try {
            results.push(await stop(name));
        } catch (err) {
            results.push({
                name,
                error: err.message || String(err)
            });
        }
    }

    return {
        status: "stopped_all",
        results
    };
}

async function restartAll() {
    const defs = registry.read();
    const results = [];

    for (const entry of defs) {
        results.push(await restart(entry.name));
    }

    return {
        status: "restarted_all",
        results
    };
}

async function removeAll() {
    const names = new Set([
        ...registry.read().map(p => p.name),
        ...Object.keys(processes)
    ]);

    const results = [];
    for (const name of names) {
        results.push(await remove(name));
    }

    return {
        status: "removed_all",
        results
    };
}

async function restoreDesiredProcesses() {
    const defs = registry.read();

    for (const entry of defs) {
        if (entry.desiredState !== "started") continue;

        const current = getRuntime(entry.name);
        if (current && isRuntimeActive(current)) continue;

        try {
            spawnManagedProcess(entry);
        } catch (err) {
            logger.writeErr(entry.name, `Restore failed: ${err.message}`);
        }
    }
}

async function enrichProcessState(definition) {
    const runtime = getRuntime(definition.name);
    const status = runtime ? runtime.status : "stopped";
    const pid = runtime?.pid ?? null;
    const restartCount = runtime?.restartCount ?? 0;
    const startedAt = runtime?.startedAt ?? null;
    const uptimeMs = startedAt ? Date.now() - startedAt : 0;

    let usage = null;
    if (pid) {
        usage = await monitor.getProcessUsage(pid);
    }

    return {
        name: definition.name,
        command: definition.command,
        cwd: definition.cwd,
        desiredState: definition.desiredState,
        autorestart: definition.autorestart,
        maxRestarts: definition.maxRestarts,
        restartDelayMs: definition.restartDelayMs,
        minUptimeMs: definition.minUptimeMs,
        status,
        pid,
        restartCount,
        startedAt,
        uptime: startedAt ? monitor.formatUptime(uptimeMs) : "-",
        cpuText: usage?.cpuText ?? "-",
        memoryText: usage ? monitor.formatBytes(usage.memoryBytes) : "-",
        lastExitCode: runtime?.lastExitCode ?? "-",
        lastExitSignal: runtime?.lastExitSignal ?? "-"
    };
}

async function info(name) {
    const definition = registry.get(name);
    const runtime = getRuntime(name);

    if (!definition && !runtime) {
        return { error: `Process "${name}" not found` };
    }

    const base = definition || {
        name: runtime.name,
        command: runtime.command,
        cwd: runtime.cwd,
        desiredState: runtime.desiredState || "stopped",
        autorestart: runtime.autorestart ?? true,
        maxRestarts: runtime.maxRestarts ?? registry.DEFAULTS.maxRestarts,
        restartDelayMs: runtime.restartDelayMs ?? registry.DEFAULTS.restartDelayMs,
        minUptimeMs: runtime.minUptimeMs ?? registry.DEFAULTS.minUptimeMs
    };

    return await enrichProcessState(base);
}

async function list() {
    const defs = registry.read();
    const items = [];

    for (const entry of defs) {
        items.push(await enrichProcessState(entry));
    }

    return { items };
}

async function monit(name) {
    if (name === "all") {
        return await list();
    }

    const item = await info(name);
    if (item.error) return item;
    return { items: [item] };
}

function logs(name, logType = "out", lines = 50) {
    const entry = registry.get(name);
    const runtime = getRuntime(name);

    if (!entry && !runtime) {
        return { error: `Process "${name}" not found` };
    }

    return {
        name,
        content: logger.readLogs(name, logType, lines)
    };
}
async function setDefinition(name, changes = {}) {
    const definition = registry.get(name);

    if (!definition) {
        return { error: `Process "${name}" not found` };
    }

    const patch = {};

    if (changes.command != null) patch.command = changes.command;
    if (changes.cwd != null) patch.cwd = changes.cwd;
    if (changes.autorestart != null) patch.autorestart = changes.autorestart;
    if (changes.maxRestarts != null) patch.maxRestarts = changes.maxRestarts;
    if (changes.restartDelayMs != null) patch.restartDelayMs = changes.restartDelayMs;
    if (changes.minUptimeMs != null) patch.minUptimeMs = changes.minUptimeMs;
    if (changes.desiredState != null) patch.desiredState = changes.desiredState;

    const updated = registry.update(name, patch);

    if (!updated) {
        return { error: `Failed to update process "${name}"` };
    }

    const runtime = getRuntime(name);
    const restartNeeded =
        !!runtime &&
        (
            changes.command != null ||
            changes.cwd != null
        );

    return {
        status: "updated",
        name: updated.name,
        command: updated.command,
        cwd: updated.cwd,
        desiredState: updated.desiredState,
        autorestart: updated.autorestart,
        maxRestarts: updated.maxRestarts,
        restartDelayMs: updated.restartDelayMs,
        minUptimeMs: updated.minUptimeMs,
        restartNeeded
    };
}

async function shutdown() {
    return await stopAllForDaemonShutdown();
}

module.exports = {
    run,
    startSaved,
    startAll,
    stop,
    stopAll,
    stopAllForDaemonShutdown,
    restart,
    restartAll,
    remove,
    removeAll,
    restoreDesiredProcesses,
    info,
    list,
    monit,
    logs,
    setDefinition,
    shutdown
};