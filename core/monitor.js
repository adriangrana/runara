const os = require("os");
const { exec } = require("child_process");

function execAsync(command) {
    return new Promise((resolve, reject) => {
        exec(command, { windowsHide: true }, (error, stdout, stderr) => {
            if (error) {
                reject(error);
                return;
            }
            resolve({ stdout, stderr });
        });
    });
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

async function getUsageUnix(pid) {
    try {
        const { stdout } = await execAsync(`ps -p ${pid} -o pid=,%cpu=,rss=`);
        const line = stdout.trim();
        if (!line) return null;

        const parts = line.split(/\s+/);
        if (parts.length < 3) return null;

        const cpu = Number.parseFloat(parts[1]);
        const rssKb = Number.parseInt(parts[2], 10);

        return {
            pid,
            cpuPercent: Number.isFinite(cpu) ? cpu : 0,
            cpuText: `${Number.isFinite(cpu) ? cpu.toFixed(1) : "0.0"}%`,
            memoryBytes: Number.isFinite(rssKb) ? rssKb * 1024 : 0
        };
    } catch {
        return null;
    }
}

async function getUsageWindows(pid) {
    try {
        const command = [
            'powershell -NoProfile -Command',
            `"Get-CimInstance Win32_PerfFormattedData_PerfProc_Process |`,
            `Where-Object { $_.IDProcess -eq ${pid} } |`,
            `Select-Object IDProcess,PercentProcessorTime,WorkingSetPrivate |`,
            `ConvertTo-Json -Compress"`
        ].join(" ");

        const { stdout } = await execAsync(command);
        const text = stdout.trim();
        if (!text) return null;

        const data = JSON.parse(text);
        const cpu = Number(data.PercentProcessorTime);
        const workingSet = Number(data.WorkingSetPrivate);

        return {
            pid,
            cpuPercent: Number.isFinite(cpu) ? cpu : 0,
            cpuText: `${Number.isFinite(cpu) ? cpu.toFixed(1) : "0.0"}%`,
            memoryBytes: Number.isFinite(workingSet) ? workingSet : 0
        };
    } catch {
        return null;
    }
}

async function getProcessUsage(pid) {
    if (!isPidAlive(pid)) return null;

    if (os.platform() === "win32") {
        return await getUsageWindows(pid);
    }

    return await getUsageUnix(pid);
}

function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";

    const units = ["B", "KB", "MB", "GB", "TB"];
    let value = bytes;
    let unit = 0;

    while (value >= 1024 && unit < units.length - 1) {
        value /= 1024;
        unit++;
    }

    return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function formatUptime(ms) {
    if (!Number.isFinite(ms) || ms < 0) return "0s";

    const totalSeconds = Math.floor(ms / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    const parts = [];
    if (days) parts.push(`${days}d`);
    if (hours) parts.push(`${hours}h`);
    if (minutes) parts.push(`${minutes}m`);
    parts.push(`${seconds}s`);

    return parts.join(" ");
}

module.exports = {
    isPidAlive,
    getProcessUsage,
    formatBytes,
    formatUptime
};