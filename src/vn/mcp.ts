import { UsageError } from "../cli/errors.js";

export interface ToolInfo {
  name: string;
  description?: string;
  inputSchema?: { properties?: Record<string, unknown>; required?: string[] };
}

/** The server could not be reached, refused a request or answered something unexpected. */
export class McpError extends UsageError {
  override name = "McpError";
}

type Json = Record<string, unknown>;

/** The result of a tool call as text: the text blocks of its content joined by line breaks. */
export function textOf(result: unknown): string {
  const content = (result as { content?: unknown } | undefined)?.content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((b): b is { text: string } => typeof (b as { text?: unknown })?.text === "string")
    .map((b) => b.text)
    .join("\n");
}

/** A minimal MCP client over HTTP (JSON-RPC 2.0). The token only travels in the Authorization header. */
export class McpClient {
  private session: string | undefined;
  private nextId = 1;

  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly timeoutMs = 30_000,
  ) {}

  /** Text that is safe to show: the token is replaced wherever it appears. */
  private redact(text: string): string {
    return text.split(this.token).join("<token>");
  }

  private async post(body: Json, wantAnswer: boolean, id?: number): Promise<unknown> {
    let res: Response;
    try {
      res = await fetch(this.url, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.token}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          ...(this.session ? { "mcp-session-id": this.session } : {}),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
        // A redirect would send the token to another address: refuse it.
        redirect: "error",
      });
    } catch (e) {
      const name = (e as { name?: string }).name;
      if (name === "TimeoutError" || name === "AbortError") {
        throw new McpError(`the server did not answer within ${this.timeoutMs} ms`);
      }
      const code = (e as { cause?: { code?: string } }).cause?.code ?? "no connection";
      throw new McpError(this.redact(`cannot reach the server (${code})`));
    }
    const session = res.headers.get("mcp-session-id");
    if (session) this.session = session;
    let text: string;
    try {
      text = await res.text();
    } catch {
      throw new McpError(`the server did not answer within ${this.timeoutMs} ms`);
    }
    if (!res.ok) {
      throw new McpError(this.redact(`the server answered HTTP ${res.status}: ${text.trim().slice(0, 200)}`));
    }
    if (!wantAnswer || text.trim() === "") return undefined;
    return this.parse(text, res.headers.get("content-type") ?? "", id);
  }

  /** The reply to request `id`: the JSON body, or the event of a stream (or batch) that carries that id. */
  private parse(text: string, contentType: string, id: number | undefined): unknown {
    const messages: unknown[] = [];
    try {
      if (contentType.includes("text/event-stream")) {
        for (const line of text.split(/\r?\n/)) {
          if (line.startsWith("data:") && line.slice(5).trim() !== "") messages.push(JSON.parse(line.slice(5)));
        }
      } else {
        const body = JSON.parse(text) as unknown;
        messages.push(...(Array.isArray(body) ? body : [body]));
      }
    } catch {
      throw new McpError("the server answered something that is not JSON");
    }
    if (id === undefined) return messages[0];
    const reply = messages.find((m) => (m as { id?: unknown } | null)?.id === id);
    if (reply === undefined) throw new McpError(`the server sent no reply to request ${id}`);
    return reply;
  }

  private async request(method: string, params?: Json): Promise<unknown> {
    const id = this.nextId++;
    const reply = (await this.post({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) }, true, id)) as
      | { result?: unknown; error?: { message?: string } }
      | undefined;
    if (reply?.error)
      throw new McpError(this.redact(`the server refused ${method}: ${reply.error.message ?? "no reason"}`));
    return reply?.result;
  }

  /** Start a session; the result holds the server info and its instructions. */
  async initialize(): Promise<unknown> {
    const result = await this.request("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "vn-design-snapshot", version: "0" },
    });
    await this.post({ jsonrpc: "2.0", method: "notifications/initialized" }, false);
    return result;
  }

  async listTools(): Promise<ToolInfo[]> {
    const result = (await this.request("tools/list")) as { tools?: ToolInfo[] } | undefined;
    return result?.tools ?? [];
  }

  async callTool(name: string, args: Json = {}): Promise<unknown> {
    return this.request("tools/call", { name, arguments: args });
  }
}
