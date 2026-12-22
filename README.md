# @scrapingrabbit/ai-sdk

[ScrapingRabbit](https://scrapingrabbit.com) tools for the [Vercel AI SDK](https://ai-sdk.dev) (and Mastra, which accepts AI SDK tools). One tool per API endpoint: YouTube, TikTok and X transcripts, YouTube search, comments and replies, channels and their videos, playlists and posts, hashtags, trending Shorts, frames, dislikes and sponsor segments, Instagram, TikTok and Snapchat profiles, Amazon and Walmart products, Amazon offers, Walmart product details and reviews, Google News, Maps (businesses, places, reviews, photos), Trends and autocomplete, Google Flights, Hotels, Patents, Scholar author profiles, Finance, Ads Transparency and Play Store, App Store search, apps and reviews, and SEO data (domain authority, traffic, domain age), plus email verification.

The tools are built from the [`scrapingrabbit`](https://www.npmjs.com/package/scrapingrabbit) SDK's endpoint list, so they match the endpoints that SDK version knows.

## Install

```bash
npm install @scrapingrabbit/ai-sdk ai
```

Works with `ai` 5, 6 and 7 (ESM, or CommonJS on Node 20.19+ / 22.12+ when using `ai` 7, which is ESM-only). Get an API key at [scrapingrabbit.com/login](https://scrapingrabbit.com/login) (1,000 free credits, no card) and set `SCRAPINGRABBIT_API_KEY`.

## Use

```ts
import { generateText, stepCountIs } from "ai";
import { scrapingRabbitTools } from "@scrapingrabbit/ai-sdk";

const { text } = await generateText({
  model: "openai/gpt-5-mini",
  tools: scrapingRabbitTools({ include: ["amazonProductSearch", "walmartProductSearch", "googleNewsSearch"] }),
  stopWhen: stepCountIs(5),
  prompt: "Compare air fryer prices on Amazon and Walmart, and tell me if any brand is in the news this week.",
});
```

More prompts the tools can answer:

- "What is the engagement rate of @nasa on TikTok, and how big is their Instagram?"
- "Which local bakeries in Austin have the best ratings on Google Maps?"
- "Is example.com a strong domain? Give me its authority, traffic and age."
- "Summarise this video and what commenters think of it: https://www.youtube.com/watch?v=dQw4w9WgXcQ"

`scrapingRabbitTools()` with no options gives every endpoint the installed `scrapingrabbit` SDK knows, well over 100 tools (newer SDK releases add tools without a new version of this package). Passing `include` keeps the tool list short, which helps the model pick the right one and saves prompt tokens.

## Options

| Option | Default | |
|---|---|---|
| `apiKey` | `SCRAPINGRABBIT_API_KEY` | Read on the first tool call, so building the tools never throws. |
| `include` | all | Method names, for example `["tiktokProfileViewer"]`. The full list is the SDK's `ENDPOINTS` (re-exported here). |
| `maxChars` | `60000` | Results whose JSON is longer are returned as plain text: the start of the JSON plus a note that it was cut. Minimum 1000. |
| `client` | | A `ScrapingRabbit` client of your own (custom timeout, retries or base URL). Any version of the `scrapingrabbit` package works. |

## Errors and credits

Each tool's description says what a call costs. You pay only for successful calls. Failed calls are free, and so is a 404 (not found). A successful call with an empty result, such as a profile without posts, is charged like any other. When the API refuses a call (bad link, rate limit, private profile), the tool throws `CODE: message (failed calls are not charged)`, and the AI SDK passes that back to the model as a tool error (some versions prefix it with `Error: `) so it can fix the input or try something else. A client-side timeout or network error is reported without the "not charged" note, because the API may still have finished the call. Aborting the generation cancels the HTTP request.

Keep the key on your server.

## Also available

[Node.js client](https://github.com/scrapingrabbit/scrapingrabbit-node) · [Python client](https://github.com/scrapingrabbit/scrapingrabbit-python) · [MCP server](https://github.com/scrapingrabbit/scrapingrabbit-mcp) · [LangChain](https://github.com/scrapingrabbit/langchain-scrapingrabbit) · [LlamaIndex](https://github.com/scrapingrabbit/llama-index-tools-scrapingrabbit) · [CrewAI](https://github.com/scrapingrabbit/crewai-scrapingrabbit) · [API docs](https://scrapingrabbit.com/docs)

## Develop

```bash
npm ci        # installs and builds dist/
npm test      # runs the tools against a local fake API, plus one generateText run with the AI SDK's mock model
```

Release: bump `version`, then push a matching tag (`npm version patch && git push --follow-tags`). The publish workflow uses npm trusted publishing; only the very first release used an `NPM_TOKEN` repo secret.

## License

MIT
