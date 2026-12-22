// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

/** 2D floor-plan model. All plan coordinates and sizes are in metres. */

export interface Wall {
    id: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    /** Wall thickness (m). */
    thickness: number;
    /** Wall height (m). */
    height: number;
}

export type OpeningKind = "door" | "window";

export interface Opening {
    id: string;
    wallId: string;
    kind: OpeningKind;
    /** Centre of the opening, measured along the wall from its start point (m). */
    offset: number;
    width: number;
    height: number;
    /** Sill height above the floor (m); 0 for doors. */
    sill: number;
}

export interface FloorPlan {
    version: 1;
    walls: Wall[];
    openings: Opening[];
}

let counter = 0;
export function newId(prefix: string): string {
    counter += 1;
    return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

export function wallLength(wall: Wall): number {
    return Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
}

/** Unit direction of the wall and its left-hand perpendicular. */
export function wallFrame(wall: Wall): { ux: number; uy: number; px: number; py: number; length: number } {
    const length = wallLength(wall) || 1;
    const ux = (wall.x2 - wall.x1) / length;
    const uy = (wall.y2 - wall.y1) / length;
    return { ux, uy, px: -uy, py: ux, length };
}

/** Point on the wall centreline at `offset` metres from the start point. */
export function pointOnWall(wall: Wall, offset: number): { x: number; y: number } {
    const { ux, uy } = wallFrame(wall);
    return { x: wall.x1 + ux * offset, y: wall.y1 + uy * offset };
}

/** Project a plan point onto a wall: offset along the wall and distance to it. */
export function projectOnWall(
    wall: Wall,
    x: number,
    y: number,
): { offset: number; distance: number } {
    const { ux, uy, length } = wallFrame(wall);
    const raw = (x - wall.x1) * ux + (y - wall.y1) * uy;
    const offset = Math.min(Math.max(raw, 0), length);
    const p = pointOnWall(wall, offset);
    return { offset, distance: Math.hypot(x - p.x, y - p.y) };
}

/** Keep an opening fully inside its wall, with a small margin from the ends. */
export function clampOpening(wall: Wall, opening: Opening): Opening {
    const length = wallLength(wall);
    const half = opening.width / 2;
    const margin = Math.min(0.05, Math.max(0, (length - opening.width) / 2));
    const offset = Math.min(Math.max(opening.offset, half + margin), Math.max(half + margin, length - half - margin));
    return { ...opening, offset };
}

export function planBounds(plan: FloorPlan): { minX: number; minY: number; maxX: number; maxY: number } {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const wall of plan.walls) {
        minX = Math.min(minX, wall.x1, wall.x2);
        minY = Math.min(minY, wall.y1, wall.y2);
        maxX = Math.max(maxX, wall.x1, wall.x2);
        maxY = Math.max(maxY, wall.y1, wall.y2);
    }
    if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 10, maxY: 8 };
    return { minX, minY, maxX, maxY };
}

export function validatePlan(plan: FloorPlan): string | undefined {
    if (plan.walls.length === 0) return "Chưa có đoạn tường nào. Hãy vẽ tường trước rồi bấm Dựng 3D.";
    for (const wall of plan.walls) {
        if (wallLength(wall) < 0.2) return "Có đoạn tường ngắn hơn 0,2 m. Hãy xoá hoặc kéo dài đoạn đó.";
        if (wall.thickness <= 0 || wall.thickness > 1) return "Chiều dày tường phải từ 0,05 đến 1 m.";
        if (wall.height <= 0 || wall.height > 12) return "Chiều cao tường phải từ 0,5 đến 12 m.";
    }
    for (const opening of plan.openings) {
        const wall = plan.walls.find((w) => w.id === opening.wallId);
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

/** Sample 5 × 12 m house: living room, two bedrooms, WC, doors and windows. */
export function samplePlan(): FloorPlan {
    const t = 0.11;
    const h = 3.2;
    const wall = (x1: number, y1: number, x2: number, y2: number, thickness = t): Wall => ({
        id: newId("wall"),
        x1,
        y1,
        x2,
        y2,
        thickness,
        height: h,
    });
    const front = wall(0, 0, 5, 0, 0.22);
    const right = wall(5, 0, 5, 12, 0.22);
    const back = wall(5, 12, 0, 12, 0.22);
    const left = wall(0, 12, 0, 0, 0.22);
    const partition1 = wall(0, 5, 5, 5);
    const partition2 = wall(0, 8.5, 3.4, 8.5);
    const wcWall = wall(3.4, 8.5, 3.4, 12);
    const walls = [front, right, back, left, partition1, partition2, wcWall];
    const opening = (
        wallRef: Wall,
        kind: OpeningKind,
        offset: number,
        width: number,
        height: number,
        sill: number,
    ): Opening => ({ id: newId("opening"), wallId: wallRef.id, kind, offset, width, height, sill });
    const openings = [
        opening(front, "door", 1.2, 1.2, 2.2, 0),
        opening(front, "window", 3.6, 1.6, 1.4, 0.9),
        opening(partition1, "door", 4.2, 0.9, 2.1, 0),
        opening(partition2, "door", 2.8, 0.9, 2.1, 0),
        opening(wcWall, "door", 1.0, 0.8, 2.1, 0),
        opening(left, "window", 3.0, 1.4, 1.4, 0.9),
        opening(left, "window", 6.5, 1.2, 1.4, 0.9),
        opening(back, "window", 2.5, 1.4, 1.2, 1.1),
        opening(right, "window", 10.2, 1.0, 1.2, 1.1),
    ];
    return { version: 1, walls, openings };
}
