// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    type CommandKeys,
    command,
    type IApplication,
    type ICommand,
    type Plugin,
    type RibbonGroupKeys,
    type RibbonTabKeys,
} from "@chili3d/core";
import { FloorPlanPanel } from "./panel";

@command({
    key: "floorplan2d.open" as CommandKeys,
    icon: {
        type: "path",
        value: "icons/floorplan-2d.svg",
    },
    helpText: "floorplan2d.description" as never,
})
class FloorPlanCommand implements ICommand {
    async execute(application: IApplication): Promise<void> {
        new FloorPlanPanel(application).show();
    }
}

const FloorPlanPlugin: Plugin = {
    commands: [FloorPlanCommand],
    ribbons: [
        {
            tabName: "ribbon.tab.plugin" as RibbonTabKeys,
            groups: [
                {
                    groupName: "ribbon.group.plugin" as RibbonGroupKeys,
                    items: ["floorplan2d.open" as CommandKeys],
                },
            ],
        },
    ],
    i18nResources: [
        {
            language: "vi",
            display: "Tiếng Việt",
            translation: {
                "command.floorplan2d.open": "Mặt bằng 2D → 3D",
                "floorplan2d.description": "Vẽ mặt bằng 2D, đặt cửa, dựng khối 3D, sửa rồi dựng lại",
                "floorplan2d.title": "Mặt bằng 2D → 3D",
            },
        } as never,
        {
            language: "en",
            display: "English",
            translation: {
                "command.floorplan2d.open": "Floor Plan 2D → 3D",
                "floorplan2d.description": "Draw a 2D floor plan, place openings, build the 3D model",
                "floorplan2d.title": "Floor Plan 2D → 3D",
            },
        } as never,
    ],
};

export default FloorPlanPlugin;
