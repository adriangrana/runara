function ansi(code, text) {
    return `\x1b[${code}m${text}\x1b[0m`;
}

const C = {
    bold: text => ansi("1", text),
    dim: text => ansi("2", text),
    gray: text => ansi("90", text),
    cyan: text => ansi("36", text),
    blue: text => ansi("34", text),
    green: text => ansi("32", text),
    yellow: text => ansi("33", text),
    red: text => ansi("31", text),
    magenta: text => ansi("35", text),
    white: text => ansi("97", text)
};

function stripAnsi(text) {
    return String(text ?? "").replace(/\x1b\[[0-9;]*m/g, "");
}

function padCell(value, width, align = "left") {
    const raw = String(value ?? "-");
    const visible = stripAnsi(raw);
    if (visible.length >= width) return raw;

    const padding = " ".repeat(width - visible.length);
    return align === "right" ? padding + raw : raw + padding;
}

function truncateCell(value, maxWidth) {
    const raw = String(value ?? "-");
    const visible = stripAnsi(raw);
    if (visible.length <= maxWidth) return raw;
    return visible.slice(0, Math.max(1, maxWidth - 1)) + "…";
}

function colorStatus(status) {
    const s = String(status ?? "-").toLowerCase();
    if (s === "running") return C.green(status);
    if (s === "starting" || s === "restarting") return C.yellow(status);
    if (s === "stopping") return C.magenta(status);
    if (s === "failed" || s === "crashed") return C.red(status);
    if (s === "stopped") return C.gray(status);
    return C.white(status);
}

function colorDesired(desired) {
    return desired === "started" ? C.cyan(desired) : C.gray(desired);
}

function colorCpu(text) {
    const plain = String(text ?? "-");
    if (plain === "-" || plain === "n/a") return C.gray(plain);
    return C.yellow(plain);
}

function colorMemory(text) {
    const plain = String(text ?? "-");
    if (plain === "-" || plain === "0 B") return C.gray(plain);
    return C.blue(plain);
}

function printElegantTable(headers, rows, config = {}) {
    const maxWidths = config.maxWidths || {};
    const aligns = config.aligns || {};

    const widths = headers.map((header, i) => {
        let max = stripAnsi(header).length;
        for (const row of rows) {
            const len = stripAnsi(row[i] ?? "-").length;
            if (len > max) max = len;
        }
        if (maxWidths[i]) max = Math.min(max, maxWidths[i]);
        return max;
    });

    const top = C.gray(`╭${widths.map(w => "─".repeat(w + 2)).join("┬")}╮`);
    const mid = C.gray(`├${widths.map(w => "─".repeat(w + 2)).join("┼")}┤`);
    const bot = C.gray(`╰${widths.map(w => "─".repeat(w + 2)).join("┴")}╯`);

    const formatRow = row => {
        const cells = row.map((cell, i) => {
            const truncated = truncateCell(cell, widths[i]);
            return padCell(truncated, widths[i], aligns[i] || "left");
        });
        return `│ ${cells.join(" │ ")} │`;
    };

    console.log(top);
    console.log(formatRow(headers.map(h => C.bold(C.white(h)))));
    console.log(mid);
    for (const row of rows) {
        console.log(formatRow(row));
    }
    console.log(bot);
}
function padBanner(value, width) {
    const raw = String(value ?? "");
    const visible = stripAnsi(raw);
    if (visible.length >= width) return raw;
    return raw + " ".repeat(width - visible.length);
}
function printDaemonBanner({ pid, host = "127.0.0.1", port = 43521, version = "0.1.0" } = {}) {
    const title = C.bold(C.cyan("RUNARA"));
    const subtitle = C.dim("Modern Node.js process manager");
    const meta = C.gray(`PID ${pid ?? "-"}  •  ${host}:${port}  •  v${version}`);

    console.log("");
    console.log(C.gray("╭──────────────────────────────────────────────────────────────╮"));
    console.log(`│ ${padBanner(title, 60)} │`);
    console.log(`│ ${padBanner(subtitle, 60)} │`);
    console.log(C.gray("├──────────────────────────────────────────────────────────────┤"));
    console.log(`│ ${padBanner(meta, 60)} │`);
    console.log(C.gray("╰──────────────────────────────────────────────────────────────╯"));
    console.log("");
}


module.exports = {
    C,
    stripAnsi,
    padCell,
    truncateCell,
    colorStatus,
    colorDesired,
    colorCpu,
    colorMemory,
    printElegantTable,
    printDaemonBanner,
    padBanner
};