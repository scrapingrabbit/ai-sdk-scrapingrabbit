import { ENDPOINTS, ScrapingRabbit, ScrapingRabbitError, type Endpoint } from "scrapingrabbit";
import { jsonSchema, tool, type Tool } from "ai";

export const API_KEY_ENV = "SCRAPINGRABBIT_API_KEY";
/** Results longer than this many characters (as JSON) are cut, so one call can't flood the model's context. */
export const DEFAULT_MAX_CHARS = 60_000;
const NOT_CHARGED = " (failed calls are not charged)";

export type EndpointName = Endpoint["name"];
type Input = Record<string, string>;

export interface ScrapingRabbitToolsOptions {
  /** API key. Defaults to the SCRAPINGRABBIT_API_KEY environment variable. */
  apiKey?: string;
  /** Only build these tools (endpoint method names, for example ["youtubeTranscript"]). Default: all. */
  include?: readonly EndpointName[];
  /** Cut results longer than this many characters of JSON. Default 60000. */
  maxChars?: number;
  /** Bring your own client (custom base URL, timeout or tests). Takes precedence over apiKey. */
  client?: ScrapingRabbit;
}

/** The client is created on the first tool call, so building the tools never throws for a missing key. */
function lazyClient(options: ScrapingRabbitToolsOptions): () => ScrapingRabbit {
  let client = options.client;
  return () => {
    if (!client) {
      const apiKey = options.apiKey ?? process.env[API_KEY_ENV];
      if (!apiKey) {
        throw new Error(
          `A ScrapingRabbit API key is required. Pass { apiKey } or set ${API_KEY_ENV}. ` +
            "Get one at https://scrapingrabbit.com/login",
        );
      }
      client = new ScrapingRabbit({ apiKey });
    }
    return client;
  };
}

/** Checks the model's arguments against the endpoint: known names only, strings only, required ones present. */
function validator(endpoint: Endpoint) {
  const known = new Map(endpoint.params.map((p) => [p.name, p]));
  return (value: unknown): { success: true; value: Input } | { success: false; error: Error } => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return { success: false, error: new Error("Arguments must be an object.") };
    }
    const input: Input = {};
    for (const [name, raw] of Object.entries(value)) {
      if (!known.has(name)) {
        const allowed = endpoint.params.map((p) => p.name).join(", ") || "none";
        return { success: false, error: new Error(`Unknown argument "${name}". Allowed: ${allowed}.`) };
      }
      if (raw === undefined || raw === null) continue;
      if (typeof raw !== "string") return { success: false, error: new Error(`Argument "${name}" must be a string.`) };
      input[name] = raw;
    }
    const missing = endpoint.params.filter((p) => p.required && !input[p.name]?.trim()).map((p) => p.name);
    if (missing.length) return { success: false, error: new Error(`Missing required argument: ${missing.join(", ")}.`) };
    return { success: true, value: input };
  };
}

function inputSchema(endpoint: Endpoint) {
  return jsonSchema<Input>(
    {
      type: "object",
      properties: Object.fromEntries(
        endpoint.params.map((p) => [p.name, { type: "string", description: p.description }]),
      ),
      required: endpoint.params.filter((p) => p.required).map((p) => p.name),
      additionalProperties: false,
    },
    { validate: validator(endpoint) },
  );
}

function describe(endpoint: Endpoint): string {
  const cost = endpoint.credits === 0 ? "Free." : `Costs ${endpoint.credits} credit${endpoint.credits === 1 ? "" : "s"} when it returns data.`;
  return `${endpoint.description || endpoint.summary} ${cost}`.trim();
}

/** Keeps the data as is when it fits; otherwise returns the first maxChars characters of its JSON. */
function fit(data: unknown, maxChars: number): unknown {
  const text = JSON.stringify(data ?? null);
  if (text.length <= maxChars) return data;
  return { truncated: true, originalLength: text.length, json: text.slice(0, maxChars) };
}

function buildTool(endpoint: Endpoint, getClient: () => ScrapingRabbit, maxChars: number): Tool<Input, unknown> {
  return tool({
    description: describe(endpoint),
    inputSchema: inputSchema(endpoint),
    execute: async (input, { abortSignal }) => {
      const client = getClient();
      // Generated methods take (params, options), or just (options) when the endpoint has no params.
      const method = client[endpoint.name] as (...args: unknown[]) => Promise<unknown>;
      const options = { signal: abortSignal };
      try {
        const data = await (endpoint.params.length ? method.call(client, input, options) : method.call(client, options));
        return fit(data, maxChars);
      } catch (error) {
        // Thrown errors reach the model as a tool error, so it can fix its arguments or try another way.
        // ScrapingRabbitError's message is already "CODE: message".
        if (error instanceof ScrapingRabbitError) throw new Error(`${error.message}${NOT_CHARGED}`, { cause: error });
        throw error;
      }
    },
  });
}

/**
 * One AI SDK tool per ScrapingRabbit endpoint, keyed by method name (youtubeTranscript, tiktokProfileViewer, ...).
 * Spread into `tools` for generateText, streamText or an Agent; Mastra accepts them too.
 */
export function scrapingRabbitTools(options: ScrapingRabbitToolsOptions = {}): Record<string, Tool<Input, unknown>> {
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;
  if (!Number.isInteger(maxChars) || maxChars < 100) throw new Error("maxChars must be an integer of at least 100.");
  const names = new Set<string>(ENDPOINTS.map((e) => e.name));
  const unknown = (options.include ?? []).filter((name) => !names.has(name));
  if (unknown.length) throw new Error(`Unknown tool name(s): ${unknown.join(", ")}.`);
  const wanted = options.include ? new Set<string>(options.include) : names;
  const getClient = lazyClient(options);
  return Object.fromEntries(
    ENDPOINTS.filter((e) => wanted.has(e.name)).map((e) => [e.name, buildTool(e, getClient, maxChars)]),
  );
}

export { ENDPOINTS };
