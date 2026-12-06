// Runs the built package (dist/) against a local HTTP server that plays the API. `npm ci` builds dist/ first.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import * as ai from "ai";
import { ScrapingRabbit, ENDPOINTS } from "scrapingrabbit";
import { scrapingRabbitTools, API_KEY_ENV } from "../dist/index.js";

let server;
let baseUrl;
let requests = [];
let reply = { status: 200, body: { success: true, message: "ok", data: {} } };
let holdMs = 0;

before(async () => {
  server = createServer((req, res) => {
    requests.push({ url: req.url, headers: req.headers });
    setTimeout(() => {
      if (res.destroyed) return;
      res.writeHead(reply.status, { "content-type": "application/json", ...(reply.headers ?? {}) });
      res.end(JSON.stringify(reply.body));
    }, holdMs);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/v1`;
});
after(() => server.close());

const client = () => new ScrapingRabbit({ apiKey: "sr_live_test", baseUrl, maxRetries: 0 });
const ok = (data) => ({ status: 200, body: { success: true, message: "ok", data } });
const callOptions = (extra = {}) => ({ toolCallId: "call_1", messages: [], ...extra });
const validate = (tool, value) => ai.asSchema(tool.inputSchema).validate(value);

test("builds one tool per endpoint, keyed by method name, with descriptions and credits", () => {
  const tools = scrapingRabbitTools({ client: client() });
  assert.deepEqual(Object.keys(tools), ENDPOINTS.map((e) => e.name));
  for (const tool of Object.values(tools)) {
    assert.ok(tool.description.length > 20);
    assert.match(tool.description, /Free\.|Costs \d+ credits? when it returns data\./);
  }
});

test("the JSON schema lists the endpoint's string params and required ones", async () => {
  const { youtubeTranscript } = scrapingRabbitTools({ client: client(), include: ["youtubeTranscript"] });
  const schema = await ai.asSchema(youtubeTranscript.inputSchema).jsonSchema;
  const endpoint = ENDPOINTS.find((e) => e.name === "youtubeTranscript");
  assert.equal(schema.type, "object");
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(Object.keys(schema.properties), endpoint.params.map((p) => p.name));
  assert.deepEqual(schema.required, endpoint.params.filter((p) => p.required).map((p) => p.name));
});

test("validation rejects unknown, non-string and missing required arguments", async () => {
  const { youtubeTranscript } = scrapingRabbitTools({ client: client(), include: ["youtubeTranscript"] });
  const required = ENDPOINTS.find((e) => e.name === "youtubeTranscript").params.find((p) => p.required).name;
  const unknown = await validate(youtubeTranscript, { [required]: "x", nope: "1" });
  assert.equal(unknown.success, false);
  assert.match(unknown.error.message, /Unknown argument "nope"/);
  const wrongType = await validate(youtubeTranscript, { [required]: 5 });
  assert.match(wrongType.error.message, /must be a string/);
  const missing = await validate(youtubeTranscript, { [required]: "  " });
  assert.match(missing.error.message, /Missing required argument/);
  const fine = await validate(youtubeTranscript, { [required]: "https://youtu.be/dQw4w9WgXcQ" });
  assert.equal(fine.success, true);
});

test("execute calls the endpoint with the arguments and returns data", async () => {
  requests = [];
  reply = ok({ transcript: "hello" });
  const { youtubeTranscript } = scrapingRabbitTools({ client: client() });
  const endpoint = ENDPOINTS.find((e) => e.name === "youtubeTranscript");
  const name = endpoint.params.find((p) => p.required).name;
  const result = await youtubeTranscript.execute({ [name]: "dQw4w9WgXcQ" }, callOptions());
  assert.deepEqual(result, { transcript: "hello" });
  const url = new URL(requests[0].url, "http://x");
  assert.equal(url.pathname, `/v1${endpoint.path}`);
  assert.equal(url.searchParams.get(name), "dQw4w9WgXcQ");
});

test("an endpoint without params is called without a query", async () => {
  requests = [];
  reply = ok({ credits: 42 });
  const { accountCredits } = scrapingRabbitTools({ client: client(), include: ["accountCredits"] });
  assert.deepEqual(await accountCredits.execute({}, callOptions()), { credits: 42 });
  assert.equal(new URL(requests[0].url, "http://x").search, "");
});

test("API errors are thrown with code, message and the not-charged note", async () => {
  reply = { status: 400, body: { success: false, code: "INVALID_PARAMETERS", message: "Not a YouTube link" } };
  const { youtubeTranscript } = scrapingRabbitTools({ client: client() });
  await assert.rejects(
    youtubeTranscript.execute({ video_url: "nope" }, callOptions()),
    { message: "INVALID_PARAMETERS: Not a YouTube link (failed calls are not charged)" },
  );
});

test("long results are cut to maxChars of JSON", async () => {
  reply = ok({ transcript: "a".repeat(5000) });
  const { accountCredits } = scrapingRabbitTools({ client: client(), include: ["accountCredits"], maxChars: 1000 });
  const result = await accountCredits.execute({}, callOptions());
  assert.equal(result.truncated, true);
  assert.equal(result.json.length, 1000);
  assert.ok(result.originalLength > 5000);
});

test("aborting the generation cancels the HTTP call", async () => {
  reply = ok({});
  holdMs = 2000;
  try {
    const { accountCredits } = scrapingRabbitTools({ client: client(), include: ["accountCredits"] });
    const controller = new AbortController();
    const started = Date.now();
    setTimeout(() => controller.abort(new Error("stop")), 50);
    await assert.rejects(accountCredits.execute({}, callOptions({ abortSignal: controller.signal })));
    assert.ok(Date.now() - started < 1500, "returned before the server answered");
  } finally {
    holdMs = 0;
  }
});

test("a missing key fails on the call, not when building tools", async () => {
  const saved = process.env[API_KEY_ENV];
  delete process.env[API_KEY_ENV];
  try {
    const { accountCredits } = scrapingRabbitTools();
    await assert.rejects(accountCredits.execute({}, callOptions()), /API key is required/);
  } finally {
    if (saved !== undefined) process.env[API_KEY_ENV] = saved;
  }
});

test("unknown include names and bad maxChars are rejected", () => {
  assert.throws(() => scrapingRabbitTools({ include: ["nope"] }), /Unknown tool name/);
  assert.throws(() => scrapingRabbitTools({ maxChars: 5 }), /maxChars/);
});

test("the CommonJS build works", () => {
  const cjs = createRequire(import.meta.url)("../dist/index.cjs");
  assert.equal(Object.keys(cjs.scrapingRabbitTools({ client: client() })).length, ENDPOINTS.length);
});

// End to end through the AI SDK's own tool loop, with its mock model (ai 7 ships MockLanguageModelV4).
test("generateText runs a tool call from the model and feeds the result back", async (t) => {
  const testing = await import("ai/test");
  const Mock = testing.MockLanguageModelV4;
  if (!Mock) return t.skip("this ai version has no MockLanguageModelV4");
  requests = [];
  reply = ok({ credits: 7 });
  const usage = { inputTokens: { total: 1, noCache: 1 }, outputTokens: { total: 1, text: 1 } };
  let call = 0;
  let secondPrompt;
  const model = new Mock({
    doGenerate: async (options) => {
      call += 1;
      if (call === 1) {
        return {
          content: [{ type: "tool-call", toolCallId: "c1", toolName: "accountCredits", input: "{}" }],
          finishReason: { unified: "tool-calls", raw: "tool_calls" },
          usage,
          warnings: [],
        };
      }
      secondPrompt = options.prompt;
      return { content: [{ type: "text", text: "You have 7 credits." }], finishReason: { unified: "stop", raw: "stop" }, usage, warnings: [] };
    },
  });
  const result = await ai.generateText({
    model,
    prompt: "How many credits do I have?",
    tools: scrapingRabbitTools({ client: client(), include: ["accountCredits"] }),
    stopWhen: ai.stepCountIs(3),
  });
  assert.equal(result.text, "You have 7 credits.");
  assert.equal(requests.length, 1);
  assert.match(JSON.stringify(secondPrompt), /"credits":7/);
});
