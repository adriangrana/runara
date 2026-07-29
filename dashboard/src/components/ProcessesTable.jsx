import React from 'react'

const ActionIcon = ({ name }) => {
  const paths = {
    play: <path d="m9 7 8 5-8 5V7Z" />,
    stop: <rect x="8" y="8" width="8" height="8" rx="1" />,
    restart: <><path d="M20 11a8 8 0 1 0-2.34 5.66" /><path d="M20 4v7h-7" /></>,
    remove: <><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" /></>
  }

  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  )
}

const ProcessesTable = ({ processes, loading, error, onProcessAction, onProcessSelect, onRetry }) => {
  const createActionButtons = (process) => {
    const buttons = []
    
    if (process.status !== 'running') {
      buttons.push(
        <button key="start" className="action-btn start" aria-label={`Start ${process.name}`} title="Start" onClick={(e) => {
          e.stopPropagation()
          onProcessAction(process.name, 'start')
        }}>
          <ActionIcon name="play" />
        </button>
      )
    }
    
    if (process.status === 'running') {
      buttons.push(
        <button key="stop" className="action-btn stop" aria-label={`Stop ${process.name}`} title="Stop" onClick={(e) => {
          e.stopPropagation()
          onProcessAction(process.name, 'stop')
        }}>
          <ActionIcon name="stop" />
        </button>
      )
    }
    
    buttons.push(
      <button key="restart" className="action-btn restart" aria-label={`Restart ${process.name}`} title="Restart" onClick={(e) => {
        e.stopPropagation()
        onProcessAction(process.name, 'restart')
      }}>
        <ActionIcon name="restart" />
      </button>
    )
    
    buttons.push(
      <button key="remove" className="action-btn remove" aria-label={`Remove ${process.name}`} title="Remove" onClick={(e) => {
        e.stopPropagation()
        onProcessAction(process.name, 'remove')
      }}>
        <ActionIcon name="remove" />
      </button>
    )
    
    return buttons
  }

  if (loading) {
    return (
      <div className="processes-table-container">
        <div className="loading">Loading processes...</div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="processes-table-container">
        <div className="error">
          <p>{error}</p>
          <button onClick={onRetry} className="retry-btn">Retry</button>
        </div>
      </div>
    )
  }

  if (!processes || processes.length === 0) {
    return (
      <div className="processes-table-container">
        <div className="empty-state">
          <p>No processes registered</p>
          <p className="help-text">Use <code>runara run "command" --name myapp</code> to add a process</p>
        </div>
      </div>
    )
  }

  return (
    <section className="processes-card">
      <div className="table-heading">
        <div>
          <h2>All processes</h2>
          <p>Select a row to inspect its logs.</p>
        </div>
        <span className="process-count">{processes.length} services</span>
      </div>
      <div className="processes-table-container">
        <table className="processes-table">
          <thead>
            <tr>
              <th>Process</th>
              <th>Status</th>
              <th className="col-pid">PID</th>
              <th className="col-cpu">CPU</th>
              <th>Memory</th>
              <th>Uptime</th>
              <th className="col-restarts">Restarts</th>
              <th><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {processes.map((process) => {
            const statusClass = process.status === 'running' ? 'running' : 
                               process.status === 'stopped' ? 'stopped' :
                               process.status === 'starting' ? 'starting' : 'error'
            
            const desiredClass = process.desiredState === 'started' ? 'running' : 'stopped'
            
            return (
              <tr 
                key={process.name} 
                onClick={() => onProcessSelect(process.name)}
                className="process-row"
              >
                <td>
                  <span className="process-identity">
                    <span className="process-avatar">{(process.name || '?').slice(0, 2).toUpperCase()}</span>
                    <span className="process-copy">
                      <span className="process-name">{process.name || '-'}</span>
                      <span className="process-command">{process.command || 'Managed process'}</span>
                    </span>
                  </span>
                </td>
                <td className="col-status">
                  <span className={`status ${statusClass}`}><span className="status-indicator" />{process.status || '-'}</span>
                  <span className={`desired-state ${desiredClass}`}>Target: {process.desiredState || '-'}</span>
                </td>
                <td className="col-pid numeric">{process.pid || '-'}</td>
                <td className="col-cpu numeric">{process.cpuText || '-'}</td>
                <td className="col-memory">{process.memoryText || '-'}</td>
                <td className="col-uptime">{process.uptime || '-'}</td>
                <td className="col-restarts numeric">{process.restartCount || 0}</td>
                <td className="actions">
                  {createActionButtons(process)}
                </td>
              </tr>
            )
          })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default ProcessesTable
