import React, { useState } from 'react';
import './AddProcessModal.css';

function AddProcessModal({ onClose, onAddProcess }) {
  const [formData, setFormData] = useState({
    name: '',
    command: '',
    cwd: '',
    maxRestarts: 10,
    restartDelay: 2000,
    minUptime: 2000,
    autorestart: true,
    autostart: false,
    startImmediately: true
  });
  
  const [adding, setAdding] = useState(false);
  const [notification, setNotification] = useState(null);

  const showNotification = (message, type = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.name.trim() || !formData.command.trim()) {
      return;
    }

    setAdding(true);
    try {
      await onAddProcess(formData);
      showNotification('Process added successfully.', 'success');
      // Close modal after short delay to show success message
      setTimeout(() => onClose(), 1000);
    } catch (err) {
      console.error('Failed to add process:', err);
      showNotification('Failed to add process. Please check your input and try again.', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleInputChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-content">
        <div className="modal-header">
          <h2>Add New Process</h2>
          <button className="close-btn" onClick={onClose} aria-label="Close">×</button>
        </div>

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

        <form onSubmit={handleSubmit} className="add-process-form">
          <div className="form-section">
            <h3>Process Details</h3>
            
            <div className="form-group">
              <label htmlFor="processName">Process Name*</label>
              <input
                id="processName"
                type="text"
                value={formData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
                placeholder="my-app"
                required
              />
            </div>
            
            <div className="form-group">
              <label htmlFor="processCommand">Command*</label>
              <input
                id="processCommand"
                type="text"
                value={formData.command}
                onChange={(e) => handleInputChange('command', e.target.value)}
                placeholder="node server.js"
                required
              />
            </div>
            
            <div className="form-group">
              <label htmlFor="processCwd">Working Directory</label>
              <input
                id="processCwd"
                type="text"
                value={formData.cwd}
                onChange={(e) => handleInputChange('cwd', e.target.value)}
                placeholder="Leave empty to use current directory"
              />
            </div>
          </div>

          <div className="form-section">
            <h3>Restart Configuration</h3>
            
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="maxRestarts">Max Restarts</label>
                <input
                  id="maxRestarts"
                  type="number"
                  min="0"
                  value={formData.maxRestarts}
                  onChange={(e) => handleInputChange('maxRestarts', parseInt(e.target.value) || 0)}
                />
              </div>
              
              <div className="form-group">
                <label htmlFor="restartDelay">Restart Delay (ms)</label>
                <input
                  id="restartDelay"
                  type="number"
                  min="0"
                  value={formData.restartDelay}
                  onChange={(e) => handleInputChange('restartDelay', parseInt(e.target.value) || 0)}
                />
              </div>
            </div>
            
            <div className="form-group">
              <label htmlFor="minUptime">Minimum Uptime (ms)</label>
              <input
                id="minUptime"
                type="number"
                min="0"
                value={formData.minUptime}
                onChange={(e) => handleInputChange('minUptime', parseInt(e.target.value) || 0)}
              />
            </div>
          </div>

          <div className="form-section">
            <h3>Startup Options</h3>
            
            <div className="checkbox-group">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={formData.autorestart}
                  onChange={(e) => handleInputChange('autorestart', e.target.checked)}
                />
                <span className="checkbox-text">Auto-restart on failure</span>
              </label>
              
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={formData.autostart}
                  onChange={(e) => handleInputChange('autostart', e.target.checked)}
                />
                <span className="checkbox-text">Start automatically with daemon</span>
              </label>
              
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={formData.startImmediately}
                  onChange={(e) => handleInputChange('startImmediately', e.target.checked)}
                />
                <span className="checkbox-text">Start immediately after adding</span>
              </label>
            </div>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={adding}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={adding || !formData.name.trim() || !formData.command.trim()}
            >
              {adding ? 'Adding...' : '🚀 Add Process'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default AddProcessModal;
