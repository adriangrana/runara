import React from 'react'
import './DaemonStatus.css'

const DaemonStatus = ({ daemon }) => {
  const isRunning = daemon.status === 'running'
  
  return (
    <div className="daemon-status-compact">
      <div className={`status-dot ${daemon.status}`}></div>
      <div className="status-info">
        <span className="status-label">Daemon Status</span>
        <span className="status-text">{isRunning ? 'Running' : 'Stopped'}</span>
      </div>
    </div>
  )
}

export default DaemonStatus