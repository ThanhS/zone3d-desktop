// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { CAMERA_FLY_DURATION, type IDocument, type INode } from "@chili3d/core";

/**
 * "Agent Live": after a `run_program` transaction commits, replay the nodes it created
 * one by one — hide them all, then reveal each in creation order with a highlight — so
 * the user watches the model being drawn instead of seeing it appear all at once.
 * The replay is purely presentational: visibility toggles run with history disabled,
 * the previous selection is restored, and the tool result is unchanged.
 */

export type AgentLiveSpeed = "slow" | "normal" | "fast";

/** A node a program created (or removed), as `run_program` reports it. */
export interface AgentLiveNodeRef {
    nodeId: string;
    name: string;
}

interface AgentLiveSettings {
    enabled: boolean;
    speed: AgentLiveSpeed;
}

export interface AgentLiveApi {
    enabled: boolean;
    speed: AgentLiveSpeed;
    readonly replaying: boolean;
}

declare global {
    interface Window {
        __zone3dAgentLive?: AgentLiveApi;
    }
}

const STORAGE_KEY = "zone3d.agentLive";
/** Hard ceiling for one replay, however many nodes the program created. */
const MAX_REPLAY_MS = 10_000;
/** Below this a step is not really watchable, so large programs reveal in batches. */
const MIN_INTERVAL_MS = 30;
const BASE_INTERVAL_MS: Record<AgentLiveSpeed, number> = { slow: 500, normal: 240, fast: 100 };
const SPEED_LABELS: Record<AgentLiveSpeed, string> = { slow: "Chậm", normal: "Thường", fast: "Nhanh" };
const LOG_LINES = 5;

const settings: AgentLiveSettings = loadSettings();
let replaying = false;
let cancelRequested = false;

function loadSettings(): AgentLiveSettings {
    const fallback: AgentLiveSettings = { enabled: true, speed: "normal" };
    try {
        const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw) as Partial<AgentLiveSettings>;
        return {
            enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : fallback.enabled,
            speed: parsed.speed !== undefined && parsed.speed in BASE_INTERVAL_MS ? parsed.speed : "normal",
        };
    } catch {
        return fallback;
    }
}

function saveSettings(): void {
    try {
        globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
        // Private mode / storage full: the in-memory setting still applies this session.
    }
}

function setEnabled(enabled: boolean): void {
    settings.enabled = enabled;
    saveSettings();
    syncPanelControls();
    // Switching off mid-replay stops it; the replay's cleanup reveals everything at once.
    if (!enabled && replaying) cancelRequested = true;
}

function setSpeed(speed: AgentLiveSpeed): void {
    if (!(speed in BASE_INTERVAL_MS)) return;
    settings.speed = speed;
    saveSettings();
    syncPanelControls();
}

// Exposed for automated checks (and the console): toggle without hunting for the panel.
if (typeof window !== "undefined") {
    window.__zone3dAgentLive = {
        get enabled() {
            return settings.enabled;
        },
        set enabled(value: boolean) {
            setEnabled(Boolean(value));
        },
        get speed() {
            return settings.speed;
        },
        set speed(value: AgentLiveSpeed) {
            setSpeed(value);
        },
        get replaying() {
            return replaying;
        },
    };
}

/**
 * Replay the nodes a committed program created. Never throws and never changes the
 * document's end state: on any failure (or when switched off mid-replay) every node is
 * made visible again, history and selection are restored, and the caller returns its
 * result exactly as if the replay had not happened.
 */
export async function replayCreatedNodes(
    doc: IDocument,
    created: readonly AgentLiveNodeRef[],
    removed: readonly AgentLiveNodeRef[] = [],
): Promise<void> {
    if (!settings.enabled || replaying || created.length === 0) return;
    let nodes: INode[];
    let previousSelection: INode[];
    try {
        nodes = resolveReplayNodes(doc, created, removed);
        if (nodes.length === 0) return;
        previousSelection = doc.selection.getSelectedNodes();
    } catch (error) {
        console.warn("Agent Live could not start; leaving the scene as-is", error);
        return;
    }

    replaying = true;
    cancelRequested = false;
    try {
        showPanel();
        setPanelStatus(`Đang vẽ bước 0/${nodes.length}…`, 0);
        clearPanelLog();
        pushPanelLog(`Bắt đầu vẽ ${nodes.length} vật`);
        await runReplay(doc, nodes);
        if (cancelRequested) {
            setPanelStatus(`Đã dừng — đã hiện tất cả ${nodes.length} vật`, 100);
        } else {
            setPanelStatus(`Hoàn tất ${nodes.length} vật`, 100);
            pushPanelLog(`Hoàn tất ${nodes.length} vật`);
        }
    } catch (error) {
        console.warn("Agent Live replay failed; restoring the scene", error);
        setPanelStatus("Agent Live gặp lỗi — đã hiện tất cả", 100);
    } finally {
        restoreScene(doc, nodes, previousSelection);
        replaying = false;
        cancelRequested = false;
        syncPanelControls();
    }
}

/** Created nodes that still exist, are visible, and were not removed again in the same program. */
function resolveReplayNodes(
    doc: IDocument,
    created: readonly AgentLiveNodeRef[],
    removed: readonly AgentLiveNodeRef[],
): INode[] {
    const removedIds = new Set(removed.map((entry) => entry.nodeId));
    const seen = new Set<string>();
    const nodes: INode[] = [];
    for (const entry of created) {
        if (removedIds.has(entry.nodeId) || seen.has(entry.nodeId)) continue;
        seen.add(entry.nodeId);
        const node = doc.modelManager.findNode((candidate) => candidate.id === entry.nodeId);
        // A node the program itself left hidden stays hidden; replaying it would undo that.
        if (node?.visible && node.parentVisible) nodes.push(node);
    }
    return nodes;
}

async function runReplay(doc: IDocument, nodes: INode[]): Promise<void> {
    const total = nodes.length;
    const batchSize = Math.max(1, Math.ceil(total / Math.floor(MAX_REPLAY_MS / MIN_INTERVAL_MS)));
    const deadline = Date.now() + MAX_REPLAY_MS;

    mutateWithoutHistory(doc, () => {
        for (const node of nodes) node.visible = false;
        doc.selection.clearSelection();
    });
    doc.visual.update();
    // Frame the whole scene up front (fit ignores visibility, so the hidden nodes count);
    // periodic refits below only matter if that ever changes or the scene grows mid-replay.
    fitCamera();

    let revealed = 0;
    while (revealed < total && !cancelRequested) {
        // Past the ceiling (slow frames ate the budget): reveal the rest in one step.
        const batch =
            Date.now() >= deadline ? nodes.slice(revealed) : nodes.slice(revealed, revealed + batchSize);
        revealed += batch.length;
        const current = batch[batch.length - 1];
        mutateWithoutHistory(doc, () => {
            for (const node of batch) node.visible = true;
            doc.selection.setSelectedNodes([current], false);
        });
        setPanelStatus(`Đang vẽ bước ${revealed}/${total}: ${current.name}`, (revealed / total) * 100);
        for (const node of batch) pushPanelLog(node.name);
        if (revealed === batch.length || revealed % 10 < batch.length) fitCamera();
        doc.visual.update();
        if (revealed < total && !cancelRequested) await waitStep(deadline, total - revealed, batchSize);
    }
}

/** Wait one step: the speed's interval, shrunk so the remaining steps fit before the deadline. */
async function waitStep(deadline: number, remainingNodes: number, batchSize: number): Promise<void> {
    const remainingWaits = Math.max(1, Math.ceil(remainingNodes / batchSize));
    const budget = Math.floor((deadline - Date.now()) / remainingWaits);
    const interval = Math.min(BASE_INTERVAL_MS[settings.speed], budget);
    // Sleep in slices so switching Agent Live off stops the replay at once, not a step later.
    const until = Date.now() + interval;
    while (!cancelRequested && Date.now() < until) {
        await new Promise((resolve) => setTimeout(resolve, Math.min(25, until - Date.now())));
    }
}

/** Reveal everything, put the selection back, and frame the finished model. */
function restoreScene(doc: IDocument, nodes: INode[], previousSelection: INode[]): void {
    try {
        mutateWithoutHistory(doc, () => {
            for (const node of nodes) node.visible = true;
            if (previousSelection.length > 0) doc.selection.setSelectedNodes(previousSelection, false);
            else doc.selection.clearSelection();
        });
    } catch (error) {
        console.warn("Agent Live could not restore visibility/selection", error);
    }
    try {
        fitCamera(CAMERA_FLY_DURATION);
        doc.visual.update();
    } catch (error) {
        console.warn("Agent Live could not refit the camera", error);
    }
}

/** Run a visibility/selection change without recording it in the undo history. */
function mutateWithoutHistory(doc: IDocument, mutate: () => void): void {
    const previous = doc.history.disabled;
    doc.history.disabled = true;
    try {
        mutate();
    } finally {
        doc.history.disabled = previous;
    }
}

function fitCamera(duration = 300): void {
    try {
        // scope "all": the replay's own highlight selection must not narrow the framing.
        globalThis.app?.activeView?.cameraController.fitContent({ duration, scope: "all" });
    } catch {
        // No application/view yet (headless checks): the replay still works without a camera.
    }
}

// --------------------------------------------------------------------------- panel

interface Panel {
    root: HTMLDivElement;
    body: HTMLDivElement;
    dot: HTMLSpanElement;
    toggle: HTMLButtonElement;
    collapse: HTMLButtonElement;
    speed: HTMLSelectElement;
    status: HTMLDivElement;
    progressFill: HTMLDivElement;
    log: HTMLDivElement;
    logLines: string[];
}

let panel: Panel | undefined;

function showPanel(): void {
    const current = ensurePanel();
    if (current === undefined) return;
    current.root.style.display = "block";
    current.body.style.display = "block";
    current.collapse.textContent = "–";
    syncPanelControls();
}

function ensurePanel(): Panel | undefined {
    if (panel !== undefined) return panel;
    if (typeof document === "undefined" || document.body === null) return undefined;

    const root = element("div", PANEL_STYLE);
    root.id = "zone3d-agent-live";
    const header = element("div", HEADER_STYLE);
    const dot = element("span", DOT_STYLE);
    const title = element("span", TITLE_STYLE);
    title.textContent = "Agent Live";
    const toggle = element("button", BUTTON_STYLE);
    toggle.type = "button";
    toggle.title = "Bật/tắt xem agent vẽ trực tiếp";
    toggle.addEventListener("click", () => setEnabled(!settings.enabled));
    const collapse = element("button", ICON_BUTTON_STYLE);
    collapse.type = "button";
    collapse.textContent = "–";
    collapse.title = "Thu gọn";
    collapse.addEventListener("click", () => {
        const hidden = body.style.display === "none";
        body.style.display = hidden ? "block" : "none";
        collapse.textContent = hidden ? "–" : "+";
    });
    const close = element("button", ICON_BUTTON_STYLE);
    close.type = "button";
    close.textContent = "×";
    close.title = "Ẩn panel (hiện lại ở lần vẽ sau)";
    close.addEventListener("click", () => {
        root.style.display = "none";
    });
    header.append(dot, title, toggle, collapse, close);

    const body = element("div", BODY_STYLE);
    const speedRow = element("label", SPEED_ROW_STYLE);
    const speedLabel = element("span", "");
    speedLabel.textContent = "Tốc độ";
    const speed = element("select", SELECT_STYLE);
    for (const value of Object.keys(SPEED_LABELS) as AgentLiveSpeed[]) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = SPEED_LABELS[value];
        speed.append(option);
    }
    speed.addEventListener("change", () => setSpeed(speed.value as AgentLiveSpeed));
    speedRow.append(speedLabel, speed);

    const status = element("div", STATUS_STYLE);
    status.textContent = "Sẵn sàng";
    const progress = element("div", PROGRESS_STYLE);
    const progressFill = element("div", PROGRESS_FILL_STYLE);
    progress.append(progressFill);
    const log = element("div", LOG_STYLE);
    body.append(speedRow, status, progress, log);
    root.append(header, body);
    document.body.append(root);

    panel = { root, body, dot, toggle, collapse, speed, status, progressFill, log, logLines: [] };
    syncPanelControls();
    return panel;
}

function syncPanelControls(): void {
    if (panel === undefined) return;
    panel.toggle.textContent = settings.enabled ? "Bật" : "Tắt";
    panel.toggle.setAttribute("aria-pressed", String(settings.enabled));
    panel.toggle.style.background = settings.enabled ? "#2563eb" : "#3f3f46";
    panel.speed.value = settings.speed;
    panel.dot.style.background = replaying ? "#22c55e" : settings.enabled ? "#60a5fa" : "#71717a";
}

function setPanelStatus(text: string, percent: number): void {
    if (panel === undefined) return;
    panel.status.textContent = text;
    panel.progressFill.style.width = `${Math.min(100, Math.max(0, percent))}%`;
    syncPanelControls();
}

function clearPanelLog(): void {
    if (panel === undefined) return;
    panel.logLines = [];
    panel.log.replaceChildren();
}

function pushPanelLog(line: string): void {
    if (panel === undefined) return;
    panel.logLines.push(line);
    panel.logLines = panel.logLines.slice(-LOG_LINES);
    panel.log.replaceChildren(
        ...panel.logLines.map((entry) => {
            const row = element("div", LOG_LINE_STYLE);
            row.textContent = entry;
            return row;
        }),
    );
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, style: string): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (style) node.style.cssText = style;
    return node;
}

const PANEL_STYLE = [
    "position:fixed",
    "left:16px",
    "bottom:16px",
    "z-index:10000",
    "width:280px",
    "max-width:calc(100vw - 32px)",
    "background:rgba(24,24,27,0.92)",
    "color:#f4f4f5",
    "border:1px solid rgba(255,255,255,0.14)",
    "border-radius:10px",
    "box-shadow:0 8px 28px rgba(0,0,0,0.45)",
    "font:13px/1.45 system-ui,-apple-system,'Segoe UI',sans-serif",
    "user-select:none",
].join(";");
const HEADER_STYLE = "display:flex;align-items:center;gap:8px;padding:8px 10px";
const DOT_STYLE = "width:9px;height:9px;border-radius:50%;background:#60a5fa;flex:none";
const TITLE_STYLE = "font-weight:600;flex:1";
const BUTTON_STYLE =
    "border:none;border-radius:999px;padding:2px 12px;color:#fff;background:#2563eb;cursor:pointer;font:inherit;font-size:12px";
const ICON_BUTTON_STYLE =
    "border:none;background:transparent;color:#d4d4d8;cursor:pointer;font:inherit;font-size:16px;line-height:1;padding:2px 4px";
const BODY_STYLE = "padding:0 10px 10px;display:block";
const SPEED_ROW_STYLE = "display:flex;align-items:center;gap:8px;color:#a1a1aa;font-size:12px";
const SELECT_STYLE =
    "background:#27272a;color:#f4f4f5;border:1px solid rgba(255,255,255,0.18);border-radius:6px;padding:2px 6px;font:inherit;font-size:12px";
const STATUS_STYLE = "margin-top:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
const PROGRESS_STYLE = "margin-top:6px;height:6px;border-radius:999px;background:#3f3f46;overflow:hidden";
const PROGRESS_FILL_STYLE = "height:100%;width:0;background:#3b82f6;transition:width 120ms linear";
const LOG_STYLE = "margin-top:8px;color:#a1a1aa;font-size:12px;min-height:0";
const LOG_LINE_STYLE = "white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
