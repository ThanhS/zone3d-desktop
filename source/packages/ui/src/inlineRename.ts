// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Constants, type IApplication, type IDocument, Logger, type RecentDocumentDTO } from "@chili3d/core";
import { input } from "@chili3d/element";

/**
 * The name a rename should commit, or `undefined` when the typed text is empty
 * (or only whitespace) and the current name must be kept.
 */
export function trimmedRenameName(value: string): string | undefined {
    const name = value.trim();
    return name === "" ? undefined : name;
}

/**
 * Renames an open document and persists it, so the new name survives closing
 * the app and the Recent card picks it up. Returns false (and touches
 * nothing) for an empty or unchanged name.
 */
export async function renameOpenDocument(document: IDocument, value: string): Promise<boolean> {
    const name = trimmedRenameName(value);
    if (name === undefined || name === document.name) return false;
    document.name = name;
    await document.save();
    return true;
}

/**
 * Renames a Recent card without opening the project: the Recent entry and
 * the stored document's serialized name (plus its root node's, which the
 * project tree shows) are updated in place, preserving the card's date and
 * thumbnail. If the project is currently open, its in-memory name is synced
 * too so the tab updates immediately. Returns false for an empty or
 * unchanged name.
 */
export async function renameRecentDocument(
    app: IApplication,
    item: RecentDocumentDTO,
    value: string,
): Promise<boolean> {
    const name = trimmedRenameName(value);
    if (name === undefined || name === item.name) return false;

    const openDocument = [...app.documents].find((document) => document.id === item.id);

    const stored = await app.storage.get(Constants.DBName, Constants.DocumentTable, item.id);
    if (stored !== undefined && stored !== null && typeof stored === "object") {
        stored.name = name;
        const rootNode = stored.models?.nodes?.[0];
        if (rootNode !== undefined && rootNode !== null && typeof rootNode === "object") {
            rootNode.name = name;
        }
        await app.storage.put(Constants.DBName, Constants.DocumentTable, item.id, stored);
    }

    const recent = await app.storage.get(Constants.DBName, Constants.RecentTable, item.id);
    await app.storage.put(Constants.DBName, Constants.RecentTable, item.id, {
        ...(recent ?? item),
        id: item.id,
        name,
    });

    if (openDocument !== undefined) openDocument.name = name;
    item.name = name;
    return true;
}

export interface InlineRenameOptions {
    /** Element showing the current name; hidden while the input is up, restored after. */
    anchor: HTMLElement;
    currentName: string;
    inputClassName?: string;
    /** Called with the trimmed new name; empty/unchanged names never reach it. */
    onCommit: (name: string) => void | Promise<void>;
}

const editingAnchors = new WeakSet<HTMLElement>();

/**
 * Swaps `anchor` for a text input holding the current name (pre-selected).
 * Enter or losing focus commits, Escape cancels, and an empty/whitespace or
 * unchanged name keeps the old one. Clicks and keys inside the input never
 * bubble to the tab/card underneath. Returns the input, or `undefined` when
 * this anchor is already being renamed.
 */
export function startInlineRename(options: InlineRenameOptions): HTMLInputElement | undefined {
    const { anchor, currentName } = options;
    if (editingAnchors.has(anchor) || anchor.parentElement === null) return undefined;
    editingAnchors.add(anchor);

    let finished = false;
    const previousDisplay = anchor.style.display;

    const finish = (commit: boolean) => {
        if (finished) return;
        finished = true;
        editingAnchors.delete(anchor);
        const name = commit ? trimmedRenameName(editor.value) : undefined;
        editor.remove();
        anchor.style.display = previousDisplay;
        if (name !== undefined && name !== currentName) {
            void Promise.resolve()
                .then(() => options.onCommit(name))
                .catch((error) => Logger.warn(`rename to "${name}" could not be saved`, error));
        }
    };

    const editor = input({
        className: options.inputClassName ?? "",
        type: "text",
        value: currentName,
        onclick: (e: Event) => e.stopPropagation(),
        ondblclick: (e: Event) => e.stopPropagation(),
        onkeydown: (e: KeyboardEvent) => {
            e.stopPropagation();
            // Enter that confirms an IME composition (Vietnamese input) is not a commit.
            if (e.isComposing) return;
            if (e.key === "Enter") {
                e.preventDefault();
                finish(true);
            } else if (e.key === "Escape") {
                e.preventDefault();
                finish(false);
            }
        },
        onblur: () => finish(true),
    }) as HTMLInputElement;
    // A press inside the input must not activate/close the tab or open the card;
    // blur (clicking elsewhere) still commits via onblur above.
    editor.addEventListener("mousedown", (e) => e.stopPropagation());

    anchor.parentElement.insertBefore(editor, anchor);
    anchor.style.display = "none";
    editor.focus();
    editor.select();
    return editor;
}
