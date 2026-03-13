import React, { useState, useEffect, useCallback } from 'react'

const LogsPanel = ({ processName, onClose, apiRequest }) => {
  const [logs, setLogs] = useState('')
  const [logType, setLogType] = useState('out')
  const [loading, setLoading] = useState(true)

  const refreshLogs = useCallback(async () => {
    if (!processName) return
    
    try {
      const result = await apiRequest(`/api/processes/${encodeURIComponent(processName)}/logs?type=${logType}&lines=100`)
      
      if (result.error) {
        setLogs(`Error loading logs: ${result.error}`)
      } else {
        setLogs(result.content || '(no logs)')
      }
      setLoading(false)
    } catch (err) {
      setLogs(`Error loading logs: ${err.message}`)
      setLoading(false)
    }
  }, [processName, logType, apiRequest])

  const handleLogTypeChange = (e) => {
    setLogType(e.target.value)
    setLoading(true)
  }

  // Initial load and auto-refresh
  useEffect(() => {
    if (processName) {
      refreshLogs()
      
      const interval = setInterval(refreshLogs, 5000)
      
      return () => clearInterval(interval)
    }
  }, [processName, refreshLogs])

  // Scroll to view when opened
  useEffect(() => {
    if (processName) {
      setTimeout(() => {
        const element = document.querySelector('.logs-section')
        if (element) {
          element.scrollIntoView({ behavior: 'smooth' })
        }
      }, 100)
    }
  }, [processName])

  return (
    <div className="logs-section">
      <div className="section-header">
        <h3>Logs - {processName}</h3>
        <div className="logs-controls">
          <select value={logType} onChange={handleLogTypeChange}>
            <option value="out">stdout</option>
            <option value="err">stderr</option>
          </select>
          <button onClick={onClose} className="close-btn">×</button>
        </div>
      </div>
      <div className="logs-content">
        <pre>
          {loading ? 'Loading logs...' : logs}
        </pre>
      </div>
    </div>
  )
}

export default LogsPanel