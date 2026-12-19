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
import { MaterialLibraryPanel } from "./panel";

@command({
    key: "materialLibrary.open" as CommandKeys,
    icon: {
        type: "path",
        value: "icons/material-library.svg",
    },
    helpText: "materialLibrary.description" as never,
})
class MaterialLibraryCommand implements ICommand {
    async execute(application: IApplication): Promise<void> {
        new MaterialLibraryPanel(application).show();
    }
}

const MaterialLibraryPlugin: Plugin = {
    commands: [MaterialLibraryCommand],
    ribbons: [
        {
            tabName: "ribbon.tab.plugin" as RibbonTabKeys,
            groups: [
                {
                    groupName: "ribbon.group.plugin" as RibbonGroupKeys,
                    items: ["materialLibrary.open" as CommandKeys],
                },
            ],
        },
    ],
    i18nResources: [
        {
            language: "vi",
            display: "Tiếng Việt",
            translation: {
                "command.materialLibrary.open": "Kho vật liệu",
                "materialLibrary.description":
                    "Mở kho vật liệu Nano/Lam/Trần trên máy và áp vân lên vật đang chọn",
                "materialLibrary.title": "Kho vật liệu",
            },
        } as never,
        {
            language: "en",
            display: "English",
            translation: {
                "command.materialLibrary.open": "Material Library",
                "materialLibrary.description":
                    "Open the local Nano/Lam/Ceiling pattern library and apply a texture to the selected node",
                "materialLibrary.title": "Material Library",
            },
        } as never,
    ],
};

export default MaterialLibraryPlugin;
