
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
940(module) {
var exports = {
  "kL": "_82e67d99b55971f7",
  "N4": "_04a1a46d5849ff7e",
  "ZZ": "_56723c45f51280df",
  "bk": "beb95738898ef90c",
  "hF": "_6638f68f950b59fb",
  "x6": "_81c4ddf6ded838b2",
  "vR": "_5c3f726438fde75f",
  "Mf": "_0b161bebf7490aa3",
  "yR": "_70e5de7e1805738e",
  "Vg": "f4c480ccd0964c41",
  "Nr": "_1769f770f6adc7f3",
  "FF": "_0448eb980f56216e",
  "PY": "bb21575cbbed7445",
  "kK": "_91d2801fa5b03b16",
  "Ie": "f7a01ee3a7ce68dc",
  "sW": "f006962f869ade3c",
  "o6": "c9dd459f17d2404d",
  "h5": "cb51f1ce6ee37666",
};

module.exports = exports;


},
});
const external_Chili3dCore_namespaceObject = Chili3dCore;
const material_library_module = __webpack_require__("940");
// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.


const ROOT_STORAGE_KEY = "material-library.root";
const DEFAULT_ROOT = "D:\\Kho Zone 3D";
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}
function normalizeText(value) {
    return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}
/** Nodes that can take a material: the selection plus folder descendants. */ function materialTargets(nodes) {
    const targets = [];
    const visit = (node)=>{
        if ("materialId" in node) {
            targets.push(node);
        }
        let child = node.firstChild;
        while(child){
            visit(child);
            child = child.nextSibling;
        }
    };
    nodes.forEach(visit);
    return targets;
}
class MaterialLibraryPanel {
    app;
    rootInput;
    searchInput;
    tabsEl;
    gridEl;
    statusEl;
    repeatXInput;
    repeatYInput;
    groups = [];
    activeGroup = "";
    thumbCache = new Map();
    applying = false;
    constructor(app){
        this.app = app;
        this.rootInput = el("input", material_library_module.hF);
        this.rootInput.value = localStorage.getItem(ROOT_STORAGE_KEY) || DEFAULT_ROOT;
        this.searchInput = el("input", material_library_module.hF);
        this.searchInput.placeholder = "Tìm theo mã / tên mẫu… (vd P37, LST529, Hoàng Gia)";
        this.tabsEl = el("div", material_library_module.vR);
        this.gridEl = el("div", material_library_module.Vg);
        this.statusEl = el("div", material_library_module.h5);
        this.repeatXInput = this.repeatInput();
        this.repeatYInput = this.repeatInput();
    }
    show() {
        const loadButton = el("button", material_library_module.x6, "Nạp kho");
        loadButton.onclick = ()=>void this.load();
        this.searchInput.oninput = ()=>this.renderGrid();
        const repeatRow = el("div", material_library_module.sW);
        repeatRow.append(el("span", material_library_module.bk, "Lặp vân (repeat) X"), this.repeatXInput, el("span", material_library_module.bk, "Y"), this.repeatYInput);
        const content = el("div", material_library_module.kL);
        content.append(el("p", material_library_module.N4, "Chọn vật trong bản vẽ trước, rồi bấm một mẫu để áp vân. " + "Ảnh gốc giữ nguyên; bản vân đã cắt lưu ở thư mục _textures trong kho."), this.field("Thư mục kho (trên máy này)", this.rootInput), loadButton, this.field("Tìm kiếm", this.searchInput), this.tabsEl, this.gridEl, repeatRow, this.statusEl);
        external_Chili3dCore_namespaceObject.PubSub["default"].pub("showFloatPanel", {
            title: "materialLibrary.title",
            content,
            width: 520,
            height: 760
        });
        if (!this.bridge()) {
            this.setStatus("Cần mở bằng app desktop Zone3D để đọc kho trên máy (bản web/dev không truy cập được thư mục kho).");
        } else {
            void this.load();
        }
    }
    repeatInput() {
        const input = el("input", material_library_module.o6);
        input.type = "number";
        input.min = "0.1";
        input.max = "100";
        input.step = "0.5";
        input.value = "1";
        return input;
    }
    field(label, control) {
        const wrap = el("label", material_library_module.ZZ);
        wrap.append(el("span", material_library_module.bk, label), control);
        return wrap;
    }
    bridge() {
        return window.chili3dDesktop?.materialLibrary;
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
                root
            });
            if (!result.ok || !result.data) {
                this.groups = [];
                this.renderTabs();
                this.renderGrid();
                this.setStatus(`Không nạp được kho: ${result.error ?? "lỗi không rõ"}`);
                return;
            }
            this.groups = result.data.groups;
            this.renderTabs();
            this.renderGrid();
            const summary = this.groups.map((g)=>`${g.label} ${g.count}`).join(" · ");
            this.setStatus(`Đã nạp ${result.data.total} mẫu (${summary}) từ ${result.data.root}`);
        } catch (e) {
            this.setStatus(`Không nạp được kho: ${e.message}`);
        }
    }
    renderTabs() {
        this.tabsEl.replaceChildren();
        const tabs = [
            {
                key: "",
                label: `Tất cả (${this.groups.reduce((s, g)=>s + g.count, 0)})`
            },
            ...this.groups.map((g)=>({
                    key: g.key,
                    label: `${g.label} (${g.count})`
                }))
        ];
        for (const tab of tabs){
            const button = el("button", material_library_module.Mf, tab.label);
            if (tab.key === this.activeGroup) button.classList.add(material_library_module.yR);
            button.onclick = ()=>{
                this.activeGroup = tab.key;
                this.renderTabs();
                this.renderGrid();
            };
            this.tabsEl.append(button);
        }
    }
    visibleItems() {
        const query = normalizeText(this.searchInput.value.trim());
        const visible = [];
        for (const group of this.groups){
            if (this.activeGroup && group.key !== this.activeGroup) continue;
            for (const item of group.items){
                if (query && !normalizeText(`${group.label} ${item.name}`).includes(query)) continue;
                visible.push({
                    group,
                    item
                });
            }
        }
        return visible;
    }
    renderGrid() {
        this.gridEl.replaceChildren();
        const visible = this.visibleItems();
        if (visible.length === 0) {
            this.gridEl.append(el("div", material_library_module.Ie, "Không có mẫu nào khớp."));
            return;
        }
        for (const { group, item } of visible){
            const card = el("button", material_library_module.Nr);
            card.title = `${group.label} ${item.name} — bấm để áp lên vật đang chọn`;
            const img = el("img", material_library_module.FF);
            img.alt = item.name;
            const cacheKey = `${group.key}/${item.fileName}`;
            const cached = this.thumbCache.get(cacheKey);
            if (cached) {
                img.src = cached;
            } else {
                void this.loadThumb(group, item, img);
            }
            card.append(img, el("span", material_library_module.PY, item.name), el("span", material_library_module.kK, group.label));
            card.onclick = ()=>void this.apply(group, item);
            this.gridEl.append(card);
        }
    }
    async loadThumb(group, item, img) {
        const bridge = this.bridge();
        if (!bridge) return;
        try {
            const result = await bridge.image({
                root: this.rootInput.value.trim() || DEFAULT_ROOT,
                group: group.key,
                fileName: item.fileName,
                kind: "thumb"
            });
            if (result.ok && result.data) {
                this.thumbCache.set(`${group.key}/${item.fileName}`, result.data.dataUrl);
                img.src = result.data.dataUrl;
            }
        } catch  {
        // Thumbnail lỗi thì để trống, bấm mẫu vẫn báo lỗi rõ ở status.
        }
    }
    readRepeat() {
        const x = Number(this.repeatXInput.value);
        const y = Number(this.repeatYInput.value);
        if (![
            x,
            y
        ].every((n)=>Number.isFinite(n) && n >= 0.1 && n <= 100)) {
            this.setStatus("Repeat X/Y phải từ 0.1 đến 100.");
            return undefined;
        }
        return {
            x,
            y
        };
    }
    /**
     * Apply one pattern to the selected nodes: fetch the cropped texture
     * from the desktop shell, reuse-or-create the named material, and set
     * it on every selected node (folder descendants included) in one
     * undoable Transaction.
     */ async apply(group, item) {
        if (this.applying) return;
        const document1 = this.app.activeView?.document;
        if (!document1) {
            this.setStatus("Chưa có tài liệu nào đang mở. Hãy tạo/mở một bản vẽ trước.");
            return;
        }
        const targets = materialTargets(document1.selection.getSelectedNodes());
        if (targets.length === 0) {
            this.setStatus(`Chưa chọn vật nào để áp mẫu ${group.label} ${item.name}. ` + "Hãy bấm chọn một vật (tường, tấm, khối…) trong bản vẽ rồi bấm lại mẫu.");
            return;
        }
        const repeat = this.readRepeat();
        if (!repeat) return;
        const bridge = this.bridge();
        if (!bridge) {
            this.setStatus("Cần mở bằng app desktop Zone3D để đọc kho trên máy.");
            return;
        }
        this.applying = true;
        this.setStatus(`Đang lấy vân ${group.label} ${item.name}…`);
        try {
            const result = await bridge.image({
                root: this.rootInput.value.trim() || DEFAULT_ROOT,
                group: group.key,
                fileName: item.fileName,
                kind: "texture"
            });
            if (!result.ok || !result.data) {
                this.setStatus(`Không lấy được vân: ${result.error ?? "lỗi không rõ"}`);
                return;
            }
            const materialName = `${group.label} ${item.name}`;
            const dataUrl = result.data.dataUrl;
            external_Chili3dCore_namespaceObject.Transaction.execute(document1, `Áp vật liệu ${materialName}`, ()=>{
                let material = document1.modelManager.materials.find((m)=>m.name === materialName);
                if (!material) {
                    material = new external_Chili3dCore_namespaceObject.Material({
                        document: document1,
                        name: materialName,
                        color: 0xffffff
                    });
                    material.roughness = 0.6;
                    material.metalness = 0;
                    document1.modelManager.materials.push(material);
                }
                material.color = 0xffffff;
                material.map.image = dataUrl;
                material.map.repeat = new external_Chili3dCore_namespaceObject.XY({
                    x: repeat.x,
                    y: repeat.y
                });
                for (const target of targets){
                    target.materialId = material.id;
                }
            });
            // The viewport renders on demand and the texture image loads
            // asynchronously, so ask for a redraw now and again once the
            // image has had time to rasterize; without this, switching
            // patterns on an already-textured node looks like a no-op.
            document1.visual.update();
            setTimeout(()=>document1.visual.update(), 600);
            setTimeout(()=>document1.visual.update(), 1800);
            this.setStatus(`Đã áp "${materialName}" lên ${targets.length} vật (repeat ${repeat.x}×${repeat.y}). ` + "Muốn vân dày/thưa hơn thì sửa repeat rồi bấm lại mẫu.");
        } catch (e) {
            this.setStatus(`Không áp được mẫu: ${e.message}`);
        } finally{
            this.applying = false;
        }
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


class MaterialLibraryCommand {
    async execute(application) {
        new MaterialLibraryPanel(application).show();
    }
}
MaterialLibraryCommand = _ts_decorate([
    (0,external_Chili3dCore_namespaceObject.command)({
        key: "materialLibrary.open",
        icon: {
            type: "path",
            value: "icons/material-library.svg"
        },
        helpText: "materialLibrary.description"
    })
], MaterialLibraryCommand);
const MaterialLibraryPlugin = {
    commands: [
        MaterialLibraryCommand
    ],
    ribbons: [
        {
            tabName: "ribbon.tab.plugin",
            groups: [
                {
                    groupName: "ribbon.group.plugin",
                    items: [
                        "materialLibrary.open"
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
                "command.materialLibrary.open": "Kho vật liệu",
                "materialLibrary.description": "Mở kho vật liệu Nano/Lam/Trần trên máy và áp vân lên vật đang chọn",
                "materialLibrary.title": "Kho vật liệu"
            }
        },
        {
            language: "en",
            display: "English",
            translation: {
                "command.materialLibrary.open": "Material Library",
                "materialLibrary.description": "Open the local Nano/Lam/Ceiling pattern library and apply a texture to the selected node",
                "materialLibrary.title": "Material Library"
            }
        }
    ]
};
/* export default */ const src = (MaterialLibraryPlugin);

export default src;
