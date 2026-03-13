import React from 'react'

const ProcessesTable = ({ processes, loading, error, onProcessAction, onProcessSelect, onRetry }) => {
  const createActionButtons = (process) => {
    const buttons = []
    
    if (process.status !== 'running') {
      buttons.push(
        <button key="start" className="action-btn start" onClick={(e) => {
          e.stopPropagation()
          onProcessAction(process.name, 'start')
        }}>
          Start
        </button>
      )
    }
    
    if (process.status === 'running') {
      buttons.push(
        <button key="stop" className="action-btn stop" onClick={(e) => {
          e.stopPropagation()
          onProcessAction(process.name, 'stop')
        }}>
          Stop
        </button>
      )
    }
    
    buttons.push(
      <button key="restart" className="action-btn restart" onClick={(e) => {
        e.stopPropagation()
        onProcessAction(process.name, 'restart')
      }}>
        Restart
      </button>
    )
    
    buttons.push(
      <button key="remove" className="action-btn remove" onClick={(e) => {
        e.stopPropagation()
        onProcessAction(process.name, 'remove')
      }}>
        Remove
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
    <div className="processes-table-container">
      <table className="processes-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Status</th>
            <th>Desired</th>
            <th>PID</th>
            <th>CPU</th>
            <th>Memory</th>
            <th>Uptime</th>
            <th>Restarts</th>
            <th>Actions</th>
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
                <td><span className="process-name">{process.name || '-'}</span></td>
                <td><span className={`status ${statusClass}`}>{process.status || '-'}</span></td>
                <td><span className={`status ${desiredClass}`}>{process.desiredState || '-'}</span></td>
                <td>{process.pid || '-'}</td>
                <td>{process.cpuText || '-'}</td>
                <td>{process.memoryText || '-'}</td>
                <td>{process.uptime || '-'}</td>
                <td>{process.restartCount || 0}</td>
                <td className="actions">
                  {createActionButtons(process)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default ProcessesTable