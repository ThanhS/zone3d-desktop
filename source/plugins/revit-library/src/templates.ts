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
 */

export type RevitKind = "window" | "door" | "curtain" | "desk" | "elevator" | "stair" | "generic";

export interface RevitParams {
    /** Width (x), mm. */
    width: number;
    /** Height (z), mm. */
    height: number;
    /** Depth (y), mm. */
    depth: number;
    /** Main material colour, #rrggbb. */
    color: string;
    /** Glass opacity 0..1 (only used by kinds with glass). */
    glassOpacity: number;
}

export interface RevitPart {
    name: string;
    x: number;
    y: number;
    z: number;
    w: number;
    d: number;
    h: number;
    material: "main" | "glass" | "dark";
}

export const KIND_LABELS: Record<RevitKind, string> = {
    window: "Cửa sổ",
    door: "Cửa đi",
    curtain: "Curtain wall / vách kính",
    desk: "Bàn lễ tân / bàn làm việc",
    elevator: "Thang máy",
    stair: "Cầu thang",
    generic: "Khối hộp (mặc định)",
};

export const KIND_DEFAULTS: Record<RevitKind, Omit<RevitParams, "color" | "glassOpacity">> = {
    window: { width: 1200, height: 1600, depth: 100 },
    door: { width: 900, height: 2100, depth: 100 },
    curtain: { width: 3600, height: 3600, depth: 150 },
    desk: { width: 2400, height: 1100, depth: 800 },
    elevator: { width: 1600, height: 2400, depth: 1600 },
    stair: { width: 1200, height: 3600, depth: 4500 },
    generic: { width: 1000, height: 1000, depth: 600 },
};

export const KIND_HAS_GLASS: Record<RevitKind, boolean> = {
    window: true,
    door: true,
    curtain: true,
    desk: false,
    elevator: true,
    stair: false,
    generic: false,
};

function normalize(value: string): string {
    return value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .toLowerCase();
}

/** Guess the parametric kind from the file name + package (folder) name. */
export function classifyRevitItem(name: string, packageName: string): RevitKind {
    const text = normalize(`${packageName} ${name}`);
    const has = (...words: string[]) => words.some((w) => text.includes(w));
    if (has("curtain", "mat dung", "vach kinh", "facade", "kinh mat tien")) return "curtain";
    if (has("thang may", "elevator", "lift")) return "elevator";
    if (has("cau thang", "stair")) return "stair";
    if (has("cua so", "window", "xingfa")) return "window";
    if (has("le tan", "reception", "ban lam viec", "desk", "ban ")) return "desk";
    if (has("cua di", "cua chinh", "door", "cua")) return "door";
    return "generic";
}

/** Pull a plausible "800x1600" size out of a file name, if present. */
export function sizeFromName(name: string): { width: number; height: number } | undefined {
    const match = name.match(/(\d{3,4})\s*[x×*]\s*(\d{3,4})/i);
    if (!match) return undefined;
    const width = Number(match[1]);
    const height = Number(match[2]);
    if (width < 300 || width > 6000 || height < 300 || height > 6000) return undefined;
    return { width, height };
}

function part(
    name: string,
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
    material: RevitPart["material"] = "main",
): RevitPart {
    return { name, x, y, z, w: Math.max(w, 1), d: Math.max(d, 1), h: Math.max(h, 1), material };
}

/** Four frame bars around a W×H opening, depth D, bar width t. */
function frame(w: number, h: number, d: number, t: number, prefix: string): RevitPart[] {
    return [
        part(`${prefix} trái`, 0, 0, 0, t, d, h),
        part(`${prefix} phải`, w - t, 0, 0, t, d, h),
        part(`${prefix} trên`, t, 0, h - t, w - 2 * t, d, t),
        part(`${prefix} dưới`, t, 0, 0, w - 2 * t, d, t),
    ];
}

function windowParts(p: RevitParams): RevitPart[] {
    const { width: w, height: h, depth: d } = p;
    const t = Math.min(60, w / 8, h / 8);
    const parts = frame(w, h, d, t, "Khung");
    parts.push(part("Kính", t, d / 2 - 3, t, w - 2 * t, 6, h - 2 * t, "glass"));
    if (w >= 1000) parts.push(part("Đố đứng giữa", w / 2 - t / 2, 0, t, t, d, h - 2 * t));
    if (h >= 1400) parts.push(part("Đố ngang", t, 0, h * 0.62, w - 2 * t, d, t));
    parts.push(part("Bệ cửa sổ", -40, -30, -30, w + 80, d + 60, 30));
    return parts;
}

function doorParts(p: RevitParams): RevitPart[] {
    const { width: w, height: h, depth: d } = p;
    const t = Math.min(70, w / 8);
    const leafT = Math.min(45, d);
    const parts = [
        part("Khung trái", 0, 0, 0, t, d, h),
        part("Khung phải", w - t, 0, 0, t, d, h),
        part("Khung trên", t, 0, h - t, w - 2 * t, d, t),
        part("Cánh cửa", t + 5, (d - leafT) / 2, 5, w - 2 * t - 10, leafT, h - t - 10),
    ];
    if (h >= 1800) {
        parts.push(part("Ô kính cánh", t + 90, d / 2 - 3, h * 0.55, w - 2 * t - 180, 6, h * 0.34, "glass"));
    }
    parts.push(part("Tay nắm", w - t - 110, -45, 1000, 25, 45, 160, "dark"));
    return parts;
}

function curtainParts(p: RevitParams): RevitPart[] {
    const { width: w, height: h, depth: d } = p;
    const t = 60;
    const parts: RevitPart[] = [part("Kính", 0, d - 8, 0, w, 8, h, "glass")];
    const cols = Math.max(1, Math.round(w / 1200));
    for (let i = 0; i <= cols; i++) {
        const x = Math.min((w / cols) * i, w - t);
        parts.push(part(`Đố đứng ${i + 1}`, x, 0, 0, t, d, h));
    }
    const rows = Math.max(1, Math.round(h / 1500));
    for (let i = 0; i <= rows; i++) {
        const z = Math.min((h / rows) * i, h - t);
        parts.push(part(`Đố ngang ${i + 1}`, 0, 0, z, w, d, t));
    }
    return parts;
}

function deskParts(p: RevitParams): RevitPart[] {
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
        part("Đáy chân", 60, 60, 0, w - 120, d - 120, 60, "dark"),
    ];
}

function elevatorParts(p: RevitParams): RevitPart[] {
    const { width: w, height: h, depth: d } = p;
    const col = 120;
    const parts: RevitPart[] = [];
    for (const [label, x, y] of [
        ["trước trái", 0, 0],
        ["trước phải", w - col, 0],
        ["sau trái", 0, d - col],
        ["sau phải", w - col, d - col],
    ] as const) {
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

function stairParts(p: RevitParams): RevitPart[] {
    const { width: w, height: h, depth: d } = p;
    const steps = Math.max(3, Math.round(h / 175));
    const rise = h / steps;
    const tread = d / steps;
    const parts: RevitPart[] = [];
    for (let i = 0; i < steps; i++) {
        parts.push(part(`Bậc ${i + 1}`, 0, i * tread, 0, w, tread, (i + 1) * rise));
    }
    for (let i = 0; i < steps; i += 3) {
        parts.push(part(`Trụ lan can ${i + 1}`, w - 50, i * tread, (i + 1) * rise, 40, 40, 900, "dark"));
    }
    return parts;
}

function genericParts(p: RevitParams): RevitPart[] {
    const { width: w, height: h, depth: d } = p;
    return [
        part("Thân khối", 0, 0, 0, w, d, h),
        part("Nắp trên", 30, 30, h, Math.max(w - 60, 1), Math.max(d - 60, 1), 40, "dark"),
    ];
}

/** Build the box parts for one library item from its parameters. */
export function buildParts(kind: RevitKind, params: RevitParams): RevitPart[] {
    switch (kind) {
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
