// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    EditableShapeNode,
    FolderNode,
    type I18nKeys,
    type IApplication,
    type IDocument,
    Material,
    Plane,
    PubSub,
    Transaction,
    XYZ,
} from "@chili3d/core";
import {
    computeLayout,
    type PcccInput,
    type PcccLayout,
    SPACE_LABELS,
    type SpaceType,
    validateInput,
} from "./layout";
import style from "./pccc.module.css";

const DISCLAIMER =
    "Bố trí tham khảo, cần kiểm tra theo TCVN hiện hành và thẩm duyệt PCCC trước khi thi công.";
const MAX_NODES = 4000;

function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    text?: string,
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function fmt(value: number): string {
    return String(Math.round(value * 100) / 100).replace(".", ",");
}

type MaterialKey =
    | "floor"
    | "wall"
    | "door"
    | "sprinkler"
    | "detectorSmoke"
    | "detectorHeat"
    | "exit"
    | "emergency"
    | "extinguisher"
    | "cabinet"
    | "cabinetDoor"
    | "pipe";

const MATERIALS: Record<MaterialKey, { name: string; color: number; opacity?: number }> = {
    floor: { name: "PCCC — sàn khung tham chiếu", color: 0xb8bcc2 },
    wall: { name: "PCCC — tường khung tham chiếu (mờ)", color: 0x9fc3e0, opacity: 0.25 },
    door: { name: "PCCC — cửa thoát hiểm (mờ)", color: 0x2e9e5b, opacity: 0.45 },
    sprinkler: { name: "PCCC — đầu phun sprinkler", color: 0xd7263d },
    detectorSmoke: { name: "PCCC — đầu báo khói", color: 0xf2f2f2 },
    detectorHeat: { name: "PCCC — đầu báo nhiệt", color: 0xc0392b },
    exit: { name: "PCCC — đèn EXIT", color: 0x16a34a },
    emergency: { name: "PCCC — đèn sự cố", color: 0xf5c518 },
    extinguisher: { name: "PCCC — bình chữa cháy", color: 0xd7263d },
    cabinet: { name: "PCCC — tủ họng nước", color: 0xb91c1c },
    cabinetDoor: { name: "PCCC — cánh tủ họng nước", color: 0xf3d9d7 },
    pipe: { name: "PCCC — ống chữa cháy", color: 0xc62828 },
};

export class PcccPanel {
    private readonly lengthInput: HTMLInputElement;
    private readonly widthInput: HTMLInputElement;
    private readonly heightInput: HTMLInputElement;
    private readonly typeSelect: HTMLSelectElement;
    private readonly doorsInput: HTMLInputElement;
    private readonly sprinklerInput: HTMLInputElement;
    private readonly hydrantInput: HTMLInputElement;
    private readonly statusEl: HTMLDivElement;
    private readonly assumptionsEl: HTMLUListElement;
    private readonly tableWrap: HTMLDivElement;
    private readonly copyButton: HTMLButtonElement;
    private readonly csvButton: HTMLButtonElement;

    private lastLayout: PcccLayout | undefined;
    private lastTitle = "";

    constructor(private readonly app: IApplication) {
        this.lengthInput = this.numberInput("20", "0.5");
        this.widthInput = this.numberInput("12", "0.5");
        this.heightInput = this.numberInput("3.5", "0.1");
        this.typeSelect = el("select", style.input);
        for (const [value, label] of Object.entries(SPACE_LABELS)) {
            const option = el("option", undefined, label);
            option.value = value;
            this.typeSelect.append(option);
        }
        this.doorsInput = this.numberInput("2", "1");
        this.sprinklerInput = this.checkbox(true);
        this.hydrantInput = this.checkbox(true);
        this.statusEl = el("div", style.status);
        this.assumptionsEl = el("ul", style.assumptions);
        this.tableWrap = el("div", style.tableWrap);
        this.copyButton = el("button", style.button, "Copy bảng khối lượng");
        this.csvButton = el("button", style.button, "Tải file .csv");
        this.copyButton.disabled = true;
        this.csvButton.disabled = true;
    }

    show(): void {
        const drawButton = el("button", style.primaryButton, "Vẽ bố trí PCCC");
        drawButton.onclick = () => this.draw();
        this.copyButton.onclick = () => void this.copyTable();
        this.csvButton.onclick = () => this.downloadCsv();
        for (const control of [
            this.lengthInput,
            this.widthInput,
            this.heightInput,
            this.typeSelect,
            this.doorsInput,
            this.sprinklerInput,
            this.hydrantInput,
        ]) {
            control.onchange = () => this.renderAssumptions();
        }

        const actions = el("div", style.actions);
        actions.append(this.copyButton, this.csvButton);

        const content = el("div", style.container);
        content.append(
            el("p", style.note, DISCLAIMER),
            this.field("Dài (m) — theo trục X", this.lengthInput),
            this.field("Rộng (m) — theo trục Y", this.widthInput),
            this.field("Cao trần (m)", this.heightInput),
            this.field("Loại không gian", this.typeSelect),
            this.field("Số cửa thoát hiểm (1–4, trên tường dài phía trước)", this.doorsInput),
            this.checkField("Có hệ sprinkler (đầu phun + ống nhánh)", this.sprinklerInput),
            this.checkField("Có họng nước chữa cháy (tủ + ống đứng)", this.hydrantInput),
            drawButton,
            this.statusEl,
            el("div", style.paramsTitle, "Bảng khối lượng"),
            this.tableWrap,
            actions,
            el("div", style.paramsTitle, "Giả định khoảng cách đã dùng"),
            this.assumptionsEl,
            el("p", style.note, DISCLAIMER),
        );
        this.tableWrap.append(
            el("p", style.note, "Chưa vẽ. Bấm “Vẽ bố trí PCCC” để tạo bố trí và bảng khối lượng."),
        );
        this.renderAssumptions();

        PubSub.default.pub("showFloatPanel", {
            title: "pccc.title" as I18nKeys,
            content,
            width: 480,
            height: 760,
        });
    }

    private numberInput(value: string, step: string): HTMLInputElement {
        const input = el("input", style.input);
        input.type = "number";
        input.min = "0";
        input.step = step;
        input.value = value;
        return input;
    }

    private checkbox(checked: boolean): HTMLInputElement {
        const input = el("input", style.checkbox);
        input.type = "checkbox";
        input.checked = checked;
        return input;
    }

    private field(label: string, control: HTMLElement): HTMLLabelElement {
        const wrap = el("label", style.field);
        wrap.append(el("span", style.fieldLabel, label), control);
        return wrap;
    }

    private checkField(label: string, control: HTMLInputElement): HTMLLabelElement {
        const wrap = el("label", style.checkField);
        wrap.append(control, el("span", style.fieldLabel, label));
        return wrap;
    }

    private setStatus(text: string, isError = false): void {
        this.statusEl.textContent = text;
        this.statusEl.classList.toggle(style.statusError, isError);
    }

    private parseNumber(input: HTMLInputElement): number {
        return Number(input.value.replace(",", "."));
    }

    private readInput(): PcccInput {
        return {
            length: this.parseNumber(this.lengthInput),
            width: this.parseNumber(this.widthInput),
            height: this.parseNumber(this.heightInput),
            type: this.typeSelect.value as SpaceType,
            doors: this.parseNumber(this.doorsInput),
            sprinkler: this.sprinklerInput.checked,
            hydrant: this.hydrantInput.checked,
        };
    }

    private renderAssumptions(): void {
        const input = this.readInput();
        const assumptions = validateInput(input)
            ? computeLayout({ ...input, length: 20, width: 12, height: 3.5, doors: 2 }).assumptions
            : computeLayout(input).assumptions;
        this.assumptionsEl.replaceChildren(...assumptions.map((a) => el("li", undefined, a)));
    }

    private draw(): void {
        const document: IDocument | undefined = this.app.activeView?.document;
        if (!document) {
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
            this.setStatus(
                `Phòng quá lớn cho một lần vẽ (~${layout.estimatedNodes} đối tượng). Hãy chia nhỏ không gian rồi vẽ từng phần.`,
                true,
            );
            return;
        }

        const title =
            `PCCC — ${SPACE_LABELS[input.type]} ` +
            `${fmt(input.length)}x${fmt(input.width)}x${fmt(input.height)}m`;
        try {
            let folder: FolderNode | undefined;
            Transaction.execute(document, "Vẽ bố trí PCCC", () => {
                folder = this.build(document, layout, title);
            });
            if (!folder) throw new Error("Không tạo được thư mục PCCC");
            document.selection.setSelectedNodes([folder], false);
            document.visual.update();
            this.lastLayout = layout;
            this.lastTitle = title;
            this.renderTable(layout);
            this.renderAssumptions();
            this.copyButton.disabled = false;
            this.csvButton.disabled = false;
            this.setStatus(
                `Đã vẽ "${title}" (${fmt(layout.area)} m2): ` +
                    `${layout.sprinklers.length} đầu sprinkler, ${layout.detectors.length} đầu báo ${layout.detectorKind}, ` +
                    `${layout.exitLights.length} đèn EXIT, ${layout.emergencyLights.length} đèn sự cố, ` +
                    `${layout.extinguishers.length} bình chữa cháy` +
                    (input.hydrant ? `, ${layout.cabinets.length} tủ họng nước` : "") +
                    `. ${DISCLAIMER}`,
            );
        } catch (e) {
            this.setStatus(`Không vẽ được: ${(e as Error).message}`, true);
        }
    }

    /** Build the whole layout inside the caller's Transaction. Units: mm. */
    private build(document: IDocument, layout: PcccLayout, title: string): FolderNode {
        const factory = this.app.shapeProvider.factory;
        const { length: L, width: W, height: H } = layout.input;
        const Lmm = L * 1000;
        const Wmm = W * 1000;
        const Hmm = H * 1000;
        const pipeZ = Math.max(Hmm - 200, 1800);
        const mats = this.ensureMaterials(document);

        const root = new FolderNode({ document, name: title });
        const frame = this.subFolder(document, root, "Khung tham chiếu (sàn + tường thấp mờ)");
        const sprinklerFolder = this.subFolder(document, root, "Sprinkler + ống chữa cháy");
        const detectorFolder = this.subFolder(document, root, `Đầu báo ${layout.detectorKind}`);
        const lightFolder = this.subFolder(document, root, "Đèn EXIT + đèn sự cố");
        const portableFolder = this.subFolder(document, root, "Bình chữa cháy + tủ họng nước");

        const addBox = (
            folder: FolderNode,
            name: string,
            mat: MaterialKey,
            x: number,
            y: number,
            z: number,
            dx: number,
            dy: number,
            dz: number,
        ) => {
            const plane = new Plane({
                origin: new XYZ({ x, y, z }),
                normal: XYZ.unitZ,
                xvec: XYZ.unitX,
            });
            const shape = factory.box(plane, dx, dy, dz);
            if (!shape.isOk) throw new Error(shape.error);
            folder.add(new EditableShapeNode({ document, name, shape: shape.value, materialId: mats[mat] }));
        };
        const addCylinder = (
            folder: FolderNode,
            name: string,
            mat: MaterialKey,
            normal: XYZ,
            cx: number,
            cy: number,
            cz: number,
            radius: number,
            dz: number,
        ) => {
            const shape = factory.cylinder(normal, new XYZ({ x: cx, y: cy, z: cz }), radius, dz);
            if (!shape.isOk) throw new Error(shape.error);
            folder.add(new EditableShapeNode({ document, name, shape: shape.value, materialId: mats[mat] }));
        };
        const addCone = (
            folder: FolderNode,
            name: string,
            mat: MaterialKey,
            cx: number,
            cy: number,
            cz: number,
            radius: number,
            radiusUp: number,
            dz: number,
        ) => {
            const shape = factory.cone(XYZ.unitZ, new XYZ({ x: cx, y: cy, z: cz }), radius, radiusUp, dz);
            if (!shape.isOk) throw new Error(shape.error);
            folder.add(new EditableShapeNode({ document, name, shape: shape.value, materialId: mats[mat] }));
        };
        /** Axis-aligned pipe between two points (mm). */
        const addPipe = (
            folder: FolderNode,
            name: string,
            from: [number, number, number],
            to: [number, number, number],
            radius: number,
        ) => {
            const dx = to[0] - from[0];
            const dy = to[1] - from[1];
            const dz = to[2] - from[2];
            const length = Math.hypot(dx, dy, dz);
            if (length < 1) return;
            const normal = new XYZ({ x: dx / length, y: dy / length, z: dz / length });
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
        layout.doorXs.forEach((x, i) => {
            addBox(
                frame,
                `Cửa thoát hiểm ${i + 1} (vị trí tham khảo)`,
                "door",
                x * 1000 - 500,
                -40,
                0,
                1000,
                80,
                2100,
            );
            addBox(lightFolder, `Đèn EXIT ${i + 1}`, "exit", x * 1000 - 350, 60, exitZ, 700, 60, 220);
        });

        // Sprinkler heads: stem cylinder + deflector cone under the branch pipe.
        layout.sprinklers.forEach((p, i) => {
            addCylinder(
                sprinklerFolder,
                `Đầu phun sprinkler ${i + 1} — thân`,
                "sprinkler",
                XYZ.unitZ,
                p.x * 1000,
                p.y * 1000,
                pipeZ - 140,
                15,
                140,
            );
            addCone(
                sprinklerFolder,
                `Đầu phun sprinkler ${i + 1} — đĩa tán`,
                "sprinkler",
                p.x * 1000,
                p.y * 1000,
                pipeZ - 190,
                75,
                18,
                50,
            );
        });

        // Pipes: main along the length, branches per sprinkler column, risers to cabinets.
        if (layout.pipes.main > 0) {
            addPipe(
                sprinklerFolder,
                "Ống chính DN100 (tham khảo)",
                [0, Wmm / 2, pipeZ],
                [Lmm, Wmm / 2, pipeZ],
                50,
            );
        }
        const branchXs = [...new Set(layout.sprinklers.map((p) => Math.round(p.x * 1000)))];
        branchXs.forEach((x, i) => {
            addPipe(
                sprinklerFolder,
                `Ống nhánh DN50 ${i + 1} (tham khảo)`,
                [x, 0, pipeZ],
                [x, Wmm, pipeZ],
                25,
            );
        });
        layout.cabinets.forEach((p, i) => {
            const x = p.x * 1000;
            addPipe(
                sprinklerFolder,
                `Ống nối tủ họng nước ${i + 1} DN65 (tham khảo)`,
                [x, 270, pipeZ],
                [x, Wmm / 2, pipeZ],
                32,
            );
            addPipe(
                sprinklerFolder,
                `Ống đứng tủ họng nước ${i + 1} DN65 (tham khảo)`,
                [x, 270, 1500],
                [x, 270, pipeZ],
                32,
            );
        });

        // Detectors: flat cylinder on the ceiling (smoke white, heat red).
        const detectorMat: MaterialKey = layout.detectorKind === "khói" ? "detectorSmoke" : "detectorHeat";
        layout.detectors.forEach((p, i) => {
            addCylinder(
                detectorFolder,
                `Đầu báo ${layout.detectorKind} ${i + 1}`,
                detectorMat,
                XYZ.unitZ,
                p.x * 1000,
                p.y * 1000,
                Hmm - 60,
                55,
                60,
            );
        });

        // Emergency lights along the central walkway, below the main pipe.
        layout.emergencyLights.forEach((p, i) => {
            addBox(
                lightFolder,
                `Đèn sự cố ${i + 1}`,
                "emergency",
                p.x * 1000 - 150,
                p.y * 1000 - 40,
                pipeZ - 280,
                300,
                80,
                120,
            );
        });

        // Portable extinguishers: red cylinder + small nozzle.
        layout.extinguishers.forEach((p, i) => {
            addCylinder(
                portableFolder,
                `Bình chữa cháy ${i + 1}`,
                "extinguisher",
                XYZ.unitZ,
                p.x * 1000,
                p.y * 1000,
                0,
                80,
                450,
            );
            addCylinder(
                portableFolder,
                `Bình chữa cháy ${i + 1} — vòi`,
                "extinguisher",
                new XYZ({ x: 0.45, y: 0, z: 0.89 }),
                p.x * 1000 + 30,
                p.y * 1000,
                450,
                16,
                170,
            );
        });

        // Hydrant cabinets against the front wall.
        layout.cabinets.forEach((p, i) => {
            addBox(
                portableFolder,
                `Tủ họng nước ${i + 1}`,
                "cabinet",
                p.x * 1000 - 350,
                20,
                400,
                700,
                250,
                1100,
            );
            addBox(
                portableFolder,
                `Tủ họng nước ${i + 1} — cánh tủ`,
                "cabinetDoor",
                p.x * 1000 - 300,
                270,
                500,
                600,
                20,
                900,
            );
        });

        document.modelManager.addNode(root);
        return root;
    }

    private subFolder(document: IDocument, parent: FolderNode, name: string): FolderNode {
        const folder = new FolderNode({ document, name });
        parent.add(folder);
        return folder;
    }

    /** Reuse "PCCC — ..." materials by name when they already exist in the document. */
    private ensureMaterials(document: IDocument): Record<MaterialKey, string> {
        const result = {} as Record<MaterialKey, string>;
        for (const [key, spec] of Object.entries(MATERIALS) as [
            MaterialKey,
            (typeof MATERIALS)[MaterialKey],
        ][]) {
            let material = document.modelManager.materials.find((m) => m.name === spec.name);
            if (!material) {
                material = new Material({ document, name: spec.name, color: spec.color });
                document.modelManager.materials.push(material);
            }
            material.color = spec.color;
            material.opacity = spec.opacity ?? 1;
            result[key] = material.id;
        }
        return result;
    }

    private renderTable(layout: PcccLayout): void {
        const table = el("table", style.table);
        const head = el("tr");
        for (const text of ["Thiết bị", "Số lượng", "Đơn vị", "Ghi chú quy cách tham khảo"]) {
            head.append(el("th", undefined, text));
        }
        const thead = el("thead");
        thead.append(head);
        const tbody = el("tbody");
        for (const row of layout.rows) {
            const tr = el("tr");
            tr.append(
                el("td", undefined, row.item),
                el("td", style.qty, fmt(row.quantity)),
                el("td", undefined, row.unit),
                el("td", undefined, row.note),
            );
            tbody.append(tr);
        }
        table.append(thead, tbody);
        this.tableWrap.replaceChildren(table);
    }

    private tableText(separator: "\t" | ","): string {
        if (!this.lastLayout) return "";
        const quote = (value: string) =>
            separator === "," && /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
        const lines = [
            quote(this.lastTitle),
            ["Thiết bị", "Số lượng", "Đơn vị", "Ghi chú quy cách tham khảo"].map(quote).join(separator),
            ...this.lastLayout.rows.map((row) =>
                [row.item, fmt(row.quantity), row.unit, row.note].map(quote).join(separator),
            ),
            quote(DISCLAIMER),
        ];
        return lines.join("\n");
    }

    private async copyTable(): Promise<void> {
        const text = this.tableText("\t");
        if (!text) return;
        try {
            await navigator.clipboard.writeText(text);
            this.setStatus("Đã copy bảng khối lượng (dán vào Excel/Sheets được).");
        } catch {
            const area = el("textarea");
            area.value = text;
            document.body.append(area);
            area.select();
            const ok = document.execCommand("copy");
            area.remove();
            this.setStatus(
                ok
                    ? "Đã copy bảng khối lượng (dán vào Excel/Sheets được)."
                    : "Không copy được, hãy tải file .csv.",
                !ok,
            );
        }
    }

    private downloadCsv(): void {
        const text = this.tableText(",");
        if (!text) return;
        // BOM so Excel reads the Vietnamese text correctly.
        const blob = new Blob([`\ufeff${text}`], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = el("a");
        link.href = url;
        link.download = "bang-khoi-luong-pccc.csv";
        link.click();
        URL.revokeObjectURL(url);
        this.setStatus("Đã tải file bang-khoi-luong-pccc.csv.");
    }
}
