const {
  app, BrowserWindow, Menu, Tray, nativeImage,
  dialog, ipcMain, safeStorage,
} = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const net = require('net');
const { pathToFileURL } = require('url');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

// ──────────────── State ────────────────
let backendProcess = null;
let mainWindow = null;
let managerWindow = null;
let tray = null;
let backendState = 'stopped'; // 'stopped' | 'starting' | 'running' | 'stopping'
let backendPid = null;
let backendStartTime = null;
let healthCheckTimer = null;
let logBuffer = [];
let logFileStream = null;
const isDev = process.env.NODE_ENV === 'development' || process.env.ELECTRON_IS_DEV === '1';

const QUARKUS_PORT = process.env.HTTP_PORT || 8080;
const MAX_LOG_LINES = 2000;
const HEALTH_CHECK_INTERVAL_MS = 1500;
const HEALTH_CHECK_TIMEOUT_MS = 60000;

// ──────────────── Config ────────────────
const CONFIG_PATH = path.join(app.getPath('userData'), 'config.json');
// The file holds user-supplied environment values, so keep it private. Secrets from .env are
// never copied here: dotenv already puts them in process.env for the spawned backend.
const CONFIG_FILE_MODE = 0o600;

const ALLOWED_CONFIG_KEYS = new Set([
  'logToFile', 'logFilePath', 'executablePath', 'additionalProperties', 'environmentVariables',
]);
const SAFE_ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
const SAFE_PROPERTY_KEY = /^[A-Za-z_][A-Za-z0-9_.-]{0,127}$/;
// Env vars that let a caller run code inside the spawned process rather than configure it.
const FORBIDDEN_ENV_KEY = /^(?:LD_|DYLD_|NODE_OPTIONS$|ELECTRON_|PYTHONPATH$|JAVA_TOOL_OPTIONS$|_JAVA_OPTIONS$|CLASSPATH$|BASH_ENV$|ENV$|PATH$)/i;
const RUNNER_NAMES = new Set(['pasa-auto-runner', 'pasa-auto-runner.exe']);

let config = {
  logToFile: false,
  logFilePath: '',
  executablePath: '',
  additionalProperties: {},
  environmentVariables: {},
};

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function isSafeString(value, maxLength = 4096) {
  return typeof value === 'string' && value.length <= maxLength && !/[\u0000\r\n]/.test(value);
}

/** Only the two bundled runner locations may be executed, never an arbitrary path. */
function isBundledRunnerPath(candidate) {
  if (!isSafeString(candidate) || !path.isAbsolute(candidate)) return false;
  const resolved = path.resolve(candidate);
  const base = path.basename(resolved);
  if (!RUNNER_NAMES.has(base)) return false;

  const allowedDirs = [path.resolve(process.resourcesPath || ''), path.resolve(__dirname, 'bin')];
  return allowedDirs.some((dir) => path.relative(dir, resolved) === base);
}

/**
 * Validates a partial config update. Returns {@code {value}} on success or {@code {error}} when
 * any key/type/value is outside the allowlist, so a compromised renderer cannot turn config:set
 * into arbitrary process execution or environment injection.
 */
function validateConfigPatch(patch) {
  if (!isPlainObject(patch)) return { error: 'Configuration must be an object' };

  const clean = {};
  for (const key of Object.keys(patch)) {
    if (!ALLOWED_CONFIG_KEYS.has(key)) return { error: `Unknown configuration key: ${key}` };
    const value = patch[key];

    switch (key) {
      case 'logToFile':
        if (typeof value !== 'boolean') return { error: 'logToFile must be a boolean' };
        clean[key] = value;
        break;

      case 'logFilePath':
        if (!isSafeString(value)) return { error: 'logFilePath is invalid' };
        clean[key] = value;
        break;

      case 'executablePath':
        if (value === '') { clean[key] = ''; break; }
        if (!isBundledRunnerPath(value)) {
          return { error: 'executablePath must point at the bundled pasa-auto-runner' };
        }
        clean[key] = path.resolve(value);
        break;

      case 'additionalProperties': {
        if (!isPlainObject(value)) return { error: 'additionalProperties must be an object' };
        const properties = {};
        for (const [name, raw] of Object.entries(value)) {
          if (!SAFE_PROPERTY_KEY.test(name)) return { error: `Invalid property key: ${name}` };
          if (!['string', 'number', 'boolean'].includes(typeof raw)) {
            return { error: `Invalid property value for ${name}` };
          }
          if (typeof raw === 'string' && !isSafeString(raw)) {
            return { error: `Invalid property value for ${name}` };
          }
          properties[name] = String(raw);
        }
        clean[key] = properties;
        break;
      }

      case 'environmentVariables': {
        if (!isPlainObject(value)) return { error: 'environmentVariables must be an object' };
        const environment = {};
        for (const [name, raw] of Object.entries(value)) {
          if (!SAFE_ENV_KEY.test(name)) return { error: `Invalid environment variable name: ${name}` };
          if (FORBIDDEN_ENV_KEY.test(name)) return { error: `Environment variable not allowed: ${name}` };
          if (!['string', 'number', 'boolean'].includes(typeof raw)) {
            return { error: `Invalid environment variable value for ${name}` };
          }
          const text = String(raw);
          if (!isSafeString(text)) return { error: `Invalid environment variable value for ${name}` };
          environment[name] = text;
        }
        clean[key] = environment;
        break;
      }
    }
  }
  return { value: clean };
}

/** Parses .env into a plain map. Main-process only; values are never sent to the renderer. */
function readDotEnv() {
  const envPath = path.join(__dirname, '..', '.env');
  const values = {};
  if (!fs.existsSync(envPath)) return values;
  try {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const equalIndex = trimmed.indexOf('=');
      if (equalIndex <= 0) continue;
      const key = trimmed.slice(0, equalIndex).trim();
      if (!SAFE_ENV_KEY.test(key)) continue;
      let value = trimmed.slice(equalIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"'))
        || (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      values[key] = value;
    }
  } catch (error) {
    console.error('Error reading .env:', error.message);
  }
  return values;
}

/** Keys from .env, for display only. Values are never read into config or sent to the renderer. */
function getDotEnvKeys() {
  const keys = {};
  for (const key of Object.keys(readDotEnv())) keys[key] = '';
  return keys;
}

/** Warn (never fail) when .env is readable by users other than its owner. */
function warnAboutSecretPermissions() {
  if (process.platform === 'win32') return;
  const envPath = path.join(__dirname, '..', '.env');
  try {
    const mode = fs.statSync(envPath).mode & 0o777;
    if ((mode & 0o077) !== 0) {
      console.warn(
        `[security] ${envPath} is accessible to other users (mode ${mode.toString(8)}). `
          + `Run: chmod 600 ${envPath}`,
      );
    }
  } catch { /* no .env file */ }
}

function loadConfig() {
  try {
    if (!fs.existsSync(CONFIG_PATH)) return;
    const saved = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    if (!isPlainObject(saved)) return;

    for (const [field, encryptedField] of [
      ['environmentVariables', 'environmentVariablesEnc'],
      ['additionalProperties', 'additionalPropertiesEnc'],
    ]) {
      if (typeof saved[encryptedField] === 'string' && safeStorage.isEncryptionAvailable()) {
        try {
          saved[field] = JSON.parse(
            safeStorage.decryptString(Buffer.from(saved[encryptedField], 'base64')),
          );
        } catch (error) {
          console.error(`Failed to decrypt stored ${field}:`, error.message);
          delete saved[field];
        }
      }
      delete saved[encryptedField];
    }

    // Migration: older versions copied every .env value into config.json. Drop entries that still
    // match .env so live secrets are not duplicated in the user data directory; genuine overrides
    // (a different value) are kept and encrypted on the next save.
    const dotenvValues = readDotEnv();
    if (isPlainObject(saved.environmentVariables)) {
      for (const [key, value] of Object.entries(saved.environmentVariables)) {
        if (dotenvValues[key] === String(value)) delete saved.environmentVariables[key];
      }
    }

    // An older build allowed any executable path. Drop it instead of discarding the whole file.
    if (saved.executablePath && !isBundledRunnerPath(saved.executablePath)) {
      console.warn('Discarding stored executablePath outside the bundled runner locations.');
      delete saved.executablePath;
    }

    const result = validateConfigPatch(saved);
    if (result.error) {
      console.error('Ignoring invalid stored configuration:', result.error);
      return;
    }
    Object.assign(config, result.value);
  } catch (error) {
    console.error('Failed to load configuration:', error.message);
  }
}

function saveConfig() {
  try {
    fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
    const stored = {
      logToFile: config.logToFile,
      logFilePath: config.logFilePath,
      executablePath: config.executablePath,
    };

    for (const [field, encryptedField] of [
      ['environmentVariables', 'environmentVariablesEnc'],
      ['additionalProperties', 'additionalPropertiesEnc'],
    ]) {
      const values = config[field] || {};
      if (Object.keys(values).length === 0) continue;

      let encrypted = false;
      if (safeStorage.isEncryptionAvailable()) {
        try {
          stored[encryptedField] = safeStorage
            .encryptString(JSON.stringify(values))
            .toString('base64');
          encrypted = true;
        } catch (error) {
          console.error(`OS keychain encryption failed for ${field}; falling back to a 0600 file:`, error.message);
        }
      }
      if (!encrypted) stored[field] = values;
    }

    fs.writeFileSync(CONFIG_PATH, JSON.stringify(stored, null, 2), { mode: CONFIG_FILE_MODE });
    try { fs.chmodSync(CONFIG_PATH, CONFIG_FILE_MODE); } catch { /* Windows has no POSIX mode */ }
  } catch (e) {
    console.error('Failed to save config:', e.message);
  }
}

// ──────────────── Binary ────────────────
function findBackendBinary() {
  // Only a validated, bundled runner may be launched. config.executablePath is re-checked here
  // because it is the last line of defence before spawn().
  if (config.executablePath) {
    if (isBundledRunnerPath(config.executablePath) && fs.existsSync(config.executablePath)) {
      return config.executablePath;
    }
    console.error('Ignoring executablePath outside the bundled runner locations:', config.executablePath);
  }

  // Fallback to default locations - try both Windows and Linux executables
  const isWindows = process.platform === 'win32';
  const executableName = isWindows ? 'pasa-auto-runner.exe' : 'pasa-auto-runner';
  
  // Check packaged resources first
  const packaged = path.join(process.resourcesPath, executableName);
  if (fs.existsSync(packaged)) return packaged;
  
  // Check development directory
  const dev = path.join(__dirname, 'bin', executableName);
  if (fs.existsSync(dev)) return dev;
  
  // Also try the other executable name as fallback
  const fallbackName = isWindows ? 'pasa-auto-runner' : 'pasa-auto-runner.exe';
  const packagedFallback = path.join(process.resourcesPath, fallbackName);
  if (fs.existsSync(packagedFallback)) return packagedFallback;
  const devFallback = path.join(__dirname, 'bin', fallbackName);
  if (fs.existsSync(devFallback)) return devFallback;
  
  return null;
}

// ──────────────── Port check ────────────────
// Returns true if something is already bound to the port (conflict).
function checkPortInUse(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(true));
    server.once('listening', () => server.close(() => resolve(false)));
    server.listen(port, '127.0.0.1');
  });
}

// ──────────────── Health check ────────────────
// Returns true if the port is accepting connections (Quarkus is up).
function checkServerReady() {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(500);
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('error', () => { socket.destroy(); resolve(false); });
    socket.once('timeout', () => { socket.destroy(); resolve(false); });
    socket.connect(QUARKUS_PORT, '127.0.0.1');
  });
}

function startHealthCheck() {
  let elapsed = 0;

  function schedule() {
    healthCheckTimer = setTimeout(async () => {
      elapsed += HEALTH_CHECK_INTERVAL_MS;
      if (elapsed >= HEALTH_CHECK_TIMEOUT_MS) {
        appendLog('[manager] Health check timed out after 60 s — stopping backend');
        stopHealthCheck();
        stopBackend();
        return;
      }
      const ready = await checkServerReady();
      if (ready) {
        stopHealthCheck();
        setBackendState('running');
        appendLog(`[manager] Backend is ready on port ${QUARKUS_PORT}`);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.loadURL(`http://localhost:${QUARKUS_PORT}/#/`);
        }
      } else {
        schedule();
      }
    }, HEALTH_CHECK_INTERVAL_MS);
  }

  schedule();
}

function stopHealthCheck() {
  if (healthCheckTimer) { clearTimeout(healthCheckTimer); healthCheckTimer = null; }
}

// ──────────────── Logging ────────────────
function openLogFileStream() {
  if (logFileStream) {
    try { logFileStream.end(); } catch {}
    logFileStream = null;
  }
  if (config.logToFile && config.logFilePath) {
    try {
      fs.mkdirSync(path.dirname(config.logFilePath), { recursive: true });
      logFileStream = fs.createWriteStream(config.logFilePath, { flags: 'a' });
    } catch (e) {
      console.error('Failed to open log file stream:', e.message);
    }
  }
}

function appendLog(text) {
  const entry = { time: new Date().toISOString(), text };
  logBuffer.push(entry);
  if (logBuffer.length > MAX_LOG_LINES) logBuffer.shift();
  if (logFileStream) {
    try { logFileStream.write(`[${entry.time}] ${entry.text}\n`); } catch {}
  }
  if (managerWindow && !managerWindow.isDestroyed()) {
    managerWindow.webContents.send('backend:log-line', entry);
  }
}

// ──────────────── Backend state ────────────────
function getStatus() {
  return { state: backendState, pid: backendPid, startTime: backendStartTime };
}

function setBackendState(state) {
  backendState = state;
  updateTray();
  if (managerWindow && !managerWindow.isDestroyed()) {
    managerWindow.webContents.send('backend:status-changed', getStatus());
  }
}

async function startBackend() {
  if (backendState !== 'stopped') {
    return { success: false, error: 'Backend is not stopped' };
  }

  const portInUse = await checkPortInUse(QUARKUS_PORT);
  if (portInUse) {
    const msg = `Port ${QUARKUS_PORT} is already in use by another process.\nStop it before starting PazaAuto.`;
    dialog.showErrorBox('Port Conflict', msg);
    return { success: false, error: msg };
  }

  const binaryPath = findBackendBinary();
  if (!binaryPath) {
    const msg = 'Native binary not found at bin/pasa-auto-runner.\nPlease build the project first.';
    dialog.showErrorBox('Binary Not Found', msg);
    return { success: false, error: msg };
  }

  try { fs.chmodSync(binaryPath, 0o755); } catch {}

  openLogFileStream();

  // .env values are already in process.env (dotenv); only validated user overrides are added.
  const env = { ...process.env };
  for (const [key, value] of Object.entries(config.environmentVariables || {})) {
    if (SAFE_ENV_KEY.test(key) && !FORBIDDEN_ENV_KEY.test(key)) env[key] = String(value);
  }

  // Prepare additional properties as command line arguments
  const args = [];
  for (const [key, value] of Object.entries(config.additionalProperties || {})) {
    if (SAFE_PROPERTY_KEY.test(key)) args.push(`-D${key}=${String(value)}`);
  }

  const proc = spawn(binaryPath, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    env: env,
  });

  backendProcess = proc;
  backendPid = proc.pid;
  backendStartTime = Date.now();
  setBackendState('starting');
  appendLog(`[manager] Starting backend: ${binaryPath} (PID ${proc.pid})`);

  proc.stdout.on('data', (data) => {
    data.toString().split('\n').filter((l) => l.trim()).forEach(appendLog);
  });
  proc.stderr.on('data', (data) => {
    data.toString().split('\n').filter((l) => l.trim()).forEach(appendLog);
  });
  proc.once('exit', (code) => {
    appendLog(`[manager] Process exited (code ${code ?? 'null'})`);
    backendProcess = null;
    backendPid = null;
    backendStartTime = null;
    stopHealthCheck();
    setBackendState('stopped');
    if (logFileStream) { try { logFileStream.end(); } catch {} logFileStream = null; }
  });
  proc.once('error', (err) => {
    appendLog(`[manager] Process error: ${err.message}`);
    backendProcess = null;
    backendPid = null;
    backendStartTime = null;
    stopHealthCheck();
    setBackendState('stopped');
  });

  startHealthCheck();
  return { success: true };
}

function stopBackend() {
  if (!backendProcess || backendState === 'stopped' || backendState === 'stopping') return;
  stopHealthCheck();
  setBackendState('stopping');
  appendLog('[manager] Sending SIGTERM to backend…');
  backendProcess.kill('SIGTERM');
  const forceKill = setTimeout(() => {
    if (backendProcess) {
      appendLog('[manager] Force killing backend (SIGKILL)…');
      backendProcess.kill('SIGKILL');
    }
  }, 5000);
  backendProcess.once('exit', () => clearTimeout(forceKill));
}

// ──────────────── IPC ────────────────
function setupIPC() {
  ipcMain.handle('backend:status', () => getStatus());
  ipcMain.handle('backend:get-logs', () => logBuffer);
  ipcMain.handle('backend:start', () => startBackend());
  ipcMain.handle('backend:stop', () => { stopBackend(); return { success: true }; });

  ipcMain.handle('config:get', () => config);
  ipcMain.handle('config:set', (_, newConfig) => {
    const result = validateConfigPatch(newConfig);
    if (result.error) {
      console.error('Rejected configuration change:', result.error);
      return { success: false, error: result.error };
    }

    Object.assign(config, result.value);
    saveConfig();
    openLogFileStream();

    // Notify manager window of config changes
    if (managerWindow && !managerWindow.isDestroyed()) {
      managerWindow.webContents.send('config:changed', config);
    }

    return { success: true, config };
  });
  ipcMain.handle('config:get-default-log-path', () =>
    path.join(app.getPath('logs'), 'pasa-auto-backend.log'),
  );

  // Only the key names are exposed, so the renderer can mark overrides without receiving secrets.
  ipcMain.handle('config:get-default-env-vars', () => getDotEnvKeys());

  ipcMain.handle('dialog:pick-log-file', async () => {
    const result = await dialog.showSaveDialog(managerWindow, {
      title: 'Choose Log File Location',
      defaultPath: path.join(app.getPath('logs'), 'pasa-auto-backend.log'),
      filters: [
        { name: 'Log Files', extensions: ['log', 'txt'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    return result.canceled ? null : result.filePath;
  });

  ipcMain.handle('dialog:pick-executable', async () => {
    const result = await dialog.showOpenDialog(managerWindow, {
      title: 'Select pasa-auto-runner Executable',
      defaultPath: path.join(__dirname, 'bin'),
      filters: [
        { name: 'Executable Files', extensions: ['exe', ''] },
        { name: 'All Files', extensions: ['*'] },
      ],
      properties: ['openFile'],
    });
    if (result.canceled) return null;

    const selected = result.filePaths[0];
    if (!isBundledRunnerPath(selected)) {
      dialog.showErrorBox(
        'Invalid executable',
        'Select the bundled pasa-auto-runner from the application bin folder.',
      );
      return null;
    }
    return selected;
  });

  ipcMain.handle('log:save-to-file', async (_, content) => {
    const result = await dialog.showSaveDialog(managerWindow, {
      title: 'Save Console Log',
      defaultPath: path.join(app.getPath('downloads'), `pasa-auto-${Date.now()}.log`),
      filters: [{ name: 'Log Files', extensions: ['log', 'txt'] }],
    });
    if (result.canceled) return { success: false };
    try {
      fs.writeFileSync(result.filePath, content);
      return { success: true, path: result.filePath };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });
}

// ──────────────── Tray ────────────────
function getStateIcon(state) {
  const icons = {
    running: 'icon-green.png',
    starting: 'icon-yellow.png',
    stopping: 'icon-yellow.png',
    stopped: 'icon-red.png',
  };
  const name = icons[state] || 'icon-red.png';
  const iconPath = path.join(__dirname, 'resources', name);
  const fallback = path.join(__dirname, 'resources', 'icon-red.png');
  return nativeImage
    .createFromPath(fs.existsSync(iconPath) ? iconPath : fallback)
    .resize({ width: 16, height: 16 });
}

function updateTray() {
  if (!tray) return;
  tray.setImage(getStateIcon(backendState));
  const labels = {
    stopped: 'Stopped', starting: 'Starting…', running: 'Running', stopping: 'Stopping…',
  };
  tray.setToolTip(`PazaAuto: ${labels[backendState] || backendState}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Manager', click: () => createManagerWindow() },
    { type: 'separator' },
    { label: 'Start Backend', enabled: backendState === 'stopped', click: () => startBackend() },
    { label: 'Stop Backend', enabled: backendState === 'running', click: () => stopBackend() },
    { type: 'separator' },
    { label: 'Quit', role: 'quit' },
  ]));
}

function createTray() {
  tray = new Tray(getStateIcon('stopped'));
  tray.on('double-click', () => createManagerWindow());
  updateTray();
}

// ──────────────── App menu ────────────────
function createAppMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: 'Service',
      submenu: [
        { label: 'Open Manager', click: () => createManagerWindow() },
        { type: 'separator' },
        { label: 'Start Backend', click: () => startBackend() },
        { label: 'Stop Backend', click: () => stopBackend() },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'View',
      submenu: isDev
        ? [{ role: 'reload' }, { role: 'forceReload' }, { role: 'toggleDevTools' }]
        : [{ role: 'reload' }],
    },
  ]));
}

// ──────────────── Windows ────────────────
function createManagerWindow() {
  if (managerWindow && !managerWindow.isDestroyed()) {
    managerWindow.focus();
    return;
  }
  managerWindow = new BrowserWindow({
    width: 900,
    height: 650,
    minWidth: 700,
    minHeight: 500,
    title: 'PazaAuto Manager',
    icon: path.join(__dirname, 'resources', 'icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
      allowRunningInsecureContent: false,
      devTools: isDev,
      preload: path.join(__dirname, 'preload.js'),
    },
    frame: true,
    autoHideMenuBar: true,
  });
  managerWindow.loadFile(path.join(__dirname, 'manager.html'));
  managerWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const managerBase = pathToFileURL(__dirname + path.sep).href;
  managerWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(managerBase)) event.preventDefault();
  });
  
  if (isDev) {
    // Suppress non-critical console errors in development
    managerWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
      if (message.includes('dragEvent is not defined') || 
          message.includes('interface_endpoint_client.cc')) {
        return; // Suppress these known non-critical errors
      }
      // Log other messages normally
      console.log(`[Manager] ${message}`);
    });
  }
  
  managerWindow.on('closed', () => { managerWindow = null; });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 900,
    title: 'PazaAuto',
    icon: path.join(__dirname, 'resources', 'icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
      allowRunningInsecureContent: false,
      devTools: isDev,
    },
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = `http://localhost:${QUARKUS_PORT}/`;
    const allowedLoopback = `http://127.0.0.1:${QUARKUS_PORT}/`;
    if (!url.startsWith(allowed) && !url.startsWith(allowedLoopback) && url !== 'about:blank') {
      event.preventDefault();
    }
  });

  // Try to load the Quasar frontend URL first, show blank page if not ready
  mainWindow.loadURL(`http://localhost:${QUARKUS_PORT}/#/`).catch(() => {
    if (isDev) {
      console.log('Backend not ready yet, showing blank page');
    }
    // Load a blank page instead of manager window
    mainWindow.loadURL('about:blank');
  });
  
  // Suppress non-critical console errors in development
  if (isDev) {
    mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
      if (message.includes('dragEvent is not defined') || 
          message.includes('interface_endpoint_client.cc')) {
        return; // Suppress these known non-critical errors
      }
      // Log other messages normally
      console.log(`[Renderer] ${message}`);
    });
  }
  
  mainWindow.on('closed', () => { mainWindow = null; });
}

// ──────────────── App lifecycle ────────────────
app.whenReady().then(() => {
  if (isDev) {
    console.log('🚀 Starting PazaAuto in development mode');
    // Suppress expected connection refused warnings
    console.error = ((originalError) => {
      return function(...args) {
        const message = args.join(' ');
        if (message.includes('ERR_CONNECTION_REFUSED') || 
            message.includes('Failed to load URL')) {
          return; // Suppress these expected warnings
        }
        return originalError.apply(console, args);
      };
    })(console.error);
  }
  warnAboutSecretPermissions();
  loadConfig();
  setupIPC();

  // Defence in depth for every renderer this app ever creates.
  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    contents.on('will-attach-webview', (event) => event.preventDefault());
  });

  createAppMenu();
  createTray();
  createManagerWindow();
  createMainWindow();
  startBackend();
});

app.on('before-quit', () => {
  stopHealthCheck();
  if (backendProcess) backendProcess.kill();
  if (logFileStream) { try { logFileStream.end(); } catch {} }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (!mainWindow) createMainWindow();
});
