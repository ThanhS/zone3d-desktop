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
import { PcccPanel } from "./panel";

@command({
    key: "pccc.open" as CommandKeys,
    icon: {
        type: "path",
        value: "icons/pccc.svg",
    },
    helpText: "pccc.description" as never,
})
class PcccCommand implements ICommand {
    async execute(application: IApplication): Promise<void> {
        new PcccPanel(application).show();
    }
}

const PcccPlugin: Plugin = {
    commands: [PcccCommand],
    ribbons: [
        {
            tabName: "ribbon.tab.plugin" as RibbonTabKeys,
            groups: [
                {
                    groupName: "ribbon.group.plugin" as RibbonGroupKeys,
                    items: ["pccc.open" as CommandKeys],
                },
            ],
        },
    ],
    i18nResources: [
        {
            language: "vi",
            display: "Tiếng Việt",
            translation: {
                "command.pccc.open": "PCCC",
                "pccc.description": "Vẽ bố trí phòng cháy chữa cháy tham khảo và bảng khối lượng",
                "pccc.title": "PCCC — Phòng cháy chữa cháy",
            },
        } as never,
        {
            language: "en",
            display: "English",
            translation: {
                "command.pccc.open": "Fire Protection (PCCC)",
                "pccc.description": "Draw a reference fire-protection layout with a quantity table",
                "pccc.title": "Fire Protection (PCCC)",
            },
        } as never,
    ],
};

export default PcccPlugin;
