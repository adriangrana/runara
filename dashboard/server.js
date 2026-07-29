const fs = require("fs");
const os = require("os");
const path = require("path");
const net = require("net");
const http = require("http");
const { URL } = require("url");

const RUNARA_HOME = path.join(os.homedir(), ".runara");
const DASHBOARD_PID_FILE = path.join(RUNARA_HOME, "dashboard.pid");
const DASHBOARD_PORT = 43522;
const DAEMON_PORT = 43521;
const HOST = "127.0.0.1";
const DAEMON_REQUEST_TIMEOUT_MS = 30000;

let server = null;

function ensureRunaraHome() {
    if (!fs.existsSync(RUNARA_HOME)) {
        fs.mkdirSync(RUNARA_HOME, { recursive: true });
    }
}

function writeDashboardPid() {
    try {
        ensureRunaraHome();
        fs.writeFileSync(DASHBOARD_PID_FILE, String(process.pid), "utf8");
    } catch (err) {
        console.error(`[ERR] Failed to write dashboard PID file: ${err.message}`);
    }
}

function removeDashboardPidFile() {
    try {
        if (fs.existsSync(DASHBOARD_PID_FILE)) {
            fs.unlinkSync(DASHBOARD_PID_FILE);
        }
    } catch { }
}

function sendMessageToDaemon(message, timeoutMs = DAEMON_REQUEST_TIMEOUT_MS, connection = {}) {
    return new Promise((resolve, reject) => {
        const socket = net.createConnection({
            host: connection.host || HOST,
            port: connection.port || DAEMON_PORT
        });
        let settled = false;
        let buffer = "";

        const finish = (error, result) => {
            if (settled) return;
            settled = true;
            try { socket.destroy(); } catch { }
            if (error) reject(error);
            else resolve(result);
        };

        socket.setTimeout(timeoutMs);

        socket.on("connect", () => {
            socket.write(JSON.stringify(message) + "\n");
        });

        socket.on("data", chunk => {
            buffer += chunk.toString("utf8");
        });

        socket.on("end", () => {
            try {
                const response = JSON.parse(buffer || "{}");
                finish(null, response);
            } catch (err) {
                finish(new Error("Invalid JSON response from daemon"));
            }
        });

        socket.on("timeout", () => finish(new Error("Request timed out")));
        socket.on("error", err => finish(err));
    });
}

async function isDaemonAlive() {
    try {
        const result = await sendMessageToDaemon({ type: "ping" }, 3000);
        return result && result.ok === true;
    } catch (err) {
        return false;
    }
}

// API endpoints
async function handleGetProcesses(req, res) {
    try {
        const result = await sendMessageToDaemon({ type: "list" });
        
        if (result.error) {
            res.writeHead(500, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: result.error }));
            return;
        }

        // La respuesta del daemon viene con formato { items: [...] }
        // Pero necesitamos devolver el array directamente para el frontend
        const processes = result.items || [];
        
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(processes));
    } catch (err) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: err.message }));
    }
}

async function handleGetProcess(req, res, name) {
    try {
        const result = await sendMessageToDaemon({ type: "info", name });
        
        if (result.error) {
            res.writeHead(404, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: result.error }));
            return;
        }

        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(result.process || {}));
    } catch (err) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: err.message }));
    }
}

async function handleProcessAction(req, res, name, action) {
    try {
        const result = await sendMessageToDaemon({ type: action, name });
        
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(result));
    } catch (err) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: err.message }));
    }
}

async function handleGetLogs(req, res, name, query) {
    try {
        const logType = query.get("type") || "out";
        const lines = parseInt(query.get("lines") || "100", 10);
        
        const result = await sendMessageToDaemon({ 
            type: "logs", 
            name, 
            logType,
            lines 
        });
        
        if (result.error) {
            res.writeHead(404, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: result.error }));
            return;
        }

        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(result));
    } catch (err) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: err.message }));
    }
}

async function handleDaemonStatus(req, res) {
    try {
        const isAlive = await isDaemonAlive();
        const result = {
            status: isAlive ? "running" : "stopped",
            port: DAEMON_PORT,
            host: HOST
        };
        
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(result));
    } catch (err) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: err.message }));
    }
}

async function handleDaemonStop(req, res) {
    try {
        const result = await sendMessageToDaemon({ type: "shutdown" });
        
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(result));
    } catch (err) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: err.message }));
    }
}

async function handleDashboardStop(req, res) {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "stopping" }));
    
    // Para el servidor después de enviar respuesta
    setTimeout(() => {
        console.log("\n[OK] Dashboard server stopping...");
        removeDashboardPidFile();
        process.exit(0);
    }, 100);
}

async function handleAddProcess(req, res) {
    try {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', async () => {
            const processData = JSON.parse(body);
            
            // Build message object like the CLI does
            const message = {
                type: "run",
                command: processData.command,
                name: processData.name,
                cwd: processData.cwd || null,
                desiredState: processData.startImmediately === false ? "stopped" : "started",
                autorestart: processData.autorestart !== false,
                maxRestarts: processData.maxRestarts || null,
                restartDelayMs: processData.restartDelay || null,
                minUptimeMs: processData.minUptime || null
            };
            
            const result = await sendMessageToDaemon(message);
            
            if (result.error) {
                res.writeHead(400, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ error: result.error }));
                return;
            }
            
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: true, process: result }));
        });
    } catch (err) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: err.message }));
    }
}

async function handleUpdateProcessConfig(req, res, name) {
    try {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', async () => {
            const config = JSON.parse(body);
            
            // Build message object like the CLI does
            const message = {
                type: "set",
                name: name,
                command: config.command || null,
                cwd: config.cwd || null,
                autorestart: config.autorestart,
                maxRestarts: config.maxRestarts,
                restartDelayMs: config.restartDelay,
                minUptimeMs: config.minUptime,
                desiredState: config.autostart === true ? "started" : 
                             config.autostart === false ? "stopped" : null
            };
            
            const result = await sendMessageToDaemon(message);
            
            if (result.error) {
                res.writeHead(400, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ error: result.error }));
                return;
            }
            
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: true }));
        });
    } catch (err) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: err.message }));
    }
}

function serveStaticFile(req, res, filePath, contentType) {
    try {
        if (!fs.existsSync(filePath)) {
            res.writeHead(404);
            res.end("File not found");
            return;
        }
        
        const content = fs.readFileSync(filePath);
        res.writeHead(200, { "Content-Type": contentType });
        res.end(content);
    } catch (err) {
        res.writeHead(500);
        res.end("Internal server error");
    }
}

function serveReactApp(req, res, pathname) {
    // Try to serve from dist directory first (production build)
    const distPath = path.join(__dirname, 'dist', pathname === '/' ? 'index.html' : pathname.substring(1));
    
    if (fs.existsSync(distPath)) {
        const ext = path.extname(distPath);
        let contentType = 'text/plain';
        
        switch (ext) {
            case '.html': contentType = 'text/html; charset=utf-8'; break;
            case '.js': contentType = 'application/javascript'; break;
            case '.css': contentType = 'text/css'; break;
            case '.json': contentType = 'application/json'; break;
            case '.png': contentType = 'image/png'; break;
            case '.jpg': case '.jpeg': contentType = 'image/jpeg'; break;
            case '.svg': contentType = 'image/svg+xml'; break;
        }
        
        return serveStaticFile(req, res, distPath, contentType);
    }

    // Fallback to serving index.html for SPA routing
    const indexPath = path.join(__dirname, 'dist', 'index.html');
    if (fs.existsSync(indexPath)) {
        return serveStaticFile(req, res, indexPath, 'text/html; charset=utf-8');
    }

    // Final fallback to development index.html
    const devIndexPath = path.join(__dirname, 'index.html');
    if (fs.existsSync(devIndexPath)) {
        return serveStaticFile(req, res, devIndexPath, 'text/html; charset=utf-8');
    }

    res.writeHead(404);
    res.end("Not found");
}

function requestHandler(req, res) {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const pathname = url.pathname;
    const method = req.method;

    // CORS headers for API requests
    if (pathname.startsWith("/api/")) {
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, PATCH, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type");
        
        if (method === "OPTIONS") {
            res.writeHead(200);
            res.end();
            return;
        }
    }

    // API Routes
    if (pathname === "/api/processes" && method === "GET") {
        return handleGetProcesses(req, res);
    }
    
    if (pathname === "/api/processes" && method === "POST") {
        return handleAddProcess(req, res);
    }
    
    if (pathname === "/api/daemon/status" && method === "GET") {
        return handleDaemonStatus(req, res);
    }
    
    if (pathname === "/api/daemon/stop" && method === "POST") {
        return handleDaemonStop(req, res);
    }
    
    if (pathname === "/api/dashboard/stop" && method === "POST") {
        return handleDashboardStop(req, res);
    }
    
    // Process-specific routes
    const processMatch = pathname.match(/^\/api\/processes\/([^\/]+)$/);
    if (processMatch) {
        const name = decodeURIComponent(processMatch[1]);
        
        if (method === "GET") {
            return handleGetProcess(req, res, name);
        }
        if (method === "DELETE") {
            return handleProcessAction(req, res, name, "remove");
        }
        if (method === "PATCH") {
            // TODO: Implement process update
            res.writeHead(501, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "Process update not implemented yet" }));
            return;
        }
    }
    
    // Process action routes
    const actionMatch = pathname.match(/^\/api\/processes\/([^\/]+)\/(start|stop|restart)$/);
    if (actionMatch && method === "POST") {
        const name = decodeURIComponent(actionMatch[1]);
        const action = actionMatch[2];
        return handleProcessAction(req, res, name, action);
    }
    
    // Logs route
    const logsMatch = pathname.match(/^\/api\/processes\/([^\/]+)\/logs$/);
    if (logsMatch && method === "GET") {
        const name = decodeURIComponent(logsMatch[1]);
        return handleGetLogs(req, res, name, url.searchParams);
    }

    // Process config route
    const configMatch = pathname.match(/^\/api\/processes\/([^\/]+)\/config$/);
    if (configMatch && method === "PUT") {
        const name = decodeURIComponent(configMatch[1]);
        return handleUpdateProcessConfig(req, res, name);
    }

    // Static files and SPA routing
    if (pathname.startsWith('/api/')) {
        // API routes are handled above, if we get here it's 404
        res.writeHead(404);
        res.end("API endpoint not found");
        return;
    }

    // Serve React app (handles all non-API routes)
    return serveReactApp(req, res, pathname);
}

function startServer() {
    return new Promise((resolve, reject) => {
        server = http.createServer(requestHandler);
        
        server.listen(DASHBOARD_PORT, HOST, () => {
            writeDashboardPid();
            resolve(DASHBOARD_PORT);
        });
        
        server.on("error", reject);
    });
}

function stopServer() {
    return new Promise(resolve => {
        if (server) {
            server.close(() => resolve());
        } else {
            resolve();
        }
    });
}

module.exports = {
    startServer,
    stopServer,
    isDaemonAlive,
    sendMessageToDaemon,
    DASHBOARD_PORT,
    HOST
};

// Si se ejecuta directamente
if (require.main === module) {
    startServer()
        .then(port => {
            console.log(`[OK] Dashboard server running at http://${HOST}:${port}`);
            
            // Mantener el proceso vivo y manejar señales de parada
            process.on('SIGINT', () => {
                console.log('\n[OK] Dashboard server stopping...');
                removeDashboardPidFile();
                process.exit(0);
            });
            
            process.on('SIGTERM', () => {
                console.log('\n[OK] Dashboard server stopping...');
                removeDashboardPidFile();
                process.exit(0);
            });
            
            // En modo daemon no mostrar mensaje de Ctrl+C
            if (process.argv.includes('--daemon')) {
                // Modo silencioso para daemon
            } else {
                console.log('Press Ctrl+C to stop the dashboard');
            }
        })
        .catch(err => {
            console.error(`[ERR] Failed to start dashboard server: ${err.message}`);
            process.exit(1);
        });
}
