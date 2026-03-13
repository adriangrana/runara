import React, { useState, useEffect, useCallback } from 'react'
import DaemonStatus from './components/DaemonStatus'
import ProcessesTable from './components/ProcessesTable'
import LogsPanel from './components/LogsPanel'
import ConfigPanel from './components/ConfigPanel'
import AddProcessModal from './components/AddProcessModal'
import Logo from './components/Logo'
import './App.css'

function App() {
  const [daemon, setDaemon] = useState({ status: 'unknown' })
  const [processes, setProcesses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selectedProcess, setSelectedProcess] = useState(null)
  const [showLogs, setShowLogs] = useState(false)
  const [showConfig, setShowConfig] = useState(false)
  const [showAddProcess, setShowAddProcess] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)

  const apiRequest = useCallback(async (url, options = {}) => {
    try {
      const response = await fetch(url, options)
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`)
      }
      
      return await response.json()
    } catch (err) {
      console.error('API Request failed:', err)
      throw err
    }
  }, [])

  const refreshData = useCallback(async () => {
    if (isRefreshing) {
      return
    }
    
    setIsRefreshing(true)
    
    try {
      // Solo mostrar loading en la primera carga
      if (loading && processes.length === 0) {
        // Ya está en loading state
      }
      
      // Fetch daemon status and processes in parallel
      const [daemonResult, processesResult] = await Promise.allSettled([
        apiRequest('/api/daemon/status'),
        apiRequest('/api/processes')
      ])
      
      // Update daemon status
      if (daemonResult.status === 'fulfilled') {
        setDaemon(daemonResult.value)
      } else {
        setDaemon({ status: 'stopped' })
      }
      
      // Update processes
      if (processesResult.status === 'fulfilled') {
        setProcesses(processesResult.value || [])
        setError(null)
      } else {
        console.error('Failed to fetch processes:', processesResult.reason)
        if (processes.length === 0) {
          setError('Failed to load processes: ' + processesResult.reason.message)
        }
      }
      
      setLoading(false)
      
    } catch (err) {
      console.error('Refresh failed:', err)
      setLoading(false)
      
      if (processes.length === 0) {
        setError('Failed to connect to dashboard API')
      }
    } finally {
      setIsRefreshing(false)
    }
  }, [apiRequest, isRefreshing, loading, processes.length])

  const handleProcessAction = useCallback(async (name, action) => {
    try {
      const method = action === 'remove' ? 'DELETE' : 'POST'
      const url = action === 'remove' 
        ? `/api/processes/${encodeURIComponent(name)}`
        : `/api/processes/${encodeURIComponent(name)}/${action}`
      
      const result = await apiRequest(url, { method })
      
      if (result.error) {
        alert(`Failed to ${action} process: ${result.error}`)
      } else {
        // Refresh data after action
        setTimeout(refreshData, 500)
      }
    } catch (err) {
      alert(`Failed to ${action} process: ${err.message}`)
    }
  }, [apiRequest, refreshData])

  const handleProcessSelect = useCallback((processName) => {
    setSelectedProcess(processName)
  }, [])

  const handleLogsClose = useCallback(() => {
    setSelectedProcess(null)
  }, [])

  const handleAddProcess = useCallback(async (processData) => {
    try {
      const response = await fetch('/api/processes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(processData)
      })
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to add process');
      }
      
      if (response.ok) {
        setShowAddProcess(false)
        setTimeout(refreshData, 500)
      }
    } catch (err) {
      console.error('Failed to add process:', err)
      throw err; // Re-throw to let modal handle notification
    }
  }, [refreshData])

  // Initial load and auto-refresh
  useEffect(() => {
    refreshData()
    
    const interval = setInterval(refreshData, 4000)
    
    return () => clearInterval(interval)
  }, [refreshData])

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-header">
          <Logo />
          <DaemonStatus daemon={daemon} />
        </div>
        
        <nav className="sidebar-nav">
          <button 
            className={`nav-item ${!showConfig ? 'active' : ''}`}
            onClick={() => setShowConfig(false)}
          >
            📊 Processes
          </button>
          <button 
            className={`nav-item ${showConfig ? 'active' : ''}`}
            onClick={() => setShowConfig(true)}
          >
            ⚙️ Configuration
          </button>
        </nav>
        
        <div className="sidebar-actions">
          <button 
            className="btn btn-primary btn-add"
            onClick={() => setShowAddProcess(true)}
          >
            ➕ Add Process
          </button>
        </div>
      </aside>

      <main className="main-content">
        {!showConfig ? (
          <div className="processes-view">
            <div className="view-header">
              <h2>Process Management</h2>
              <div className="view-stats">
                <div className="stat">
                  <span className="stat-value">{processes.length}</span>
                  <span className="stat-label">Total Processes</span>
                </div>
                <div className="stat">
                  <span className="stat-value">{processes.filter(p => p.status === 'running').length}</span>
                  <span className="stat-label">Running</span>
                </div>
                <div className="stat">
                  <span className="stat-value">{processes.filter(p => p.status === 'stopped').length}</span>
                  <span className="stat-label">Stopped</span>
                </div>
              </div>
            </div>
            
            <ProcessesTable
              processes={processes}
              loading={loading}
              error={error}
              onProcessAction={handleProcessAction}
              onProcessSelect={handleProcessSelect}
              onRetry={refreshData}
            />
          </div>
        ) : (
          <ConfigPanel 
            processes={processes}
            onUpdateProcess={handleProcessAction}
            onRefresh={refreshData}
          />
        )}

        {selectedProcess && (
          <LogsPanel
            processName={selectedProcess}
            onClose={handleLogsClose}
            apiRequest={apiRequest}
          />
        )}
        
        {showAddProcess && (
          <AddProcessModal 
            onClose={() => setShowAddProcess(false)}
            onAddProcess={handleAddProcess}
          />
        )}
      </main>
    </div>
  )
}

export default App