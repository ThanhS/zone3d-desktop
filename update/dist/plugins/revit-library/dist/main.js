
var __webpack_modules__ = {};
// The module cache
var __webpack_module_cache__ = {};
// The require function
function __webpack_require__(moduleId) {
// Check if module is in cache
var cachedModule = __webpack_module_cache__[moduleId];
if (cachedModule !== undefined) {
return cachedModule.exports;
}
// Create a new module (and put it into the cache)
var module = (__webpack_module_cache__[moduleId] = {
exports: {}
});
// Execute the module function
__webpack_modules__[moduleId](module, module.exports, __webpack_require__);

// Return the exports of the module
return module.exports;
}
// expose the modules object (__webpack_modules__)
__webpack_require__.m = __webpack_modules__;

// webpack/runtime/esm_register_module
(() => {
__webpack_require__.add = function registerModules(modules) { Object.assign(__webpack_require__.m, modules) }

})();

__webpack_require__.add({
625(module) {
var exports = {
  "kL": "_6ffffe54fe207c14",
  "N4": "_0ad4a7408805a3f7",
  "ZZ": "_3520839ef865ae98",
  "bk": "_756d86485885994b",
  "hF": "_40ddca39dfe474db",
  "EX": "bb9bc109fbd74655",
  "p_": "_6a692bbef2d76639",
  "AS": "_276a87a6bbfcdcf7",
  "z2": "ecc3694fc33f141d",
  "TJ": "_96d6e9ebd32f92a2",
  "Tw": "_8cb036a86fe042fd",
  "Ie": "_296fed92ffece772",
  "wH": "_81652c73930809ed",
  "zO": "_0715956f2267c0d6",
  "x6": "c37a13ef6b158982",
  "FS": "_6467a00a16a5b9fe",
  "h5": "c98074dd7fd65195",
};

module.exports = exports;


},
});
const external_Chili3dCore_namespaceObject = Chili3dCore;
// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.
/**
 * Parametric stand-ins for Revit (.rfa) library items.
 *
 * A .rfa file's geometry cannot be imported into Chili3D (verified with two
 * open converters on the Khorevit window family), so the plugin classifies an
 * item from its file/package name and builds an editable box-based model of
 * that kind instead. Coordinates: x = width, y = depth, z = height, all mm,
 * origin at the item's lower front-left corner.
 */ const KIND_LABELS = {
    window: "Cửa sổ",
    door: "Cửa đi",
    curtain: "Curtain wall / vách kính",
    desk: "Bàn lễ tân / bàn làm việc",
    elevator: "Thang máy",
    stair: "Cầu thang",
    generic: "Khối hộp (mặc định)"
};
const KIND_DEFAULTS = {
    window: {
        width: 1200,
        height: 1600,
        depth: 100
    },
    door: {
        width: 900,
        height: 2100,
        depth: 100
    },
    curtain: {
        width: 3600,
        height: 3600,
        depth: 150
    },
    desk: {
        width: 2400,
        height: 1100,
        depth: 800
    },
    elevator: {
        width: 1600,
        height: 2400,
        depth: 1600
    },
    stair: {
        width: 1200,
        height: 3600,
        depth: 4500
    },
    generic: {
        width: 1000,
        height: 1000,
        depth: 600
    }
};
const KIND_HAS_GLASS = {
    window: true,
    door: true,
    curtain: true,
    desk: false,
    elevator: true,
    stair: false,
    generic: false
};
function normalize(value) {
    return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}
/** Guess the parametric kind from the file name + package (folder) name. */ function classifyRevitItem(name, packageName) {
    const text = normalize(`${packageName} ${name}`);
    const has = (...words)=>words.some((w)=>text.includes(w));
    if (has("curtain", "mat dung", "vach kinh", "facade", "kinh mat tien")) return "curtain";
    if (has("thang may", "elevator", "lift")) return "elevator";
    if (has("cau thang", "stair")) return "stair";
    if (has("cua so", "window", "xingfa")) return "window";
    if (has("le tan", "reception", "ban lam viec", "desk", "ban ")) return "desk";
    if (has("cua di", "cua chinh", "door", "cua")) return "door";
    return "generic";
}
/** Pull a plausible "800x1600" size out of a file name, if present. */ function sizeFromName(name) {
    const match = name.match(/(\d{3,4})\s*[x×*]\s*(\d{3,4})/i);
    if (!match) return undefined;
    const width = Number(match[1]);
    const height = Number(match[2]);
    if (width < 300 || width > 6000 || height < 300 || height > 6000) return undefined;
    return {
        width,
        height
    };
}
function part(name, x, y, z, w, d, h, material = "main") {
    return {
        name,
        x,
        y,
        z,
        w: Math.max(w, 1),
        d: Math.max(d, 1),
        h: Math.max(h, 1),
        material
    };
}
/** Four frame bars around a W×H opening, depth D, bar width t. */ function templates_frame(w, h, d, t, prefix) {
    return [
        part(`${prefix} trái`, 0, 0, 0, t, d, h),
        part(`${prefix} phải`, w - t, 0, 0, t, d, h),
        part(`${prefix} trên`, t, 0, h - t, w - 2 * t, d, t),
        part(`${prefix} dưới`, t, 0, 0, w - 2 * t, d, t)
    ];
}
function windowParts(p) {
    const { width: w, height: h, depth: d } = p;
    const t = Math.min(60, w / 8, h / 8);
    const parts = templates_frame(w, h, d, t, "Khung");
    parts.push(part("Kính", t, d / 2 - 3, t, w - 2 * t, 6, h - 2 * t, "glass"));
    if (w >= 1000) parts.push(part("Đố đứng giữa", w / 2 - t / 2, 0, t, t, d, h - 2 * t));
    if (h >= 1400) parts.push(part("Đố ngang", t, 0, h * 0.62, w - 2 * t, d, t));
    parts.push(part("Bệ cửa sổ", -40, -30, -30, w + 80, d + 60, 30));
    return parts;
}
function doorParts(p) {
    const { width: w, height: h, depth: d } = p;
    const t = Math.min(70, w / 8);
    const leafT = Math.min(45, d);
    const parts = [
        part("Khung trái", 0, 0, 0, t, d, h),
        part("Khung phải", w - t, 0, 0, t, d, h),
        part("Khung trên", t, 0, h - t, w - 2 * t, d, t),
        part("Cánh cửa", t + 5, (d - leafT) / 2, 5, w - 2 * t - 10, leafT, h - t - 10)
    ];
    if (h >= 1800) {
        parts.push(part("Ô kính cánh", t + 90, d / 2 - 3, h * 0.55, w - 2 * t - 180, 6, h * 0.34, "glass"));
    }
    parts.push(part("Tay nắm", w - t - 110, -45, 1000, 25, 45, 160, "dark"));
    return parts;
}
function curtainParts(p) {
    const { width: w, height: h, depth: d } = p;
    const t = 60;
    const parts = [
        part("Kính", 0, d - 8, 0, w, 8, h, "glass")
    ];
    const cols = Math.max(1, Math.round(w / 1200));
    for(let i = 0; i <= cols; i++){
        const x = Math.min(w / cols * i, w - t);
        parts.push(part(`Đố đứng ${i + 1}`, x, 0, 0, t, d, h));
    }
    const rows = Math.max(1, Math.round(h / 1500));
    for(let i = 0; i <= rows; i++){
        const z = Math.min(h / rows * i, h - t);
        parts.push(part(`Đố ngang ${i + 1}`, 0, 0, z, w, d, t));
    }
    return parts;
}
function deskParts(p) {
    const { width: w, height: h, depth: d } = p;
    const topT = 40;
    const sideT = 36;
    const workH = Math.min(750, h - topT - 50);
    return [
        part("Mặt bàn", 0, 0, workH, w, d, topT),
        part("Hông trái", 0, 30, 0, sideT, d - 60, workH),
        part("Hông phải", w - sideT, 30, 0, sideT, d - 60, workH),
        // Reception front rises above the work top; for a plain desk it is the modesty panel.
        part("Mặt tiền quầy", 0, 0, 0, w, 30, h),
        part("Mặt trên quầy", 0, -20, h - topT, w, 320, topT),
        part("Đáy chân", 60, 60, 0, w - 120, d - 120, 60, "dark")
    ];
}
function elevatorParts(p) {
    const { width: w, height: h, depth: d } = p;
    const col = 120;
    const parts = [];
    for (const [label, x, y] of [
        [
            "trước trái",
            0,
            0
        ],
        [
            "trước phải",
            w - col,
            0
        ],
        [
            "sau trái",
            0,
            d - col
        ],
        [
            "sau phải",
            w - col,
            d - col
        ]
    ]){
        parts.push(part(`Cột giếng ${label}`, x, y, 0, col, col, h));
    }
    parts.push(part("Dầm trên", 0, 0, h - col, w, d, col));
    parts.push(part("Sàn cabin", col, col, 80, w - 2 * col, d - 2 * col, 60, "dark"));
    parts.push(part("Vách sau cabin", col, d - col - 30, 140, w - 2 * col, 30, h - col - 140));
    parts.push(part("Vách kính trái", col, col, 140, 8, d - 2 * col, h - col - 140, "glass"));
    parts.push(part("Vách kính phải", w - col - 8, col, 140, 8, d - 2 * col, h - col - 140, "glass"));
    const doorW = (w - 2 * col) / 2;
    parts.push(part("Cửa thang trái", col, 20, 140, doorW - 4, 40, h - col - 240));
    parts.push(part("Cửa thang phải", col + doorW + 4, 20, 140, doorW - 4, 40, h - col - 240));
    return parts;
}
function stairParts(p) {
    const { width: w, height: h, depth: d } = p;
    const steps = Math.max(3, Math.round(h / 175));
    const rise = h / steps;
    const tread = d / steps;
    const parts = [];
    for(let i = 0; i < steps; i++){
        parts.push(part(`Bậc ${i + 1}`, 0, i * tread, 0, w, tread, (i + 1) * rise));
    }
    for(let i = 0; i < steps; i += 3){
        parts.push(part(`Trụ lan can ${i + 1}`, w - 50, i * tread, (i + 1) * rise, 40, 40, 900, "dark"));
    }
    return parts;
}
function genericParts(p) {
    const { width: w, height: h, depth: d } = p;
    return [
        part("Thân khối", 0, 0, 0, w, d, h),
        part("Nắp trên", 30, 30, h, Math.max(w - 60, 1), Math.max(d - 60, 1), 40, "dark")
    ];
}
/** Build the box parts for one library item from its parameters. */ function buildParts(kind, params) {
    switch(kind){
        case "window":
            return windowParts(params);
        case "door":
            return doorParts(params);
        case "curtain":
            return curtainParts(params);
        case "desk":
            return deskParts(params);
        case "elevator":
            return elevatorParts(params);
        case "stair":
            return stairParts(params);
        default:
            return genericParts(params);
    }
}

const revit_library_module = __webpack_require__("625");
// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.



const ROOT_STORAGE_KEY = "revit-library.root";
const DEFAULT_ROOT = "D:\\Khorevit-KienTruc";
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}
function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
class RevitLibraryPanel {
    app;
    rootInput;
    searchInput;
    packageSelect;
    listEl;
    statusEl;
    selectedEl;
    widthInput;
    heightInput;
    depthInput;
    colorInput;
    opacityInput;
    opacityRow;
    insertButton;
    updateButton;
    items = [];
    searchTimer;
    selected;
    lastInsert;
    constructor(app){
        this.app = app;
        this.rootInput = el("input", revit_library_module.hF);
        this.rootInput.value = localStorage.getItem(ROOT_STORAGE_KEY) || DEFAULT_ROOT;
        this.searchInput = el("input", revit_library_module.hF);
        this.searchInput.placeholder = "Tìm theo tên file / gói…";
        this.packageSelect = el("select", revit_library_module.hF);
        this.listEl = el("ul", revit_library_module.p_);
        this.statusEl = el("div", revit_library_module.h5);
        this.selectedEl = el("div", revit_library_module.wH, "Chưa chọn vật dụng nào.");
        this.widthInput = this.numberInput(1200);
        this.heightInput = this.numberInput(1600);
        this.depthInput = this.numberInput(100);
        this.colorInput = el("input", revit_library_module.EX);
        this.colorInput.type = "color";
        this.colorInput.value = "#8a8f98";
        this.opacityInput = el("input", revit_library_module.hF);
        this.opacityInput.type = "range";
        this.opacityInput.min = "0.05";
        this.opacityInput.max = "1";
        this.opacityInput.step = "0.05";
        this.opacityInput.value = "0.35";
        this.opacityRow = this.field("Độ trong suốt kính (opacity)", this.opacityInput);
        this.insertButton = el("button", revit_library_module.FS, "Chèn vào bản vẽ");
        this.updateButton = el("button", revit_library_module.x6, "Cập nhật vật vừa chèn");
        this.updateButton.disabled = true;
    }
    show() {
        const loadButton = el("button", revit_library_module.x6, "Nạp kho");
        loadButton.onclick = ()=>void this.load();
        // Tim kiem goi API phia main (kho co the >5000 file, nap 500 roi loc
        // client se khong toi duoc phan lon kho); loc goi van o client.
        this.searchInput.oninput = ()=>{
            clearTimeout(this.searchTimer);
            this.searchTimer = setTimeout(()=>void this.load(), 400);
        };
        this.packageSelect.onchange = ()=>this.renderList();
        this.insertButton.onclick = ()=>this.insert(false);
        this.updateButton.onclick = ()=>this.insert(true);
        const content = el("div", revit_library_module.kL);
        content.append(el("p", revit_library_module.N4, "Lưu ý: file .RFA không nhập hình học trực tiếp vào Zone3D được. " + "Plugin đọc tên file trong kho và dựng mẫu parametric theo loại vật dụng, sửa kích thước/màu được."), this.field("Thư mục kho (trên máy này)", this.rootInput), loadButton, this.field("Tìm kiếm", this.searchInput), this.field("Gói", this.packageSelect), this.listEl, this.selectedEl, el("div", revit_library_module.zO, "Thông số mẫu parametric (mm)"), this.field("Rộng", this.widthInput), this.field("Cao", this.heightInput), this.field("Sâu", this.depthInput), this.field("Màu vật liệu chính", this.colorInput), this.opacityRow, this.insertButton, this.updateButton, this.statusEl);
        external_Chili3dCore_namespaceObject.PubSub["default"].pub("showFloatPanel", {
            title: "revitLibrary.title",
            content,
            width: 460,
            height: 720
        });
        if (!this.bridge()) {
            this.setStatus("Cần mở bằng app desktop Zone3D để đọc kho trên máy (bản web/dev không truy cập được thư mục kho).");
        } else {
            void this.load();
        }
    }
    numberInput(value) {
        const input = el("input", revit_library_module.hF);
        input.type = "number";
        input.min = "10";
        input.step = "10";
        input.value = String(value);
        return input;
    }
    field(label, control) {
        const wrap = el("label", revit_library_module.ZZ);
        wrap.append(el("span", revit_library_module.bk, label), control);
        return wrap;
    }
    bridge() {
        return window.chili3dDesktop?.revitLibrary;
    }
    setStatus(text) {
        this.statusEl.textContent = text;
    }
    async load() {
        const bridge = this.bridge();
        if (!bridge) {
            this.setStatus("Cần mở bằng app desktop Zone3D để đọc kho trên máy (bản web/dev không truy cập được thư mục kho).");
            return;
        }
        const root = this.rootInput.value.trim() || DEFAULT_ROOT;
        localStorage.setItem(ROOT_STORAGE_KEY, root);
        this.setStatus("Đang nạp kho…");
        try {
            const result = await bridge.list({
                root,
                query: this.searchInput.value.trim(),
                limit: 500
            });
            if (!result.ok || !result.data) {
                this.items = [];
                this.renderList();
                this.setStatus(`Không nạp được kho: ${result.error ?? "lỗi không rõ"}`);
                return;
            }
            this.items = result.data.items;
            this.packageSelect.replaceChildren(el("option", undefined, "Tất cả các gói"));
            this.packageSelect.options[0].value = "";
            for (const pkg of result.data.packages){
                const option = el("option", undefined, `${pkg.name} (${pkg.count})`);
                option.value = pkg.name;
                this.packageSelect.append(option);
            }
            this.renderList();
            this.setStatus(`Đã nạp ${result.data.items.length}/${result.data.total} file .rfa từ ${result.data.root}` + (result.data.truncated ? " (danh sách bị giới hạn, hãy tìm kiếm để lọc)" : ""));
        } catch (e) {
            this.setStatus(`Không nạp được kho: ${e.message}`);
        }
    }
    renderList() {
        const query = this.searchInput.value.trim().toLowerCase();
        const pkg = this.packageSelect.value;
        const visible = this.items.filter((item)=>(!pkg || item.package === pkg) && (!query || item.relativePath.toLowerCase().includes(query)));
        this.listEl.replaceChildren();
        if (visible.length === 0) {
            this.listEl.append(el("li", revit_library_module.Ie, "Không có file nào khớp."));
            return;
        }
        for (const item of visible.slice(0, 300)){
            const row = el("li", revit_library_module.AS);
            if (this.selected?.relativePath === item.relativePath) row.classList.add(revit_library_module.z2);
            row.append(el("span", revit_library_module.TJ, item.name), el("span", revit_library_module.Tw, `${item.package} · ${formatSize(item.size)}`));
            row.onclick = ()=>this.select(item);
            this.listEl.append(row);
        }
    }
    select(item) {
        this.selected = item;
        const kind = classifyRevitItem(item.name, item.package);
        const defaults = KIND_DEFAULTS[kind];
        const fromName = sizeFromName(item.name);
        this.widthInput.value = String(fromName?.width ?? defaults.width);
        this.heightInput.value = String(fromName?.height ?? defaults.height);
        this.depthInput.value = String(defaults.depth);
        this.opacityRow.style.display = KIND_HAS_GLASS[kind] ? "" : "none";
        this.selectedEl.textContent = `Đã chọn: ${item.name} — loại mẫu: ${KIND_LABELS[kind]} (gói ${item.package})`;
        this.renderList();
    }
    readParams() {
        const width = Number(this.widthInput.value);
        const height = Number(this.heightInput.value);
        const depth = Number(this.depthInput.value);
        if (![
            width,
            height,
            depth
        ].every((n)=>Number.isFinite(n) && n >= 10 && n <= 30000)) {
            this.setStatus("Kích thước phải từ 10 đến 30000 mm.");
            return undefined;
        }
        return {
            width,
            height,
            depth,
            color: this.colorInput.value,
            glassOpacity: Math.min(1, Math.max(0.05, Number(this.opacityInput.value) || 0.35))
        };
    }
    /**
     * Insert (or rebuild, when `update` is true) the selected item as a folder
     * of EditableShapeNode boxes in one undoable Transaction. The plugin API
     * exposes the core modeling types directly (@chili3d/core is an external),
     * so no command/macro round-trip is needed.
     */ insert(update) {
        const document1 = this.app.activeView?.document;
        if (!document1) {
            this.setStatus("Chưa có tài liệu nào đang mở. Hãy tạo/mở một bản vẽ trước.");
            return;
        }
        const item = update ? this.lastInsert?.item : this.selected;
        if (!item) {
            this.setStatus(update ? "Chưa chèn vật nào để cập nhật." : "Hãy chọn một vật dụng trong danh sách trước.");
            return;
        }
        const params = this.readParams();
        if (!params) return;
        const kind = classifyRevitItem(item.name, item.package);
        const factory = this.app.shapeProvider.factory;
        try {
            let folder;
            let materialIds = this.lastInsert?.materialIds;
            external_Chili3dCore_namespaceObject.Transaction.execute(document1, update ? "Cập nhật vật thư viện Revit" : "Chèn vật thư viện Revit", ()=>{
                if (update && this.lastInsert) {
                    const oldId = this.lastInsert.folderId;
                    const old = document1.modelManager.findNode((n)=>n.id === oldId);
                    old?.parent?.remove(old);
                }
                materialIds = this.ensureMaterials(document1, params, update ? materialIds : undefined);
                folder = new external_Chili3dCore_namespaceObject.FolderNode({
                    document: document1,
                    name: `${KIND_LABELS[kind]} — ${item.name.replace(/\.rfa$/i, "")}`
                });
                for (const p of buildParts(kind, params)){
                    const plane = new external_Chili3dCore_namespaceObject.Plane({
                        origin: new external_Chili3dCore_namespaceObject.XYZ({
                            x: p.x,
                            y: p.y,
                            z: p.z
                        }),
                        normal: external_Chili3dCore_namespaceObject.XYZ.unitZ,
                        xvec: external_Chili3dCore_namespaceObject.XYZ.unitX
                    });
                    const shape = factory.box(plane, p.w, p.d, p.h);
                    if (!shape.isOk) throw new Error(shape.error);
                    folder.add(new external_Chili3dCore_namespaceObject.EditableShapeNode({
                        document: document1,
                        name: p.name,
                        shape: shape.value,
                        materialId: materialIds[p.material]
                    }));
                }
                document1.modelManager.addNode(folder);
            });
            if (!folder || !materialIds) throw new Error("Không tạo được vật");
            this.lastInsert = {
                item,
                kind,
                folderId: folder.id,
                materialIds,
                params
            };
            this.updateButton.disabled = false;
            document1.selection.setSelectedNodes([
                folder
            ], false);
            this.setStatus(`${update ? "Đã cập nhật" : "Đã chèn"} ${KIND_LABELS[kind]} "${item.name}" ` + `(${params.width}×${params.height}×${params.depth} mm). Sửa thông số rồi bấm "Cập nhật" để dựng lại.`);
        } catch (e) {
            this.setStatus(`Không chèn được: ${e.message}`);
        }
    }
    ensureMaterials(document1, params, existing) {
        const find = (id)=>id ? document1.modelManager.materials.find((m)=>m.id === id) : undefined;
        const main = find(existing?.main);
        const glass = find(existing?.glass);
        const dark = find(existing?.dark);
        if (existing && main && glass && dark) {
            main.color = params.color;
            glass.opacity = params.glassOpacity;
            return existing;
        }
        const created = {
            main: new external_Chili3dCore_namespaceObject.Material({
                document: document1,
                name: "Thư viện Revit — chính",
                color: params.color
            }),
            glass: new external_Chili3dCore_namespaceObject.Material({
                document: document1,
                name: "Thư viện Revit — kính",
                color: 0xbfe3ee
            }),
            dark: new external_Chili3dCore_namespaceObject.Material({
                document: document1,
                name: "Thư viện Revit — đậm",
                color: 0x3a3f46
            })
        };
        created.glass.opacity = params.glassOpacity;
        created.glass.roughness = 0.08;
        created.glass.metalness = 0.1;
        document1.modelManager.materials.push(created.main, created.glass, created.dark);
        return {
            main: created.main.id,
            glass: created.glass.id,
            dark: created.dark.id
        };
    }
}

function _ts_decorate(decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for(var i = decorators.length - 1; i >= 0; i--)if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
}
// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.


class RevitLibraryCommand {
    async execute(application) {
        new RevitLibraryPanel(application).show();
    }
}
RevitLibraryCommand = _ts_decorate([
    (0,external_Chili3dCore_namespaceObject.command)({
        key: "revitLibrary.open",
        icon: {
            type: "path",
            value: "icons/revit-library.svg"
        },
        helpText: "revitLibrary.description"
    })
], RevitLibraryCommand);
const RevitLibraryPlugin = {
    commands: [
        RevitLibraryCommand
    ],
    ribbons: [
        {
            tabName: "ribbon.tab.plugin",
            groups: [
                {
                    groupName: "ribbon.group.plugin",
                    items: [
                        "revitLibrary.open"
                    ]
                }
            ]
        }
    ],
    i18nResources: [
        {
            language: "vi",
            display: "Tiếng Việt",
            translation: {
                "command.revitLibrary.open": "Thư viện Revit",
                "revitLibrary.description": "Mở thư viện Revit (kho .RFA trên máy) và chèn mẫu parametric",
                "revitLibrary.title": "Thư viện Revit"
            }
        },
        {
            language: "en",
            display: "English",
            translation: {
                "command.revitLibrary.open": "Revit Library",
                "revitLibrary.description": "Open the local Revit (.RFA) library and insert parametric models",
                "revitLibrary.title": "Revit Library"
            }
        }
    ]
};
/* export default */ const src = (RevitLibraryPlugin);

export default src;
