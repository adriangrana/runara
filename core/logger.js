const fs = require("fs");
const os = require("os");
const path = require("path");

const RUNARA_HOME = path.join(os.homedir(), ".runara");
const LOGS_DIR = path.join(RUNARA_HOME, "logs");

function ensureLogsDir() {
    if (!fs.existsSync(RUNARA_HOME)) {
        fs.mkdirSync(RUNARA_HOME, { recursive: true });
    }

    if (!fs.existsSync(LOGS_DIR)) {
        fs.mkdirSync(LOGS_DIR, { recursive: true });
    }
}

function sanitizeName(name) {
    return String(name).replace(/[<>:"/\\|?*\x00-\x1F]/g, "_");
}

function getLogPaths(name) {
    ensureLogsDir();

    const safe = sanitizeName(name);

    return {
        out: path.join(LOGS_DIR, `${safe}.log`),
        err: path.join(LOGS_DIR, `${safe}.error.log`)
    };
}

function timestamp() {
    return new Date().toISOString();
}

function append(file, text) {
    ensureLogsDir();
    fs.appendFileSync(file, text, "utf8");
}

function writeChunk(file, chunk) {
    const text = Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk ?? "");
    if (!text) return;

    const normalized = text.replace(/\r\n/g, "\n");
    const endsWithNewline = normalized.endsWith("\n");
    const lines = normalized.split("\n");

    if (endsWithNewline) {
        lines.pop();
    }

    for (const line of lines) {
        append(file, `[${timestamp()}] ${line}\n`);
    }
}

function writeOut(name, chunk) {
    const paths = getLogPaths(name);
    writeChunk(paths.out, chunk);
}

function writeErr(name, chunk) {
    const paths = getLogPaths(name);
    writeChunk(paths.err, chunk);
}

function readLogs(name, type = "out", lines = 50) {
    const paths = getLogPaths(name);
    const file = type === "err" ? paths.err : paths.out;

    if (!fs.existsSync(file)) {
        return "";
    }

    const content = fs.readFileSync(file, "utf8");
    const allLines = content.split(/\r?\n/).filter(Boolean);

    return allLines.slice(-lines).join("\n").trim();
}

module.exports = {
    getLogPaths,
    writeOut,
    writeErr,
    readLogs
};