# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.3] - 2026-07-29

### 🐛 Fixed
- **Dashboard process listing**: Increased the daemon request timeout so process metrics can finish on Windows systems with several managed processes.
- **Reliable TCP responses**: Dashboard requests now buffer the complete daemon response before parsing JSON.
- **Accurate daemon status**: Health checks now use the lightweight daemon ping instead of triggering a full process scan.
- **Refresh scheduling**: Prevented overlapping and continuously chained dashboard refreshes.

### 🎨 Improved
- **Dashboard redesign**: Added a compact operations-focused layout with clearer navigation, process summaries, status hierarchy, and icon-based actions.
- **Responsive process list**: Improved medium-screen table behavior and added card-style process rows on mobile without horizontal scrolling.
- **Consistent configuration UI**: Updated the configuration panel and add-process modal to match the new visual system.
- **Accessibility**: Added action labels, visible keyboard focus, reduced-motion support, and clearer interactive states.

### 🧪 Testing
- Added regression coverage for fragmented TCP responses and daemon request timeouts.

## [0.1.2] - 2026-03-17

### ✨ Added
- **Daemon system autostart (cross-platform)**: New native OS integration to start the Runara daemon automatically on user login/startup.
- **Autostart CLI commands**:
    - `runara daemon autostart status`
    - `runara daemon autostart enable`
    - `runara daemon autostart disable`
- **Platform-specific autostart targets**:
    - Windows: Startup folder script (`runara-daemon-autostart.cmd`)
    - macOS: LaunchAgents plist (`com.runara.daemon.plist`)
    - Linux: XDG autostart desktop entry (`runara-daemon.desktop`)

### 📚 Improved
- **Automatic daemon bootstrap setup**: `runara daemon start` now configures OS-level autostart when missing.
- **Silent startup mode for login hooks**: Added internal daemon start flags for clean boot/login launches without noisy console output.
- **Documentation**: Updated daemon command section in README with new autostart management commands.

## [0.1.1] - 2026-03-13

### ✨ Added
- **Version flags**: `runara --version` and `runara -v` now display current version
- **Help flags**: `runara --help` and `runara -h` show comprehensive usage information
- **Enhanced CLI UX**: Standard command-line interface conventions for better user experience

### 📚 Improved
- **Updated help text**: Better organized usage instructions including new flags
- **CLI consistency**: Follows standard Unix/Linux CLI conventions

## [0.1.0] - 2026-03-13

### 🎉 Initial Release

This is the first public release of Runara - a modern and lightweight Node.js process manager.

### ✨ Added

#### Core Functionality
- **Complete CLI Interface** - Comprehensive command-line tools for process management
- **Daemon Service** - Background service with automatic startup and management
- **Process Management** - Start, stop, restart, and remove processes with advanced options
- **Auto-restart System** - Intelligent process monitoring with configurable restart policies
- **Process Persistence** - Processes survive system reboots and daemon restarts
- **Cross-platform Support** - Works seamlessly on Windows, macOS, and Linux

#### Advanced Features
- **TCP Communication** - Efficient IPC between CLI and daemon via sockets (port 43521)
- **Integrated Logging** - Automatic stdout/stderr capture with timestamps
- **Real-time Monitoring** - CPU usage, memory consumption, and process status tracking
- **Configuration Management** - Flexible process configuration with validation
- **Batch Operations** - Manage multiple processes simultaneously (start/stop/restart all)

#### Web Dashboard 🚀
- **Modern React Interface** - Professional web UI built with React 18.2.0 + Vite 4.5.14
- **Real-time Process Monitoring** - Live updates of process status, CPU, and memory usage
- **Visual Process Management** - Add, configure, start, stop, restart, and remove processes
- **Configuration Panel** - Intuitive interface for modifying process settings
- **Professional Design** - Custom logo, responsive layout, and smooth animations
- **Notification System** - User feedback for all operations (success/error messages)
- **HTTP API Server** - RESTful API on port 43522 for dashboard-daemon communication

#### CLI Commands
- **Daemon Management**: `start`, `stop`, `restart`, `status`
- **Dashboard Management**: `dashboard start/stop/status`  
- **Process Operations**: `run`, `start`, `stop`, `restart`, `remove`, `set`
- **Information & Monitoring**: `list`, `info`, `logs`, `monit`, `save`
- **Batch Operations**: Support for `all` parameter in most commands

#### Process Configuration Options
- **Restart Policies**: Maximum restarts, restart delay, minimum uptime
- **Working Directory**: Custom `cwd` for each process
- **Auto-restart**: Enable/disable automatic restart on failure
- **Auto-start**: Start processes automatically with daemon
- **State Management**: Control desired process state (started/stopped)

#### Monitoring & Logging
- **System Metrics**: CPU percentage, memory usage (B/KB/MB/GB formatting)
- **Process Status**: Real-time status tracking (running, stopped, failed, restarting)
- **Structured Logs**: Timestamped logs with stdout/stderr separation
- **Log Management**: View logs with line limits, error logs, real-time monitoring

#### Storage & Persistence
- **JSON Database**: Process definitions stored in `~/.runara/db.json`
- **Log Files**: Separate stdout/stderr files in `~/.runara/logs/`
- **PID Management**: Daemon and dashboard PID tracking
- **State Recovery**: Automatic process restoration on daemon startup

#### Platform-Specific Features
- **Windows**: Uses `cmd.exe`, PowerShell metrics, `taskkill` termination
- **Unix/Linux/macOS**: Uses `/bin/sh`, `ps` metrics, `SIGTERM` termination
- **Process Tree Management**: Proper cleanup of child processes on all platforms

### 📁 Project Structure
```
runara/
├── package.json          # Main package configuration
├── LICENSE               # ISC License
├── README.MD             # Comprehensive documentation
├── CHANGELOG.md          # This file
├── cli/                  # Command line interface
│   ├── cli.js           # Main CLI implementation
│   └── helpers.js       # CLI helper functions
├── core/                 # Core system components
│   ├── logger.js        # Logging system
│   ├── monitor.js       # Process monitoring
│   ├── processManager.js # Process lifecycle management
│   └── registry.js      # Data persistence
├── daemon/               # Daemon service
│   └── daemon.js        # Background service implementation
└── dashboard/            # Web dashboard
    ├── server.js         # HTTP server + API
    ├── package.json      # Dashboard dependencies
    ├── src/              # React source code
    │   ├── App.jsx       # Main application
    │   └── components/   # UI components
    └── dist/             # Built production files
```

### 🛠️ Technical Details
- **Node.js Compatibility**: Requires Node.js 14+ 
- **Dependencies**: Minimal external dependencies for lightweight installation
- **Architecture**: Modular design with separation of concerns
- **Communication**: TCP sockets for CLI-daemon, HTTP for dashboard-daemon
- **Data Format**: JSON for configuration and process definitions
- **Cross-platform**: Native support without platform-specific dependencies

### 🎯 Use Cases
- **Development Environments**: Manage multiple microservices and background processes
- **Production Servers**: Keep critical services running with automatic restart
- **CI/CD Pipelines**: Process management in automated deployment environments
- **Local Development**: Replace complex Docker setups for simple process orchestration
- **System Administration**: Centralized process monitoring and management

### 📊 Dashboard Features Highlight
- **Process Table**: Real-time status, PID, CPU, memory, runtime, restart count
- **Add Process Modal**: Intuitive form for creating new processes
- **Configuration Panel**: Modify existing process settings
- **Daemon Status**: Monitor daemon health and statistics
- **Responsive Design**: Works on desktop and mobile devices
- **Professional Branding**: Custom SVG logo with animations

### 🔧 Installation Methods
- **Global NPM**: `npm install -g runara`
- **Local Installation**: `npm install runara`
- **From Source**: Clone from GitHub and build locally

### 📈 Performance
- **Low Resource Usage**: Minimal CPU and memory footprint
- **Efficient Communication**: TCP sockets for fast IPC
- **Optimized Dashboard**: Vite build system for fast loading
- **Scalable Architecture**: Handle multiple processes without performance degradation

### 🚀 Getting Started
1. Install globally: `npm install -g runara`
2. Start daemon: `runara daemon start`
3. Run first process: `runara run "node app.js" --name my-api`
4. Open dashboard: `runara dashboard start` → http://127.0.0.1:43522
5. Monitor processes: `runara monit all`

### 🤝 Community
- **Open Source**: ISC License for maximum flexibility
- **GitHub Repository**: https://github.com/adriangrana/runara
- **Documentation**: Comprehensive README with examples and architecture details
- **Contribution Ready**: Clean codebase ready for community contributions

---

## Future Versions

### Planned Features (Roadmap)
- [ ] File-based configuration (YAML/JSON)
- [ ] Cluster management and load balancing
- [ ] Docker integration
- [ ] Advanced metrics and alerting
- [ ] Plugin system
- [ ] Unit and integration tests
- [ ] Performance optimizations
- [ ] Enhanced security features

### Version Numbering
- **Major (X.0.0)**: Breaking changes, major new features
- **Minor (0.X.0)**: New features, backwards compatible
- **Patch (0.0.X)**: Bug fixes, security patches

---

**Note**: This changelog follows the [Keep a Changelog](https://keepachangelog.com/) format for consistency and clarity.
