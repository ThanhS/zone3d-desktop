// Kho vat lieu Nano/Lam/Tran - API doc kho anh cuc bo cho plugin
// "material-library". Plugin chi doc danh sach anh trong D:\Kho Zone 3D
// (hoac thu muc anh chon), lay thumbnail va ban texture da cat van
// (bo logo/banner quanh tam mau). Texture cat xong luu rieng vao
// <kho>\_textures\<nhom>\<ma>.jpg, anh goc giu nguyen. Moi duong dan
// con deu bi khoa trong thu muc kho (chong path traversal).
//
// Dung qua IPC: registerMaterialLibraryApi(ipcMain, nativeImage) dang ky
// "material-library:list" va "material-library:image". Renderer goi qua
// preload (chili3dDesktop.materialLibrary).
const fs = require("fs");
const path = require("path");

const DEFAULT_ROOT = "D:\\Kho Zone 3D";
const TEXTURE_DIR = "_textures";
const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const MAX_ITEMS_PER_GROUP = 500;
// Nhom hien thi co dinh; ten thu muc tren dia khop khong dau/khong phan
// biet hoa thuong ("Tran", "Trần", "TRAN" deu vao nhom Tran).
const GROUPS = [
  { key: "nano", label: "Nano", dirNames: ["nano"] },
  { key: "lam", label: "Lam", dirNames: ["lam"] },
  { key: "tran", label: "Trần", dirNames: ["tran"] },
];

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function resolveInside(root, candidate) {
  const rootAbs = path.resolve(root);
  const target = path.resolve(rootAbs, candidate || ".");
  if (target !== rootAbs && !target.startsWith(rootAbs + path.sep)) {
    const err = new Error("Đường dẫn nằm ngoài thư mục kho");
    err.code = "PATH_OUTSIDE_LIBRARY";
    throw err;
  }
  return target;
}

function checkedRoot(rootInput) {
  const input = typeof rootInput === "string" && rootInput.trim() ? rootInput.trim() : DEFAULT_ROOT;
  if (!path.isAbsolute(input)) {
    const err = new Error("Đường dẫn kho phải là đường dẫn tuyệt đối");
    err.code = "ROOT_NOT_ABSOLUTE";
    throw err;
  }
  const root = path.resolve(input);
  let stat;
  try {
    stat = fs.statSync(root);
  } catch {
    const err = new Error(
      `Không thấy thư mục kho: ${root}. Hãy tạo thư mục này và đặt ảnh vào các thư mục con Nano, Lam, Trần.`,
    );
    err.code = "ROOT_NOT_FOUND";
    throw err;
  }
  if (!stat.isDirectory()) {
    const err = new Error(`Đường dẫn kho không phải thư mục: ${root}`);
    err.code = "ROOT_NOT_DIRECTORY";
    throw err;
  }
  return root;
}

/** Find the on-disk directory for each known group (by normalized name). */
function groupDirs(root) {
  let entries = [];
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    entries = [];
  }
  const byNormalized = new Map();
  for (const entry of entries) {
    if (entry.isDirectory() && !entry.isSymbolicLink()) {
      byNormalized.set(normalizeText(entry.name), entry.name);
    }
  }
  return GROUPS.map((group) => ({
    ...group,
    dirName: group.dirNames.map((n) => byNormalized.get(n)).find(Boolean) || null,
  }));
}

function listLibrary(options = {}) {
  const root = checkedRoot(options.root);
  const groups = groupDirs(root).map((group) => {
    const items = [];
    if (group.dirName) {
      const dir = resolveInside(root, group.dirName);
      let names = [];
      try {
        names = fs.readdirSync(dir);
      } catch {
        names = [];
      }
      names
        .filter((name) => IMAGE_EXT.test(name))
        .sort((a, b) => a.localeCompare(b, "vi", { numeric: true }))
        .slice(0, MAX_ITEMS_PER_GROUP)
        .forEach((fileName) => {
          let size = 0;
          try {
            size = fs.statSync(path.join(dir, fileName)).size;
          } catch {
            size = 0;
          }
          items.push({ name: fileName.replace(IMAGE_EXT, ""), fileName, size });
        });
    }
    return { key: group.key, label: group.label, dirName: group.dirName, count: items.length, items };
  });
  return { root, groups, total: groups.reduce((sum, g) => sum + g.count, 0) };
}

/**
 * Locate the sample panel inside a catalog photo, as fractions of the
 * image size. Nano/Lam photos carry a logo/title on top and a green/red
 * banner at the bottom; the panel is the longest run of rows that are
 * mostly non-white. Returns null when no panel is found (caller falls
 * back to fixed fractions). `bitmap` is BGRA from nativeImage, already
 * resized to `width` x `height` for analysis.
 */
function analyzePanel(bitmap, width, height) {
  const px = (x, y) => {
    const i = (y * width + x) * 4;
    return [bitmap[i + 2], bitmap[i + 1], bitmap[i]]; // BGRA -> RGB
  };
  const isGreen = (r, g, b) => g > 100 && g > r + 35 && g > b + 25;
  const isRed = (r, g, b) => r > 140 && r > g + 60 && r > b + 60;
  const nonWhite = (r, g, b) =>
    Math.min(r, g, b) < 232 || Math.max(r, g, b) - Math.min(r, g, b) > 28;

  let bannerTop = height;
  for (let y = Math.floor(height * 0.78); y < height; y++) {
    let green = 0;
    let red = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b] = px(x, y);
      if (isGreen(r, g, b)) green++;
      if (isRed(r, g, b)) red++;
    }
    if (green > width * 0.3 || red > width * 0.12) {
      bannerTop = y;
      break;
    }
  }

  const base = Math.floor(height * 0.06);
  let best = { len: 0, start: 0, end: 0 };
  let start = -1;
  let last = -1;
  let gap = 0;
  for (let y = base; y < bannerTop; y++) {
    let nw = 0;
    let green = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b] = px(x, y);
      if (nonWhite(r, g, b)) nw++;
      if (isGreen(r, g, b)) green++;
    }
    if (nw > width * 0.35 && green < width * 0.4) {
      if (start < 0) start = y;
      last = y;
      gap = 0;
    } else if (start >= 0) {
      gap++;
      if (gap > 3) {
        if (last - start > best.len) best = { len: last - start, start, end: last };
        start = -1;
        gap = 0;
      }
    }
  }
  if (start >= 0 && last - start > best.len) best = { len: last - start, start, end: last };
  if (best.len < height * 0.15) return null;

  let x0 = -1;
  let x1 = -1;
  for (let x = 0; x < width; x++) {
    let nw = 0;
    for (let y = best.start; y <= best.end; y++) {
      const [r, g, b] = px(x, y);
      if (nonWhite(r, g, b)) nw++;
    }
    if (nw > (best.end - best.start + 1) * 0.5) {
      if (x0 < 0) x0 = x;
      x1 = x;
    }
  }
  if (x0 < 0) return null;
  return { x0: x0 / width, y0: best.start / height, x1: x1 / width, y1: best.end / height };
}

/** Crop fractions for the texture of one group, from the panel box. */
function textureCrop(groupKey, box) {
  if (groupKey === "tran") return { x0: 0.02, y0: 0.02, x1: 0.98, y1: 0.98 };
  if (!box || box.x1 - box.x0 < 0.3) {
    return groupKey === "nano"
      ? { x0: 0.15, y0: 0.22, x1: 0.85, y1: 0.75 }
      : { x0: 0.25, y0: 0.3, x1: 0.75, y1: 0.62 };
  }
  const bw = box.x1 - box.x0;
  const bh = box.y1 - box.y0;
  if (groupKey === "nano") {
    // Flat panel photo: keep most of it, inset past edge/shadow.
    return { x0: box.x0 + bw * 0.05, y0: box.y0 + bh * 0.05, x1: box.x1 - bw * 0.05, y1: box.y1 - bh * 0.05 };
  }
  // Lam is shot diagonally on white: cut the middle so only slats remain.
  return { x0: box.x0 + bw * 0.24, y0: box.y0 + bh * 0.26, x1: box.x1 - bw * 0.24, y1: box.y1 - bh * 0.26 };
}

function loadImage(nativeImage, filePath) {
  const image = nativeImage.createFromPath(filePath);
  if (image.isEmpty()) {
    const err = new Error(`Không đọc được ảnh: ${path.basename(filePath)}`);
    err.code = "IMAGE_UNREADABLE";
    throw err;
  }
  return image;
}

/**
 * Return a data URL for one library image.
 * kind "thumb": original photo shrunk for the panel grid.
 * kind "texture": cropped pattern, also cached to
 * <root>\_textures\<Nhóm>\<mã>.jpg (rebuilt when the source is newer).
 */
function libraryImage(nativeImage, options = {}) {
  const root = checkedRoot(options.root);
  const group = groupDirs(root).find((g) => g.key === options.group);
  if (!group || !group.dirName) {
    const err = new Error(`Không thấy thư mục nhóm "${options.group}" trong ${root}`);
    err.code = "GROUP_NOT_FOUND";
    throw err;
  }
  const fileName = path.basename(String(options.fileName || ""));
  if (!IMAGE_EXT.test(fileName)) {
    const err = new Error(`File không phải ảnh hỗ trợ: ${fileName}`);
    err.code = "BAD_FILE";
    throw err;
  }
  const sourcePath = resolveInside(root, path.join(group.dirName, fileName));
  if (!fs.existsSync(sourcePath)) {
    const err = new Error(`Không thấy ảnh: ${fileName}`);
    err.code = "FILE_NOT_FOUND";
    throw err;
  }
  const code = fileName.replace(IMAGE_EXT, "");

  if (options.kind === "thumb") {
    const image = loadImage(nativeImage, sourcePath);
    const thumb = image.resize({ width: 320 });
    return { dataUrl: `data:image/jpeg;base64,${thumb.toJPEG(80).toString("base64")}` };
  }

  const textureDir = resolveInside(root, path.join(TEXTURE_DIR, group.label));
  const texturePath = path.join(textureDir, `${code}.jpg`);
  const sourceMtime = fs.statSync(sourcePath).mtimeMs;
  let cached = false;
  try {
    cached = fs.statSync(texturePath).mtimeMs >= sourceMtime;
  } catch {
    cached = false;
  }
  if (!cached) {
    const image = loadImage(nativeImage, sourcePath);
    const { width, height } = image.getSize();
    const analysis = image.resize({ width: 256, height: Math.max(1, Math.round((256 * height) / width)) });
    const aSize = analysis.getSize();
    const box = analyzePanel(analysis.toBitmap(), aSize.width, aSize.height);
    const crop = textureCrop(group.key, box);
    const rect = {
      x: Math.round(crop.x0 * width),
      y: Math.round(crop.y0 * height),
      width: Math.max(8, Math.round((crop.x1 - crop.x0) * width)),
      height: Math.max(8, Math.round((crop.y1 - crop.y0) * height)),
    };
    let texture = image.crop(rect);
    const tSize = texture.getSize();
    if (Math.max(tSize.width, tSize.height) > 1024) {
      texture = texture.resize(
        tSize.width >= tSize.height ? { width: 1024 } : { height: 1024 },
      );
    }
    fs.mkdirSync(textureDir, { recursive: true });
    fs.writeFileSync(texturePath, texture.toJPEG(88));
  }
  const data = fs.readFileSync(texturePath);
  return {
    dataUrl: `data:image/jpeg;base64,${data.toString("base64")}`,
    texturePath,
  };
}

function registerMaterialLibraryApi(ipcMain, nativeImage) {
  const wrap = (fn) => (_event, options) => {
    try {
      return { ok: true, data: fn(options || {}) };
    } catch (e) {
      return { ok: false, error: e.message, code: e.code || "ERROR" };
    }
  };
  ipcMain.handle("material-library:list", wrap((options) => listLibrary(options)));
  ipcMain.handle(
    "material-library:image",
    wrap((options) => libraryImage(nativeImage, options)),
  );
}

module.exports = {
  DEFAULT_ROOT,
  GROUPS,
  analyzePanel,
  libraryImage,
  listLibrary,
  normalizeText,
  registerMaterialLibraryApi,
  resolveInside,
  textureCrop,
};
