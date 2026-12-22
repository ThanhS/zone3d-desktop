// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type I18nKeys, type IApplication, PubSub } from "@chili3d/core";
import { build3d } from "./build3d";
import style from "./floorplan.module.css";
import {
    clampOpening,
    type FloorPlan,
    newId,
    type Opening,
    planBounds,
    pointOnWall,
    projectOnWall,
    samplePlan,
    validatePlan,
    type Wall,
    wallFrame,
    wallLength,
} from "./plan";

type Tool = "select" | "wall" | "door" | "window" | "erase";

const STORAGE_KEY = "zone3d-floorplan-2d-plan";
const SNAP = 0.1;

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
    return value.toFixed(2).replace(".", ",");
}

export class FloorPlanPanel {
    private plan: FloorPlan = { version: 1, walls: [], openings: [] };
    private tool: Tool = "wall";
    private dark = false;
    private scale = 42; // px per metre
    private originX = 60;
    private originY = 420;
    private draftStart: { x: number; y: number } | undefined;
    private cursor: { x: number; y: number } | undefined;
    private selectedWallId: string | undefined;
    private selectedOpeningId: string | undefined;
    private drag:
        | { kind: "pan"; startX: number; startY: number; originX: number; originY: number }
        | { kind: "opening"; id: string }
        | { kind: "endpoint"; wallId: string; end: 1 | 2 }
        | undefined;

    private readonly canvas = el("canvas", style.canvas);
    private readonly statusEl = el("div", style.status);
    private readonly toolButtons = new Map<Tool, HTMLButtonElement>();
    private readonly thicknessInput = this.numberInput("110", "10");
    private readonly heightInput = this.numberInput("3.2", "0.1");
    private readonly openingWidthInput = this.numberInput("0.9", "0.05");
    private readonly openingHeightInput = this.numberInput("2.1", "0.05");
    private readonly sillInput = this.numberInput("0.9", "0.05");
    private readonly propsEl = el("div", style.row);

    constructor(private readonly app: IApplication) {
        this.loadAutosave();
    }

    show(): void {
        const tools: [Tool, string][] = [
            ["select", "Chọn / kéo"],
            ["wall", "Vẽ tường"],
            ["door", "Cửa đi"],
            ["window", "Cửa sổ"],
            ["erase", "Xoá"],
        ];
        const toolbar = el("div", style.toolbar);
        for (const [tool, label] of tools) {
            const button = el("button", style.toolButton, label);
            button.onclick = () => this.setTool(tool);
            this.toolButtons.set(tool, button);
            toolbar.append(button);
        }
        const themeButton = el("button", style.toolButton, "Nền đen/trắng");
        themeButton.onclick = () => {
            this.dark = !this.dark;
            this.draw();
        };
        const fitButton = el("button", style.toolButton, "Vừa khung");
        fitButton.onclick = () => this.fitView();
        const sampleButton = el("button", style.toolButton, "Mặt bằng mẫu 5×12");
        sampleButton.onclick = () => {
            this.plan = samplePlan();
            this.selectedWallId = undefined;
            this.selectedOpeningId = undefined;
            this.fitView();
            this.changed("Đã nạp mặt bằng mẫu nhà 5×12 m. Bấm Dựng 3D để xem khối.");
        };
        const clearButton = el("button", style.toolButton, "Xoá hết");
        clearButton.onclick = () => {
            this.plan = { version: 1, walls: [], openings: [] };
            this.draftStart = undefined;
            this.changed("Đã xoá mặt bằng.");
        };
        toolbar.append(themeButton, fitButton, sampleButton, clearButton);

        const buildButton = el("button", style.primaryButton, "Dựng 3D");
        buildButton.onclick = () => this.build();

        const saveButton = el("button", style.button, "Lưu mặt bằng (.json)");
        saveButton.onclick = () => this.saveFile();
        const loadLabel = el("label", style.button, "Mở mặt bằng (.json)");
        const fileInput = el("input");
        fileInput.type = "file";
        fileInput.accept = ".json,application/json";
        fileInput.style.display = "none";
        fileInput.onchange = () => void this.loadFile(fileInput);
        loadLabel.append(fileInput);
        const fileRow = el("div", style.row);
        fileRow.append(saveButton, loadLabel);

        const defaults = el("div", style.row);
        defaults.append(
            this.field("Dày tường mới (mm)", this.thicknessInput),
            this.field("Cao tường mới (m)", this.heightInput),
        );

        const content = el("div", style.container);
        content.append(
            el(
                "p",
                style.note,
                "Vẽ tường: bấm điểm đầu, bấm điểm cuối, vẽ nối tiếp; Esc hoặc bấm đúp để kết thúc. " +
                    "Cửa đi/cửa sổ: chọn công cụ rồi bấm lên đoạn tường. Chọn/kéo: kéo cửa dọc tường, kéo đầu tường để sửa. " +
                    "Lăn chuột để phóng to, kéo nền trống để di chuyển khung nhìn.",
            ),
            toolbar,
            this.canvas,
            defaults,
            el("div", style.sectionTitle, "Thuộc tính đối tượng đang chọn"),
            this.propsEl,
            buildButton,
            fileRow,
            this.statusEl,
            el(
                "p",
                style.note,
                "Mặt bằng tự lưu trong app và lưu được ra file .json để mở lại sửa tiếp. " +
                    "Dựng lại sau khi sửa 2D sẽ thay nhóm 3D cũ của plugin, không chồng bản sao.",
            ),
        );

        this.bindCanvas();
        this.setTool("wall");
        this.renderProps();
        PubSub.default.pub("showFloatPanel", {
            title: "floorplan2d.title" as I18nKeys,
            content,
            width: 720,
            height: 860,
        });
        requestAnimationFrame(() => {
            this.resizeCanvas();
            this.fitView();
        });
    }

    // ---------- tools & state ----------

    private setTool(tool: Tool): void {
        this.tool = tool;
        if (tool !== "wall") this.draftStart = undefined;
        for (const [key, button] of this.toolButtons) {
            button.classList.toggle(style.toolActive, key === tool);
        }
        this.draw();
    }

    private changed(message?: string): void {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.plan));
        } catch {
            // Autosave is best-effort; the .json file is the durable copy.
        }
        if (message) this.setStatus(message);
        this.renderProps();
        this.draw();
    }

    private loadAutosave(): void {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw) as FloorPlan;
                if (parsed && Array.isArray(parsed.walls) && Array.isArray(parsed.openings)) {
                    this.plan = { version: 1, walls: parsed.walls, openings: parsed.openings };
                }
            }
        } catch {
            // Ignore a corrupt autosave and start empty.
        }
    }

    private setStatus(text: string, isError = false): void {
        this.statusEl.textContent = text;
        this.statusEl.classList.toggle(style.statusError, isError);
    }

    private numberInput(value: string, step: string): HTMLInputElement {
        const input = el("input", style.input);
        input.type = "number";
        input.min = "0";
        input.step = step;
        input.value = value;
        return input;
    }

    private field(label: string, control: HTMLElement): HTMLLabelElement {
        const wrap = el("label", style.field);
        wrap.append(el("span", style.fieldLabel, label), control);
        return wrap;
    }

    private parse(input: HTMLInputElement, fallback: number): number {
        const value = Number(input.value.replace(",", "."));
        return Number.isFinite(value) && value > 0 ? value : fallback;
    }

    // ---------- coordinates ----------

    private toPlan(event: PointerEvent): { x: number; y: number } {
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: (event.clientX - rect.left - this.originX) / this.scale,
            y: (this.originY - (event.clientY - rect.top)) / this.scale,
        };
    }

    private toPx(x: number, y: number): { x: number; y: number } {
        return { x: this.originX + x * this.scale, y: this.originY - y * this.scale };
    }

    private snap(point: { x: number; y: number }): { x: number; y: number } {
        for (const wall of this.plan.walls) {
            for (const end of [
                { x: wall.x1, y: wall.y1 },
                { x: wall.x2, y: wall.y2 },
            ]) {
                if (Math.hypot(point.x - end.x, point.y - end.y) < 0.3) return { ...end };
            }
        }
        return {
            x: Math.round(point.x / SNAP) * SNAP,
            y: Math.round(point.y / SNAP) * SNAP,
        };
    }

    private fitView(): void {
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

    private resizeCanvas(): void {
        const ratio = window.devicePixelRatio || 1;
        this.canvas.width = Math.max(300, this.canvas.clientWidth) * ratio;
        this.canvas.height = Math.max(300, this.canvas.clientHeight) * ratio;
    }

    // ---------- canvas interaction ----------

    private bindCanvas(): void {
        this.canvas.tabIndex = 0;
        this.canvas.addEventListener("pointerdown", (event) => this.onPointerDown(event));
        this.canvas.addEventListener("pointermove", (event) => this.onPointerMove(event));
        this.canvas.addEventListener("pointerup", () => {
            this.drag = undefined;
        });
        this.canvas.addEventListener("dblclick", () => {
            this.draftStart = undefined;
            this.draw();
        });
        this.canvas.addEventListener("wheel", (event) => {
            event.preventDefault();
            const before = this.toPlan(event as unknown as PointerEvent);
            this.scale = Math.min(220, Math.max(6, this.scale * (event.deltaY < 0 ? 1.12 : 0.89)));
            const rect = this.canvas.getBoundingClientRect();
            this.originX = event.clientX - rect.left - before.x * this.scale;
            this.originY = event.clientY - rect.top + before.y * this.scale;
            this.draw();
        });
        this.canvas.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                this.draftStart = undefined;
                this.draw();
            }
            if ((event.key === "Delete" || event.key === "Backspace") && this.tool === "select") {
                this.deleteSelected();
            }
        });
    }

    private nearestWall(point: { x: number; y: number }): { wall: Wall; offset: number; distance: number } | undefined {
        let best: { wall: Wall; offset: number; distance: number } | undefined;
        for (const wall of this.plan.walls) {
            const projected = projectOnWall(wall, point.x, point.y);
            if (!best || projected.distance < best.distance) {
                best = { wall, offset: projected.offset, distance: projected.distance };
            }
        }
        return best && best.distance < Math.max(0.35, 14 / this.scale) ? best : undefined;
    }

    private openingAt(point: { x: number; y: number }): Opening | undefined {
        for (const opening of this.plan.openings) {
            const wall = this.plan.walls.find((w) => w.id === opening.wallId);
            if (!wall) continue;
            const projected = projectOnWall(wall, point.x, point.y);
            if (
                projected.distance < Math.max(0.35, 14 / this.scale) &&
                Math.abs(projected.offset - opening.offset) <= opening.width / 2 + 0.1
            ) {
                return opening;
            }
        }
        return undefined;
    }

    private onPointerDown(event: PointerEvent): void {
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
                    const wall: Wall = {
                        id: newId("wall"),
                        x1: this.draftStart.x,
                        y1: this.draftStart.y,
                        x2: end.x,
                        y2: end.y,
                        thickness: this.parse(this.thicknessInput, 110) / 1000,
                        height: this.parse(this.heightInput, 3.2),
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
                sill: isDoor ? 0 : 0.9,
            });
            this.plan.openings.push(opening);
            this.selectedOpeningId = opening.id;
            this.selectedWallId = undefined;
            this.changed(
                isDoor
                    ? "Đã đặt cửa đi. Kéo bằng công cụ Chọn/kéo hoặc sửa kích thước ở dưới."
                    : "Đã đặt cửa sổ. Kéo bằng công cụ Chọn/kéo hoặc sửa kích thước ở dưới.",
            );
            return;
        }

        if (this.tool === "erase") {
            const opening = this.openingAt(raw);
            if (opening) {
                this.plan.openings = this.plan.openings.filter((o) => o.id !== opening.id);
                this.changed("Đã xoá cửa.");
                return;
            }
            const hit = this.nearestWall(raw);
            if (hit) {
                this.plan.walls = this.plan.walls.filter((w) => w.id !== hit.wall.id);
                this.plan.openings = this.plan.openings.filter((o) => o.wallId !== hit.wall.id);
                this.changed("Đã xoá đoạn tường và các cửa trên nó.");
            }
            return;
        }

        // Select tool.
        const opening = this.openingAt(raw);
        if (opening) {
            this.selectedOpeningId = opening.id;
            this.selectedWallId = undefined;
            this.drag = { kind: "opening", id: opening.id };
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
                this.drag = { kind: "endpoint", wallId: hit.wall.id, end: d1 <= d2 ? 1 : 2 };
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
            originY: this.originY,
        };
        this.changed();
    }

    private orthogonal(start: { x: number; y: number }, point: { x: number; y: number }): { x: number; y: number } {
        const dx = point.x - start.x;
        const dy = point.y - start.y;
        if (Math.abs(dy) < 0.25 && Math.abs(dx) > Math.abs(dy)) return { x: point.x, y: start.y };
        if (Math.abs(dx) < 0.25 && Math.abs(dy) > Math.abs(dx)) return { x: start.x, y: point.y };
        return point;
    }

    private onPointerMove(event: PointerEvent): void {
        const raw = this.toPlan(event);
        this.cursor = this.snap(raw);
        if (this.drag?.kind === "pan") {
            this.originX = this.drag.originX + (event.clientX - this.drag.startX);
            this.originY = this.drag.originY + (event.clientY - this.drag.startY);
        } else if (this.drag?.kind === "opening") {
            const opening = this.plan.openings.find((o) => o.id === (this.drag as { id: string }).id);
            const wall = opening && this.plan.walls.find((w) => w.id === opening.wallId);
            if (opening && wall) {
                opening.offset = clampOpening(wall, {
                    ...opening,
                    offset: projectOnWall(wall, raw.x, raw.y).offset,
                }).offset;
            }
        } else if (this.drag?.kind === "endpoint") {
            const drag = this.drag;
            const wall = this.plan.walls.find((w) => w.id === drag.wallId);
            if (wall) {
                const point = this.snap(raw);
                if (drag.end === 1) {
                    wall.x1 = point.x;
                    wall.y1 = point.y;
                } else {
                    wall.x2 = point.x;
                    wall.y2 = point.y;
                }
                for (const opening of this.plan.openings.filter((o) => o.wallId === wall.id)) {
                    opening.offset = clampOpening(wall, opening).offset;
                }
            }
        }
        this.draw();
    }

    private deleteSelected(): void {
        if (this.selectedOpeningId) {
            this.plan.openings = this.plan.openings.filter((o) => o.id !== this.selectedOpeningId);
            this.selectedOpeningId = undefined;
            this.changed("Đã xoá cửa đang chọn.");
        } else if (this.selectedWallId) {
            this.plan.openings = this.plan.openings.filter((o) => o.wallId !== this.selectedWallId);
            this.plan.walls = this.plan.walls.filter((w) => w.id !== this.selectedWallId);
            this.selectedWallId = undefined;
            this.changed("Đã xoá tường đang chọn.");
        }
    }

    // ---------- properties ----------

    private renderProps(): void {
        const wall = this.plan.walls.find((w) => w.id === this.selectedWallId);
        const opening = this.plan.openings.find((o) => o.id === this.selectedOpeningId);
        this.propsEl.replaceChildren();
        if (opening) {
            this.openingWidthInput.value = String(opening.width);
            this.openingHeightInput.value = String(opening.height);
            this.sillInput.value = String(opening.sill);
            const apply = () => {
                opening.width = this.parse(this.openingWidthInput, opening.width);
                opening.height = this.parse(this.openingHeightInput, opening.height);
                opening.sill = opening.kind === "door" ? 0 : Math.max(0, Number(this.sillInput.value) || 0);
                const owner = this.plan.walls.find((w) => w.id === opening.wallId);
                if (owner) opening.offset = clampOpening(owner, opening).offset;
                this.changed();
            };
            for (const input of [this.openingWidthInput, this.openingHeightInput, this.sillInput]) {
                input.onchange = apply;
            }
            this.propsEl.append(
                this.field(opening.kind === "door" ? "Rộng cửa đi (m)" : "Rộng cửa sổ (m)", this.openingWidthInput),
                this.field("Cao cửa (m)", this.openingHeightInput),
            );
            if (opening.kind === "window") {
                this.propsEl.append(this.field("Cao độ bệ cửa sổ (m)", this.sillInput));
            }
            return;
        }
        if (wall) {
            const thickness = this.numberInput(String(Math.round(wall.thickness * 1000)), "10");
            const height = this.numberInput(String(wall.height), "0.1");
            const apply = () => {
                wall.thickness = this.parse(thickness, wall.thickness * 1000) / 1000;
                wall.height = this.parse(height, wall.height);
                this.changed();
            };
            thickness.onchange = apply;
            height.onchange = apply;
            this.propsEl.append(
                el("p", style.note, `Tường dài ${fmt(wallLength(wall))} m`),
                this.field("Dày tường (mm)", thickness),
                this.field("Cao tường (m)", height),
            );
            return;
        }
        this.propsEl.append(
            el("p", style.note, "Chưa chọn đối tượng. Dùng công cụ Chọn/kéo rồi bấm lên tường hoặc cửa."),
        );
    }

    // ---------- drawing ----------

    private draw(): void {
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
        for (let x = x0; x <= x1; x++) {
            const p = this.toPx(x, 0);
            ctx.moveTo(p.x, 0);
            ctx.lineTo(p.x, height);
        }
        for (let y = y0; y <= y1; y++) {
            const p = this.toPx(0, y);
            ctx.moveTo(0, p.y);
            ctx.lineTo(width, p.y);
        }
        ctx.stroke();

        for (const wall of this.plan.walls) this.drawWall(ctx, wall);
        for (const opening of this.plan.openings) this.drawOpening(ctx, opening);

        if (this.draftStart && this.cursor) {
            const end = this.orthogonal(this.draftStart, this.cursor);
            const a = this.toPx(this.draftStart.x, this.draftStart.y);
            const b = this.toPx(end.x, end.y);
            ctx.strokeStyle = "#0284c7";
            ctx.lineWidth = 3;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            ctx.setLineDash([]);
            const length = Math.hypot(end.x - this.draftStart.x, end.y - this.draftStart.y);
            this.label(ctx, `${fmt(length)} m`, (a.x + b.x) / 2, (a.y + b.y) / 2 - 10, "#0284c7");
        }
    }

    private label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string): void {
        ctx.font = "600 13px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = this.dark ? "#111827" : "#ffffff";
        const w = ctx.measureText(text).width + 8;
        ctx.fillRect(x - w / 2, y - 11, w, 17);
        ctx.fillStyle = color;
        ctx.fillText(text, x, y + 2);
    }

    private drawWall(ctx: CanvasRenderingContext2D, wall: Wall): void {
        const { px, py } = wallFrame(wall);
        const half = wall.thickness / 2;
        const corners = [
            { x: wall.x1 + px * half, y: wall.y1 + py * half },
            { x: wall.x2 + px * half, y: wall.y2 + py * half },
            { x: wall.x2 - px * half, y: wall.y2 - py * half },
            { x: wall.x1 - px * half, y: wall.y1 - py * half },
        ].map((p) => this.toPx(p.x, p.y));
        const selected = wall.id === this.selectedWallId;
        ctx.beginPath();
        corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath();
        ctx.fillStyle = selected ? "#7dd3fc" : this.dark ? "#e5e7eb" : "#1f2937";
        ctx.fill();
        const mid = this.toPx((wall.x1 + wall.x2) / 2, (wall.y1 + wall.y2) / 2);
        this.label(ctx, `${fmt(wallLength(wall))} m`, mid.x, mid.y - 10, this.dark ? "#f9fafb" : "#111827");
        if (selected) {
            for (const end of [
                { x: wall.x1, y: wall.y1 },
                { x: wall.x2, y: wall.y2 },
            ]) {
                const p = this.toPx(end.x, end.y);
                ctx.beginPath();
                ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
                ctx.fillStyle = "#0284c7";
                ctx.fill();
            }
        }
    }

    private drawOpening(ctx: CanvasRenderingContext2D, opening: Opening): void {
        const wall = this.plan.walls.find((w) => w.id === opening.wallId);
        if (!wall) return;
        const { ux, uy, px, py } = wallFrame(wall);
        const centre = pointOnWall(wall, opening.offset);
        const halfW = opening.width / 2;
        const halfT = wall.thickness / 2 + 0.03;
        const corners = [
            { x: centre.x - ux * halfW + px * halfT, y: centre.y - uy * halfW + py * halfT },
            { x: centre.x + ux * halfW + px * halfT, y: centre.y + uy * halfW + py * halfT },
            { x: centre.x + ux * halfW - px * halfT, y: centre.y + uy * halfW - py * halfT },
            { x: centre.x - ux * halfW - px * halfT, y: centre.y - uy * halfW - py * halfT },
        ].map((p) => this.toPx(p.x, p.y));
        const selected = opening.id === this.selectedOpeningId;
        ctx.beginPath();
        corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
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

    private build(): void {
        const document = this.app.activeView?.document;
        if (!document) {
            this.setStatus("Chưa có tài liệu nào đang mở. Hãy tạo/mở một bản vẽ trước rồi bấm Dựng 3D.", true);
            return;
        }
        const error = validatePlan(this.plan);
        if (error) {
            this.setStatus(error, true);
            return;
        }
        try {
            build3d(this.app, document, this.plan);
            this.setStatus(
                `Đã dựng 3D: ${this.plan.walls.length} đoạn tường, ${this.plan.openings.length} cửa. ` +
                    "Sửa mặt bằng 2D rồi bấm Dựng 3D lại, nhóm cũ sẽ được thay thế.",
            );
        } catch (e) {
            this.setStatus(`Không dựng được 3D: ${(e as Error).message}`, true);
        }
    }

    private saveFile(): void {
        const blob = new Blob([JSON.stringify(this.plan, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = el("a");
        link.href = url;
        link.download = "mat-bang-2d.json";
        link.click();
        URL.revokeObjectURL(url);
        this.setStatus("Đã lưu file mat-bang-2d.json. Mở lại bằng nút Mở mặt bằng (.json).");
    }

    private async loadFile(input: HTMLInputElement): Promise<void> {
        const file = input.files?.[0];
        input.value = "";
        if (!file) return;
        try {
            const parsed = JSON.parse(await file.text()) as FloorPlan;
            if (!parsed || !Array.isArray(parsed.walls) || !Array.isArray(parsed.openings)) {
                throw new Error("File không đúng định dạng mặt bằng 2D của plugin");
            }
            this.plan = { version: 1, walls: parsed.walls, openings: parsed.openings };
            this.selectedWallId = undefined;
            this.selectedOpeningId = undefined;
            this.fitView();
            this.changed(`Đã mở mặt bằng: ${this.plan.walls.length} đoạn tường, ${this.plan.openings.length} cửa.`);
        } catch (e) {
            this.setStatus(`Không mở được file: ${(e as Error).message}`, true);
        }
    }
}
