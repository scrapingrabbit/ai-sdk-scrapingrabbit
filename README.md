# @scrapingrabbit/ai-sdk

[ScrapingRabbit](https://scrapingrabbit.com) tools for the [Vercel AI SDK](https://ai-sdk.dev) (and Mastra, which accepts AI SDK tools). One tool per API endpoint: YouTube, TikTok and X transcripts, YouTube comments and channels, Instagram, TikTok and Snapchat profiles, Amazon and Walmart products, Google News, Maps, Trends and autocomplete, App Store, and SEO data (domain authority, traffic, domain age), plus email verification.

The tools are built from the [`scrapingrabbit`](https://www.npmjs.com/package/scrapingrabbit) SDK's endpoint list, so they match the live API.

## Install

```bash
npm install @scrapingrabbit/ai-sdk ai
```

Works with `ai` 5, 6 and 7. Get an API key at [scrapingrabbit.com/login](https://scrapingrabbit.com/login) (100 free credits, no card) and set `SCRAPINGRABBIT_API_KEY`.

## Use

```ts
import { generateText, stepCountIs } from "ai";
import { scrapingRabbitTools } from "@scrapingrabbit/ai-sdk";

const { text } = await generateText({
  model: "openai/gpt-5-mini",
  tools: scrapingRabbitTools({ include: ["youtubeTranscript", "youtubeCommentExtractor"] }),
  stopWhen: stepCountIs(5),
  prompt: "Summarise this video and what commenters think of it: https://www.youtube.com/watch?v=dQw4w9WgXcQ",
});
```

`scrapingRabbitTools()` with no options gives every endpoint (31 tools). Passing `include` keeps the tool list short, which helps the model pick the right one and saves prompt tokens.

## Options

| Option | Default | |
|---|---|---|
| `apiKey` | `SCRAPINGRABBIT_API_KEY` | Read on the first tool call, so building the tools never throws. |
| `include` | all | Method names, for example `["tiktokProfileViewer"]`. The full list is the SDK's `ENDPOINTS` (re-exported here). |
| `maxChars` | `60000` | Longer results are cut and returned as `{ truncated, originalLength, json }`. |
| `client` | | A `ScrapingRabbit` client of your own (custom timeout, retries or base URL). |

## Errors and credits

Each tool's description says what a call costs. You pay only when a call returns data. When the API refuses a call (bad link, rate limit, private profile), the tool throws `CODE: message (failed calls are not charged)`, and the AI SDK passes that back to the model as a tool error so it can fix the input or try something else. Aborting the generation cancels the HTTP request.

Keep the key on your server.

## Also available

[Node.js client](https://github.com/scrapingrabbit/scrapingrabbit-node) · [Python client](https://github.com/scrapingrabbit/scrapingrabbit-python) · [MCP server](https://github.com/scrapingrabbit/scrapingrabbit-mcp) · [LangChain](https://github.com/scrapingrabbit/langchain-scrapingrabbit) · [LlamaIndex](https://github.com/scrapingrabbit/llama-index-tools-scrapingrabbit) · [CrewAI](https://github.com/scrapingrabbit/crewai-scrapingrabbit) · [API docs](https://scrapingrabbit.com/docs)

## Develop

```bash
npm ci        # installs and builds dist/
npm test      # runs the tools against a local fake API, plus one generateText run with the AI SDK's mock model
```

Release: bump `version`, then push a matching tag (`npm version patch && git push --follow-tags`). The publish workflow uses npm trusted publishing.

## License

MIT
