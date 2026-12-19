// Zone3D Desktop (ca nhan, dua tren Chili3D AGPL-3.0) - Electron shell mo ban build production trong thu muc dist.
// Mo may chu tinh cuc bo 127.0.0.1 roi tai app qua HTTP (giong luc chay dev), de WASM,
// IndexedDB va cau noi AI (bridge ?bridge=17373) hoat dong nhu tren web.
//
// Buoc 2 - ket noi AI giong VNSKET:
//   - Tu chay daemon @chili3d/mcp (cau noi toi trang, cong 17373).
//   - Tu chay may chu MCP qua HTTP o 127.0.0.1:17374/mcp, can header
//     Authorization: Bearer <token>. Token sinh ngau nhien, luu o
//     %APPDATA%/chili3d-desktop/mcp-token.txt (chi may nay doc duoc).
//   - Menu AI > Chep cau hinh MCP: lay cau hinh JSON (giong nut "Chep cau hinh"
//     cua VNSKET) roi chep vao clipboard de dan vao tro ly AI.
//
// v1.1.1 sua loi v1.1.0 tren Windows:
//   - May chu MCP dung require() (.cjs): import() dong file .mjs trong app.asar
//     bi loi, lam createWindow dung giua chung, cua so khong mo duoc.
//   - spawn npx.cmd can shell:true tren Windows, neu khong ENOENT.
//   - Chi cho chay 1 ban (single instance lock): bam dup nhieu lan khong sinh
//     them tien trinh ma khong co cua so.
//   - Ghi log vao %APPDATA%/chili3d-desktop/main.log de lan sau chuan doan duoc.
const { app, BrowserWindow, Menu, clipboard, dialog, ipcMain, nativeImage, shell } = require("electron");
const { spawn } = require("child_process");
const http = require("http");
const https = require("https");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

// Zone3D v1.3.0 doi ten tu Chili3D: giu nguyen thu muc userData cu
// (%APPDATA%\\chili3d-desktop) de token MCP + du lieu cu khong bi mat.
try { app.setPath("userData", path.join(app.getPath("appData"), "chili3d-desktop")); } catch {}
app.setName("Zone3D");

const DIST_DIR = path.join(__dirname, "dist");
const MCP_HTTP_PORT = 17374;
const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};

let mcpHttp = null;

function logLine(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    fs.appendFileSync(path.join(app.getPath("userData"), "main.log"), line);
  } catch {}
  console.log(line.trim());
}

function tokenFilePath() {
  return path.join(app.getPath("userData"), "mcp-token.txt");
}

async function fetchMcpConfig() {
  const token = fs.readFileSync(tokenFilePath(), "utf8").trim();
  const body = await new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port: MCP_HTTP_PORT, path: "/config", method: "GET", headers: { Authorization: `Bearer ${token}` } },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve(data));
      },
    );
    req.on("error", reject);
    req.end();
  });
  return body;
}

function serve() {
  // Cong CO DINH (18080): daemon chi chap nhan dung 1 origin (== --app-url luc
  // no khoi dong). Neu moi lan mo app dung cong ngau nhien khac nhau, trang
  // se bi daemon tu choi WebSocket mai mai (v1.1.0-1.1.2).
  const PORTS = [18080, 18081, 18082, 18083, 18084];
  return new Promise((resolve, reject) => {
    const tryPort = (i) => {
      if (i >= PORTS.length) return reject(new Error("no free port for the local server"));
      const server = http.createServer((req, res) => {
        try {
          const urlPath = decodeURIComponent(req.url.split("?")[0]);
          let filePath = path.join(DIST_DIR, urlPath === "/" ? "index.html" : urlPath);
          if (!filePath.startsWith(DIST_DIR)) { res.writeHead(403); res.end(); return; }
          if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
            filePath = path.join(filePath, "index.html");
          }
          fs.readFile(filePath, (err, data) => {
            if (err) { res.writeHead(404); res.end("Not found"); return; }
            res.writeHead(200, {
              "Content-Type": MIME[path.extname(filePath)] || "application/octet-stream",
              // Zone3D: app files are local and change on update; never let
              // Chromium heuristic-cache serve a stale bundle/plugins.json.
              "Cache-Control": "no-store",
            });
            res.end(data);
          });
        } catch {
          res.writeHead(500); res.end();
        }
      });
      server.once("error", (e) => {
        if (e.code === "EADDRINUSE") tryPort(i + 1);
        else reject(e);
      });
      server.listen(PORTS[i], "127.0.0.1", () => resolve({ server, port: PORTS[i] }));
    };
    tryPort(0);
  });
}

function stopOldDaemon() {
  // Dung daemon cu (neu co) de daemon moi khoi dong lai voi dung appUrl cua
  // lan mo nay; daemon cu giu origin cua cong cu, se chan trang moi.
  return new Promise((resolve) => {
    const child = spawn(
      "npx",
      ["-y", "@chili3d/mcp@0.1.0", "stop"],
      { stdio: "ignore", windowsHide: true, shell: process.platform === "win32" },
    );
    const done = () => resolve();
    child.on("error", done);
    child.on("close", done);
    setTimeout(done, 15000);
  });
}

function startDaemon(appUrl) {
  // npx tai @chili3d/mcp lan dau (sau do npm giu trong cache). --no-open: khong mo
  // trinh duyet, vi trang chay ngay trong app nay. Tren Windows, .cmd can shell:true.
  const child = spawn(
    "npx",
    ["-y", "@chili3d/mcp@0.1.0", "start", "--app-url", appUrl, "--no-open"],
    { stdio: "ignore", detached: false, windowsHide: true, shell: process.platform === "win32" },
  );
  child.on("error", (e) => logLine(`daemon spawn error: ${e.message}`));
  logLine("daemon spawn started");
  return child;
}

async function startMcpHttp(appUrl) {
  const tokenFile = tokenFilePath();
  fs.mkdirSync(path.dirname(tokenFile), { recursive: true });
  const { startMcpHttpServer } = require("./mcp-http-server.cjs");
  mcpHttp = await startMcpHttpServer({ port: MCP_HTTP_PORT, appUrl, tokenFile });
  logLine(`mcp http server listening on 127.0.0.1:${MCP_HTTP_PORT}`);
}

async function copyMcpConfig() {
  try {
    const config = await fetchMcpConfig();
    clipboard.writeText(config);
    dialog.showMessageBox({
      type: "info",
      title: "Cấu hình MCP đã chép",
      message: "Đã chép cấu hình MCP vào clipboard. Dán vào trợ lý AI là nối được với Zone3D.",
      detail: config,
    });
  } catch (e) {
    dialog.showErrorBox("Chưa chép được cấu hình", `Máy chủ MCP chưa sẵn sàng. Thử lại sau vài giây.\n${e.message}`);
  }
}

// --- Tu cap nhat tu GitHub (repo public ThanhS/zone3d-desktop) ---
// Ban moi dang o version.json + thu muc update/ tren repo. Nut "Update" o
// man hinh chinh (qua preload) hoac menu AI > Kiem tra cap nhat se:
//   1. Tai version.json, so version voi ban dang chay.
//   2. Co ban moi thi tai tung file vao thu muc tam, kiem tra ma sha256.
//   3. Sao luu file cu, chep de file moi vao thu muc app, khoi dong lai.
// Chi cap nhat file chu (main.js, preload.js, dist/*.js|css|html...).
// Neu ban moi doi ca WASM/Electron thi version.json dat requiresFullInstall
// de app bao tai ban cai day du thay vi cap nhat tai cho.
const UPDATE_BASE = "https://raw.githubusercontent.com/ThanhS/zone3d-desktop/main";
const UPDATE_REPO_URL = "https://github.com/ThanhS/zone3d-desktop";

function compareVersions(a, b) {
  const pa = String(a).replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

function isSafeRelativePath(p) {
  return (
    typeof p === "string" &&
    p.length > 0 &&
    !p.startsWith("/") &&
    !p.startsWith("\\") &&
    !/^[a-zA-Z]:/.test(p) &&
    !p.split(/[\\/]/).includes("..")
  );
}

function fetchBuffer(url, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers: { "User-Agent": "Zone3D-Desktop-Updater" }, timeout: 60000 },
      (res) => {
        if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) return reject(new Error("Chuyen huong qua nhieu lan"));
          return resolve(fetchBuffer(res.headers.location, redirectsLeft - 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`May chu tra loi ${res.statusCode}`));
        }
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve(Buffer.concat(chunks)));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("Tai qua lau, het thoi gian cho")));
    req.on("error", reject);
  });
}

let updateRunning = false;

async function checkForUpdate() {
  if (updateRunning) return;
  updateRunning = true;
  try {
    const current = app.getVersion();
    if (!app.isPackaged) {
      dialog.showMessageBox({
        type: "info",
        title: "Kiểm tra cập nhật",
        message: "Bản chạy thử (dev) không tự cập nhật được.",
      });
      return;
    }
    let manifest;
    try {
      const raw = await fetchBuffer(`${UPDATE_BASE}/version.json?t=${Date.now()}`);
      manifest = JSON.parse(raw.toString("utf8"));
    } catch (e) {
      logLine(`update check failed: ${e.message}`);
      dialog.showErrorBox(
        "Chưa kiểm tra được cập nhật",
        `Không nối được tới GitHub để xem bản mới. Anh kiểm tra mạng rồi thử lại.\n${e.message}`,
      );
      return;
    }
    if (!manifest || typeof manifest.version !== "string" || !Array.isArray(manifest.files)) {
      dialog.showErrorBox("Chưa kiểm tra được cập nhật", "File version.json trên GitHub không đúng định dạng.");
      return;
    }
    if (compareVersions(manifest.version, current) <= 0) {
      dialog.showMessageBox({
        type: "info",
        title: "Kiểm tra cập nhật",
        message: `Đang là bản mới nhất (v${current}).`,
      });
      return;
    }
    if (manifest.requiresFullInstall) {
      const { response } = await dialog.showMessageBox({
        type: "info",
        buttons: ["Mở trang tải", "Để sau"],
        defaultId: 0,
        cancelId: 1,
        title: "Có bản mới",
        message: `Zone3D v${manifest.version} đã có (bản hiện tại v${current}), nhưng bản này cần cài lại đầy đủ, không cập nhật tại chỗ được.`,
        detail: manifest.notes || "",
      });
      if (response === 0) shell.openExternal(manifest.downloadUrl || UPDATE_REPO_URL);
      return;
    }
    const { response } = await dialog.showMessageBox({
      type: "question",
      buttons: ["Cập nhật ngay", "Để sau"],
      defaultId: 0,
      cancelId: 1,
      title: "Có bản mới",
      message: `Zone3D v${manifest.version} đã có (bản hiện tại v${current}).`,
      detail:
        (manifest.notes ? `${manifest.notes}\n\n` : "") +
        "App sẽ tải bản mới, cài đè và tự khởi động lại. Tài liệu đã lưu không bị ảnh hưởng.",
    });
    if (response !== 0) return;

    for (const f of manifest.files) {
      if (!isSafeRelativePath(f.path) || typeof f.sha256 !== "string") {
        dialog.showErrorBox("Cập nhật bị hủy", `Danh sách file cập nhật không hợp lệ (${f.path}).`);
        return;
      }
    }

    const staging = path.join(app.getPath("userData"), "update-staging");
    fs.rmSync(staging, { recursive: true, force: true });
    try {
      for (const f of manifest.files) {
        const buf = await fetchBuffer(`${UPDATE_BASE}/update/${f.path}`);
        const hash = crypto.createHash("sha256").update(buf).digest("hex");
        if (hash !== f.sha256) throw new Error(`File ${f.path} tải về không khớp mã kiểm tra.`);
        const dest = path.join(staging, f.path);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, buf);
      }
    } catch (e) {
      logLine(`update download failed: ${e.message}`);
      dialog.showErrorBox(
        "Tải bản cập nhật thất bại",
        `Chưa cài gì cả, app vẫn là bản v${current}. Anh thử lại sau.\n${e.message}`,
      );
      return;
    }

    const appDir = app.getAppPath();
    const backup = path.join(app.getPath("userData"), `update-backup-${current}`);
    try {
      fs.rmSync(backup, { recursive: true, force: true });
      for (const f of manifest.files) {
        const target = path.join(appDir, f.path);
        if (fs.existsSync(target)) {
          const b = path.join(backup, f.path);
          fs.mkdirSync(path.dirname(b), { recursive: true });
          fs.copyFileSync(target, b);
        }
      }
      for (const f of manifest.files) {
        const target = path.join(appDir, f.path);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(path.join(staging, f.path), target);
      }
    } catch (e) {
      logLine(`update apply failed: ${e.stack || e.message}`);
      try {
        for (const f of manifest.files) {
          const b = path.join(backup, f.path);
          if (fs.existsSync(b)) fs.copyFileSync(b, path.join(appDir, f.path));
        }
      } catch (rollbackError) {
        logLine(`update rollback failed: ${rollbackError.message}`);
      }
      dialog.showErrorBox(
        "Cài cập nhật thất bại",
        `Đã khôi phục lại bản v${current}. Anh thử lại sau, hoặc báo em xem log.\n${e.message}`,
      );
      return;
    }

    logLine(`updated ${current} -> ${manifest.version}`);
    await dialog.showMessageBox({
      type: "info",
      title: "Đã cập nhật",
      message: `Đã cài Zone3D v${manifest.version}. App sẽ khởi động lại ngay.`,
    });
    app.relaunch();
    app.exit(0);
  } finally {
    updateRunning = false;
  }
}

ipcMain.handle("chili3d:check-for-update", () => checkForUpdate());

// Plugin "Thu vien Revit": API doc kho .RFA cuc bo (chi metadata, khoa trong
// thu muc kho). Chi dang ky IPC, khong mo cong HTTP moi.
require("./revit-library-api.cjs").registerRevitLibraryApi(ipcMain);
require("./material-library-api.cjs").registerMaterialLibraryApi(ipcMain, nativeImage);

function buildMenu() {
  const template = [
    {
      label: "AI",
      submenu: [
        { label: "Chép cấu hình MCP", accelerator: "CmdOrCtrl+Shift+C", click: copyMcpConfig },
        { label: "Kiểm tra cập nhật…", click: () => checkForUpdate() },
        { type: "separator" },
        { role: "reload" },
        { role: "toggleDevTools" },
      ],
    },
    { role: "fileMenu" },
    { role: "editMenu" },
    { role: "viewMenu" },
    { role: "windowMenu" },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function waitForDaemon(timeoutMs = 90000) {
  // Lan dau chay, npx phai tai @chili3d/mcp ve (cham); trang ma mo truoc khi
  // daemon san sang thi cau noi se cho, nhung mo nhieu cua so se danh nhau
  // (daemon chi cho 1 trang, trang bi thay se dung thu lai). Doi daemon
  // tra loi /health roi moi mo cua so.
  const started = Date.now();
  return new Promise((resolve) => {
    const tick = () => {
      const req = http.request(
        { host: "127.0.0.1", port: 17373, path: "/health", method: "GET", timeout: 2000 },
        (res) => { res.resume(); logLine("daemon is up"); resolve(true); },
      );
      req.on("timeout", () => { req.destroy(); retry(); });
      req.on("error", retry);
      req.end();
      function retry() {
        if (Date.now() - started > timeoutMs) { logLine("daemon wait timed out, opening window anyway"); resolve(false); }
        else setTimeout(tick, 1000);
      }
    };
    tick();
  });
}

async function anotherInstanceRunning() {
  // Phong thu 2 cho khoa single-instance: neu cong MCP cua ban khac dang
  // nghe, tuc la app da chay roi.
  return new Promise((resolve) => {
    const req = http.request(
      { host: "127.0.0.1", port: MCP_HTTP_PORT, path: "/health", method: "GET", timeout: 2000 },
      (res) => { res.resume(); resolve(true); },
    );
    req.on("timeout", () => { req.destroy(); resolve(false); });
    req.on("error", () => resolve(false));
    req.end();
  });
}

async function daemonMatches(appUrl) {
  // Daemon cu van dung duoc neu no tra loi /health va appUrl cua no cung
  // origin voi lan mo nay (cong co dinh 18080) -> khoi phai stop/start lai.
  try {
    const body = await new Promise((resolve, reject) => {
      const req = http.request(
        { host: "127.0.0.1", port: 17373, path: "/health", method: "GET", timeout: 3000 },
        (res) => {
          let data = "";
          res.on("data", (c) => (data += c));
          res.on("end", () => resolve(data));
        },
      );
      req.on("timeout", () => { req.destroy(); reject(new Error("timeout")); });
      req.on("error", reject);
      req.end();
    });
    const health = JSON.parse(body);
    return health?.ok === true && new URL(health.appUrl).origin === new URL(appUrl).origin;
  } catch {
    return false;
  }
}

async function startServices(appUrl) {
  // Chay nen, KHONG chan cua so: trang se tu noi lai cau noi (toi da 8s/lan)
  // khi daemon san sang. Truoc day app doi daemon xong moi mo cua so nen
  // anh bam icon xong phai doi rat lau ma khong thay gi.
  if (await daemonMatches(appUrl)) {
    logLine("reusing running daemon");
  } else {
    await stopOldDaemon();
    startDaemon(appUrl);
    await waitForDaemon();
  }
  await startMcpHttp(appUrl);
}

async function createWindow() {
  const { port } = await serve();
  const appUrl = `http://127.0.0.1:${port}/`;
  logLine(`static server on ${appUrl}`);
  buildMenu();
  const win = new BrowserWindow({
    width: 1600,
    height: 1000,
    title: "Zone3D",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
      preload: path.join(__dirname, "preload.js"),
    },
  });
  // Ghi loi console cua trang vao main.log de chan doan plugin nap loi.
  win.webContents.on("console-message", (_event, level, message) => {
    if (level >= 2) logLine(`console[${level}] ${String(message).slice(0, 500)}`);
  });
  // Trang luon noi cau noi AI ?bridge=17373 de daemon thay duoc cong cu ve.
  win.loadURL(`${appUrl}?bridge=17373`);
  // Trang dat onbeforeunload khi dang mo tai lieu (chong mat bai chua luu).
  // Electron khong tu hien hop thoai xac nhan nhu trinh duyet: khong bat
  // will-prevent-unload thi bam dau X cua so se im lang khong tat duoc.
  win.webContents.on("will-prevent-unload", (event) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: "question",
      buttons: ["Thoát", "Ở lại"],
      defaultId: 1,
      cancelId: 1,
      title: "Thoát Zone3D?",
      message: "Tài liệu đang mở có thể chưa được lưu. Anh có chắc muốn thoát không?",
    });
    if (choice === 0) event.preventDefault();
  });
  logLine("window created");
  win.on("closed", () => app.quit());
  startServices(appUrl).catch((e) => logLine(`services failed: ${e.stack || e.message}`));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) { win.restore(); win.focus(); }
  });
  process.on("uncaughtException", (e) => logLine(`uncaught: ${e.stack || e.message}`));
  process.on("unhandledRejection", (e) => logLine(`unhandled rejection: ${e && e.stack || e}`));
  app.whenReady().then(async () => {
    if (await anotherInstanceRunning()) {
      logLine("another instance is already running, quitting");
      dialog.showMessageBox({
        type: "info",
        title: "Zone3D đã đang chạy",
        message: "Zone3D đã mở rồi. Tìm cửa sổ Zone3D trên màn hình giúp anh.",
      });
      app.quit();
      return;
    }
    createWindow().catch((e) => {
      logLine(`createWindow failed: ${e.stack || e.message}`);
      dialog.showErrorBox("Zone3D không mở được", `${e.message}\n\nXem log: ${path.join(app.getPath("userData"), "main.log")}`);
    });
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow().catch(() => {});
    });
  });
}

app.on("window-all-closed", () => {
  if (mcpHttp) mcpHttp.server.close();
  app.quit();
});
