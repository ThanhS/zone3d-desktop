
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
496(module) {
var exports = {
  "kL": "dafbe318b5d32691",
  "N4": "dd6600cb431cd531",
  "ZZ": "_553113f354d2f3a4",
  "bk": "_7ac0edbd84a04cf2",
  "hF": "_433b070210b37d64",
  "PZ": "_5959a6b043398db1",
  "kv": "_2bd2292946389545",
  "x6": "e4c6132789978403",
  "FS": "d71111000926d0c2",
  "o1": "_2ee2ae6bf2db06f7",
  "zO": "_3b7dc81b979020cf",
  "h5": "_3f7361087c6d8527",
  "$C": "c2c010cc206fee36",
  "Ps": "_2075c10963c47095",
  "tp": "f78abcd39312f1ae",
  "nY": "d7600ca3d80e2132",
  "vk": "_9b02986aeaa768fc",
};

module.exports = exports;


},
});
const external_Chili3dCore_namespaceObject = Chili3dCore;
// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.
/**
 * Pure layout math for the PCCC (fire protection) reference layout.
 * All lengths in metres here; the panel converts to millimetres when drawing.
 * Spacing values are planning assumptions only (see `assumptions`), not a
 * substitute for checking the current TCVN standards and PCCC approval.
 */ const SPACE_LABELS = {
    office: "Văn phòng",
    warehouse: "Nhà xưởng/kho",
    commercial: "Thương mại/dịch vụ",
    residential: "Nhà ở"
};
/** Max sprinkler head spacing (m) per space type — TCVN 7336 reference assumption. */ const SPRINKLER_SPACING = {
    office: 4.0,
    commercial: 4.0,
    warehouse: 3.5,
    residential: 4.5
};
/** Detector grid spacing (m): smoke ~9 m, heat (warehouse) ~7 m — TCVN 5738 reference. */ function detectorSpacing(type) {
    return type === "warehouse" ? 7 : 9;
}
/** Evenly spread `count` positions across `dim`, first/last half a step from the walls. */ function spread(dim, count) {
    return Array.from({
        length: count
    }, (_, i)=>(i + 0.5) * dim / count);
}
/** Grid points covering length x width with spacing at most `maxSpacing` on both axes. */ function grid(length, width, maxSpacing) {
    const nx = Math.max(1, Math.ceil(length / maxSpacing));
    const ny = Math.max(1, Math.ceil(width / maxSpacing));
    const points = [];
    for (const y of spread(width, ny)){
        for (const x of spread(length, nx)){
            points.push({
                x,
                y
            });
        }
    }
    return {
        points,
        sx: length / nx,
        sy: width / ny
    };
}
function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}
function fmt(value) {
    return value.toFixed(2).replace(/\.?0+$/, "");
}
function validateInput(input) {
    const { length, width, height, doors } = input;
    if (![
        length,
        width,
        height
    ].every((n)=>Number.isFinite(n))) {
        return "Hãy nhập đủ dài, rộng và cao trần (số, đơn vị mét).";
    }
    if (length < 2 || length > 80) return "Chiều dài phải từ 2 m đến 80 m.";
    if (width < 2 || width > 80) return "Chiều rộng phải từ 2 m đến 80 m.";
    if (height < 2.2 || height > 15) return "Cao trần phải từ 2,2 m đến 15 m.";
    if (!Number.isInteger(doors) || doors < 1 || doors > 4) {
        return "Số cửa thoát hiểm phải là số nguyên từ 1 đến 4.";
    }
    return undefined;
}
function computeLayout(input) {
    const { length: L, width: W, height: H, type } = input;
    const area = L * W;
    const perimeter = 2 * (L + W);
    // Exit doors evenly along the front long wall (y = 0).
    const doorXs = spread(L, input.doors);
    const exitLights = doorXs.map((x)=>({
            x,
            y: 0.15
        }));
    // Sprinkler grid on the ceiling.
    const sprinklerMax = SPRINKLER_SPACING[type];
    const sprinklerGrid = input.sprinkler ? grid(L, W, sprinklerMax) : undefined;
    const sprinklers = sprinklerGrid?.points ?? [];
    // Smoke / heat detectors on the ceiling.
    const detectorKind = type === "warehouse" ? "nhiệt" : "khói";
    const detectorGrid = grid(L, W, detectorSpacing(type));
    const detectors = detectorGrid.points;
    // Emergency lights along the central walkway, at most ~10 m apart.
    const emergencyCount = Math.max(1, Math.ceil(L / 10));
    const emergencyLights = spread(L, emergencyCount).map((x)=>({
            x,
            y: W / 2
        }));
    // Portable extinguishers: 1 per 150 m2, at least 2, near doors then corners.
    const extinguisherCount = Math.max(2, Math.ceil(area / 150));
    const extinguisherSpots = [
        ...doorXs.map((x)=>({
                x: clamp(x + 0.8, 0.4, L - 0.4),
                y: 0.35
            })),
        {
            x: 0.4,
            y: W - 0.35
        },
        {
            x: L - 0.4,
            y: W - 0.35
        },
        {
            x: 0.4,
            y: 0.35
        },
        {
            x: L - 0.4,
            y: 0.35
        },
        {
            x: L / 2,
            y: W - 0.35
        },
        {
            x: L / 2,
            y: 0.35
        }
    ];
    const extinguishers = Array.from({
        length: extinguisherCount
    }, (_, i)=>{
        const spot = extinguisherSpots[i % extinguisherSpots.length];
        const lap = Math.floor(i / extinguisherSpots.length);
        // Extra laps (very large rooms) step along the front wall.
        return lap === 0 ? spot : {
            x: clamp(spot.x + lap * 1.2, 0.4, L - 0.4),
            y: spot.y
        };
    });
    // Hydrant cabinets along the front wall: 1 per ~30 m of perimeter, at least 1.
    const cabinetCount = input.hydrant ? Math.max(1, Math.ceil(perimeter / 30)) : 0;
    const cabinets = spread(L, cabinetCount).map((x)=>{
        // Keep clear of a door opening when one lands on top of it.
        const nearDoor = doorXs.some((dx)=>Math.abs(dx - x) < 1.1);
        return {
            x: clamp(nearDoor ? x + 1.4 : x, 0.5, L - 0.5),
            y: 0.2
        };
    });
    // Pipes: main along the length at mid-width, one branch per sprinkler
    // column, one riser + connector per hydrant cabinet.
    const pipeZ = Math.max(H - 0.2, 1.8);
    const branchColumns = sprinklerGrid ? Math.max(1, Math.ceil(L / sprinklerMax)) : 0;
    const pipes = {
        main: input.sprinkler || input.hydrant ? L : 0,
        branch: branchColumns * W,
        riser: cabinets.length * (Math.max(pipeZ - 1.5, 0) + Math.max(W / 2 - 0.2, 0))
    };
    const rows = [];
    if (input.sprinkler) {
        rows.push({
            item: "Đầu phun sprinkler (quay xuống)",
            quantity: sprinklers.length,
            unit: "cái",
            note: `Lưới ${fmt(sprinklerGrid?.sx ?? 0)} x ${fmt(sprinklerGrid?.sy ?? 0)} m (tối đa ${fmt(sprinklerMax)} m, TCVN 7336 tham khảo)`
        });
    }
    rows.push({
        item: `Đầu báo ${detectorKind} địa chỉ`,
        quantity: detectors.length,
        unit: "cái",
        note: detectorKind === "khói" ? `Lưới ${fmt(detectorGrid.sx)} x ${fmt(detectorGrid.sy)} m, bán kính bảo vệ ~7,5 m (TCVN 5738 tham khảo)` : `Lưới ${fmt(detectorGrid.sx)} x ${fmt(detectorGrid.sy)} m (tối đa ~7 m, TCVN 5738 tham khảo)`
    });
    rows.push({
        item: "Đèn EXIT (trên cửa thoát hiểm)",
        quantity: exitLights.length,
        unit: "cái",
        note: "1 đèn/cửa, lắp trên lanh tô cửa"
    }, {
        item: "Đèn chiếu sáng sự cố",
        quantity: emergencyLights.length,
        unit: "cái",
        note: "Dọc lối đi trung tâm, khoảng cách tối đa ~10 m (giả định tham khảo)"
    }, {
        item: "Bình chữa cháy xách tay (bột ABC 4 kg)",
        quantity: extinguishers.length,
        unit: "bình",
        note: "1 bình/150 m2, tối thiểu 2 bình, đặt gần cửa/góc (giả định tham khảo)"
    });
    if (input.hydrant) {
        rows.push({
            item: "Tủ họng nước chữa cháy (cuộn vòi + lăng phun)",
            quantity: cabinets.length,
            unit: "tủ",
            note: "1 tủ mỗi ~30 m chu vi, tối thiểu 1 tủ (giả định tham khảo)"
        });
    }
    if (pipes.main > 0) {
        rows.push({
            item: "Ống chính chữa cháy (DN100, thép)",
            quantity: Math.round(pipes.main * 10) / 10,
            unit: "m",
            note: "Chạy dọc trần giữa phòng (quy cách tham khảo)"
        });
    }
    if (pipes.branch > 0) {
        rows.push({
            item: "Ống nhánh sprinkler (DN50, thép)",
            quantity: Math.round(pipes.branch * 10) / 10,
            unit: "m",
            note: "1 nhánh/hàng đầu phun (quy cách tham khảo)"
        });
    }
    if (pipes.riser > 0) {
        rows.push({
            item: "Ống đứng + ống nối xuống tủ họng nước (DN65, thép)",
            quantity: Math.round(pipes.riser * 10) / 10,
            unit: "m",
            note: "Từ ống chính xuống từng tủ (quy cách tham khảo)"
        });
    }
    rows.push({
        item: "Cửa thoát hiểm (vị trí tham khảo)",
        quantity: input.doors,
        unit: "cửa",
        note: "Chia đều trên tường dài phía trước (y = 0)"
    });
    const assumptions = [
        `Sprinkler: khoảng cách đầu phun tối đa ${fmt(sprinklerMax)} m cho ${SPACE_LABELS[type].toLowerCase()} (TCVN 7336 tham khảo)${input.sprinkler ? "" : " — đang tắt, không vẽ"}.`,
        detectorKind === "khói" ? "Đầu báo khói: bán kính bảo vệ ~7,5 m, lưới tối đa ~9 m (TCVN 5738 tham khảo)." : "Đầu báo nhiệt (nhà xưởng/kho): lưới tối đa ~7 m (TCVN 5738 tham khảo).",
        "Bình xách tay: 1 bình/150 m2, tối thiểu 2. Tủ họng nước: 1 tủ mỗi ~30 m chu vi, tối thiểu 1.",
        "Đèn sự cố dọc lối đi trung tâm, khoảng cách tối đa ~10 m. Đèn EXIT: 1 đèn trên mỗi cửa thoát hiểm.",
        "Sàn + tường thấp mờ chỉ là khung tham chiếu để định vị, không phải kết cấu thật; cửa chưa khoét lỗ tường."
    ];
    const estimatedNodes = 5 + input.doors * 2 + sprinklers.length * 2 + detectors.length + emergencyLights.length + extinguishers.length * 2 + cabinets.length * 3 + branchColumns + 1;
    return {
        input,
        area,
        doorXs,
        sprinklers,
        sprinklerSpacingActual: sprinklerGrid ? {
            x: sprinklerGrid.sx,
            y: sprinklerGrid.sy
        } : undefined,
        detectors,
        detectorKind,
        detectorSpacingActual: {
            x: detectorGrid.sx,
            y: detectorGrid.sy
        },
        exitLights,
        emergencyLights,
        extinguishers,
        cabinets,
        pipes,
        rows,
        assumptions,
        estimatedNodes
    };
}

const pccc_module = __webpack_require__("496");
// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.



const DISCLAIMER = "Bố trí tham khảo, cần kiểm tra theo TCVN hiện hành và thẩm duyệt PCCC trước khi thi công.";
const MAX_NODES = 4000;
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}
function panel_fmt(value) {
    return String(Math.round(value * 100) / 100).replace(".", ",");
}
const MATERIALS = {
    floor: {
        name: "PCCC — sàn khung tham chiếu",
        color: 0xb8bcc2
    },
    wall: {
        name: "PCCC — tường khung tham chiếu (mờ)",
        color: 0x9fc3e0,
        opacity: 0.25
    },
    door: {
        name: "PCCC — cửa thoát hiểm (mờ)",
        color: 0x2e9e5b,
        opacity: 0.45
    },
    sprinkler: {
        name: "PCCC — đầu phun sprinkler",
        color: 0xd7263d
    },
    detectorSmoke: {
        name: "PCCC — đầu báo khói",
        color: 0xf2f2f2
    },
    detectorHeat: {
        name: "PCCC — đầu báo nhiệt",
        color: 0xc0392b
    },
    exit: {
        name: "PCCC — đèn EXIT",
        color: 0x16a34a
    },
    emergency: {
        name: "PCCC — đèn sự cố",
        color: 0xf5c518
    },
    extinguisher: {
        name: "PCCC — bình chữa cháy",
        color: 0xd7263d
    },
    cabinet: {
        name: "PCCC — tủ họng nước",
        color: 0xb91c1c
    },
    cabinetDoor: {
        name: "PCCC — cánh tủ họng nước",
        color: 0xf3d9d7
    },
    pipe: {
        name: "PCCC — ống chữa cháy",
        color: 0xc62828
    }
};
class PcccPanel {
    app;
    lengthInput;
    widthInput;
    heightInput;
    typeSelect;
    doorsInput;
    sprinklerInput;
    hydrantInput;
    statusEl;
    assumptionsEl;
    tableWrap;
    copyButton;
    csvButton;
    lastLayout;
    lastTitle = "";
    constructor(app){
        this.app = app;
        this.lengthInput = this.numberInput("20", "0.5");
        this.widthInput = this.numberInput("12", "0.5");
        this.heightInput = this.numberInput("3.5", "0.1");
        this.typeSelect = el("select", pccc_module.hF);
        for (const [value, label] of Object.entries(SPACE_LABELS)){
            const option = el("option", undefined, label);
            option.value = value;
            this.typeSelect.append(option);
        }
        this.doorsInput = this.numberInput("2", "1");
        this.sprinklerInput = this.checkbox(true);
        this.hydrantInput = this.checkbox(true);
        this.statusEl = el("div", pccc_module.h5);
        this.assumptionsEl = el("ul", pccc_module.vk);
        this.tableWrap = el("div", pccc_module.Ps);
        this.copyButton = el("button", pccc_module.x6, "Copy bảng khối lượng");
        this.csvButton = el("button", pccc_module.x6, "Tải file .csv");
        this.copyButton.disabled = true;
        this.csvButton.disabled = true;
    }
    show() {
        const drawButton = el("button", pccc_module.FS, "Vẽ bố trí PCCC");
        drawButton.onclick = ()=>this.draw();
        this.copyButton.onclick = ()=>void this.copyTable();
        this.csvButton.onclick = ()=>this.downloadCsv();
        for (const control of [
            this.lengthInput,
            this.widthInput,
            this.heightInput,
            this.typeSelect,
            this.doorsInput,
            this.sprinklerInput,
            this.hydrantInput
        ]){
            control.onchange = ()=>this.renderAssumptions();
        }
        const actions = el("div", pccc_module.o1);
        actions.append(this.copyButton, this.csvButton);
        const content = el("div", pccc_module.kL);
        content.append(el("p", pccc_module.N4, DISCLAIMER), this.field("Dài (m) — theo trục X", this.lengthInput), this.field("Rộng (m) — theo trục Y", this.widthInput), this.field("Cao trần (m)", this.heightInput), this.field("Loại không gian", this.typeSelect), this.field("Số cửa thoát hiểm (1–4, trên tường dài phía trước)", this.doorsInput), this.checkField("Có hệ sprinkler (đầu phun + ống nhánh)", this.sprinklerInput), this.checkField("Có họng nước chữa cháy (tủ + ống đứng)", this.hydrantInput), drawButton, this.statusEl, el("div", pccc_module.zO, "Bảng khối lượng"), this.tableWrap, actions, el("div", pccc_module.zO, "Giả định khoảng cách đã dùng"), this.assumptionsEl, el("p", pccc_module.N4, DISCLAIMER));
        this.tableWrap.append(el("p", pccc_module.N4, "Chưa vẽ. Bấm “Vẽ bố trí PCCC” để tạo bố trí và bảng khối lượng."));
        this.renderAssumptions();
        external_Chili3dCore_namespaceObject.PubSub["default"].pub("showFloatPanel", {
            title: "pccc.title",
            content,
            width: 480,
            height: 760
        });
    }
    numberInput(value, step) {
        const input = el("input", pccc_module.hF);
        input.type = "number";
        input.min = "0";
        input.step = step;
        input.value = value;
        return input;
    }
    checkbox(checked) {
        const input = el("input", pccc_module.kv);
        input.type = "checkbox";
        input.checked = checked;
        return input;
    }
    field(label, control) {
        const wrap = el("label", pccc_module.ZZ);
        wrap.append(el("span", pccc_module.bk, label), control);
        return wrap;
    }
    checkField(label, control) {
        const wrap = el("label", pccc_module.PZ);
        wrap.append(control, el("span", pccc_module.bk, label));
        return wrap;
    }
    setStatus(text, isError = false) {
        this.statusEl.textContent = text;
        this.statusEl.classList.toggle(pccc_module.$C, isError);
    }
    parseNumber(input) {
        return Number(input.value.replace(",", "."));
    }
    readInput() {
        return {
            length: this.parseNumber(this.lengthInput),
            width: this.parseNumber(this.widthInput),
            height: this.parseNumber(this.heightInput),
            type: this.typeSelect.value,
            doors: this.parseNumber(this.doorsInput),
            sprinkler: this.sprinklerInput.checked,
            hydrant: this.hydrantInput.checked
        };
    }
    renderAssumptions() {
        const input = this.readInput();
        const assumptions = validateInput(input) ? computeLayout({
            ...input,
            length: 20,
            width: 12,
            height: 3.5,
            doors: 2
        }).assumptions : computeLayout(input).assumptions;
        this.assumptionsEl.replaceChildren(...assumptions.map((a)=>el("li", undefined, a)));
    }
    draw() {
        const document1 = this.app.activeView?.document;
        if (!document1) {
            this.setStatus("Chưa có tài liệu nào đang mở. Hãy tạo/mở một bản vẽ trước rồi bấm vẽ lại.", true);
            return;
        }
        const input = this.readInput();
        const error = validateInput(input);
        if (error) {
            this.setStatus(error, true);
            return;
        }
        const layout = computeLayout(input);
        if (layout.estimatedNodes > MAX_NODES) {
            this.setStatus(`Phòng quá lớn cho một lần vẽ (~${layout.estimatedNodes} đối tượng). Hãy chia nhỏ không gian rồi vẽ từng phần.`, true);
            return;
        }
        const title = `PCCC — ${SPACE_LABELS[input.type]} ` + `${panel_fmt(input.length)}x${panel_fmt(input.width)}x${panel_fmt(input.height)}m`;
        try {
            let folder;
            external_Chili3dCore_namespaceObject.Transaction.execute(document1, "Vẽ bố trí PCCC", ()=>{
                folder = this.build(document1, layout, title);
            });
            if (!folder) throw new Error("Không tạo được thư mục PCCC");
            document1.selection.setSelectedNodes([
                folder
            ], false);
            document1.visual.update();
            this.lastLayout = layout;
            this.lastTitle = title;
            this.renderTable(layout);
            this.renderAssumptions();
            this.copyButton.disabled = false;
            this.csvButton.disabled = false;
            this.setStatus(`Đã vẽ "${title}" (${panel_fmt(layout.area)} m2): ` + `${layout.sprinklers.length} đầu sprinkler, ${layout.detectors.length} đầu báo ${layout.detectorKind}, ` + `${layout.exitLights.length} đèn EXIT, ${layout.emergencyLights.length} đèn sự cố, ` + `${layout.extinguishers.length} bình chữa cháy` + (input.hydrant ? `, ${layout.cabinets.length} tủ họng nước` : "") + `. ${DISCLAIMER}`);
        } catch (e) {
            this.setStatus(`Không vẽ được: ${e.message}`, true);
        }
    }
    /** Build the whole layout inside the caller's Transaction. Units: mm. */ build(document1, layout, title) {
        const factory = this.app.shapeProvider.factory;
        const { length: L, width: W, height: H } = layout.input;
        const Lmm = L * 1000;
        const Wmm = W * 1000;
        const Hmm = H * 1000;
        const pipeZ = Math.max(Hmm - 200, 1800);
        const mats = this.ensureMaterials(document1);
        const root = new external_Chili3dCore_namespaceObject.FolderNode({
            document: document1,
            name: title
        });
        const frame = this.subFolder(document1, root, "Khung tham chiếu (sàn + tường thấp mờ)");
        const sprinklerFolder = this.subFolder(document1, root, "Sprinkler + ống chữa cháy");
        const detectorFolder = this.subFolder(document1, root, `Đầu báo ${layout.detectorKind}`);
        const lightFolder = this.subFolder(document1, root, "Đèn EXIT + đèn sự cố");
        const portableFolder = this.subFolder(document1, root, "Bình chữa cháy + tủ họng nước");
        const addBox = (folder, name, mat, x, y, z, dx, dy, dz)=>{
            const plane = new external_Chili3dCore_namespaceObject.Plane({
                origin: new external_Chili3dCore_namespaceObject.XYZ({
                    x,
                    y,
                    z
                }),
                normal: external_Chili3dCore_namespaceObject.XYZ.unitZ,
                xvec: external_Chili3dCore_namespaceObject.XYZ.unitX
            });
            const shape = factory.box(plane, dx, dy, dz);
            if (!shape.isOk) throw new Error(shape.error);
            folder.add(new external_Chili3dCore_namespaceObject.EditableShapeNode({
                document: document1,
                name,
                shape: shape.value,
                materialId: mats[mat]
            }));
        };
        const addCylinder = (folder, name, mat, normal, cx, cy, cz, radius, dz)=>{
            const shape = factory.cylinder(normal, new external_Chili3dCore_namespaceObject.XYZ({
                x: cx,
                y: cy,
                z: cz
            }), radius, dz);
            if (!shape.isOk) throw new Error(shape.error);
            folder.add(new external_Chili3dCore_namespaceObject.EditableShapeNode({
                document: document1,
                name,
                shape: shape.value,
                materialId: mats[mat]
            }));
        };
        const addCone = (folder, name, mat, cx, cy, cz, radius, radiusUp, dz)=>{
            const shape = factory.cone(external_Chili3dCore_namespaceObject.XYZ.unitZ, new external_Chili3dCore_namespaceObject.XYZ({
                x: cx,
                y: cy,
                z: cz
            }), radius, radiusUp, dz);
            if (!shape.isOk) throw new Error(shape.error);
            folder.add(new external_Chili3dCore_namespaceObject.EditableShapeNode({
                document: document1,
                name,
                shape: shape.value,
                materialId: mats[mat]
            }));
        };
        /** Axis-aligned pipe between two points (mm). */ const addPipe = (folder, name, from, to, radius)=>{
            const dx = to[0] - from[0];
            const dy = to[1] - from[1];
            const dz = to[2] - from[2];
            const length = Math.hypot(dx, dy, dz);
            if (length < 1) return;
            const normal = new external_Chili3dCore_namespaceObject.XYZ({
                x: dx / length,
                y: dy / length,
                z: dz / length
            });
            addCylinder(folder, name, "pipe", normal, from[0], from[1], from[2], radius, length);
        };
        // Reference frame: floor slab + low translucent walls (positioning only).
        const wallH = Math.min(1000, Hmm * 0.35);
        addBox(frame, "Sàn phòng (khung tham chiếu)", "floor", 0, 0, -100, Lmm, Wmm, 100);
        addBox(frame, "Tường trước thấp mờ (khung tham chiếu)", "wall", 0, -100, 0, Lmm, 100, wallH);
        addBox(frame, "Tường sau thấp mờ (khung tham chiếu)", "wall", 0, Wmm, 0, Lmm, 100, wallH);
        addBox(frame, "Tường trái thấp mờ (khung tham chiếu)", "wall", -100, 0, 0, 100, Wmm, wallH);
        addBox(frame, "Tường phải thấp mờ (khung tham chiếu)", "wall", Lmm, 0, 0, 100, Wmm, wallH);
        // Exit doors on the front wall (y = 0) + EXIT sign above each.
        const exitZ = Math.min(Hmm - 350, 2250);
        layout.doorXs.forEach((x, i)=>{
            addBox(frame, `Cửa thoát hiểm ${i + 1} (vị trí tham khảo)`, "door", x * 1000 - 500, -40, 0, 1000, 80, 2100);
            addBox(lightFolder, `Đèn EXIT ${i + 1}`, "exit", x * 1000 - 350, 60, exitZ, 700, 60, 220);
        });
        // Sprinkler heads: stem cylinder + deflector cone under the branch pipe.
        layout.sprinklers.forEach((p, i)=>{
            addCylinder(sprinklerFolder, `Đầu phun sprinkler ${i + 1} — thân`, "sprinkler", external_Chili3dCore_namespaceObject.XYZ.unitZ, p.x * 1000, p.y * 1000, pipeZ - 140, 15, 140);
            addCone(sprinklerFolder, `Đầu phun sprinkler ${i + 1} — đĩa tán`, "sprinkler", p.x * 1000, p.y * 1000, pipeZ - 190, 75, 18, 50);
        });
        // Pipes: main along the length, branches per sprinkler column, risers to cabinets.
        if (layout.pipes.main > 0) {
            addPipe(sprinklerFolder, "Ống chính DN100 (tham khảo)", [
                0,
                Wmm / 2,
                pipeZ
            ], [
                Lmm,
                Wmm / 2,
                pipeZ
            ], 50);
        }
        const branchXs = [
            ...new Set(layout.sprinklers.map((p)=>Math.round(p.x * 1000)))
        ];
        branchXs.forEach((x, i)=>{
            addPipe(sprinklerFolder, `Ống nhánh DN50 ${i + 1} (tham khảo)`, [
                x,
                0,
                pipeZ
            ], [
                x,
                Wmm,
                pipeZ
            ], 25);
        });
        layout.cabinets.forEach((p, i)=>{
            const x = p.x * 1000;
            addPipe(sprinklerFolder, `Ống nối tủ họng nước ${i + 1} DN65 (tham khảo)`, [
                x,
                270,
                pipeZ
            ], [
                x,
                Wmm / 2,
                pipeZ
            ], 32);
            addPipe(sprinklerFolder, `Ống đứng tủ họng nước ${i + 1} DN65 (tham khảo)`, [
                x,
                270,
                1500
            ], [
                x,
                270,
                pipeZ
            ], 32);
        });
        // Detectors: flat cylinder on the ceiling (smoke white, heat red).
        const detectorMat = layout.detectorKind === "khói" ? "detectorSmoke" : "detectorHeat";
        layout.detectors.forEach((p, i)=>{
            addCylinder(detectorFolder, `Đầu báo ${layout.detectorKind} ${i + 1}`, detectorMat, external_Chili3dCore_namespaceObject.XYZ.unitZ, p.x * 1000, p.y * 1000, Hmm - 60, 55, 60);
        });
        // Emergency lights along the central walkway, below the main pipe.
        layout.emergencyLights.forEach((p, i)=>{
            addBox(lightFolder, `Đèn sự cố ${i + 1}`, "emergency", p.x * 1000 - 150, p.y * 1000 - 40, pipeZ - 280, 300, 80, 120);
        });
        // Portable extinguishers: red cylinder + small nozzle.
        layout.extinguishers.forEach((p, i)=>{
            addCylinder(portableFolder, `Bình chữa cháy ${i + 1}`, "extinguisher", external_Chili3dCore_namespaceObject.XYZ.unitZ, p.x * 1000, p.y * 1000, 0, 80, 450);
            addCylinder(portableFolder, `Bình chữa cháy ${i + 1} — vòi`, "extinguisher", new external_Chili3dCore_namespaceObject.XYZ({
                x: 0.45,
                y: 0,
                z: 0.89
            }), p.x * 1000 + 30, p.y * 1000, 450, 16, 170);
        });
        // Hydrant cabinets against the front wall.
        layout.cabinets.forEach((p, i)=>{
            addBox(portableFolder, `Tủ họng nước ${i + 1}`, "cabinet", p.x * 1000 - 350, 20, 400, 700, 250, 1100);
            addBox(portableFolder, `Tủ họng nước ${i + 1} — cánh tủ`, "cabinetDoor", p.x * 1000 - 300, 270, 500, 600, 20, 900);
        });
        document1.modelManager.addNode(root);
        return root;
    }
    subFolder(document1, parent, name) {
        const folder = new external_Chili3dCore_namespaceObject.FolderNode({
            document: document1,
            name
        });
        parent.add(folder);
        return folder;
    }
    /** Reuse "PCCC — ..." materials by name when they already exist in the document. */ ensureMaterials(document1) {
        const result = {};
        for (const [key, spec] of Object.entries(MATERIALS)){
            let material = document1.modelManager.materials.find((m)=>m.name === spec.name);
            if (!material) {
                material = new external_Chili3dCore_namespaceObject.Material({
                    document: document1,
                    name: spec.name,
                    color: spec.color
                });
                document1.modelManager.materials.push(material);
            }
            material.color = spec.color;
            material.opacity = spec.opacity ?? 1;
            result[key] = material.id;
        }
        return result;
    }
    renderTable(layout) {
        const table = el("table", pccc_module.tp);
        const head = el("tr");
        for (const text of [
            "Thiết bị",
            "Số lượng",
            "Đơn vị",
            "Ghi chú quy cách tham khảo"
        ]){
            head.append(el("th", undefined, text));
        }
        const thead = el("thead");
        thead.append(head);
        const tbody = el("tbody");
        for (const row of layout.rows){
            const tr = el("tr");
            tr.append(el("td", undefined, row.item), el("td", pccc_module.nY, panel_fmt(row.quantity)), el("td", undefined, row.unit), el("td", undefined, row.note));
            tbody.append(tr);
        }
        table.append(thead, tbody);
        this.tableWrap.replaceChildren(table);
    }
    tableText(separator) {
        if (!this.lastLayout) return "";
        const quote = (value)=>separator === "," && /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
        const lines = [
            quote(this.lastTitle),
            [
                "Thiết bị",
                "Số lượng",
                "Đơn vị",
                "Ghi chú quy cách tham khảo"
            ].map(quote).join(separator),
            ...this.lastLayout.rows.map((row)=>[
                    row.item,
                    panel_fmt(row.quantity),
                    row.unit,
                    row.note
                ].map(quote).join(separator)),
            quote(DISCLAIMER)
        ];
        return lines.join("\n");
    }
    async copyTable() {
        const text = this.tableText("\t");
        if (!text) return;
        try {
            await navigator.clipboard.writeText(text);
            this.setStatus("Đã copy bảng khối lượng (dán vào Excel/Sheets được).");
        } catch  {
            const area = el("textarea");
            area.value = text;
            document.body.append(area);
            area.select();
            const ok = document.execCommand("copy");
            area.remove();
            this.setStatus(ok ? "Đã copy bảng khối lượng (dán vào Excel/Sheets được)." : "Không copy được, hãy tải file .csv.", !ok);
        }
    }
    downloadCsv() {
        const text = this.tableText(",");
        if (!text) return;
        // BOM so Excel reads the Vietnamese text correctly.
        const blob = new Blob([
            `\ufeff${text}`
        ], {
            type: "text/csv;charset=utf-8"
        });
        const url = URL.createObjectURL(blob);
        const link = el("a");
        link.href = url;
        link.download = "bang-khoi-luong-pccc.csv";
        link.click();
        URL.revokeObjectURL(url);
        this.setStatus("Đã tải file bang-khoi-luong-pccc.csv.");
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


class PcccCommand {
    async execute(application) {
        new PcccPanel(application).show();
    }
}
PcccCommand = _ts_decorate([
    (0,external_Chili3dCore_namespaceObject.command)({
        key: "pccc.open",
        icon: {
            type: "path",
            value: "icons/pccc.svg"
        },
        helpText: "pccc.description"
    })
], PcccCommand);
const PcccPlugin = {
    commands: [
        PcccCommand
    ],
    ribbons: [
        {
            tabName: "ribbon.tab.plugin",
            groups: [
                {
                    groupName: "ribbon.group.plugin",
                    items: [
                        "pccc.open"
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
                "command.pccc.open": "PCCC",
                "pccc.description": "Vẽ bố trí phòng cháy chữa cháy tham khảo và bảng khối lượng",
                "pccc.title": "PCCC — Phòng cháy chữa cháy"
            }
        },
        {
            language: "en",
            display: "English",
            translation: {
                "command.pccc.open": "Fire Protection (PCCC)",
                "pccc.description": "Draw a reference fire-protection layout with a quantity table",
                "pccc.title": "Fire Protection (PCCC)"
            }
        }
    ]
};
/* export default */ const src = (PcccPlugin);

export default src;
