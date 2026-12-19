// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

/**
 * Pure layout math for the PCCC (fire protection) reference layout.
 * All lengths in metres here; the panel converts to millimetres when drawing.
 * Spacing values are planning assumptions only (see `assumptions`), not a
 * substitute for checking the current TCVN standards and PCCC approval.
 */

export type SpaceType = "office" | "warehouse" | "commercial" | "residential";

export const SPACE_LABELS: Record<SpaceType, string> = {
    office: "Văn phòng",
    warehouse: "Nhà xưởng/kho",
    commercial: "Thương mại/dịch vụ",
    residential: "Nhà ở",
};

/** Max sprinkler head spacing (m) per space type — TCVN 7336 reference assumption. */
export const SPRINKLER_SPACING: Record<SpaceType, number> = {
    office: 4.0,
    commercial: 4.0,
    warehouse: 3.5,
    residential: 4.5,
};

/** Detector grid spacing (m): smoke ~9 m, heat (warehouse) ~7 m — TCVN 5738 reference. */
export function detectorSpacing(type: SpaceType): number {
    return type === "warehouse" ? 7 : 9;
}

export interface PcccInput {
    length: number;
    width: number;
    height: number;
    type: SpaceType;
    doors: number;
    sprinkler: boolean;
    hydrant: boolean;
}

export interface Point2 {
    x: number;
    y: number;
}

export interface QuantityRow {
    item: string;
    quantity: number;
    unit: string;
    note: string;
}

export interface PcccLayout {
    input: PcccInput;
    area: number;
    doorXs: number[];
    sprinklers: Point2[];
    sprinklerSpacingActual: { x: number; y: number } | undefined;
    detectors: Point2[];
    detectorKind: "khói" | "nhiệt";
    detectorSpacingActual: { x: number; y: number };
    exitLights: Point2[];
    emergencyLights: Point2[];
    extinguishers: Point2[];
    cabinets: Point2[];
    /** Pipe lengths in metres (0 when the system is not selected). */
    pipes: { main: number; branch: number; riser: number };
    rows: QuantityRow[];
    assumptions: string[];
    /** Rough 3D node count, used to refuse layouts that would hang the app. */
    estimatedNodes: number;
}

/** Evenly spread `count` positions across `dim`, first/last half a step from the walls. */
function spread(dim: number, count: number): number[] {
    return Array.from({ length: count }, (_, i) => ((i + 0.5) * dim) / count);
}

/** Grid points covering length x width with spacing at most `maxSpacing` on both axes. */
function grid(
    length: number,
    width: number,
    maxSpacing: number,
): { points: Point2[]; sx: number; sy: number } {
    const nx = Math.max(1, Math.ceil(length / maxSpacing));
    const ny = Math.max(1, Math.ceil(width / maxSpacing));
    const points: Point2[] = [];
    for (const y of spread(width, ny)) {
        for (const x of spread(length, nx)) {
            points.push({ x, y });
        }
    }
    return { points, sx: length / nx, sy: width / ny };
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

function fmt(value: number): string {
    return value.toFixed(2).replace(/\.?0+$/, "");
}

export function validateInput(input: PcccInput): string | undefined {
    const { length, width, height, doors } = input;
    if (![length, width, height].every((n) => Number.isFinite(n))) {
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

export function computeLayout(input: PcccInput): PcccLayout {
    const { length: L, width: W, height: H, type } = input;
    const area = L * W;
    const perimeter = 2 * (L + W);

    // Exit doors evenly along the front long wall (y = 0).
    const doorXs = spread(L, input.doors);
    const exitLights = doorXs.map((x) => ({ x, y: 0.15 }));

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
    const emergencyLights = spread(L, emergencyCount).map((x) => ({ x, y: W / 2 }));

    // Portable extinguishers: 1 per 150 m2, at least 2, near doors then corners.
    const extinguisherCount = Math.max(2, Math.ceil(area / 150));
    const extinguisherSpots: Point2[] = [
        ...doorXs.map((x) => ({ x: clamp(x + 0.8, 0.4, L - 0.4), y: 0.35 })),
        { x: 0.4, y: W - 0.35 },
        { x: L - 0.4, y: W - 0.35 },
        { x: 0.4, y: 0.35 },
        { x: L - 0.4, y: 0.35 },
        { x: L / 2, y: W - 0.35 },
        { x: L / 2, y: 0.35 },
    ];
    const extinguishers = Array.from({ length: extinguisherCount }, (_, i) => {
        const spot = extinguisherSpots[i % extinguisherSpots.length];
        const lap = Math.floor(i / extinguisherSpots.length);
        // Extra laps (very large rooms) step along the front wall.
        return lap === 0 ? spot : { x: clamp(spot.x + lap * 1.2, 0.4, L - 0.4), y: spot.y };
    });

    // Hydrant cabinets along the front wall: 1 per ~30 m of perimeter, at least 1.
    const cabinetCount = input.hydrant ? Math.max(1, Math.ceil(perimeter / 30)) : 0;
    const cabinets = spread(L, cabinetCount).map((x) => {
        // Keep clear of a door opening when one lands on top of it.
        const nearDoor = doorXs.some((dx) => Math.abs(dx - x) < 1.1);
        return { x: clamp(nearDoor ? x + 1.4 : x, 0.5, L - 0.5), y: 0.2 };
    });

    // Pipes: main along the length at mid-width, one branch per sprinkler
    // column, one riser + connector per hydrant cabinet.
    const pipeZ = Math.max(H - 0.2, 1.8);
    const branchColumns = sprinklerGrid ? Math.max(1, Math.ceil(L / sprinklerMax)) : 0;
    const pipes = {
        main: input.sprinkler || input.hydrant ? L : 0,
        branch: branchColumns * W,
        riser: cabinets.length * (Math.max(pipeZ - 1.5, 0) + Math.max(W / 2 - 0.2, 0)),
    };

    const rows: QuantityRow[] = [];
    if (input.sprinkler) {
        rows.push({
            item: "Đầu phun sprinkler (quay xuống)",
            quantity: sprinklers.length,
            unit: "cái",
            note: `Lưới ${fmt(sprinklerGrid?.sx ?? 0)} x ${fmt(sprinklerGrid?.sy ?? 0)} m (tối đa ${fmt(sprinklerMax)} m, TCVN 7336 tham khảo)`,
        });
    }
    rows.push({
        item: `Đầu báo ${detectorKind} địa chỉ`,
        quantity: detectors.length,
        unit: "cái",
        note:
            detectorKind === "khói"
                ? `Lưới ${fmt(detectorGrid.sx)} x ${fmt(detectorGrid.sy)} m, bán kính bảo vệ ~7,5 m (TCVN 5738 tham khảo)`
                : `Lưới ${fmt(detectorGrid.sx)} x ${fmt(detectorGrid.sy)} m (tối đa ~7 m, TCVN 5738 tham khảo)`,
    });
    rows.push(
        {
            item: "Đèn EXIT (trên cửa thoát hiểm)",
            quantity: exitLights.length,
            unit: "cái",
            note: "1 đèn/cửa, lắp trên lanh tô cửa",
        },
        {
            item: "Đèn chiếu sáng sự cố",
            quantity: emergencyLights.length,
            unit: "cái",
            note: "Dọc lối đi trung tâm, khoảng cách tối đa ~10 m (giả định tham khảo)",
        },
        {
            item: "Bình chữa cháy xách tay (bột ABC 4 kg)",
            quantity: extinguishers.length,
            unit: "bình",
            note: "1 bình/150 m2, tối thiểu 2 bình, đặt gần cửa/góc (giả định tham khảo)",
        },
    );
    if (input.hydrant) {
        rows.push({
            item: "Tủ họng nước chữa cháy (cuộn vòi + lăng phun)",
            quantity: cabinets.length,
            unit: "tủ",
            note: "1 tủ mỗi ~30 m chu vi, tối thiểu 1 tủ (giả định tham khảo)",
        });
    }
    if (pipes.main > 0) {
        rows.push({
            item: "Ống chính chữa cháy (DN100, thép)",
            quantity: Math.round(pipes.main * 10) / 10,
            unit: "m",
            note: "Chạy dọc trần giữa phòng (quy cách tham khảo)",
        });
    }
    if (pipes.branch > 0) {
        rows.push({
            item: "Ống nhánh sprinkler (DN50, thép)",
            quantity: Math.round(pipes.branch * 10) / 10,
            unit: "m",
            note: "1 nhánh/hàng đầu phun (quy cách tham khảo)",
        });
    }
    if (pipes.riser > 0) {
        rows.push({
            item: "Ống đứng + ống nối xuống tủ họng nước (DN65, thép)",
            quantity: Math.round(pipes.riser * 10) / 10,
            unit: "m",
            note: "Từ ống chính xuống từng tủ (quy cách tham khảo)",
        });
    }
    rows.push({
        item: "Cửa thoát hiểm (vị trí tham khảo)",
        quantity: input.doors,
        unit: "cửa",
        note: "Chia đều trên tường dài phía trước (y = 0)",
    });

    const assumptions = [
        `Sprinkler: khoảng cách đầu phun tối đa ${fmt(sprinklerMax)} m cho ${SPACE_LABELS[type].toLowerCase()} (TCVN 7336 tham khảo)${input.sprinkler ? "" : " — đang tắt, không vẽ"}.`,
        detectorKind === "khói"
            ? "Đầu báo khói: bán kính bảo vệ ~7,5 m, lưới tối đa ~9 m (TCVN 5738 tham khảo)."
            : "Đầu báo nhiệt (nhà xưởng/kho): lưới tối đa ~7 m (TCVN 5738 tham khảo).",
        "Bình xách tay: 1 bình/150 m2, tối thiểu 2. Tủ họng nước: 1 tủ mỗi ~30 m chu vi, tối thiểu 1.",
        "Đèn sự cố dọc lối đi trung tâm, khoảng cách tối đa ~10 m. Đèn EXIT: 1 đèn trên mỗi cửa thoát hiểm.",
        "Sàn + tường thấp mờ chỉ là khung tham chiếu để định vị, không phải kết cấu thật; cửa chưa khoét lỗ tường.",
    ];

    const estimatedNodes =
        5 +
        input.doors * 2 +
        sprinklers.length * 2 +
        detectors.length +
        emergencyLights.length +
        extinguishers.length * 2 +
        cabinets.length * 3 +
        branchColumns +
        1;

    return {
        input,
        area,
        doorXs,
        sprinklers,
        sprinklerSpacingActual: sprinklerGrid ? { x: sprinklerGrid.sx, y: sprinklerGrid.sy } : undefined,
        detectors,
        detectorKind,
        detectorSpacingActual: { x: detectorGrid.sx, y: detectorGrid.sy },
        exitLights,
        emergencyLights,
        extinguishers,
        cabinets,
        pipes,
        rows,
        assumptions,
        estimatedNodes,
    };
}
