const { app, BrowserWindow, WebContentsView, nativeImage, Tray, Menu, ipcMain, session } = require('electron');
app.commandLine.appendSwitch('disable-background-timer-throttling', 'false');
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=256');
const path = require('path');

let win = null;
let view = null;
let tray = null;
let isQuitting = false;

const gotTheLock = app.requestSingleInstanceLock();

function createBadgeIcon(count) {
  return nativeImage.createFromPath(path.join(__dirname, 'badge.png'));
}

if (!gotTheLock) {
    app.quit();
} else {
    app.on('second-instance', (event, commandLine, workingDirectory) => {
        if (win) {
            if (win.isMinimized()) win.restore();
            win.show();
            win.focus();
        }
    });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 900,
    backgroundColor: '#303030',
    title: "Messenger",
    icon: path.join(__dirname, 'messenger.ico'),
  });

  view = new WebContentsView({
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  win.contentView.addChildView(view);

  const { width, height } = win.getContentBounds();
  view.setBounds({ 
    x: 0, 
    y: -56,
    width: width, 
    height: height + 56 
  });

  win.on('resize', () => {
    const bounds = win.getContentBounds();
    view.setBounds({ 
      x: 0, 
      y: -56, 
      width: bounds.width, 
      height: bounds.height + 56 
    });
  });

  view.webContents.loadURL('https://www.facebook.com/messages');

  win.once('ready-to-show', () => {
    win.show();
  });

  win.on('close', (event) => {
    if (!isQuitting) {
        event.preventDefault(); 
        win.hide();             
    }
  });

  ipcMain.on('update-unread-count', (event, count) => {
    if (count > 0) {
      win.setOverlayIcon(createBadgeIcon(count), `Masz ${count} wiadomości`);
      console.log(`Nowe powiadomienia: ${count}`);
    } else {
      win.setOverlayIcon(null, '');
    }
  });

view.webContents.setWindowOpenHandler(({ url }) => {
    require('electron').shell.openExternal(url);
    return { action: 'deny' };
  });

  view.webContents.on('will-navigate', (event, url) => {
    const parsedUrl = new URL(url);
    const host = parsedUrl.hostname;
    const path = parsedUrl.pathname;

    const isMessenger = host.endsWith('messenger.com');
    const isFbMessages = host.endsWith('facebook.com') && path.startsWith('/messages');
    
    const isAuth = host.endsWith('facebook.com') && (
      path.startsWith('/login') || 
      path.startsWith('/checkpoint') || 
      path.startsWith('/recover') ||
      path.startsWith('/security') ||
      path.startsWith('/two_step_verification') ||
      path.startsWith('/two_factor')
    );

    if (!(isMessenger || isFbMessages || isAuth)) {
      event.preventDefault();
      require('electron').shell.openExternal(url);
    }
  });
}

function createTray() {
  tray = new Tray(path.join(__dirname, 'messenger.ico'));
  
  const contextMenu = Menu.buildFromTemplate([
      { label: 'Otwórz Messenger', click: () => win.show() },
      { type: 'separator' },
      { label: 'Zakończ', click: () => {
          isQuitting = true;
          app.quit();        
      }}
  ]);

  tray.setToolTip('Messenger');
  tray.setContextMenu(contextMenu);
  

  tray.on('click', () => {
      win.show();
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

function createAppMenu() {
  const template = [
    {
      label: 'Aplikacja',
      submenu: [
        { label: 'Otwórz Messenger', click: () => view.webContents.loadURL('https://www.facebook.com/messages') },
        { type: 'separator' },
        { label: 'Zakończ', role: 'quit' }
      ]
    },
    {
      label: 'Konto',
      submenu: [
        {
          label: 'Wyloguj się',
          click: async () => {
            await session.defaultSession.clearStorageData({ storages: ['cookies'] });
            view.loadURL('https://www.facebook.com/messages');
            win.show();
          }
        }
      ]
    },
    {
      label: 'Edycja',
      submenu: [
        { label: 'Cofnij', role: 'undo' },
        { label: 'Ponów', role: 'redo' },
        { type: 'separator' },
        { label: 'Wytnij', role: 'cut' },
        { label: 'Kopiuj', role: 'copy' },
        { label: 'Wklej', role: 'paste' },
        { label: 'Zaznacz wszystko', role: 'selectAll' }
      ]
    },
    {
      label: 'Widok',
      submenu: [
        { label: 'Przeładuj', role: 'reload' },
        { label: 'Pełny ekran', role: 'togglefullscreen' },
        { type: 'separator' },
        { label: 'Narzędzia deweloperskie', role: 'toggleDevTools' }
      ]
    },
    {
      label: 'Pomoc',
      submenu: [
        { label: 'Gabriel',
          click: async () => {
            await require('electron').shell.openExternal('https://youtu.be/KSPxHniCtmw?si=RBtuYBCbcAS82RYc');
          }
        },
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

app.whenReady().then(() => {
    session.defaultSession.webRequest.onBeforeRequest({
    urls: [
            '*://*.facebook.com/ajax/bz*',
            '*://*.facebook.com/tr/*',
            '*://*.google-analytics.com/*',
            '*://*.facebook.com/video/catchup/*'
              ]
    }, (details, callback) => {
      callback({ cancel: true }); 
    });
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      const allowedPermissions = ['media', 'notifications'];
      
      if (allowedPermissions.includes(permission)) {
        callback(true);
      } else {
        console.log(`Zablokowano próbę dostępu do: ${permission}`);
        callback(false);
      }
    });
    createAppMenu();
    createWindow();
    createTray();
});