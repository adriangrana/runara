import React, { useState, useEffect, useCallback, useRef } from 'react'
import DaemonStatus from './components/DaemonStatus'
import ProcessesTable from './components/ProcessesTable'
import LogsPanel from './components/LogsPanel'
import ConfigPanel from './components/ConfigPanel'
import AddProcessModal from './components/AddProcessModal'
import Logo from './components/Logo'
import './App.css'

const Icon = ({ name, size = 18 }) => {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="7" rx="2" /><rect x="3" y="14" width="7" height="7" rx="2" /><rect x="14" y="14" width="7" height="7" rx="2" /></>,
    settings: <><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V21h-4v-.08A1.7 1.7 0 0 0 8.94 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3v-4h.08A1.7 1.7 0 0 0 4.6 8.94a1.7 1.7 0 0 0-.34-1.88L4.2 7l2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6h.02A1.7 1.7 0 0 0 10 3.08V3h4v.08A1.7 1.7 0 0 0 15.03 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06L19.8 7l-.06.06A1.7 1.7 0 0 0 19.4 9v.02A1.7 1.7 0 0 0 20.92 10H21v4h-.08A1.7 1.7 0 0 0 19.4 15Z" /></>,
    plus: <path d="M12 5v14M5 12h14" />,
    refresh: <><path d="M20 11a8 8 0 1 0-2.34 5.66" /><path d="M20 4v7h-7" /></>,
    activity: <path d="M3 12h4l2.5-6 5 12 2.5-6h4" />
  }

  return (
    <svg className="ui-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  )
}

function App() {
  const [daemon, setDaemon] = useState({ status: 'unknown' })
  const [processes, setProcesses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(null)
  const [selectedProcess, setSelectedProcess] = useState(null)
  const [showLogs, setShowLogs] = useState(false)
  const [showConfig, setShowConfig] = useState(false)
  const [showAddProcess, setShowAddProcess] = useState(false)
  const isRefreshing = useRef(false)
  const processesRef = useRef([])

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
    if (isRefreshing.current) {
      return
    }
    
    isRefreshing.current = true
    setRefreshing(true)
    
    try {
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
        const nextProcesses = processesResult.value || []
        processesRef.current = nextProcesses
        setProcesses(nextProcesses)
        setError(null)
      } else {
        console.error('Failed to fetch processes:', processesResult.reason)
        if (processesRef.current.length === 0) {
          setError('Failed to load processes: ' + processesResult.reason.message)
        }
      }
      
      setLoading(false)
      setLastUpdated(new Date())
      
    } catch (err) {
      console.error('Refresh failed:', err)
      setLoading(false)
      
      if (processesRef.current.length === 0) {
        setError('Failed to connect to dashboard API')
      }
    } finally {
      isRefreshing.current = false
      setRefreshing(false)
    }
  }, [apiRequest])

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
            <Icon name="grid" />
            <span>Processes</span>
          </button>
          <button 
            className={`nav-item ${showConfig ? 'active' : ''}`}
            onClick={() => setShowConfig(true)}
          >
            <Icon name="settings" />
            <span>Configuration</span>
          </button>
        </nav>
        
        <div className="sidebar-actions">
          <button 
            className="btn btn-primary btn-add"
            onClick={() => setShowAddProcess(true)}
          >
            <Icon name="plus" />
            <span>Add process</span>
          </button>
          <span className="sidebar-caption">Runara local console</span>
        </div>
      </aside>

      <main className="main-content">
        {!showConfig ? (
          <div className="processes-view">
            <div className="view-header">
              <div className="view-heading">
                <span className="eyebrow">Operations</span>
                <h1>Processes</h1>
                <p>Monitor and control every service running on this machine.</p>
              </div>
              <div className="header-actions">
                <span className="last-updated">
                  {refreshing
                    ? 'Updating metrics…'
                    : lastUpdated
                      ? `Updated ${lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      : 'Waiting for metrics'}
                </span>
                <button className="icon-button refresh-button" onClick={refreshData} disabled={refreshing} aria-label="Refresh processes" title="Refresh processes">
                  <Icon name="refresh" />
                </button>
                <button className="btn btn-primary header-add" onClick={() => setShowAddProcess(true)}>
                  <Icon name="plus" />
                  <span>Add process</span>
                </button>
              </div>
            </div>

            <div className="view-stats">
              <div className="stat stat-total">
                <span className="stat-icon"><Icon name="activity" /></span>
                <span className="stat-copy">
                  <span className="stat-label">Total</span>
                  <span className="stat-value">{processes.length}</span>
                </span>
                <span className="stat-context">registered</span>
              </div>
              <div className="stat stat-running">
                <span className="stat-dot" />
                <span className="stat-copy">
                  <span className="stat-label">Running</span>
                  <span className="stat-value">{processes.filter(p => p.status === 'running').length}</span>
                </span>
                <span className="stat-context">healthy</span>
              </div>
              <div className="stat stat-stopped">
                <span className="stat-dot" />
                <span className="stat-copy">
                  <span className="stat-label">Stopped</span>
                  <span className="stat-value">{processes.filter(p => p.status === 'stopped').length}</span>
                </span>
                <span className="stat-context">inactive</span>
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
