// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    type I18nKeys,
    type IApplication,
    type IDocument,
    type INode,
    Material,
    PubSub,
    Transaction,
    XY,
} from "@chili3d/core";
import style from "./material-library.module.css";

interface LibraryItem {
    name: string;
    fileName: string;
    size: number;
}

interface LibraryGroup {
    key: string;
    label: string;
    dirName: string | null;
    count: number;
    items: LibraryItem[];
}

interface LibraryResult {
    root: string;
    groups: LibraryGroup[];
    total: number;
}

interface ImageResult {
    dataUrl: string;
    texturePath?: string;
}

type BridgeResult<T> = { ok: boolean; data?: T; error?: string };

interface MaterialLibraryBridge {
    list: (options: { root: string }) => Promise<BridgeResult<LibraryResult>>;
    image: (options: {
        root: string;
        group: string;
        fileName: string;
        kind: "thumb" | "texture";
    }) => Promise<BridgeResult<ImageResult>>;
}

const ROOT_STORAGE_KEY = "material-library.root";
const DEFAULT_ROOT = "D:\\Kho Zone 3D";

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

function normalizeText(value: string): string {
    return value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .toLowerCase();
}

/** Nodes that can take a material: the selection plus folder descendants. */
function materialTargets(nodes: INode[]): { materialId: string | string[]; name: string }[] {
    const targets: { materialId: string | string[]; name: string }[] = [];
    const visit = (node: INode) => {
        if ("materialId" in node) {
            targets.push(node as { materialId: string | string[]; name: string });
        }
        let child = (node as { firstChild?: INode }).firstChild;
        while (child) {
            visit(child);
            child = child.nextSibling;
        }
    };
    nodes.forEach(visit);
    return targets;
}

export class MaterialLibraryPanel {
    private readonly rootInput: HTMLInputElement;
    private readonly searchInput: HTMLInputElement;
    private readonly tabsEl: HTMLDivElement;
    private readonly gridEl: HTMLDivElement;
    private readonly statusEl: HTMLDivElement;
    private readonly repeatXInput: HTMLInputElement;
    private readonly repeatYInput: HTMLInputElement;

    private groups: LibraryGroup[] = [];
    private activeGroup = "";
    private readonly thumbCache = new Map<string, string>();
    private applying = false;

    constructor(private readonly app: IApplication) {
        this.rootInput = el("input", style.input);
        this.rootInput.value = localStorage.getItem(ROOT_STORAGE_KEY) || DEFAULT_ROOT;
        this.searchInput = el("input", style.input);
        this.searchInput.placeholder = "Tìm theo mã / tên mẫu… (vd P37, LST529, Hoàng Gia)";
        this.tabsEl = el("div", style.tabs);
        this.gridEl = el("div", style.grid);
        this.statusEl = el("div", style.status);
        this.repeatXInput = this.repeatInput();
        this.repeatYInput = this.repeatInput();
    }

    show(): void {
        const loadButton = el("button", style.button, "Nạp kho");
        loadButton.onclick = () => void this.load();
        this.searchInput.oninput = () => this.renderGrid();

        const repeatRow = el("div", style.repeatRow);
        repeatRow.append(
            el("span", style.fieldLabel, "Lặp vân (repeat) X"),
            this.repeatXInput,
            el("span", style.fieldLabel, "Y"),
            this.repeatYInput,
        );

        const content = el("div", style.container);
        content.append(
            el(
                "p",
                style.note,
                "Chọn vật trong bản vẽ trước, rồi bấm một mẫu để áp vân. " +
                    "Ảnh gốc giữ nguyên; bản vân đã cắt lưu ở thư mục _textures trong kho.",
            ),
            this.field("Thư mục kho (trên máy này)", this.rootInput),
            loadButton,
            this.field("Tìm kiếm", this.searchInput),
            this.tabsEl,
            this.gridEl,
            repeatRow,
            this.statusEl,
        );

        PubSub.default.pub("showFloatPanel", {
            title: "materialLibrary.title" as I18nKeys,
            content,
            width: 520,
            height: 760,
        });

        if (!this.bridge()) {
            this.setStatus(
                "Cần mở bằng app desktop Zone3D để đọc kho trên máy (bản web/dev không truy cập được thư mục kho).",
            );
        } else {
            void this.load();
        }
    }

    private repeatInput(): HTMLInputElement {
        const input = el("input", style.repeatInput);
        input.type = "number";
        input.min = "0.1";
        input.max = "100";
        input.step = "0.5";
        input.value = "1";
        return input;
    }

    private field(label: string, control: HTMLElement): HTMLLabelElement {
        const wrap = el("label", style.field);
        wrap.append(el("span", style.fieldLabel, label), control);
        return wrap;
    }

    private bridge(): MaterialLibraryBridge | undefined {
        return (window as unknown as { chili3dDesktop?: { materialLibrary?: MaterialLibraryBridge } })
            .chili3dDesktop?.materialLibrary;
    }

    private setStatus(text: string): void {
        this.statusEl.textContent = text;
    }

    private async load(): Promise<void> {
        const bridge = this.bridge();
        if (!bridge) {
            this.setStatus(
                "Cần mở bằng app desktop Zone3D để đọc kho trên máy (bản web/dev không truy cập được thư mục kho).",
            );
            return;
        }
        const root = this.rootInput.value.trim() || DEFAULT_ROOT;
        localStorage.setItem(ROOT_STORAGE_KEY, root);
        this.setStatus("Đang nạp kho…");
        try {
            const result = await bridge.list({ root });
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
            const summary = this.groups.map((g) => `${g.label} ${g.count}`).join(" · ");
            this.setStatus(`Đã nạp ${result.data.total} mẫu (${summary}) từ ${result.data.root}`);
        } catch (e) {
            this.setStatus(`Không nạp được kho: ${(e as Error).message}`);
        }
    }

    private renderTabs(): void {
        this.tabsEl.replaceChildren();
        const tabs = [
            { key: "", label: `Tất cả (${this.groups.reduce((s, g) => s + g.count, 0)})` },
            ...this.groups.map((g) => ({ key: g.key, label: `${g.label} (${g.count})` })),
        ];
        for (const tab of tabs) {
            const button = el("button", style.tab, tab.label);
            if (tab.key === this.activeGroup) button.classList.add(style.tabActive);
            button.onclick = () => {
                this.activeGroup = tab.key;
                this.renderTabs();
                this.renderGrid();
            };
            this.tabsEl.append(button);
        }
    }

    private visibleItems(): { group: LibraryGroup; item: LibraryItem }[] {
        const query = normalizeText(this.searchInput.value.trim());
        const visible: { group: LibraryGroup; item: LibraryItem }[] = [];
        for (const group of this.groups) {
            if (this.activeGroup && group.key !== this.activeGroup) continue;
            for (const item of group.items) {
                if (query && !normalizeText(`${group.label} ${item.name}`).includes(query)) continue;
                visible.push({ group, item });
            }
        }
        return visible;
    }

    private renderGrid(): void {
        this.gridEl.replaceChildren();
        const visible = this.visibleItems();
        if (visible.length === 0) {
            this.gridEl.append(el("div", style.empty, "Không có mẫu nào khớp."));
            return;
        }
        for (const { group, item } of visible) {
            const card = el("button", style.card);
            card.title = `${group.label} ${item.name} — bấm để áp lên vật đang chọn`;
            const img = el("img", style.thumb);
            img.alt = item.name;
            const cacheKey = `${group.key}/${item.fileName}`;
            const cached = this.thumbCache.get(cacheKey);
            if (cached) {
                img.src = cached;
            } else {
                void this.loadThumb(group, item, img);
            }
            card.append(
                img,
                el("span", style.cardLabel, item.name),
                el("span", style.cardGroup, group.label),
            );
            card.onclick = () => void this.apply(group, item);
            this.gridEl.append(card);
        }
    }

    private async loadThumb(group: LibraryGroup, item: LibraryItem, img: HTMLImageElement): Promise<void> {
        const bridge = this.bridge();
        if (!bridge) return;
        try {
            const result = await bridge.image({
                root: this.rootInput.value.trim() || DEFAULT_ROOT,
                group: group.key,
                fileName: item.fileName,
                kind: "thumb",
            });
            if (result.ok && result.data) {
                this.thumbCache.set(`${group.key}/${item.fileName}`, result.data.dataUrl);
                img.src = result.data.dataUrl;
            }
        } catch {
            // Thumbnail lỗi thì để trống, bấm mẫu vẫn báo lỗi rõ ở status.
        }
    }

    private readRepeat(): { x: number; y: number } | undefined {
        const x = Number(this.repeatXInput.value);
        const y = Number(this.repeatYInput.value);
        if (![x, y].every((n) => Number.isFinite(n) && n >= 0.1 && n <= 100)) {
            this.setStatus("Repeat X/Y phải từ 0.1 đến 100.");
            return undefined;
        }
        return { x, y };
    }

    /**
     * Apply one pattern to the selected nodes: fetch the cropped texture
     * from the desktop shell, reuse-or-create the named material, and set
     * it on every selected node (folder descendants included) in one
     * undoable Transaction.
     */
    private async apply(group: LibraryGroup, item: LibraryItem): Promise<void> {
        if (this.applying) return;
        const document: IDocument | undefined = this.app.activeView?.document;
        if (!document) {
            this.setStatus("Chưa có tài liệu nào đang mở. Hãy tạo/mở một bản vẽ trước.");
            return;
        }
        const targets = materialTargets(document.selection.getSelectedNodes());
        if (targets.length === 0) {
            this.setStatus(
                `Chưa chọn vật nào để áp mẫu ${group.label} ${item.name}. ` +
                    "Hãy bấm chọn một vật (tường, tấm, khối…) trong bản vẽ rồi bấm lại mẫu.",
            );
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
                kind: "texture",
            });
            if (!result.ok || !result.data) {
                this.setStatus(`Không lấy được vân: ${result.error ?? "lỗi không rõ"}`);
                return;
            }
            const materialName = `${group.label} ${item.name}`;
            const dataUrl = result.data.dataUrl;
            Transaction.execute(document, `Áp vật liệu ${materialName}`, () => {
                let material = document.modelManager.materials.find((m) => m.name === materialName);
                if (!material) {
                    material = new Material({ document, name: materialName, color: 0xffffff });
                    material.roughness = 0.6;
                    material.metalness = 0;
                    document.modelManager.materials.push(material);
                }
                material.color = 0xffffff;
                material.map.image = dataUrl;
                material.map.repeat = new XY({ x: repeat.x, y: repeat.y });
                for (const target of targets) {
                    target.materialId = material.id;
                }
            });
            // The viewport renders on demand and the texture image loads
            // asynchronously, so ask for a redraw now and again once the
            // image has had time to rasterize; without this, switching
            // patterns on an already-textured node looks like a no-op.
            document.visual.update();
            setTimeout(() => document.visual.update(), 600);
            setTimeout(() => document.visual.update(), 1800);
            this.setStatus(
                `Đã áp "${materialName}" lên ${targets.length} vật (repeat ${repeat.x}×${repeat.y}). ` +
                    "Muốn vân dày/thưa hơn thì sửa repeat rồi bấm lại mẫu.",
            );
        } catch (e) {
            this.setStatus(`Không áp được mẫu: ${(e as Error).message}`);
        } finally {
            this.applying = false;
        }
    }
}
