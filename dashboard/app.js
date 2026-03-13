let refreshInterval = null;
let isRefreshing = false;
let selectedProcess = null;
let logsInterval = null;

// Estado de la aplicación
const state = {
    daemon: { status: 'unknown' },
    processes: [],
    loading: true,
    error: null
};

// Elementos del DOM
const elements = {
    daemonStatus: document.getElementById('daemon-status'),
    statusIndicator: document.getElementById('status-indicator'),
    statusText: document.getElementById('status-text'),
    processCount: document.getElementById('process-count'),
    loading: document.getElementById('loading'),
    error: document.getElementById('error'),
    errorMessage: document.getElementById('error-message'),
    processesTable: document.getElementById('processes-table'),
    processesTableBody: document.getElementById('processes-tbody'),
    emptyState: document.getElementById('empty-state'),
    logsSection: document.getElementById('logs-section'),
    logsTitle: document.getElementById('logs-title'),
    logsOutput: document.getElementById('logs-output'),
    logsType: document.getElementById('logs-type')
};

async function apiRequest(url, options = {}) {
    try {
        const response = await fetch(url, options);
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        return await response.json();
    } catch (err) {
        console.error('API Request failed:', err);
        throw err;
    }
}

// API calls
async function fetchDaemonStatus() {
    return apiRequest('/api/daemon/status');
}

async function fetchProcesses() {
    return apiRequest('/api/processes');
}

async function fetchProcessLogs(name, type = 'out', lines = 100) {
    return apiRequest(`/api/processes/${encodeURIComponent(name)}/logs?type=${type}&lines=${lines}`);
}

async function processAction(name, action) {
    const method = action === 'remove' ? 'DELETE' : 'POST';
    const url = action === 'remove' 
        ? `/api/processes/${encodeURIComponent(name)}`
        : `/api/processes/${encodeURIComponent(name)}/${action}`;
    
    return apiRequest(url, { method });
}

// UI Update functions
function updateDaemonStatus(daemon) {
    state.daemon = daemon;
    
    const isRunning = daemon.status === 'running';
    
    elements.statusIndicator.className = `status-indicator ${daemon.status}`;
    elements.statusText.textContent = isRunning ? 'Daemon Running' : 'Daemon Stopped';
}

function updateProcessCount(count) {
    elements.processCount.textContent = `${count} process${count !== 1 ? 'es' : ''}`;
}

function createActionButtons(process) {
    const buttons = [];
    
    if (process.status !== 'running') {
        buttons.push(`<button class="action-btn start" onclick="handleProcessAction('${process.name}', 'start')">Start</button>`);
    }
    
    if (process.status === 'running') {
        buttons.push(`<button class="action-btn stop" onclick="handleProcessAction('${process.name}', 'stop')">Stop</button>`);
    }
    
    buttons.push(`<button class="action-btn restart" onclick="handleProcessAction('${process.name}', 'restart')">Restart</button>`);
    buttons.push(`<button class="action-btn remove" onclick="handleProcessAction('${process.name}', 'remove')">Remove</button>`);
    
    return buttons.join('');
}

function createProcessRow(process) {
    const row = document.createElement('tr');
    row.dataset.processName = process.name;
    
    // Status badge
    const statusClass = process.status === 'running' ? 'running' : 
                       process.status === 'stopped' ? 'stopped' :
                       process.status === 'starting' ? 'starting' : 'error';
    
    const desiredClass = process.desiredState === 'started' ? 'running' : 'stopped';
    
    row.innerHTML = `
        <td><span class="process-name">${process.name || '-'}</span></td>
        <td><span class="status ${statusClass}">${process.status || '-'}</span></td>
        <td><span class="status ${desiredClass}">${process.desiredState || '-'}</span></td>
        <td>${process.pid || '-'}</td>
        <td>${process.cpuText || '-'}</td>
        <td>${process.memoryText || '-'}</td>
        <td>${process.uptime || '-'}</td>
        <td>${process.restartCount || 0}</td>
        <td class="actions">
            ${createActionButtons(process)}
        </td>
    `;
    
    // Click handler para mostrar logs
    row.addEventListener('click', (e) => {
        if (!e.target.classList.contains('action-btn')) {
            showProcessLogs(process.name);
        }
    });
    
    return row;
}

function updateProcessesTable(processes) {
    state.processes = processes;
    
    // Limpiar tabla
    elements.processesTableBody.innerHTML = '';
    
    if (!processes || processes.length === 0) {
        showEmptyState();
        return;
    }
    
    // Añadir filas
    processes.forEach(process => {
        const row = createProcessRow(process);
        elements.processesTableBody.appendChild(row);
    });
    
    showProcessesTable();
    updateProcessCount(processes.length);
}

function showLoading() {
    elements.loading.style.display = 'block';
    elements.error.style.display = 'none';
    elements.processesTable.style.display = 'none';
    elements.emptyState.style.display = 'none';
}

function showError(message) {
    state.error = message;
    elements.errorMessage.textContent = message;
    
    elements.loading.style.display = 'none';
    elements.error.style.display = 'block';
    elements.processesTable.style.display = 'none';
    elements.emptyState.style.display = 'none';
}

function showProcessesTable() {
    elements.loading.style.display = 'none';
    elements.error.style.display = 'none';
    elements.processesTable.style.display = 'table';
    elements.emptyState.style.display = 'none';
}

function showEmptyState() {
    elements.loading.style.display = 'none';
    elements.error.style.display = 'none';
    elements.processesTable.style.display = 'none';
    elements.emptyState.style.display = 'block';
    updateProcessCount(0);
}

// Refresh logic con protección contra solapamiento
async function refreshData() {
    if (isRefreshing) {
        console.log('Refresh already in progress, skipping...');
        return;
    }
    
    isRefreshing = true;
    
    try {
        // Solo mostrar loading en la primera carga
        if (state.loading && state.processes.length === 0) {
            showLoading();
        }
        
        // Fetch daemon status and processes in parallel
        const [daemonResult, processesResult] = await Promise.allSettled([
            fetchDaemonStatus(),
            fetchProcesses()
        ]);
        
        // Update daemon status
        if (daemonResult.status === 'fulfilled') {
            updateDaemonStatus(daemonResult.value);
        } else {
            updateDaemonStatus({ status: 'stopped' });
        }
        
        // Update processes - importante: usar el formato correcto
        if (processesResult.status === 'fulfilled') {
            // La API devuelve un array de procesos o un objeto con .items
            const processData = processesResult.value;
            const processes = Array.isArray(processData) ? processData : (processData.items || []);
            
            updateProcessesTable(processes);
            state.error = null;
        } else {
            console.error('Failed to fetch processes:', processesResult.reason);
            if (state.processes.length === 0) {
                showError('Failed to load processes: ' + processesResult.reason.message);
            }
        }
        
        state.loading = false;
        
    } catch (err) {
        console.error('Refresh failed:', err);
        state.loading = false;
        
        if (state.processes.length === 0) {
            showError('Failed to connect to dashboard API');
        }
    } finally {
        isRefreshing = false;
    }
}

// Process actions
async function handleProcessAction(name, action) {
    try {
        const result = await processAction(name, action);
        
        if (result.error) {
            alert(`Failed to ${action} process: ${result.error}`);
        } else {
            // Refresh data después de una acción
            setTimeout(refreshData, 500);
        }
    } catch (err) {
        alert(`Failed to ${action} process: ${err.message}`);
    }
}

// Logs functionality
async function showProcessLogs(processName) {
    selectedProcess = processName;
    
    elements.logsTitle.textContent = `Logs - ${processName}`;
    elements.logsSection.style.display = 'block';
    
    // Initial logs load
    await refreshLogs();
    
    // Start logs refresh interval (menos frecuente)
    if (logsInterval) {
        clearInterval(logsInterval);
    }
    logsInterval = setInterval(refreshLogs, 5000);
    
    // Scroll to logs section
    elements.logsSection.scrollIntoView({ behavior: 'smooth' });
}

async function refreshLogs() {
    if (!selectedProcess) return;
    
    try {
        const logType = elements.logsType.value;
        const result = await fetchProcessLogs(selectedProcess, logType, 100);
        
        if (result.error) {
            elements.logsOutput.textContent = `Error loading logs: ${result.error}`;
        } else {
            elements.logsOutput.textContent = result.content || '(no logs)';
        }
    } catch (err) {
        elements.logsOutput.textContent = `Error loading logs: ${err.message}`;
    }
}

function closeLogs() {
    elements.logsSection.style.display = 'none';
    selectedProcess = null;
    
    if (logsInterval) {
        clearInterval(logsInterval);
        logsInterval = null;
    }
}

// Event listeners
document.addEventListener('DOMContentLoaded', () => {
    // Initial load
    refreshData();
    
    // Setup auto-refresh cada 4 segundos (más espaciado)
    refreshInterval = setInterval(refreshData, 4000);
    
    // Logs type change handler
    if (elements.logsType) {
        elements.logsType.addEventListener('change', refreshLogs);
    }
});

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (refreshInterval) {
        clearInterval(refreshInterval);
    }
    if (logsInterval) {
        clearInterval(logsInterval);
    }
});

// Global functions for HTML onclick handlers
window.handleProcessAction = handleProcessAction;
window.refreshProcesses = refreshData;
window.closeLogs = closeLogs;