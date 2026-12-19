const { app, BrowserWindow, dialog, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

process.env.DDQQ_EMBEDDED = '1';

// Optimize rendering on Linux (native Wayland when available, clean fallback to X11)
if (process.platform === 'linux') {
  const userSetOzone =
    app.commandLine.hasSwitch('ozone-platform') ||
    app.commandLine.hasSwitch('ozone-platform-hint');
  if (!userSetOzone) {
    // Auto-selects native Wayland on Wayland sessions and X11 on X11 sessions
    // Users on legacy NVIDIA drivers can still force X11 via `--ozone-platform=x11`
    app.commandLine.appendSwitch('ozone-platform-hint', 'auto');
  }

  const isWaylandSession =
    Boolean(process.env.WAYLAND_DISPLAY) || process.env.XDG_SESSION_TYPE === 'wayland';
  if (isWaylandSession && !app.commandLine.hasSwitch('enable-features')) {
    app.commandLine.appendSwitch('enable-features', 'WaylandWindowDecorations');
  }

  app.commandLine.appendSwitch('enable-gpu-rasterization');
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
  app.commandLine.appendSwitch('disable-background-timer-throttling');
}

let mainWindow = null;
let runningServer = null;

function showFatalError(title, err) {
  const details = err && err.stack ? err.stack : String(err);
  try {
    dialog.showErrorBox(title, details);
  } catch {
    console.error(title, details);
  }
}

process.on('uncaughtException', (err) => {
  showFatalError('Lỗi khởi chạy Đồng Đội Quỷ Quái', err);
});

process.on('unhandledRejection', (err) => {
  showFatalError('Lỗi xử lý Đồng Đội Quỷ Quái', err);
});

async function startEmbeddedServer() {
  const appRoot = path.join(__dirname, '..');
  const serverModulePath = path.join(appRoot, 'dist-electron', 'server.cjs');
  const distDir = path.join(appRoot, 'dist');
  const indexHtml = path.join(distDir, 'index.html');

  if (!fs.existsSync(serverModulePath)) {
    throw new Error(`Thiếu file máy chủ: ${serverModulePath}`);
  }
  if (!fs.existsSync(indexHtml)) {
    throw new Error(`Thiếu giao diện web: ${indexHtml}`);
  }

  const { startServer } = require(serverModulePath);
  const preferredPort = Number(process.env.PORT || 3000);

  runningServer = await startServer({
    port: preferredPort,
    distDir,
    prod: true,
    isDesktop: true,
  });

  return runningServer.port;
}

function createWindow(port) {
  const iconPath = path.join(__dirname, 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 760,
    minWidth: 960,
    minHeight: 560,
    title: 'Đồng Đội Quỷ Quái',
    backgroundColor: '#1F1D1B',
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  // Open any external links in the user's default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Surface any page load error visibly instead of showing a blank screen
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    if (errorCode === -3) return; // Ignore aborted navigation
    showFatalError(
      'Không thể tải giao diện game',
      `URL: ${validatedURL}\nMã lỗi: ${errorCode} (${errorDescription})`,
    );
  });

  // Handy shortcuts: F11 fullscreen, F12 DevTools
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    } else if (input.key === 'F12') {
      event.preventDefault();
      mainWindow.webContents.toggleDevTools();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL(`http://127.0.0.1:${port}`);
}

app.whenReady().then(async () => {
  try {
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      if (permission === 'media' || permission === 'audioCapture' || permission === 'clipboard-sanitized-write') {
        callback(true);
        return;
      }
      callback(false);
    });
    session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
      return permission === 'media' || permission === 'audioCapture';
    });

    const port = await startEmbeddedServer();
    createWindow(port);
  } catch (err) {
    showFatalError('Không thể khởi động Đồng Đội Quỷ Quái', err);
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && runningServer) {
      createWindow(runningServer.port);
    }
  });
});

let isClosing = false;
app.on('before-quit', async (event) => {
  if (runningServer && !isClosing) {
    event.preventDefault();
    isClosing = true;
    try {
      await runningServer.close();
    } catch {
      // Ignore shutdown errors
    }
    runningServer = null;
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
