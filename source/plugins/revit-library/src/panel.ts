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
import style from "./revit-library.module.css";
import {
    buildParts,
    classifyRevitItem,
    KIND_DEFAULTS,
    KIND_HAS_GLASS,
    KIND_LABELS,
    type RevitKind,
    type RevitParams,
    sizeFromName,
} from "./templates";

interface LibraryItem {
    name: string;
    relativePath: string;
    package: string;
    size: number;
}

interface LibraryResult {
    root: string;
    packages: { name: string; count: number }[];
    items: LibraryItem[];
    total: number;
    truncated: boolean;
}

interface DesktopBridge {
    revitLibrary?: {
        list: (options: {
            root: string;
            query?: string;
            limit?: number;
        }) => Promise<{ ok: boolean; data?: LibraryResult; error?: string }>;
    };
}

interface LastInsert {
    item: LibraryItem;
    kind: RevitKind;
    folderId: string;
    materialIds: Record<"main" | "glass" | "dark", string>;
    params: RevitParams;
}

const ROOT_STORAGE_KEY = "revit-library.root";
const DEFAULT_ROOT = "D:\\Khorevit-KienTruc";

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

function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export class RevitLibraryPanel {
    private readonly rootInput: HTMLInputElement;
    private readonly searchInput: HTMLInputElement;
    private readonly packageSelect: HTMLSelectElement;
    private readonly listEl: HTMLUListElement;
    private readonly statusEl: HTMLDivElement;
    private readonly selectedEl: HTMLDivElement;
    private readonly widthInput: HTMLInputElement;
    private readonly heightInput: HTMLInputElement;
    private readonly depthInput: HTMLInputElement;
    private readonly colorInput: HTMLInputElement;
    private readonly opacityInput: HTMLInputElement;
    private readonly opacityRow: HTMLLabelElement;
    private readonly insertButton: HTMLButtonElement;
    private readonly updateButton: HTMLButtonElement;

    private items: LibraryItem[] = [];
    private searchTimer: ReturnType<typeof setTimeout> | undefined;
    private selected: LibraryItem | undefined;
    private lastInsert: LastInsert | undefined;

    constructor(private readonly app: IApplication) {
        this.rootInput = el("input", style.input);
        this.rootInput.value = localStorage.getItem(ROOT_STORAGE_KEY) || DEFAULT_ROOT;
        this.searchInput = el("input", style.input);
        this.searchInput.placeholder = "Tìm theo tên file / gói…";
        this.packageSelect = el("select", style.input);
        this.listEl = el("ul", style.list);
        this.statusEl = el("div", style.status);
        this.selectedEl = el("div", style.selected, "Chưa chọn vật dụng nào.");
        this.widthInput = this.numberInput(1200);
        this.heightInput = this.numberInput(1600);
        this.depthInput = this.numberInput(100);
        this.colorInput = el("input", style.colorInput);
        this.colorInput.type = "color";
        this.colorInput.value = "#8a8f98";
        this.opacityInput = el("input", style.input);
        this.opacityInput.type = "range";
        this.opacityInput.min = "0.05";
        this.opacityInput.max = "1";
        this.opacityInput.step = "0.05";
        this.opacityInput.value = "0.35";
        this.opacityRow = this.field("Độ trong suốt kính (opacity)", this.opacityInput);
        this.insertButton = el("button", style.primaryButton, "Chèn vào bản vẽ");
        this.updateButton = el("button", style.button, "Cập nhật vật vừa chèn");
        this.updateButton.disabled = true;
    }

    show(): void {
        const loadButton = el("button", style.button, "Nạp kho");
        loadButton.onclick = () => void this.load();
        // Tim kiem goi API phia main (kho co the >5000 file, nap 500 roi loc
        // client se khong toi duoc phan lon kho); loc goi van o client.
        this.searchInput.oninput = () => {
            clearTimeout(this.searchTimer);
            this.searchTimer = setTimeout(() => void this.load(), 400);
        };
        this.packageSelect.onchange = () => this.renderList();
        this.insertButton.onclick = () => this.insert(false);
        this.updateButton.onclick = () => this.insert(true);

        const content = el("div", style.container);
        content.append(
            el(
                "p",
                style.note,
                "Lưu ý: file .RFA không nhập hình học trực tiếp vào Zone3D được. " +
                    "Plugin đọc tên file trong kho và dựng mẫu parametric theo loại vật dụng, sửa kích thước/màu được.",
            ),
            this.field("Thư mục kho (trên máy này)", this.rootInput),
            loadButton,
            this.field("Tìm kiếm", this.searchInput),
            this.field("Gói", this.packageSelect),
            this.listEl,
            this.selectedEl,
            el("div", style.paramsTitle, "Thông số mẫu parametric (mm)"),
            this.field("Rộng", this.widthInput),
            this.field("Cao", this.heightInput),
            this.field("Sâu", this.depthInput),
            this.field("Màu vật liệu chính", this.colorInput),
            this.opacityRow,
            this.insertButton,
            this.updateButton,
            this.statusEl,
        );

        PubSub.default.pub("showFloatPanel", {
            title: "revitLibrary.title" as I18nKeys,
            content,
            width: 460,
            height: 720,
        });

        if (!this.bridge()) {
            this.setStatus(
                "Cần mở bằng app desktop Zone3D để đọc kho trên máy (bản web/dev không truy cập được thư mục kho).",
            );
        } else {
            void this.load();
        }
    }

    private numberInput(value: number): HTMLInputElement {
        const input = el("input", style.input);
        input.type = "number";
        input.min = "10";
        input.step = "10";
        input.value = String(value);
        return input;
    }

    private field(label: string, control: HTMLElement): HTMLLabelElement {
        const wrap = el("label", style.field);
        wrap.append(el("span", style.fieldLabel, label), control);
        return wrap;
    }

    private bridge(): DesktopBridge["revitLibrary"] {
        return (window as unknown as { chili3dDesktop?: DesktopBridge }).chili3dDesktop?.revitLibrary;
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
            const result = await bridge.list({ root, query: this.searchInput.value.trim(), limit: 500 });
            if (!result.ok || !result.data) {
                this.items = [];
                this.renderList();
                this.setStatus(`Không nạp được kho: ${result.error ?? "lỗi không rõ"}`);
                return;
            }
            this.items = result.data.items;
            this.packageSelect.replaceChildren(el("option", undefined, "Tất cả các gói"));
            this.packageSelect.options[0].value = "";
            for (const pkg of result.data.packages) {
                const option = el("option", undefined, `${pkg.name} (${pkg.count})`);
                option.value = pkg.name;
                this.packageSelect.append(option);
            }
            this.renderList();
            this.setStatus(
                `Đã nạp ${result.data.items.length}/${result.data.total} file .rfa từ ${result.data.root}` +
                    (result.data.truncated ? " (danh sách bị giới hạn, hãy tìm kiếm để lọc)" : ""),
            );
        } catch (e) {
            this.setStatus(`Không nạp được kho: ${(e as Error).message}`);
        }
    }

    private renderList(): void {
        const query = this.searchInput.value.trim().toLowerCase();
        const pkg = this.packageSelect.value;
        const visible = this.items.filter(
            (item) =>
                (!pkg || item.package === pkg) && (!query || item.relativePath.toLowerCase().includes(query)),
        );
        this.listEl.replaceChildren();
        if (visible.length === 0) {
            this.listEl.append(el("li", style.empty, "Không có file nào khớp."));
            return;
        }
        for (const item of visible.slice(0, 300)) {
            const row = el("li", style.item);
            if (this.selected?.relativePath === item.relativePath) row.classList.add(style.itemSelected);
            row.append(
                el("span", style.itemName, item.name),
                el("span", style.itemMeta, `${item.package} · ${formatSize(item.size)}`),
            );
            row.onclick = () => this.select(item);
            this.listEl.append(row);
        }
    }

    private select(item: LibraryItem): void {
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

    private readParams(): RevitParams | undefined {
        const width = Number(this.widthInput.value);
        const height = Number(this.heightInput.value);
        const depth = Number(this.depthInput.value);
        if (![width, height, depth].every((n) => Number.isFinite(n) && n >= 10 && n <= 30000)) {
            this.setStatus("Kích thước phải từ 10 đến 30000 mm.");
            return undefined;
        }
        return {
            width,
            height,
            depth,
            color: this.colorInput.value,
            glassOpacity: Math.min(1, Math.max(0.05, Number(this.opacityInput.value) || 0.35)),
        };
    }

    /**
     * Insert (or rebuild, when `update` is true) the selected item as a folder
     * of EditableShapeNode boxes in one undoable Transaction. The plugin API
     * exposes the core modeling types directly (@chili3d/core is an external),
     * so no command/macro round-trip is needed.
     */
    private insert(update: boolean): void {
        const document: IDocument | undefined = this.app.activeView?.document;
        if (!document) {
            this.setStatus("Chưa có tài liệu nào đang mở. Hãy tạo/mở một bản vẽ trước.");
            return;
        }
        const item = update ? this.lastInsert?.item : this.selected;
        if (!item) {
            this.setStatus(
                update ? "Chưa chèn vật nào để cập nhật." : "Hãy chọn một vật dụng trong danh sách trước.",
            );
            return;
        }
        const params = this.readParams();
        if (!params) return;
        const kind = classifyRevitItem(item.name, item.package);
        const factory = this.app.shapeProvider.factory;

        try {
            let folder: FolderNode | undefined;
            let materialIds = this.lastInsert?.materialIds;
            Transaction.execute(
                document,
                update ? "Cập nhật vật thư viện Revit" : "Chèn vật thư viện Revit",
                () => {
                    if (update && this.lastInsert) {
                        const oldId = this.lastInsert.folderId;
                        const old = document.modelManager.findNode((n) => n.id === oldId);
                        old?.parent?.remove(old);
                    }
                    materialIds = this.ensureMaterials(document, params, update ? materialIds : undefined);
                    folder = new FolderNode({
                        document,
                        name: `${KIND_LABELS[kind]} — ${item.name.replace(/\.rfa$/i, "")}`,
                    });
                    for (const p of buildParts(kind, params)) {
                        const plane = new Plane({
                            origin: new XYZ({ x: p.x, y: p.y, z: p.z }),
                            normal: XYZ.unitZ,
                            xvec: XYZ.unitX,
                        });
                        const shape = factory.box(plane, p.w, p.d, p.h);
                        if (!shape.isOk) throw new Error(shape.error);
                        folder.add(
                            new EditableShapeNode({
                                document,
                                name: p.name,
                                shape: shape.value,
                                materialId: materialIds[p.material],
                            }),
                        );
                    }
                    document.modelManager.addNode(folder);
                },
            );
            if (!folder || !materialIds) throw new Error("Không tạo được vật");
            this.lastInsert = { item, kind, folderId: folder.id, materialIds, params };
            this.updateButton.disabled = false;
            document.selection.setSelectedNodes([folder], false);
            this.setStatus(
                `${update ? "Đã cập nhật" : "Đã chèn"} ${KIND_LABELS[kind]} "${item.name}" ` +
                    `(${params.width}×${params.height}×${params.depth} mm). Sửa thông số rồi bấm "Cập nhật" để dựng lại.`,
            );
        } catch (e) {
            this.setStatus(`Không chèn được: ${(e as Error).message}`);
        }
    }

    private ensureMaterials(
        document: IDocument,
        params: RevitParams,
        existing: LastInsert["materialIds"] | undefined,
    ): LastInsert["materialIds"] {
        const find = (id: string | undefined) =>
            id ? document.modelManager.materials.find((m) => m.id === id) : undefined;
        const main = find(existing?.main);
        const glass = find(existing?.glass);
        const dark = find(existing?.dark);
        if (existing && main && glass && dark) {
            main.color = params.color;
            glass.opacity = params.glassOpacity;
            return existing;
        }
        const created = {
            main: new Material({ document, name: "Thư viện Revit — chính", color: params.color }),
            glass: new Material({ document, name: "Thư viện Revit — kính", color: 0xbfe3ee }),
            dark: new Material({ document, name: "Thư viện Revit — đậm", color: 0x3a3f46 }),
        };
        created.glass.opacity = params.glassOpacity;
        created.glass.roughness = 0.08;
        created.glass.metalness = 0.1;
        document.modelManager.materials.push(created.main, created.glass, created.dark);
        return { main: created.main.id, glass: created.glass.id, dark: created.dark.id };
    }
}
