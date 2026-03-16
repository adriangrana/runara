const fs = require("fs");
const os = require("os");
const path = require("path");

const RUNARA_HOME = path.join(os.homedir(), ".runara");
const WINDOWS_STARTUP_DIR = path.join(
    process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
    "Microsoft",
    "Windows",
    "Start Menu",
    "Programs",
    "Startup"
);
const WINDOWS_AUTOSTART_FILE = path.join(WINDOWS_STARTUP_DIR, "runara-daemon-autostart.cmd");

const MACOS_LAUNCH_AGENTS_DIR = path.join(os.homedir(), "Library", "LaunchAgents");
const MACOS_AUTOSTART_FILE = path.join(MACOS_LAUNCH_AGENTS_DIR, "com.runara.daemon.plist");

const LINUX_AUTOSTART_DIR = path.join(os.homedir(), ".config", "autostart");
const LINUX_AUTOSTART_FILE = path.join(LINUX_AUTOSTART_DIR, "runara-daemon.desktop");

function ensureDir(dirPath) {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
}

function getCliScriptPath() {
    return path.resolve(__dirname, "../cli/cli.js");
}

function getCommandArgs() {
    return [
        process.execPath,
        getCliScriptPath(),
        "daemon",
        "start",
        "--silent-autostart",
        "--no-autostart-setup"
    ];
}

function escapeXml(text) {
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function quoteDesktopArg(arg) {
    return `"${String(arg).replace(/(["\\])/g, "\\$1")}"`;
}

function getPlatformTarget() {
    if (process.platform === "win32") {
        return {
            platform: "win32",
            label: "Windows Startup",
            filePath: WINDOWS_AUTOSTART_FILE,
            dirPath: WINDOWS_STARTUP_DIR
        };
    }

    if (process.platform === "darwin") {
        return {
            platform: "darwin",
            label: "macOS LaunchAgents",
            filePath: MACOS_AUTOSTART_FILE,
            dirPath: MACOS_LAUNCH_AGENTS_DIR
        };
    }

    if (process.platform === "linux") {
        return {
            platform: "linux",
            label: "Linux XDG Autostart",
            filePath: LINUX_AUTOSTART_FILE,
            dirPath: LINUX_AUTOSTART_DIR
        };
    }

    return null;
}

function renderWindowsAutostart() {
    const args = getCommandArgs();
    const [nodePath, cliPath, ...rest] = args;

    return [
        "@echo off",
        "REM Runara daemon autostart",
        `start \"\" /min \"${nodePath}\" \"${cliPath}\" ${rest.join(" ")}`,
        "exit /b 0",
        ""
    ].join("\r\n");
}

function renderMacosAutostart() {
    const args = getCommandArgs();
    const argsXml = args.map(arg => `        <string>${escapeXml(arg)}</string>`).join("\n");
    const stdoutPath = escapeXml(path.join(RUNARA_HOME, "runara-autostart.out.log"));
    const stderrPath = escapeXml(path.join(RUNARA_HOME, "runara-autostart.err.log"));

    return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.runara.daemon</string>
    <key>ProgramArguments</key>
    <array>
${argsXml}
    </array>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <false/>
    <key>ProcessType</key>
    <string>Background</string>
    <key>StandardOutPath</key>
    <string>${stdoutPath}</string>
    <key>StandardErrorPath</key>
    <string>${stderrPath}</string>
</dict>
</plist>
`;
}

function renderLinuxAutostart() {
    const execLine = getCommandArgs().map(quoteDesktopArg).join(" ");

    return [
        "[Desktop Entry]",
        "Type=Application",
        "Version=1.0",
        "Name=Runara Daemon",
        "Comment=Start Runara daemon automatically",
        `Exec=${execLine}`,
        "Terminal=false",
        "Hidden=false",
        "X-GNOME-Autostart-enabled=true",
        ""
    ].join("\n");
}

function renderContent(platform) {
    if (platform === "win32") return renderWindowsAutostart();
    if (platform === "darwin") return renderMacosAutostart();
    if (platform === "linux") return renderLinuxAutostart();
    throw new Error(`Unsupported platform: ${platform}`);
}

function getStatus() {
    const target = getPlatformTarget();

    if (!target) {
        return {
            enabled: false,
            supported: false,
            platform: process.platform,
            label: "Unsupported"
        };
    }

    return {
        enabled: fs.existsSync(target.filePath),
        supported: true,
        platform: target.platform,
        label: target.label,
        filePath: target.filePath
    };
}

function enable() {
    const target = getPlatformTarget();

    if (!target) {
        throw new Error(`Autostart is not supported on platform: ${process.platform}`);
    }

    ensureDir(RUNARA_HOME);
    ensureDir(target.dirPath);

    const content = renderContent(target.platform);
    fs.writeFileSync(target.filePath, content, "utf8");

    return {
        enabled: true,
        supported: true,
        platform: target.platform,
        label: target.label,
        filePath: target.filePath
    };
}

function disable() {
    const target = getPlatformTarget();

    if (!target) {
        throw new Error(`Autostart is not supported on platform: ${process.platform}`);
    }

    if (fs.existsSync(target.filePath)) {
        fs.unlinkSync(target.filePath);
    }

    return {
        enabled: false,
        supported: true,
        platform: target.platform,
        label: target.label,
        filePath: target.filePath
    };
}

module.exports = {
    getStatus,
    enable,
    disable
};
