const fs = require("fs");
const path = require("path");
const os = require("os");

const RUNARA_HOME = path.join(os.homedir(), ".runara");
const DB = path.join(RUNARA_HOME, "db.json");

const DEFAULTS = {
    desiredState: "stopped",
    autorestart: true,
    maxRestarts: 10,
    restartDelayMs: 2000,
    minUptimeMs: 2000
};

ensureStorage();

function ensureStorage() {
    if (!fs.existsSync(RUNARA_HOME)) {
        fs.mkdirSync(RUNARA_HOME, { recursive: true });
    }

    if (!fs.existsSync(DB)) {
        fs.writeFileSync(DB, "[]", "utf8");
    }
}

function toPositiveInt(value, fallback) {
    const parsed = Number.parseInt(value, 10);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

function normalizeEntry(entry) {
    if (!entry || !entry.name || !entry.command || !entry.cwd) {
        return null;
    }

    return {
        name: String(entry.name),
        command: String(entry.command),
        cwd: String(entry.cwd),
        desiredState: entry.desiredState === "started" ? "started" : "stopped",
        autorestart: entry.autorestart !== false,
        maxRestarts: toPositiveInt(entry.maxRestarts, DEFAULTS.maxRestarts),
        restartDelayMs: toPositiveInt(entry.restartDelayMs, DEFAULTS.restartDelayMs),
        minUptimeMs: toPositiveInt(entry.minUptimeMs, DEFAULTS.minUptimeMs)
    };
}

function read() {
    try {
        ensureStorage();
        const raw = fs.readFileSync(DB, "utf8");
        const parsed = JSON.parse(raw);

        if (!Array.isArray(parsed)) {
            throw new Error("Registry root is not an array");
        }

        return parsed.map(normalizeEntry).filter(Boolean);
    } catch (err) {
        console.error("Runara registry corrupted. Resetting.", err.message);
        write([]);
        return [];
    }
}

function write(data) {
    ensureStorage();
    fs.writeFileSync(DB, JSON.stringify(data, null, 2), "utf8");
}

function upsert(processEntry) {
    const normalized = normalizeEntry(processEntry);
    if (!normalized) return null;

    const db = read();
    const existingIndex = db.findIndex(p => p.name === normalized.name);

    if (existingIndex >= 0) {
        db[existingIndex] = {
            ...db[existingIndex],
            ...normalized
        };
    } else {
        db.push(normalized);
    }

    write(db);
    return normalized;
}

function remove(name) {
    const db = read().filter(p => p.name !== name);
    write(db);
}

function get(name) {
    return read().find(p => p.name === name) || null;
}

function setDesiredState(name, desiredState) {
    const db = read();
    const index = db.findIndex(p => p.name === name);

    if (index === -1) return false;

    db[index].desiredState = desiredState === "started" ? "started" : "stopped";
    write(db);
    return true;
}
function update(name, patch = {}) {
    const db = read();
    const index = db.findIndex(p => p.name === name);

    if (index === -1) return null;

    const merged = {
        ...db[index],
        ...patch,
        name: db[index].name
    };

    const normalized = normalizeEntry(merged);
    if (!normalized) return null;

    db[index] = normalized;
    write(db);
    return normalized;
}

module.exports = {
    DEFAULTS,
    read,
    write,
    upsert,
    update,
    remove,
    get,
    setDesiredState
};