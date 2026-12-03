# Mythicals

**An agent with its own cloud and wallet — a desktop client for any OpenAI-compatible model.**

Mythicals is a clean, fast desktop chat/agent app. Bring your own backend: a hosted
provider (NVIDIA NIM), your own RunPod serverless endpoint, a local model (Ollama /
LM Studio), or any OpenAI-compatible API. Keys stay on your machine.

![Mythicals](assets/icon.png)

## Features

- **Multi-provider** — switch between NVIDIA, RunPod, Local (Ollama), or a custom
  OpenAI-compatible endpoint from the composer. Each provider keeps its own key + model.
- **Streaming chat** with live token/throughput stats.
- **Activity** — every turn logged locally with timestamps and token counts.
- **Artifacts** — code blocks from replies are collected automatically, ready to copy.
- **Wallet** — real usage tracking (requests, tokens, per provider).
- **Scheduled jobs** — prompts that fire on an interval while the app is open.
- Keys are stored locally in your OS user-data folder — never bundled, never sent
  anywhere except the provider you choose.

## Run

```bash
# from npm (once published)
npx mythicals

# or from source
git clone https://github.com/USER/mythicals
cd mythicals
npm install
npm start
```

## Configure a provider

Open **Settings** (gear icon) → pick a provider to edit:

| Provider | Base URL | Model example |
|----------|----------|---------------|
| NVIDIA   | `https://integrate.api.nvidia.com/v1` | `minimaxai/minimax-m3.1-flash` |
| RunPod   | *(endpoint id)* e.g. `k4k0jdu2z1g8n2` | `Qwen/Qwen2.5-7B-Instruct` |
| Local    | `http://localhost:11434/v1` (Ollama) | `llama3.1` |
| Custom   | any OpenAI-compatible base URL | *your model id* |

Paste your API key (left blank for local models), set the model, Save. Switch the
active provider anytime from the model button in the composer.

## Build installers

```bash
npm run dist     # Windows (.exe) + Linux (.AppImage/.deb)
```

macOS builds (`.dmg`) are best produced on macOS.

## Security

Mythicals talks only to the provider base URL you configure. Your API keys live in
`config.json` inside your OS user-data directory (e.g. `%APPDATA%/mythicals` on
Windows) and are git-ignored. Do not commit that file.

## License

MIT © 2026 Mythicals
