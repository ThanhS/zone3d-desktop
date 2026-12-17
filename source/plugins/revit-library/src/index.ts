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
import { RevitLibraryPanel } from "./panel";

@command({
    key: "revitLibrary.open" as CommandKeys,
    icon: {
        type: "path",
        value: "icons/revit-library.svg",
    },
    helpText: "revitLibrary.description" as never,
})
class RevitLibraryCommand implements ICommand {
    async execute(application: IApplication): Promise<void> {
        new RevitLibraryPanel(application).show();
    }
}

const RevitLibraryPlugin: Plugin = {
    commands: [RevitLibraryCommand],
    ribbons: [
        {
            tabName: "ribbon.tab.plugin" as RibbonTabKeys,
            groups: [
                {
                    groupName: "ribbon.group.plugin" as RibbonGroupKeys,
                    items: ["revitLibrary.open" as CommandKeys],
                },
            ],
        },
    ],
    i18nResources: [
        {
            language: "vi",
            display: "Tiếng Việt",
            translation: {
                "command.revitLibrary.open": "Thư viện Revit",
                "revitLibrary.description": "Mở thư viện Revit (kho .RFA trên máy) và chèn mẫu parametric",
                "revitLibrary.title": "Thư viện Revit",
            },
        } as never,
        {
            language: "en",
            display: "English",
            translation: {
                "command.revitLibrary.open": "Revit Library",
                "revitLibrary.description":
                    "Open the local Revit (.RFA) library and insert parametric models",
                "revitLibrary.title": "Revit Library",
            },
        } as never,
    ],
};

export default RevitLibraryPlugin;
