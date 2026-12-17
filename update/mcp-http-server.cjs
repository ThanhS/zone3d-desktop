// Chili3D MCP over HTTP - giong VNSKET: may chu MCP chay trong app, AI noi qua
//   POST http://127.0.0.1:17374/mcp  +  header  Authorization: Bearer <token>
// Token sinh ngau nhien lan dau, luu o --token-file (mac dinh ~/.chili3d-desktop/mcp-token.txt).
// May chu nay chi la cua truoc: moi tool goi thang vao daemon cua @chili3d/mcp
// (doc session o ~/.chili3d-mcp/session.json de biet cong), trang web moi la noi
// that su ve/mo hinh - giong he nhu ban stdio (mcp.mjs) nhung qua HTTP + Bearer.
//
// Ban CommonJS (.cjs): app Electron goi bang require() - import() dong cua file .mjs
// nam trong app.asar bi loi tren Windows, lam cua so khong mo duoc (v1.1.0).
// Part of the Chili3d Project, under the AGPL-3.0 License.
const { createServer } = require("node:http");
const { readFile, writeFile, mkdir } = require("node:fs/promises");
const { randomBytes, randomUUID } = require("node:crypto");
const { homedir } = require("node:os");
const { join } = require("node:path");
const { Server } = require("@modelcontextprotocol/sdk/server/index.js");
const { StreamableHTTPServerTransport } = require("@modelcontextprotocol/sdk/server/streamableHttp.js");
const { CallToolRequestSchema, ListToolsRequestSchema } = require("@modelcontextprotocol/sdk/types.js");

const PREFIX = "chili3d_";
const VERSION = "0.8.0";
const GUIDE = [
  "Chili3D MCP over HTTP. The page (Electron app) is the only thing that touches the document.",
  "Call chili3d_status first. If no page is connected, ask the user to open the Chili3D desktop app.",
  "Drawing ops are millimetres; angles are degrees.",
].join("\n");

const RUN_DIR = join(homedir(), ".chili3d-mcp");

async function loadToken(tokenFile) {
  try {
    const t = (await readFile(tokenFile, "utf8")).trim();
    if (t) return t;
  } catch {}
  const token = randomBytes(32).toString("hex");
  await mkdir(tokenFile.slice(0, tokenFile.lastIndexOf("/")), { recursive: true });
  await writeFile(tokenFile, token, { mode: 0o600 });
  return token;
}

async function readSession() {
  try {
    return JSON.parse(await readFile(join(RUN_DIR, "session.json"), "utf8"));
  } catch {
    return undefined;
  }
}

async function requestJson(path, body, method = "POST", timeoutMs = 10000) {
  const session = await readSession();
  if (!session?.port) throw new Error("chili3d-mcp is not running");
  const res = await fetch(`http://127.0.0.1:${session.port}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`daemon responded ${res.status}`);
  return res.json();
}

const rpc = (body) =>
  requestJson("/rpc", body, "POST", (body?.timeoutMs ?? 180000) + 20000);
const daemonStatus = () => requestJson("/health", undefined, "GET");
const listTools = async () => {
  const reply = await rpc({ method: "list" });
  return reply.ok ? reply.tools : [];
};
const callTool = (name, toolArgs = {}, timeoutMs) =>
  rpc({ method: "call", name, args: toolArgs, timeoutMs });

const BOOTSTRAP = [
  {
    name: `${PREFIX}open`,
    description:
      "Report how to connect a Chili3D page. The Electron desktop app opens its own page automatically; ask the user to open it if chili3d_status reports no connected page.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: `${PREFIX}status`,
    description:
      "Report whether a Chili3D page is connected, which port the bridge is on, and how many tools the page offers.",
    inputSchema: { type: "object", properties: {} },
  },
];

function toMcpTool(tool) {
  return {
    name: `${PREFIX}${tool.name}`,
    description: tool.description,
    inputSchema: tool.parameters ?? { type: "object", properties: {} },
  };
}
const text = (value) => ({ content: [{ type: "text", text: String(value) }] });
const failure = (message) => ({ content: [{ type: "text", text: message }], isError: true });
function toContent(reply) {
  if (!reply?.ok) return failure(reply?.content ?? "the tool failed");
  const content = [{ type: "text", text: reply.content }];
  for (const image of reply.images ?? []) {
    content.push({ type: "image", data: image.data, mimeType: image.mediaType });
  }
  return { content };
}

function createMcpServer() {
  const server = new Server(
    { name: "chili3d-mcp", version: VERSION },
    { capabilities: { tools: { listChanged: true } }, instructions: GUIDE },
  );
  let pageTools = [];
  let seen = -1;
  let refreshing;
  const refresh = async (notify) => {
    if (refreshing) return refreshing;
    refreshing = (async () => {
      const health = await daemonStatus();
      if (health.toolsVersion === seen) return;
      const descriptors = health.connected ? await listTools() : [];
      pageTools = descriptors.map(toMcpTool);
      seen = health.toolsVersion;
      if (notify) await server.sendToolListChanged();
    })().finally(() => {
      refreshing = undefined;
    });
    return refreshing;
  };
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    await refresh(false).catch(() => undefined);
    return { tools: [...BOOTSTRAP, ...pageTools] };
  });
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const name = request.params.name;
    const toolArgs = request.params.arguments ?? {};
    try {
      if (name === `${PREFIX}open`) {
        const health = await daemonStatus().catch(() => null);
        return text(
          health?.connected
            ? `Chili3D page is connected (bridge port ${health.port}).`
            : "No Chili3D page is connected. Ask the user to open the Chili3D desktop app.",
        );
      }
      if (name === `${PREFIX}status`) return text(JSON.stringify(await daemonStatus(), null, 2));
      if (!name.startsWith(PREFIX)) return failure(`unknown tool: ${name}`);
      return toContent(await callTool(name.slice(PREFIX.length), toolArgs));
    } catch (error) {
      return failure(error instanceof Error ? error.message : String(error));
    }
  });
  const timer = setInterval(() => void refresh(true).catch(() => undefined), 1000);
  timer.unref();
  return server;
}

async function startMcpHttpServer(options = {}) {
  const PORT = options.port ?? 17374;
  const APP_URL = options.appUrl ?? "http://127.0.0.1:8080/";
  const TOKEN_FILE = options.tokenFile ?? join(homedir(), ".chili3d-desktop", "mcp-token.txt");
  const token = await loadToken(TOKEN_FILE);
  const transports = new Map();

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname === "/health" && req.method === "GET") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, service: "chili3d-mcp-http", port: PORT }));
      return;
    }
    if (url.pathname === "/config" && req.method === "GET") {
      if (req.headers.authorization !== `Bearer ${token}`) {
        res.writeHead(401, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "missing or invalid Authorization: Bearer <token>" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          mcpServers: {
            chili3d: {
              url: `http://127.0.0.1:${PORT}/mcp`,
              headers: { Authorization: `Bearer ${token}` },
            },
          },
        }),
      );
      return;
    }
    if (url.pathname !== "/mcp") {
      res.writeHead(404);
      res.end();
      return;
    }
    if (req.headers.authorization !== `Bearer ${token}`) {
      res.writeHead(401, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "missing or invalid Authorization: Bearer <token>" }));
      return;
    }
    const sessionId = req.headers["mcp-session-id"];
    if (req.method === "POST") {
      let body;
      try {
        body = JSON.parse(await new Promise((resolve, reject) => {
          let data = "";
          req.on("data", (c) => (data += c));
          req.on("end", () => resolve(data));
          req.on("error", reject);
        }));
      } catch {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "invalid JSON body" }));
        return;
      }
      let transport = sessionId ? transports.get(sessionId) : undefined;
      if (!transport) {
        transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: (id) => transports.set(id, transport),
        });
        transport.onclose = () => {
          if (transport.sessionId) transports.delete(transport.sessionId);
        };
        const mcpServer = createMcpServer();
        await mcpServer.connect(transport);
      }
      await transport.handleRequest(req, res, body);
      return;
    }
    if (req.method === "GET") {
      const transport = sessionId ? transports.get(sessionId) : undefined;
      if (!transport) {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "no session" }));
        return;
      }
      await transport.handleRequest(req, res);
      return;
    }
    if (req.method === "DELETE") {
      const transport = sessionId ? transports.get(sessionId) : undefined;
      if (transport) await transport.handleRequest(req, res);
      else {
        res.writeHead(404);
        res.end();
      }
      return;
    }
    res.writeHead(405);
    res.end();
  });

  await new Promise((resolve) => {
    server.listen(PORT, "127.0.0.1", () => {
      console.log(`[chili3d-mcp-http] listening on http://127.0.0.1:${PORT}/mcp`);
      console.log(`[chili3d-mcp-http] token file: ${TOKEN_FILE}`);
      console.log(`[chili3d-mcp-http] app url: ${APP_URL}`);
      resolve();
    });
  });
  return { server, token, port: PORT };
}

module.exports = { startMcpHttpServer };

// Chay doc lap: node mcp-http-server.cjs [--port=17374] [--app-url=...] [--token-file=...]
if (require.main === module) {
  const args = Object.fromEntries(
    process.argv.slice(2).map((a) => {
      const [k, v] = a.split("=");
      return [k.replace(/^--/, ""), v ?? true];
    }),
  );
  startMcpHttpServer({
    port: Number(args.port ?? 17374),
    appUrl: args["app-url"],
    tokenFile: args["token-file"],
  }).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
