import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, nativeTheme, Notification, Tray } from 'electron'
import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { is } from '@electron-toolkit/utils'
import type { ActivityEvent, AppSettings, ProfileInput, SecurityState } from '../shared/types'
import { CredentialStore } from './credential-store'
import { ProfileStore } from './profile-store'
import { SecurityStore } from './security-store'
import { SessionManager } from './session-manager'
import { SettingsStore } from './settings-store'

app.setName('FTPocket')

let mainWindow: BrowserWindow | undefined
let tray: Tray | undefined
let isQuitting = false
let appLocked = false
let hiddenNotificationShown = false
let settingsCache: AppSettings = { version: 1, theme: 'dark', appLockEnabled: false, notificationsEnabled: true }

const profiles = new ProfileStore()
const credentials = new CredentialStore()
const security = new SecurityStore()
const settings = new SettingsStore()
const approvalTokens = new Map<string, { sessionId: string; expiresAt: number }>()
const manager = new SessionManager(credentials, dispatch)
const safe = <T>(fn: () => Promise<T>) => fn().catch((error) => { throw new Error(error instanceof Error ? error.message : 'Unexpected error.') })

function dispatch(channel: string, payload: unknown): void {
  mainWindow?.webContents.send(channel, payload)
  if (channel !== 'activity:event') return
  const event = payload as ActivityEvent
  tray?.setToolTip(`FTPocket — ${event.message}`)
  if (settingsCache.notificationsEnabled && mainWindow && (!mainWindow.isVisible() || !mainWindow.isFocused()) && Notification.isSupported()) {
    new Notification({ title: 'FTPocket', body: event.detail ? `${event.message}\n${event.detail}` : event.message, silent: event.severity === 'info' }).show()
  }
}

function ensureUnlocked(): void {
  if (appLocked) throw new Error('FTPocket is locked.')
}

async function securityState(): Promise<SecurityState> {
  return {
    passwordConfigured: await security.hasPassword(),
    appLockEnabled: settingsCache.appLockEnabled,
    locked: appLocked,
    theme: settingsCache.theme,
    notificationsEnabled: settingsCache.notificationsEnabled
  }
}

async function validateApproval(sessionId: string, token?: string): Promise<void> {
  const profile = await profiles.get(manager.getProfileId(sessionId))
  if (!profile.approveOnChange) return
  const approval = token ? approvalTokens.get(token) : undefined
  if (!approval || approval.sessionId !== sessionId || approval.expiresAt < Date.now()) {
    throw new Error('This connection requires approval before changing the server.')
  }
}

async function localList(directory: string) {
  const files = await fs.readdir(directory, { withFileTypes: true })
  return Promise.all(files.map(async (entry) => {
    const fullPath = join(directory, entry.name)
    const stat = await fs.stat(fullPath)
    return { name: entry.name, path: fullPath, type: entry.isDirectory() ? 'directory' : 'file', size: stat.size, modifiedAt: stat.mtime.toISOString() }
  }))
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 980,
    minWidth: 980,
    minHeight: 680,
    backgroundColor: '#090e17',
    title: 'FTPocket',
    icon: is.dev ? join(__dirname, '../../build/icon.png') : join(process.resourcesPath, 'icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })
  mainWindow.on('close', (event) => {
    if (!isQuitting && manager.hasActiveConnections()) {
      event.preventDefault()
      mainWindow?.hide()
      if (!hiddenNotificationShown && Notification.isSupported()) {
        new Notification({ title: 'FTPocket is still running', body: 'Active connections remain open. Use the tray icon to return or quit.' }).show()
        hiddenNotificationShown = true
      }
    }
  })
  mainWindow.on('show', () => { hiddenNotificationShown = false })
  if (is.dev && process.env.ELECTRON_RENDERER_URL) void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
}

function trayImage() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#22d3ee"/><path d="M9 10h14v4H9zm0 8h14v4H9z" fill="#082f49"/><circle cx="12" cy="12" r="1" fill="#67e8f9"/><circle cx="12" cy="20" r="1" fill="#67e8f9"/></svg>`
  return nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`).resize({ width: 22, height: 22 })
}

function createTray(): void {
  tray = new Tray(trayImage())
  tray.setToolTip('FTPocket')
  tray.on('click', () => showWindow())
  updateTrayMenu()
}

function showWindow(): void {
  if (!mainWindow) createWindow()
  mainWindow?.show()
  mainWindow?.focus()
}

function sendCommand(command: string): void {
  showWindow()
  mainWindow?.webContents.send('ui:command', command)
}

function updateTrayMenu(): void {
  tray?.setContextMenu(Menu.buildFromTemplate([
    { label: 'Show FTPocket', click: () => showWindow() },
    { label: 'New connection', click: () => sendCommand('new-connection') },
    { type: 'separator' },
    { label: 'Lock', enabled: settingsCache.appLockEnabled && !appLocked, click: () => lockApplication() },
    { label: 'Disconnect all', enabled: manager.hasActiveConnections(), click: () => void manager.disconnectAll().then(updateTrayMenu) },
    { type: 'separator' },
    { label: 'Quit FTPocket', click: () => quitApplication() }
  ]))
}

function createAppMenu(): void {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [
      { label: 'New connection', accelerator: 'CmdOrCtrl+N', click: () => sendCommand('new-connection') },
      { label: 'Choose local folder', accelerator: 'CmdOrCtrl+O', click: () => sendCommand('choose-local-folder') },
      { type: 'separator' },
      { label: 'Quit FTPocket', accelerator: 'CmdOrCtrl+Q', click: () => quitApplication() }
    ] },
    { label: 'Connection', submenu: [
      { label: 'Connect selected server', accelerator: 'CmdOrCtrl+Enter', click: () => sendCommand('connect-selected') },
      { label: 'Disconnect active server', accelerator: 'CmdOrCtrl+Shift+D', click: () => sendCommand('disconnect-active') },
      { label: 'Disconnect all servers', click: () => void manager.disconnectAll().then(updateTrayMenu) },
      { type: 'separator' },
      { label: 'Refresh remote folder', accelerator: 'CmdOrCtrl+R', click: () => sendCommand('refresh-remote') }
    ] },
    { label: 'Transfer', submenu: [
      { label: 'Upload files', accelerator: 'CmdOrCtrl+U', click: () => sendCommand('upload-files') },
      { label: 'Show activity panel', accelerator: 'CmdOrCtrl+J', click: () => sendCommand('show-activity') }
    ] },
    { label: 'Security', submenu: [
      { label: 'Lock FTPocket', accelerator: 'CmdOrCtrl+L', enabled: settingsCache.appLockEnabled, click: () => lockApplication() },
      { label: 'Security settings', click: () => sendCommand('settings') }
    ] },
    { label: 'View', submenu: [
      { label: 'Dark theme', type: 'radio', checked: settingsCache.theme === 'dark', click: () => void setTheme('dark') },
      { label: 'Light theme', type: 'radio', checked: settingsCache.theme === 'light', click: () => void setTheme('light') },
      { label: 'Use system theme', type: 'radio', checked: settingsCache.theme === 'system', click: () => void setTheme('system') },
      { type: 'separator' },
      { label: 'Toggle full screen', accelerator: 'F11', click: () => mainWindow?.setFullScreen(!mainWindow.isFullScreen()) }
    ] },
    { label: 'Help', submenu: [
      { label: 'About FTPocket', click: () => void dialog.showMessageBox({ type: 'info', title: 'About FTPocket', message: 'FTPocket', detail: `Secure FTP, FTPS, and SFTP client\nVersion ${app.getVersion()}` }) }
    ] }
  ]))
}

async function setTheme(theme: AppSettings['theme']): Promise<void> {
  settingsCache = await settings.update({ theme })
  nativeTheme.themeSource = theme
  mainWindow?.webContents.send('settings:changed', settingsCache)
  createAppMenu()
}

function lockApplication(): void {
  if (!settingsCache.appLockEnabled) return
  appLocked = true
  mainWindow?.webContents.send('security:locked', true)
  showWindow()
  createAppMenu()
  updateTrayMenu()
}

function quitApplication(): void {
  isQuitting = true
  void manager.disconnectAll().finally(() => app.quit())
}

function registerIpc(): void {
  ipcMain.handle('profiles:list', () => safe(async () => { ensureUnlocked(); return profiles.list() }))
  ipcMain.handle('profiles:save', (_, input: ProfileInput & { id?: string }) => safe(async () => {
    ensureUnlocked()
    const profile = await profiles.save(input)
    await credentials.save(profile.id, input.password, input.passphrase)
    return profile
  }))
  ipcMain.handle('profiles:remove', (_, id: string) => safe(async () => { ensureUnlocked(); await profiles.remove(id); await credentials.remove(id) }))
  ipcMain.handle('profiles:trust', (_, id: string, fingerprint: string) => safe(async () => { ensureUnlocked(); await profiles.trustHost(id, fingerprint) }))

  ipcMain.handle('sessions:list', () => { ensureUnlocked(); return manager.list() })
  ipcMain.handle('sessions:connect', (_, id: string) => safe(async () => { ensureUnlocked(); const result = await manager.connect(await profiles.get(id)); updateTrayMenu(); return result }))
  ipcMain.handle('sessions:disconnect', (_, id: string) => safe(async () => { ensureUnlocked(); await manager.disconnect(id); updateTrayMenu() }))

  ipcMain.handle('remote:list', (_, id: string, remotePath?: string) => safe(async () => { ensureUnlocked(); return manager.listRemote(id, remotePath) }))
  ipcMain.handle('remote:cd', (_, id: string, remotePath: string) => safe(async () => { ensureUnlocked(); return manager.changeDirectory(id, remotePath) }))
  ipcMain.handle('remote:operation', (_, payload: { sessionId: string; action: 'mkdir' | 'rename' | 'remove' | 'chmod'; args: string[]; approvalToken?: string }) => safe(async () => {
    ensureUnlocked()
    await validateApproval(payload.sessionId, payload.approvalToken)
    await manager.operation(payload.sessionId, payload.action, ...payload.args)
  }))
  ipcMain.handle('remote:readText', (_, id: string, remotePath: string) => safe(async () => { ensureUnlocked(); return manager.readText(id, remotePath) }))
  ipcMain.handle('remote:writeText', (_, payload: { sessionId: string; remotePath: string; content: string; approvalToken?: string }) => safe(async () => {
    ensureUnlocked()
    await validateApproval(payload.sessionId, payload.approvalToken)
    await manager.writeText(payload.sessionId, payload.remotePath, payload.content)
  }))

  ipcMain.handle('transfers:list', () => { ensureUnlocked(); return manager.getTransfers() })
  ipcMain.handle('transfers:upload', (_, payload: { sessionId: string; localPath: string; remotePath: string; approvalToken?: string }) => safe(async () => {
    ensureUnlocked()
    await validateApproval(payload.sessionId, payload.approvalToken)
    return manager.queueUpload(payload.sessionId, payload.localPath, payload.remotePath)
  }))
  ipcMain.handle('transfers:download', (_, sessionId: string, remotePath: string, localPath: string, size: number) => { ensureUnlocked(); return manager.queueDownload(sessionId, remotePath, localPath, size) })
  ipcMain.handle('transfers:cancel', (_, id: string) => { ensureUnlocked(); manager.cancel(id) })
  ipcMain.handle('transfers:retry', (_, id: string) => { ensureUnlocked(); manager.retry(id) })
  ipcMain.handle('activity:list', () => { ensureUnlocked(); return manager.getActivities() })

  ipcMain.handle('approval:authorize', (_, request: { sessionId: string; password?: string; detail: string }) => safe(async () => {
    ensureUnlocked()
    const profile = await profiles.get(manager.getProfileId(request.sessionId))
    if (profile.approveOnChange && await security.hasPassword() && !await security.verify(request.password)) throw new Error('Approval password is incorrect.')
    const token = randomUUID()
    approvalTokens.set(token, { sessionId: request.sessionId, expiresAt: Date.now() + 60_000 })
    manager.recordApproval(request.sessionId, request.detail)
    return token
  }))

  ipcMain.handle('security:status', () => securityState())
  ipcMain.handle('security:unlock', (_, password: string) => safe(async () => {
    if (!await security.verify(password)) throw new Error('Incorrect application password.')
    appLocked = false
    mainWindow?.webContents.send('security:locked', false)
    createAppMenu()
    updateTrayMenu()
    return securityState()
  }))
  ipcMain.handle('security:lock', () => { lockApplication() })
  ipcMain.handle('security:configure', (_, input: { currentPassword?: string; newPassword?: string; removePassword?: boolean; appLockEnabled: boolean; notificationsEnabled: boolean }) => safe(async () => {
    ensureUnlocked()
    const hadPassword = await security.hasPassword()
    if ((input.newPassword || input.removePassword) && hadPassword && !await security.verify(input.currentPassword)) throw new Error('Current application password is incorrect.')
    if (input.removePassword) await security.removePassword(input.currentPassword)
    else if (input.newPassword) await security.setPassword(input.newPassword)
    const hasPassword = await security.hasPassword()
    if (input.appLockEnabled && !hasPassword) throw new Error('Set an application password before enabling App Lock.')
    settingsCache = await settings.update({ appLockEnabled: input.appLockEnabled, notificationsEnabled: input.notificationsEnabled })
    createAppMenu()
    updateTrayMenu()
    return securityState()
  }))

  ipcMain.handle('local:list', (_, directory: string) => safe(async () => { ensureUnlocked(); return localList(directory) }))
  ipcMain.handle('dialog:openFiles', async () => { ensureUnlocked(); return (await dialog.showOpenDialog(mainWindow!, { properties: ['openFile', 'multiSelections'] })).filePaths })
  ipcMain.handle('dialog:openDirectory', async () => { ensureUnlocked(); const result = await dialog.showOpenDialog(mainWindow!, { properties: ['openDirectory', 'createDirectory'] }); return result.filePaths[0] })
  ipcMain.handle('settings:get', () => settingsCache)
  ipcMain.handle('settings:theme', (_, theme: AppSettings['theme']) => setTheme(theme))
}

app.whenReady().then(async () => {
  settingsCache = await settings.get()
  nativeTheme.themeSource = settingsCache.theme
  appLocked = settingsCache.appLockEnabled && await security.hasPassword()
  registerIpc()
  createWindow()
  createTray()
  createAppMenu()
  app.on('activate', () => showWindow())
})

app.on('before-quit', () => { isQuitting = true })
app.on('window-all-closed', () => { if (!manager.hasActiveConnections()) app.quit() })
