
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
506(module) {
var exports = {
  "kL": "_5c3d570c4b362a72",
  "N4": "_1b91a0ebfcfedde1",
  "KE": "b78810cce4bba305",
  "X_": "f5572a99e5946b07",
  "HF": "_24eb7dc2a6195d8c",
  "Ji": "_43b42ac4a008837b",
  "nM": "_5ecc62a6b978d541",
  "ZZ": "_0ce41fcefc6a393d",
  "bk": "_1e58cd8f03c1cee8",
  "hF": "_95feb900a976a037",
  "x6": "b223868aed5ca347",
  "FS": "f46c6494df7c534b",
  "h5": "_60d9f96949a942ee",
  "$C": "_428c43189a8e0927",
  "Gf": "d6fb592104c68f36",
};

module.exports = exports;


},
});
const external_Chili3dCore_namespaceObject = Chili3dCore;
// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.
/** 2D floor-plan model. All plan coordinates and sizes are in metres. */ let counter = 0;
function newId(prefix) {
    counter += 1;
    return `${prefix}-${Date.now().toString(36)}-${counter}`;
}
function wallLength(wall) {
    return Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
}
/** Unit direction of the wall and its left-hand perpendicular. */ function wallFrame(wall) {
    const length = wallLength(wall) || 1;
    const ux = (wall.x2 - wall.x1) / length;
    const uy = (wall.y2 - wall.y1) / length;
    return {
        ux,
        uy,
        px: -uy,
        py: ux,
        length
    };
}
/** Point on the wall centreline at `offset` metres from the start point. */ function pointOnWall(wall, offset) {
    const { ux, uy } = wallFrame(wall);
    return {
        x: wall.x1 + ux * offset,
        y: wall.y1 + uy * offset
    };
}
/** Project a plan point onto a wall: offset along the wall and distance to it. */ function projectOnWall(wall, x, y) {
    const { ux, uy, length } = wallFrame(wall);
    const raw = (x - wall.x1) * ux + (y - wall.y1) * uy;
    const offset = Math.min(Math.max(raw, 0), length);
    const p = pointOnWall(wall, offset);
    return {
        offset,
        distance: Math.hypot(x - p.x, y - p.y)
    };
}
/** Keep an opening fully inside its wall, with a small margin from the ends. */ function clampOpening(wall, opening) {
    const length = wallLength(wall);
    const half = opening.width / 2;
    const margin = Math.min(0.05, Math.max(0, (length - opening.width) / 2));
    const offset = Math.min(Math.max(opening.offset, half + margin), Math.max(half + margin, length - half - margin));
    return {
        ...opening,
        offset
    };
}
function planBounds(plan) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const wall of plan.walls){
        minX = Math.min(minX, wall.x1, wall.x2);
        minY = Math.min(minY, wall.y1, wall.y2);
        maxX = Math.max(maxX, wall.x1, wall.x2);
        maxY = Math.max(maxY, wall.y1, wall.y2);
    }
    if (!Number.isFinite(minX)) return {
        minX: 0,
        minY: 0,
        maxX: 10,
        maxY: 8
    };
    return {
        minX,
        minY,
        maxX,
        maxY
    };
}
function validatePlan(plan) {
    if (plan.walls.length === 0) return "Chưa có đoạn tường nào. Hãy vẽ tường trước rồi bấm Dựng 3D.";
    for (const wall of plan.walls){
        if (wallLength(wall) < 0.2) return "Có đoạn tường ngắn hơn 0,2 m. Hãy xoá hoặc kéo dài đoạn đó.";
        if (wall.thickness <= 0 || wall.thickness > 1) return "Chiều dày tường phải từ 0,05 đến 1 m.";
        if (wall.height <= 0 || wall.height > 12) return "Chiều cao tường phải từ 0,5 đến 12 m.";
    }
    for (const opening of plan.openings){
        const wall = plan.walls.find((w)=>w.id === opening.wallId);
        if (!wall) return "Có cửa không còn thuộc đoạn tường nào. Hãy xoá cửa đó.";
        if (opening.width <= 0 || opening.width > wallLength(wall)) {
            return "Chiều rộng cửa lớn hơn đoạn tường chứa nó.";
        }
        if (opening.sill + opening.height > wall.height) {
            return "Cửa cao hơn tường (cao độ bệ + chiều cao cửa vượt chiều cao tường).";
        }
    }
    return undefined;
}
/** Sample 5 × 12 m house: living room, two bedrooms, WC, doors and windows. */ function samplePlan() {
    const t = 0.11;
    const h = 3.2;
    const wall = (x1, y1, x2, y2, thickness = t)=>({
            id: newId("wall"),
            x1,
            y1,
            x2,
            y2,
            thickness,
            height: h
        });
    const front = wall(0, 0, 5, 0, 0.22);
    const right = wall(5, 0, 5, 12, 0.22);
    const back = wall(5, 12, 0, 12, 0.22);
    const left = wall(0, 12, 0, 0, 0.22);
    const partition1 = wall(0, 5, 5, 5);
    const partition2 = wall(0, 8.5, 3.4, 8.5);
    const wcWall = wall(3.4, 8.5, 3.4, 12);
    const walls = [
        front,
        right,
        back,
        left,
        partition1,
        partition2,
        wcWall
    ];
    const opening = (wallRef, kind, offset, width, height, sill)=>({
            id: newId("opening"),
            wallId: wallRef.id,
            kind,
            offset,
            width,
            height,
            sill
        });
    const openings = [
        opening(front, "door", 1.2, 1.2, 2.2, 0),
        opening(front, "window", 3.6, 1.6, 1.4, 0.9),
        opening(partition1, "door", 4.2, 0.9, 2.1, 0),
        opening(partition2, "door", 2.8, 0.9, 2.1, 0),
        opening(wcWall, "door", 1.0, 0.8, 2.1, 0),
        opening(left, "window", 3.0, 1.4, 1.4, 0.9),
        opening(left, "window", 6.5, 1.2, 1.4, 0.9),
        opening(back, "window", 2.5, 1.4, 1.2, 1.1),
        opening(right, "window", 10.2, 1.0, 1.2, 1.1)
    ];
    return {
        version: 1,
        walls,
        openings
    };
}

// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.


const GROUP_NAME = "Mặt bằng 2D → 3D (plugin)";
const MATERIALS = {
    wall: {
        name: "MB2D — tường",
        color: 0xf3ead8
    },
    floor: {
        name: "MB2D — sàn",
        color: 0xb8bcc2
    },
    door: {
        name: "MB2D — cánh cửa",
        color: 0x8a5a33
    },
    glass: {
        name: "MB2D — kính cửa sổ",
        color: 0x9fd4e8,
        opacity: 0.35
    },
    frame: {
        name: "MB2D — khung cửa sổ",
        color: 0x374151
    }
};
function ensureMaterials(document) {
    const result = {};
    for (const [key, spec] of Object.entries(MATERIALS)){
        let material = document.modelManager.materials.find((m)=>m.name === spec.name);
        if (!material) {
            material = new external_Chili3dCore_namespaceObject.Material({
                document,
                name: spec.name,
                color: spec.color
            });
            document.modelManager.materials.push(material);
        }
        material.color = spec.color;
        material.opacity = spec.opacity ?? 1;
        result[key] = material.id;
    }
    return result;
}
/**
 * Build (or rebuild) the 3D model from the 2D plan inside the active document.
 * A previous group created by this plugin is removed first, so editing the
 * plan and rebuilding replaces the old model instead of stacking copies.
 * Plan metres are converted to document millimetres.
 */ function build3d(app, document, plan) {
    const factory = app.shapeProvider.factory;
    const mats = ensureMaterials(document);
    const boxOnWall = (wall, centreOffset, width, depth, z, height)=>{
        const { ux, uy, px, py } = wallFrame(wall);
        const centre = pointOnWall(wall, centreOffset);
        const origin = new external_Chili3dCore_namespaceObject.XYZ({
            x: (centre.x - ux * width / 2 - px * depth / 2) * 1000,
            y: (centre.y - uy * width / 2 - py * depth / 2) * 1000,
            z: z * 1000
        });
        const plane = new external_Chili3dCore_namespaceObject.Plane({
            origin,
            normal: external_Chili3dCore_namespaceObject.XYZ.unitZ,
            xvec: new external_Chili3dCore_namespaceObject.XYZ({
                x: ux,
                y: uy,
                z: 0
            })
        });
        const shape = factory.box(plane, width * 1000, depth * 1000, height * 1000);
        if (!shape.isOk) throw new Error(shape.error);
        return shape.value;
    };
    const addNode = (folder, name, shape, mat)=>{
        folder.add(new external_Chili3dCore_namespaceObject.EditableShapeNode({
            document,
            name,
            shape,
            materialId: mats[mat]
        }));
    };
    let root;
    external_Chili3dCore_namespaceObject.Transaction.execute(document, "Dựng 3D từ mặt bằng 2D", ()=>{
        const previous = document.modelManager.findNode((node)=>node.name === GROUP_NAME && node.parent === document.modelManager.rootNode);
        if (previous) previous.parent?.remove(previous);
        root = new external_Chili3dCore_namespaceObject.FolderNode({
            document,
            name: GROUP_NAME
        });
        const wallsFolder = new external_Chili3dCore_namespaceObject.FolderNode({
            document,
            name: "Tường"
        });
        const openingsFolder = new external_Chili3dCore_namespaceObject.FolderNode({
            document,
            name: "Cửa đi + cửa sổ"
        });
        root.add(wallsFolder, openingsFolder);
        // Floor slab over the plan bounding box, top face at z = 0.
        const bounds = planBounds(plan);
        const floorPlane = new external_Chili3dCore_namespaceObject.Plane({
            origin: new external_Chili3dCore_namespaceObject.XYZ({
                x: bounds.minX * 1000,
                y: bounds.minY * 1000,
                z: -120
            }),
            normal: external_Chili3dCore_namespaceObject.XYZ.unitZ,
            xvec: external_Chili3dCore_namespaceObject.XYZ.unitX
        });
        const floor = factory.box(floorPlane, Math.max(0.1, bounds.maxX - bounds.minX) * 1000, Math.max(0.1, bounds.maxY - bounds.minY) * 1000, 120);
        if (!floor.isOk) throw new Error(floor.error);
        addNode(root, "Sàn (theo bao mặt bằng)", floor.value, "floor");
        plan.walls.forEach((wall, index)=>{
            const { length } = wallFrame(wall);
            let shape = boxOnWall(wall, length / 2, length, wall.thickness, 0, wall.height);
            const wallOpenings = plan.openings.filter((o)=>o.wallId === wall.id);
            if (wallOpenings.length > 0) {
                const tools = wallOpenings.map((opening)=>boxOnWall(wall, opening.offset, opening.width, wall.thickness + 0.2, opening.sill, opening.height));
                const cut = factory.booleanCut([
                    shape
                ], tools);
                if (!cut.isOk) throw new Error(cut.error);
                shape = cut.value;
            }
            addNode(wallsFolder, `Tường ${index + 1} — ${length.toFixed(2)} m`, shape, "wall");
            for (const opening of wallOpenings){
                addOpening(openingsFolder, wall, opening);
            }
        });
        document.modelManager.addNode(root);
    });
    if (!root) throw new Error("Không tạo được nhóm 3D");
    document.selection.setSelectedNodes([
        root
    ], false);
    document.visual.update();
    return root;
    function addOpening(folder, wall, opening) {
        if (opening.kind === "door") {
            const leaf = boxOnWall(wall, opening.offset, opening.width - 0.04, 0.04, 0.02, opening.height - 0.04);
            addNode(folder, `Cánh cửa ${opening.width.toFixed(2)}×${opening.height.toFixed(2)} m`, leaf, "door");
        } else {
            const glass = boxOnWall(wall, opening.offset, opening.width - 0.06, 0.02, opening.sill + 0.03, opening.height - 0.06);
            addNode(folder, `Kính cửa sổ ${opening.width.toFixed(2)}×${opening.height.toFixed(2)} m`, glass, "glass");
            const sillBar = boxOnWall(wall, opening.offset, opening.width, wall.thickness + 0.04, opening.sill - 0.03, 0.06);
            addNode(folder, "Bệ cửa sổ", sillBar, "frame");
            const headBar = boxOnWall(wall, opening.offset, opening.width, wall.thickness + 0.04, opening.sill + opening.height - 0.03, 0.06);
            addNode(folder, "Đà cửa sổ", headBar, "frame");
        }
    }
}

const floorplan_module = __webpack_require__("506");
// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.




const STORAGE_KEY = "zone3d-floorplan-2d-plan";
const SNAP = 0.1;
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}
function fmt(value) {
    return value.toFixed(2).replace(".", ",");
}
class FloorPlanPanel {
    app;
    plan = {
        version: 1,
        walls: [],
        openings: []
    };
    tool = "wall";
    dark = false;
    scale = 42;
    originX = 60;
    originY = 420;
    draftStart;
    cursor;
    selectedWallId;
    selectedOpeningId;
    drag;
    canvas = el("canvas", floorplan_module.Ji);
    statusEl = el("div", floorplan_module.h5);
    toolButtons = new Map();
    thicknessInput = this.numberInput("110", "10");
    heightInput = this.numberInput("3.2", "0.1");
    openingWidthInput = this.numberInput("0.9", "0.05");
    openingHeightInput = this.numberInput("2.1", "0.05");
    sillInput = this.numberInput("0.9", "0.05");
    propsEl = el("div", floorplan_module.nM);
    constructor(app){
        this.app = app;
        this.loadAutosave();
    }
    show() {
        const tools = [
            [
                "select",
                "Chọn / kéo"
            ],
            [
                "wall",
                "Vẽ tường"
            ],
            [
                "door",
                "Cửa đi"
            ],
            [
                "window",
                "Cửa sổ"
            ],
            [
                "erase",
                "Xoá"
            ]
        ];
        const toolbar = el("div", floorplan_module.KE);
        for (const [tool, label] of tools){
            const button = el("button", floorplan_module.X_, label);
            button.onclick = ()=>this.setTool(tool);
            this.toolButtons.set(tool, button);
            toolbar.append(button);
        }
        const themeButton = el("button", floorplan_module.X_, "Nền đen/trắng");
        themeButton.onclick = ()=>{
            this.dark = !this.dark;
            this.draw();
        };
        const fitButton = el("button", floorplan_module.X_, "Vừa khung");
        fitButton.onclick = ()=>this.fitView();
        const sampleButton = el("button", floorplan_module.X_, "Mặt bằng mẫu 5×12");
        sampleButton.onclick = ()=>{
            this.plan = samplePlan();
            this.selectedWallId = undefined;
            this.selectedOpeningId = undefined;
            this.fitView();
            this.changed("Đã nạp mặt bằng mẫu nhà 5×12 m. Bấm Dựng 3D để xem khối.");
        };
        const clearButton = el("button", floorplan_module.X_, "Xoá hết");
        clearButton.onclick = ()=>{
            this.plan = {
                version: 1,
                walls: [],
                openings: []
            };
            this.draftStart = undefined;
            this.changed("Đã xoá mặt bằng.");
        };
        toolbar.append(themeButton, fitButton, sampleButton, clearButton);
        const buildButton = el("button", floorplan_module.FS, "Dựng 3D");
        buildButton.onclick = ()=>this.build();
        const saveButton = el("button", floorplan_module.x6, "Lưu mặt bằng (.json)");
        saveButton.onclick = ()=>this.saveFile();
        const loadLabel = el("label", floorplan_module.x6, "Mở mặt bằng (.json)");
        const fileInput = el("input");
        fileInput.type = "file";
        fileInput.accept = ".json,application/json";
        fileInput.style.display = "none";
        fileInput.onchange = ()=>void this.loadFile(fileInput);
        loadLabel.append(fileInput);
        const fileRow = el("div", floorplan_module.nM);
        fileRow.append(saveButton, loadLabel);
        const defaults = el("div", floorplan_module.nM);
        defaults.append(this.field("Dày tường mới (mm)", this.thicknessInput), this.field("Cao tường mới (m)", this.heightInput));
        const content = el("div", floorplan_module.kL);
        content.append(el("p", floorplan_module.N4, "Vẽ tường: bấm điểm đầu, bấm điểm cuối, vẽ nối tiếp; Esc hoặc bấm đúp để kết thúc. " + "Cửa đi/cửa sổ: chọn công cụ rồi bấm lên đoạn tường. Chọn/kéo: kéo cửa dọc tường, kéo đầu tường để sửa. " + "Lăn chuột để phóng to, kéo nền trống để di chuyển khung nhìn."), toolbar, this.canvas, defaults, el("div", floorplan_module.Gf, "Thuộc tính đối tượng đang chọn"), this.propsEl, buildButton, fileRow, this.statusEl, el("p", floorplan_module.N4, "Mặt bằng tự lưu trong app và lưu được ra file .json để mở lại sửa tiếp. " + "Dựng lại sau khi sửa 2D sẽ thay nhóm 3D cũ của plugin, không chồng bản sao."));
        this.bindCanvas();
        this.setTool("wall");
        this.renderProps();
        external_Chili3dCore_namespaceObject.PubSub["default"].pub("showFloatPanel", {
            title: "floorplan2d.title",
            content,
            width: 720,
            height: 860
        });
        requestAnimationFrame(()=>{
            this.resizeCanvas();
            this.fitView();
        });
    }
    // ---------- tools & state ----------
    setTool(tool) {
        this.tool = tool;
        if (tool !== "wall") this.draftStart = undefined;
        for (const [key, button] of this.toolButtons){
            button.classList.toggle(floorplan_module.HF, key === tool);
        }
        this.draw();
    }
    changed(message) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.plan));
        } catch  {
        // Autosave is best-effort; the .json file is the durable copy.
        }
        if (message) this.setStatus(message);
        this.renderProps();
        this.draw();
    }
    loadAutosave() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.walls) && Array.isArray(parsed.openings)) {
                    this.plan = {
                        version: 1,
                        walls: parsed.walls,
                        openings: parsed.openings
                    };
                }
            }
        } catch  {
        // Ignore a corrupt autosave and start empty.
        }
    }
    setStatus(text, isError = false) {
        this.statusEl.textContent = text;
        this.statusEl.classList.toggle(floorplan_module.$C, isError);
    }
    numberInput(value, step) {
        const input = el("input", floorplan_module.hF);
        input.type = "number";
        input.min = "0";
        input.step = step;
        input.value = value;
        return input;
    }
    field(label, control) {
        const wrap = el("label", floorplan_module.ZZ);
        wrap.append(el("span", floorplan_module.bk, label), control);
        return wrap;
    }
    parse(input, fallback) {
        const value = Number(input.value.replace(",", "."));
        return Number.isFinite(value) && value > 0 ? value : fallback;
    }
    // ---------- coordinates ----------
    toPlan(event) {
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: (event.clientX - rect.left - this.originX) / this.scale,
            y: (this.originY - (event.clientY - rect.top)) / this.scale
        };
    }
    toPx(x, y) {
        return {
            x: this.originX + x * this.scale,
            y: this.originY - y * this.scale
        };
    }
    snap(point) {
        for (const wall of this.plan.walls){
            for (const end of [
                {
                    x: wall.x1,
                    y: wall.y1
                },
                {
                    x: wall.x2,
                    y: wall.y2
                }
            ]){
                if (Math.hypot(point.x - end.x, point.y - end.y) < 0.3) return {
                    ...end
                };
            }
        }
        return {
            x: Math.round(point.x / SNAP) * SNAP,
            y: Math.round(point.y / SNAP) * SNAP
        };
    }
    fitView() {
        const bounds = planBounds(this.plan);
        const width = this.canvas.clientWidth || 680;
        const height = this.canvas.clientHeight || 460;
        const spanX = Math.max(4, bounds.maxX - bounds.minX);
        const spanY = Math.max(4, bounds.maxY - bounds.minY);
        this.scale = Math.min((width - 90) / spanX, (height - 90) / spanY);
        this.originX = (width - spanX * this.scale) / 2 - bounds.minX * this.scale;
        this.originY = (height + spanY * this.scale) / 2 + bounds.minY * this.scale;
        this.draw();
    }
    resizeCanvas() {
        const ratio = window.devicePixelRatio || 1;
        this.canvas.width = Math.max(300, this.canvas.clientWidth) * ratio;
        this.canvas.height = Math.max(300, this.canvas.clientHeight) * ratio;
    }
    // ---------- canvas interaction ----------
    bindCanvas() {
        this.canvas.tabIndex = 0;
        this.canvas.addEventListener("pointerdown", (event)=>this.onPointerDown(event));
        this.canvas.addEventListener("pointermove", (event)=>this.onPointerMove(event));
        this.canvas.addEventListener("pointerup", ()=>{
            this.drag = undefined;
        });
        this.canvas.addEventListener("dblclick", ()=>{
            this.draftStart = undefined;
            this.draw();
        });
        this.canvas.addEventListener("wheel", (event)=>{
            event.preventDefault();
            const before = this.toPlan(event);
            this.scale = Math.min(220, Math.max(6, this.scale * (event.deltaY < 0 ? 1.12 : 0.89)));
            const rect = this.canvas.getBoundingClientRect();
            this.originX = event.clientX - rect.left - before.x * this.scale;
            this.originY = event.clientY - rect.top + before.y * this.scale;
            this.draw();
        });
        this.canvas.addEventListener("keydown", (event)=>{
            if (event.key === "Escape") {
                this.draftStart = undefined;
                this.draw();
            }
            if ((event.key === "Delete" || event.key === "Backspace") && this.tool === "select") {
                this.deleteSelected();
            }
        });
    }
    nearestWall(point) {
        let best;
        for (const wall of this.plan.walls){
            const projected = projectOnWall(wall, point.x, point.y);
            if (!best || projected.distance < best.distance) {
                best = {
                    wall,
                    offset: projected.offset,
                    distance: projected.distance
                };
            }
        }
        return best && best.distance < Math.max(0.35, 14 / this.scale) ? best : undefined;
    }
    openingAt(point) {
        for (const opening of this.plan.openings){
            const wall = this.plan.walls.find((w)=>w.id === opening.wallId);
            if (!wall) continue;
            const projected = projectOnWall(wall, point.x, point.y);
            if (projected.distance < Math.max(0.35, 14 / this.scale) && Math.abs(projected.offset - opening.offset) <= opening.width / 2 + 0.1) {
                return opening;
            }
        }
        return undefined;
    }
    onPointerDown(event) {
        this.canvas.focus();
        const raw = this.toPlan(event);
        const point = this.snap(raw);
        if (this.tool === "wall") {
            if (!this.draftStart) {
                this.draftStart = point;
                this.setStatus("Đã chọn điểm đầu. Bấm điểm cuối của đoạn tường.");
            } else {
                const end = this.orthogonal(this.draftStart, point);
                if (Math.hypot(end.x - this.draftStart.x, end.y - this.draftStart.y) >= 0.2) {
                    const wall = {
                        id: newId("wall"),
                        x1: this.draftStart.x,
                        y1: this.draftStart.y,
                        x2: end.x,
                        y2: end.y,
                        thickness: this.parse(this.thicknessInput, 110) / 1000,
                        height: this.parse(this.heightInput, 3.2)
                    };
                    this.plan.walls.push(wall);
                    this.selectedWallId = wall.id;
                    this.selectedOpeningId = undefined;
                    this.draftStart = end;
                    this.changed(`Đã vẽ tường dài ${fmt(wallLength(wall))} m. Bấm tiếp để nối đoạn, Esc để dừng.`);
                    return;
                }
                this.setStatus("Đoạn tường quá ngắn, hãy bấm điểm xa hơn.", true);
            }
            this.draw();
            return;
        }
        if (this.tool === "door" || this.tool === "window") {
            const hit = this.nearestWall(raw);
            if (!hit) {
                this.setStatus("Hãy bấm lên một đoạn tường để đặt cửa.", true);
                return;
            }
            const isDoor = this.tool === "door";
            const opening = clampOpening(hit.wall, {
                id: newId("opening"),
                wallId: hit.wall.id,
                kind: this.tool,
                offset: hit.offset,
                width: isDoor ? 0.9 : 1.4,
                height: isDoor ? 2.1 : 1.4,
                sill: isDoor ? 0 : 0.9
            });
            this.plan.openings.push(opening);
            this.selectedOpeningId = opening.id;
            this.selectedWallId = undefined;
            this.changed(isDoor ? "Đã đặt cửa đi. Kéo bằng công cụ Chọn/kéo hoặc sửa kích thước ở dưới." : "Đã đặt cửa sổ. Kéo bằng công cụ Chọn/kéo hoặc sửa kích thước ở dưới.");
            return;
        }
        if (this.tool === "erase") {
            const opening = this.openingAt(raw);
            if (opening) {
                this.plan.openings = this.plan.openings.filter((o)=>o.id !== opening.id);
                this.changed("Đã xoá cửa.");
                return;
            }
            const hit = this.nearestWall(raw);
            if (hit) {
                this.plan.walls = this.plan.walls.filter((w)=>w.id !== hit.wall.id);
                this.plan.openings = this.plan.openings.filter((o)=>o.wallId !== hit.wall.id);
                this.changed("Đã xoá đoạn tường và các cửa trên nó.");
            }
            return;
        }
        // Select tool.
        const opening = this.openingAt(raw);
        if (opening) {
            this.selectedOpeningId = opening.id;
            this.selectedWallId = undefined;
            this.drag = {
                kind: "opening",
                id: opening.id
            };
            this.changed();
            return;
        }
        const hit = this.nearestWall(raw);
        if (hit) {
            this.selectedWallId = hit.wall.id;
            this.selectedOpeningId = undefined;
            const d1 = Math.hypot(raw.x - hit.wall.x1, raw.y - hit.wall.y1);
            const d2 = Math.hypot(raw.x - hit.wall.x2, raw.y - hit.wall.y2);
            if (Math.min(d1, d2) < 0.35) {
                this.drag = {
                    kind: "endpoint",
                    wallId: hit.wall.id,
                    end: d1 <= d2 ? 1 : 2
                };
            }
            this.changed();
            return;
        }
        this.selectedWallId = undefined;
        this.selectedOpeningId = undefined;
        this.drag = {
            kind: "pan",
            startX: event.clientX,
            startY: event.clientY,
            originX: this.originX,
            originY: this.originY
        };
        this.changed();
    }
    orthogonal(start, point) {
        const dx = point.x - start.x;
        const dy = point.y - start.y;
        if (Math.abs(dy) < 0.25 && Math.abs(dx) > Math.abs(dy)) return {
            x: point.x,
            y: start.y
        };
        if (Math.abs(dx) < 0.25 && Math.abs(dy) > Math.abs(dx)) return {
            x: start.x,
            y: point.y
        };
        return point;
    }
    onPointerMove(event) {
        const raw = this.toPlan(event);
        this.cursor = this.snap(raw);
        if (this.drag?.kind === "pan") {
            this.originX = this.drag.originX + (event.clientX - this.drag.startX);
            this.originY = this.drag.originY + (event.clientY - this.drag.startY);
        } else if (this.drag?.kind === "opening") {
            const opening = this.plan.openings.find((o)=>o.id === this.drag.id);
            const wall = opening && this.plan.walls.find((w)=>w.id === opening.wallId);
            if (opening && wall) {
                opening.offset = clampOpening(wall, {
                    ...opening,
                    offset: projectOnWall(wall, raw.x, raw.y).offset
                }).offset;
            }
        } else if (this.drag?.kind === "endpoint") {
            const drag = this.drag;
            const wall = this.plan.walls.find((w)=>w.id === drag.wallId);
            if (wall) {
                const point = this.snap(raw);
                if (drag.end === 1) {
                    wall.x1 = point.x;
                    wall.y1 = point.y;
                } else {
                    wall.x2 = point.x;
                    wall.y2 = point.y;
                }
                for (const opening of this.plan.openings.filter((o)=>o.wallId === wall.id)){
                    opening.offset = clampOpening(wall, opening).offset;
                }
            }
        }
        this.draw();
    }
    deleteSelected() {
        if (this.selectedOpeningId) {
            this.plan.openings = this.plan.openings.filter((o)=>o.id !== this.selectedOpeningId);
            this.selectedOpeningId = undefined;
            this.changed("Đã xoá cửa đang chọn.");
        } else if (this.selectedWallId) {
            this.plan.openings = this.plan.openings.filter((o)=>o.wallId !== this.selectedWallId);
            this.plan.walls = this.plan.walls.filter((w)=>w.id !== this.selectedWallId);
            this.selectedWallId = undefined;
            this.changed("Đã xoá tường đang chọn.");
        }
    }
    // ---------- properties ----------
    renderProps() {
        const wall = this.plan.walls.find((w)=>w.id === this.selectedWallId);
        const opening = this.plan.openings.find((o)=>o.id === this.selectedOpeningId);
        this.propsEl.replaceChildren();
        if (opening) {
            this.openingWidthInput.value = String(opening.width);
            this.openingHeightInput.value = String(opening.height);
            this.sillInput.value = String(opening.sill);
            const apply = ()=>{
                opening.width = this.parse(this.openingWidthInput, opening.width);
                opening.height = this.parse(this.openingHeightInput, opening.height);
                opening.sill = opening.kind === "door" ? 0 : Math.max(0, Number(this.sillInput.value) || 0);
                const owner = this.plan.walls.find((w)=>w.id === opening.wallId);
                if (owner) opening.offset = clampOpening(owner, opening).offset;
                this.changed();
            };
            for (const input of [
                this.openingWidthInput,
                this.openingHeightInput,
                this.sillInput
            ]){
                input.onchange = apply;
            }
            this.propsEl.append(this.field(opening.kind === "door" ? "Rộng cửa đi (m)" : "Rộng cửa sổ (m)", this.openingWidthInput), this.field("Cao cửa (m)", this.openingHeightInput));
            if (opening.kind === "window") {
                this.propsEl.append(this.field("Cao độ bệ cửa sổ (m)", this.sillInput));
            }
            return;
        }
        if (wall) {
            const thickness = this.numberInput(String(Math.round(wall.thickness * 1000)), "10");
            const height = this.numberInput(String(wall.height), "0.1");
            const apply = ()=>{
                wall.thickness = this.parse(thickness, wall.thickness * 1000) / 1000;
                wall.height = this.parse(height, wall.height);
                this.changed();
            };
            thickness.onchange = apply;
            height.onchange = apply;
            this.propsEl.append(el("p", floorplan_module.N4, `Tường dài ${fmt(wallLength(wall))} m`), this.field("Dày tường (mm)", thickness), this.field("Cao tường (m)", height));
            return;
        }
        this.propsEl.append(el("p", floorplan_module.N4, "Chưa chọn đối tượng. Dùng công cụ Chọn/kéo rồi bấm lên tường hoặc cửa."));
    }
    // ---------- drawing ----------
    draw() {
        const ctx = this.canvas.getContext("2d");
        if (!ctx) return;
        if (this.canvas.width === 0) this.resizeCanvas();
        const ratio = window.devicePixelRatio || 1;
        const width = this.canvas.width / ratio;
        const height = this.canvas.height / ratio;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.fillStyle = this.dark ? "#111827" : "#ffffff";
        ctx.fillRect(0, 0, width, height);
        // 1 m grid.
        ctx.strokeStyle = this.dark ? "#263449" : "#e5e7eb";
        ctx.lineWidth = 1;
        const x0 = Math.floor((0 - this.originX) / this.scale);
        const x1 = Math.ceil((width - this.originX) / this.scale);
        const y0 = Math.floor((this.originY - height) / this.scale);
        const y1 = Math.ceil(this.originY / this.scale);
        ctx.beginPath();
        for(let x = x0; x <= x1; x++){
            const p = this.toPx(x, 0);
            ctx.moveTo(p.x, 0);
            ctx.lineTo(p.x, height);
        }
        for(let y = y0; y <= y1; y++){
            const p = this.toPx(0, y);
            ctx.moveTo(0, p.y);
            ctx.lineTo(width, p.y);
        }
        ctx.stroke();
        for (const wall of this.plan.walls)this.drawWall(ctx, wall);
        for (const opening of this.plan.openings)this.drawOpening(ctx, opening);
        if (this.draftStart && this.cursor) {
            const end = this.orthogonal(this.draftStart, this.cursor);
            const a = this.toPx(this.draftStart.x, this.draftStart.y);
            const b = this.toPx(end.x, end.y);
            ctx.strokeStyle = "#0284c7";
            ctx.lineWidth = 3;
            ctx.setLineDash([
                6,
                4
            ]);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            ctx.setLineDash([]);
            const length = Math.hypot(end.x - this.draftStart.x, end.y - this.draftStart.y);
            this.label(ctx, `${fmt(length)} m`, (a.x + b.x) / 2, (a.y + b.y) / 2 - 10, "#0284c7");
        }
    }
    label(ctx, text, x, y, color) {
        ctx.font = "600 13px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = this.dark ? "#111827" : "#ffffff";
        const w = ctx.measureText(text).width + 8;
        ctx.fillRect(x - w / 2, y - 11, w, 17);
        ctx.fillStyle = color;
        ctx.fillText(text, x, y + 2);
    }
    drawWall(ctx, wall) {
        const { px, py } = wallFrame(wall);
        const half = wall.thickness / 2;
        const corners = [
            {
                x: wall.x1 + px * half,
                y: wall.y1 + py * half
            },
            {
                x: wall.x2 + px * half,
                y: wall.y2 + py * half
            },
            {
                x: wall.x2 - px * half,
                y: wall.y2 - py * half
            },
            {
                x: wall.x1 - px * half,
                y: wall.y1 - py * half
            }
        ].map((p)=>this.toPx(p.x, p.y));
        const selected = wall.id === this.selectedWallId;
        ctx.beginPath();
        corners.forEach((p, i)=>i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
        ctx.closePath();
        ctx.fillStyle = selected ? "#7dd3fc" : this.dark ? "#e5e7eb" : "#1f2937";
        ctx.fill();
        const mid = this.toPx((wall.x1 + wall.x2) / 2, (wall.y1 + wall.y2) / 2);
        this.label(ctx, `${fmt(wallLength(wall))} m`, mid.x, mid.y - 10, this.dark ? "#f9fafb" : "#111827");
        if (selected) {
            for (const end of [
                {
                    x: wall.x1,
                    y: wall.y1
                },
                {
                    x: wall.x2,
                    y: wall.y2
                }
            ]){
                const p = this.toPx(end.x, end.y);
                ctx.beginPath();
                ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
                ctx.fillStyle = "#0284c7";
                ctx.fill();
            }
        }
    }
    drawOpening(ctx, opening) {
        const wall = this.plan.walls.find((w)=>w.id === opening.wallId);
        if (!wall) return;
        const { ux, uy, px, py } = wallFrame(wall);
        const centre = pointOnWall(wall, opening.offset);
        const halfW = opening.width / 2;
        const halfT = wall.thickness / 2 + 0.03;
        const corners = [
            {
                x: centre.x - ux * halfW + px * halfT,
                y: centre.y - uy * halfW + py * halfT
            },
            {
                x: centre.x + ux * halfW + px * halfT,
                y: centre.y + uy * halfW + py * halfT
            },
            {
                x: centre.x + ux * halfW - px * halfT,
                y: centre.y + uy * halfW - py * halfT
            },
            {
                x: centre.x - ux * halfW - px * halfT,
                y: centre.y - uy * halfW - py * halfT
            }
        ].map((p)=>this.toPx(p.x, p.y));
        const selected = opening.id === this.selectedOpeningId;
        ctx.beginPath();
        corners.forEach((p, i)=>i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
        ctx.closePath();
        ctx.fillStyle = this.dark ? "#111827" : "#ffffff";
        ctx.fill();
        ctx.strokeStyle = selected ? "#dc2626" : opening.kind === "door" ? "#b45309" : "#0284c7";
        ctx.lineWidth = selected ? 3 : 2;
        ctx.stroke();
        // Centre line: door leaf swing hint / window glazing line.
        const a = this.toPx(centre.x - ux * halfW, centre.y - uy * halfW);
        const b = this.toPx(centre.x + ux * halfW, centre.y + uy * halfW);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        if (opening.kind === "door") {
            const hinge = a;
            const radius = opening.width * this.scale;
            ctx.beginPath();
            ctx.arc(hinge.x, hinge.y, radius, Math.atan2(b.y - a.y, b.x - a.x), Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2);
            ctx.stroke();
        }
    }
    // ---------- build & files ----------
    build() {
        const document1 = this.app.activeView?.document;
        if (!document1) {
            this.setStatus("Chưa có tài liệu nào đang mở. Hãy tạo/mở một bản vẽ trước rồi bấm Dựng 3D.", true);
            return;
        }
        const error = validatePlan(this.plan);
        if (error) {
            this.setStatus(error, true);
            return;
        }
        try {
            build3d(this.app, document1, this.plan);
            this.setStatus(`Đã dựng 3D: ${this.plan.walls.length} đoạn tường, ${this.plan.openings.length} cửa. ` + "Sửa mặt bằng 2D rồi bấm Dựng 3D lại, nhóm cũ sẽ được thay thế.");
        } catch (e) {
            this.setStatus(`Không dựng được 3D: ${e.message}`, true);
        }
    }
    saveFile() {
        const blob = new Blob([
            JSON.stringify(this.plan, null, 2)
        ], {
            type: "application/json"
        });
        const url = URL.createObjectURL(blob);
        const link = el("a");
        link.href = url;
        link.download = "mat-bang-2d.json";
        link.click();
        URL.revokeObjectURL(url);
        this.setStatus("Đã lưu file mat-bang-2d.json. Mở lại bằng nút Mở mặt bằng (.json).");
    }
    async loadFile(input) {
        const file = input.files?.[0];
        input.value = "";
        if (!file) return;
        try {
            const parsed = JSON.parse(await file.text());
            if (!parsed || !Array.isArray(parsed.walls) || !Array.isArray(parsed.openings)) {
                throw new Error("File không đúng định dạng mặt bằng 2D của plugin");
            }
            this.plan = {
                version: 1,
                walls: parsed.walls,
                openings: parsed.openings
            };
            this.selectedWallId = undefined;
            this.selectedOpeningId = undefined;
            this.fitView();
            this.changed(`Đã mở mặt bằng: ${this.plan.walls.length} đoạn tường, ${this.plan.openings.length} cửa.`);
        } catch (e) {
            this.setStatus(`Không mở được file: ${e.message}`, true);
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


class FloorPlanCommand {
    async execute(application) {
        new FloorPlanPanel(application).show();
    }
}
FloorPlanCommand = _ts_decorate([
    (0,external_Chili3dCore_namespaceObject.command)({
        key: "floorplan2d.open",
        icon: {
            type: "path",
            value: "icons/floorplan-2d.svg"
        },
        helpText: "floorplan2d.description"
    })
], FloorPlanCommand);
const FloorPlanPlugin = {
    commands: [
        FloorPlanCommand
    ],
    ribbons: [
        {
            tabName: "ribbon.tab.plugin",
            groups: [
                {
                    groupName: "ribbon.group.plugin",
                    items: [
                        "floorplan2d.open"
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
                "command.floorplan2d.open": "Mặt bằng 2D → 3D",
                "floorplan2d.description": "Vẽ mặt bằng 2D, đặt cửa, dựng khối 3D, sửa rồi dựng lại",
                "floorplan2d.title": "Mặt bằng 2D → 3D"
            }
        },
        {
            language: "en",
            display: "English",
            translation: {
                "command.floorplan2d.open": "Floor Plan 2D → 3D",
                "floorplan2d.description": "Draw a 2D floor plan, place openings, build the 3D model",
                "floorplan2d.title": "Floor Plan 2D → 3D"
            }
        }
    ]
};
/* export default */ const src = (FloorPlanPlugin);

export default src;
