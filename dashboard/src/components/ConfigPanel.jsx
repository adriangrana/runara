import React, { useState, useEffect } from 'react';
import './ConfigPanel.css';

function ConfigPanel({ processes, onUpdateProcess, onRefresh }) {
  const [selectedProcess, setSelectedProcess] = useState(null);
  const [config, setConfig] = useState({
    command: '',
    cwd: '',
    maxRestarts: 10,
    restartDelay: 2000,
    minUptime: 2000,
    autorestart: true,
    autostart: false
  });
  const [saving, setSaving] = useState(false);
  const [notification, setNotification] = useState(null);

  useEffect(() => {
    if (selectedProcess) {
      // Load current process config
      const process = processes.find(p => p.name === selectedProcess);
      if (process) {
        setConfig({
          command: process.command || '',
          cwd: process.cwd || '',
          maxRestarts: process.maxRestarts || 10,
          restartDelay: process.restartDelay || 2000,
          minUptime: process.minUptime || 2000,
          autorestart: process.autorestart !== false,
          // autostart is true when desiredState is "started"
          autostart: process.desiredState === "started"
        });
      }
    }
  }, [selectedProcess, processes]);

  const showNotification = (message, type = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const handleSaveConfig = async () => {
    if (!selectedProcess) return;
    
    setSaving(true);
    try {
      const response = await fetch(`/api/processes/${selectedProcess}/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      });

      if (response.ok) {
        showNotification('Configuration saved successfully.', 'success');
        onRefresh();
      } else {
        const errorData = await response.json();
        showNotification(`Failed to save configuration: ${errorData.error || 'Unknown error'}`, 'error');
      }
    } catch (err) {
      console.error('Failed to save config:', err);
      showNotification('Failed to save configuration. Please try again.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleInputChange = (field, value) => {
    setConfig(prev => ({
      ...prev,
      [field]: value
    }));
  };

  return (
    <div className="config-panel">
      <div className="config-header">
        <span className="eyebrow">Settings</span>
        <h2>Process Configuration</h2>
        <p className="config-description">
          Modify process settings and behavior
        </p>
        {notification && (
          <div className={`notification ${notification.type}`}>
            <span className="notification-message">{notification.message}</span>
            <button 
              className="notification-close"
              onClick={() => setNotification(null)}
            >
              ×
            </button>
          </div>
        )}
      </div>

      <div className="config-content">
        <div className="config-sidebar">
          <h3>Select Process</h3>
          <div className="process-list">
            {processes.length === 0 ? (
              <div className="empty-state">
                <p>No processes available</p>
                <small>Add a process first to configure it</small>
              </div>
            ) : (
              processes.map(process => (
                <button
                  key={process.name}
                  className={`process-item ${selectedProcess === process.name ? 'active' : ''}`}
                  onClick={() => setSelectedProcess(process.name)}
                >
                  <div className="process-info">
                    <span className="process-name">{process.name}</span>
                    <span className={`process-status status-${process.status}`}>
                      {process.status}
                    </span>
                  </div>
                  <span className="process-arrow">›</span>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="config-form">
          {selectedProcess ? (
            <>
              <div className="config-section">
                <h3>Basic Settings</h3>
                <div className="form-grid">
                  <div className="form-group">
                    <label htmlFor="command">Command</label>
                    <input
                      id="command"
                      type="text"
                      value={config.command}
                      onChange={(e) => handleInputChange('command', e.target.value)}
                      placeholder="node server.js"
                    />
                  </div>
                  
                  <div className="form-group">
                    <label htmlFor="cwd">Working Directory</label>
                    <input
                      id="cwd"
                      type="text"
                      value={config.cwd}
                      onChange={(e) => handleInputChange('cwd', e.target.value)}
                      placeholder="/path/to/working/directory"
                    />
                  </div>
                </div>
              </div>

              <div className="config-section">
                <h3>Restart Behavior</h3>
                <div className="form-grid">
                  <div className="form-group">
                    <label htmlFor="maxRestarts">Max Restarts</label>
                    <input
                      id="maxRestarts"
                      type="number"
                      min="0"
                      value={config.maxRestarts}
                      onChange={(e) => handleInputChange('maxRestarts', parseInt(e.target.value) || 0)}
                    />
                  </div>
                  
                  <div className="form-group">
                    <label htmlFor="restartDelay">Restart Delay (ms)</label>
                    <input
                      id="restartDelay"
                      type="number"
                      min="0"
                      value={config.restartDelay}
                      onChange={(e) => handleInputChange('restartDelay', parseInt(e.target.value) || 0)}
                    />
                  </div>
                  
                  <div className="form-group">
                    <label htmlFor="minUptime">Min Uptime (ms)</label>
                    <input
                      id="minUptime"
                      type="number"
                      min="0"
                      value={config.minUptime}
                      onChange={(e) => handleInputChange('minUptime', parseInt(e.target.value) || 0)}
                    />
                  </div>
                </div>
              </div>

              <div className="config-section">
                <h3>Startup Options</h3>
                <div className="form-group-horizontal">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={config.autorestart}
                      onChange={(e) => handleInputChange('autorestart', e.target.checked)}
                    />
                    <span className="checkbox-text">
                      Auto-restart on failure
                    </span>
                    <small className="field-description">
                      Automatically restart the process if it crashes or stops unexpectedly
                    </small>
                  </label>
                  
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={config.autostart}
                      onChange={(e) => handleInputChange('autostart', e.target.checked)}
                    />
                    <span className="checkbox-text">
                      Start automatically with daemon
                    </span>
                    <small className="field-description">
                      Start this process automatically when Runara daemon starts. 
                      Useful for critical services that should always be running.
                    </small>
                  </label>
                </div>
              </div>

              <div className="config-actions">
                <button
                  className="btn btn-primary"
                  onClick={handleSaveConfig}
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Configuration'}
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => setSelectedProcess(null)}
                >
                  Cancel
                </button>
              </div>
            </>
          ) : (
            <div className="config-placeholder">
              <div className="placeholder-icon" aria-hidden="true">
                <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3.5" />
                  <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V21h-4v-.08A1.7 1.7 0 0 0 8.94 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3v-4h.08A1.7 1.7 0 0 0 4.6 8.94a1.7 1.7 0 0 0-.34-1.88L4.2 7l2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6h.02A1.7 1.7 0 0 0 10 3.08V3h4v.08A1.7 1.7 0 0 0 15.03 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06L19.8 7l-.06.06A1.7 1.7 0 0 0 19.4 9v.02A1.7 1.7 0 0 0 20.92 10H21v4h-.08A1.7 1.7 0 0 0 19.4 15Z" />
                </svg>
              </div>
              <h3>Select a Process</h3>
              <p>Choose a process from the list to configure its settings</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ConfigPanel;
