// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    EditableShapeNode,
    FolderNode,
    type IApplication,
    type IDocument,
    type IShape,
    Material,
    Plane,
    Transaction,
    XYZ,
} from "@chili3d/core";
import { type FloorPlan, type Opening, planBounds, pointOnWall, type Wall, wallFrame } from "./plan";

export const GROUP_NAME = "Mặt bằng 2D → 3D (plugin)";

type MaterialKey = "wall" | "floor" | "door" | "glass" | "frame";

const MATERIALS: Record<MaterialKey, { name: string; color: number; opacity?: number }> = {
    wall: { name: "MB2D — tường", color: 0xf3ead8 },
    floor: { name: "MB2D — sàn", color: 0xb8bcc2 },
    door: { name: "MB2D — cánh cửa", color: 0x8a5a33 },
    glass: { name: "MB2D — kính cửa sổ", color: 0x9fd4e8, opacity: 0.35 },
    frame: { name: "MB2D — khung cửa sổ", color: 0x374151 },
};

function ensureMaterials(document: IDocument): Record<MaterialKey, string> {
    const result = {} as Record<MaterialKey, string>;
    for (const [key, spec] of Object.entries(MATERIALS) as [MaterialKey, (typeof MATERIALS)[MaterialKey]][]) {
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

/**
 * Build (or rebuild) the 3D model from the 2D plan inside the active document.
 * A previous group created by this plugin is removed first, so editing the
 * plan and rebuilding replaces the old model instead of stacking copies.
 * Plan metres are converted to document millimetres.
 */
export function build3d(app: IApplication, document: IDocument, plan: FloorPlan): FolderNode {
    const factory = app.shapeProvider.factory;
    const mats = ensureMaterials(document);

    const boxOnWall = (
        wall: Wall,
        centreOffset: number,
        width: number,
        depth: number,
        z: number,
        height: number,
    ): IShape => {
        const { ux, uy, px, py } = wallFrame(wall);
        const centre = pointOnWall(wall, centreOffset);
        const origin = new XYZ({
            x: (centre.x - (ux * width) / 2 - (px * depth) / 2) * 1000,
            y: (centre.y - (uy * width) / 2 - (py * depth) / 2) * 1000,
            z: z * 1000,
        });
        const plane = new Plane({ origin, normal: XYZ.unitZ, xvec: new XYZ({ x: ux, y: uy, z: 0 }) });
        const shape = factory.box(plane, width * 1000, depth * 1000, height * 1000);
        if (!shape.isOk) throw new Error(shape.error);
        return shape.value;
    };

    const addNode = (folder: FolderNode, name: string, shape: IShape, mat: MaterialKey) => {
        folder.add(new EditableShapeNode({ document, name, shape, materialId: mats[mat] }));
    };

    let root: FolderNode | undefined;
    Transaction.execute(document, "Dựng 3D từ mặt bằng 2D", () => {
        const previous = document.modelManager.findNode(
            (node) => node.name === GROUP_NAME && node.parent === document.modelManager.rootNode,
        );
        if (previous) previous.parent?.remove(previous);

        root = new FolderNode({ document, name: GROUP_NAME });
        const wallsFolder = new FolderNode({ document, name: "Tường" });
        const openingsFolder = new FolderNode({ document, name: "Cửa đi + cửa sổ" });
        root.add(wallsFolder, openingsFolder);

        // Floor slab over the plan bounding box, top face at z = 0.
        const bounds = planBounds(plan);
        const floorPlane = new Plane({
            origin: new XYZ({ x: bounds.minX * 1000, y: bounds.minY * 1000, z: -120 }),
            normal: XYZ.unitZ,
            xvec: XYZ.unitX,
        });
        const floor = factory.box(
            floorPlane,
            Math.max(0.1, bounds.maxX - bounds.minX) * 1000,
            Math.max(0.1, bounds.maxY - bounds.minY) * 1000,
            120,
        );
        if (!floor.isOk) throw new Error(floor.error);
        addNode(root, "Sàn (theo bao mặt bằng)", floor.value, "floor");

        plan.walls.forEach((wall, index) => {
            const { length } = wallFrame(wall);
            let shape = boxOnWall(wall, length / 2, length, wall.thickness, 0, wall.height);
            const wallOpenings = plan.openings.filter((o) => o.wallId === wall.id);
            if (wallOpenings.length > 0) {
                const tools = wallOpenings.map((opening) =>
                    boxOnWall(
                        wall,
                        opening.offset,
                        opening.width,
                        wall.thickness + 0.2,
                        opening.sill,
                        opening.height,
                    ),
                );
                const cut = factory.booleanCut([shape], tools);
                if (!cut.isOk) throw new Error(cut.error);
                shape = cut.value;
            }
            addNode(wallsFolder, `Tường ${index + 1} — ${length.toFixed(2)} m`, shape, "wall");

            for (const opening of wallOpenings) {
                addOpening(openingsFolder, wall, opening);
            }
        });

        document.modelManager.addNode(root);
    });
    if (!root) throw new Error("Không tạo được nhóm 3D");
    document.selection.setSelectedNodes([root], false);
    document.visual.update();
    return root;

    function addOpening(folder: FolderNode, wall: Wall, opening: Opening): void {
        if (opening.kind === "door") {
            const leaf = boxOnWall(wall, opening.offset, opening.width - 0.04, 0.04, 0.02, opening.height - 0.04);
            addNode(folder, `Cánh cửa ${opening.width.toFixed(2)}×${opening.height.toFixed(2)} m`, leaf, "door");
        } else {
            const glass = boxOnWall(
                wall,
                opening.offset,
                opening.width - 0.06,
                0.02,
                opening.sill + 0.03,
                opening.height - 0.06,
            );
            addNode(
                folder,
                `Kính cửa sổ ${opening.width.toFixed(2)}×${opening.height.toFixed(2)} m`,
                glass,
                "glass",
            );
            const sillBar = boxOnWall(wall, opening.offset, opening.width, wall.thickness + 0.04, opening.sill - 0.03, 0.06);
            addNode(folder, "Bệ cửa sổ", sillBar, "frame");
            const headBar = boxOnWall(
                wall,
                opening.offset,
                opening.width,
                wall.thickness + 0.04,
                opening.sill + opening.height - 0.03,
                0.06,
            );
            addNode(folder, "Đà cửa sổ", headBar, "frame");
        }
    }
}
