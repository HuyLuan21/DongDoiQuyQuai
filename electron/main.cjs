const { app, BrowserWindow, dialog, shell } = require('electron');
const path = require('node:path');

process.env.DDQQ_EMBEDDED = '1';

let mainWindow = null;
let runningServer = null;

async function startEmbeddedServer() {
  const serverModulePath = path.join(__dirname, '..', 'dist-electron', 'server.cjs');
  const { startServer } = require(serverModulePath);
  const distDir = path.join(__dirname, '..', 'dist');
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
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 760,
    minWidth: 960,
    minHeight: 560,
    title: 'Đồng Đội Quỷ Quái',
    backgroundColor: '#1F1D1B',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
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
    const port = await startEmbeddedServer();
    createWindow(port);
  } catch (err) {
    dialog.showErrorBox(
      'Không thể khởi động Đồng Đội Quỷ Quái',
      `Lỗi khi mở máy chủ LAN nội bộ:\n${err && err.message ? err.message : String(err)}`,
    );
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
