// Thu vien Revit (Khorevit) - API doc kho .RFA cuc bo cho plugin
// "revit-library". Chi doc ten file/kich thuoc/thu muc, KHONG doc noi dung
// .rfa. Moi duong dan con deu bi khoa trong thu muc kho (chong path
// traversal), bo qua symlink, gioi han so ket qua va so muc quet.
//
// Dung qua IPC: registerRevitLibraryApi(ipcMain) dang ky kenh
// "revit-library:list". Renderer goi qua preload (chili3dDesktop.revitLibrary).
const fs = require("fs");
const path = require("path");

const DEFAULT_ROOT = "D:\\Khorevit-KienTruc";
const DEFAULT_LIMIT = 200;
const MAX_LIMIT = 500;
const MAX_SCAN = 30000; // tong so muc (file+thu muc) quet toi da mot lan
const MAX_DEPTH = 8;

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

/** Resolve `candidate` inside `root`; throw if it escapes the root. */
function resolveInside(root, candidate) {
  const rootAbs = path.resolve(root);
  const target = path.resolve(rootAbs, candidate || ".");
  if (target !== rootAbs && !target.startsWith(rootAbs + path.sep)) {
    const err = new Error("Duong dan nam ngoai thu muc kho");
    err.code = "PATH_OUTSIDE_LIBRARY";
    throw err;
  }
  return target;
}

function clampLimit(limit) {
  const n = Number(limit);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_LIMIT;
  return Math.min(Math.floor(n), MAX_LIMIT);
}

/**
 * List .rfa files under the library root (metadata only).
 * @param {{root?: string, subdir?: string, query?: string, limit?: number}} options
 * @returns {{root: string, packages: {name: string, count: number}[],
 *   items: {name: string, relativePath: string, package: string, size: number}[],
 *   total: number, truncated: boolean}}
 */
function listLibrary(options = {}) {
  const rootInput = typeof options.root === "string" && options.root.trim() ? options.root.trim() : DEFAULT_ROOT;
  if (!path.isAbsolute(rootInput)) {
    const err = new Error("Duong dan kho phai la duong dan tuyet doi");
    err.code = "ROOT_NOT_ABSOLUTE";
    throw err;
  }
  const root = path.resolve(rootInput);
  let rootStat;
  try {
    rootStat = fs.statSync(root);
  } catch {
    const err = new Error(`Khong thay thu muc kho: ${root}`);
    err.code = "ROOT_NOT_FOUND";
    throw err;
  }
  if (!rootStat.isDirectory()) {
    const err = new Error(`Duong dan kho khong phai thu muc: ${root}`);
    err.code = "ROOT_NOT_DIRECTORY";
    throw err;
  }

  // Optional sub-directory scope; traversal outside the root is rejected.
  const startDir = resolveInside(root, typeof options.subdir === "string" ? options.subdir : ".");
  const query = normalizeText(options.query).trim();
  const limit = clampLimit(options.limit);

  const items = [];
  const packageCounts = new Map();
  let total = 0;
  let scanned = 0;
  let truncated = false;

  const stack = [{ dir: startDir, depth: 0 }];
  while (stack.length > 0) {
    const { dir, depth } = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue; // unreadable folder: skip, do not fail the whole listing
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (++scanned > MAX_SCAN) {
        truncated = true;
        break;
      }
      if (entry.isSymbolicLink()) continue; // never follow links out of the library
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (depth < MAX_DEPTH) stack.push({ dir: full, depth: depth + 1 });
        continue;
      }
      if (!entry.isFile() || !/\.rfa$/i.test(entry.name)) continue;
      const relativePath = path.relative(root, full).split(path.sep).join("/");
      const pkg = relativePath.includes("/") ? relativePath.split("/")[0] : "(goc kho)";
      packageCounts.set(pkg, (packageCounts.get(pkg) || 0) + 1);
      if (query && !normalizeText(relativePath).includes(query)) continue;
      total++;
      if (items.length < limit) {
        let size = 0;
        try {
          size = fs.statSync(full).size;
        } catch {
          size = 0;
        }
        items.push({ name: entry.name, relativePath, package: pkg, size });
      }
    }
    if (truncated) break;
  }

  items.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  const packages = [...packageCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { root, packages, items, total, truncated: truncated || total > items.length };
}

function registerRevitLibraryApi(ipcMain) {
  ipcMain.handle("revit-library:list", (_event, options) => {
    try {
      return { ok: true, data: listLibrary(options || {}) };
    } catch (e) {
      return { ok: false, error: e.message, code: e.code || "ERROR" };
    }
  });
}

module.exports = { DEFAULT_ROOT, listLibrary, resolveInside, registerRevitLibraryApi };
