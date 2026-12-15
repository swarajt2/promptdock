# PromptDock — Browser Extension Store Submission Kit

Upload file: `promptdock-v1.0.1.zip` (from https://github.com/swarajt2/promptdock/releases/tag/v1.0.1)

---

## Copy-Paste Listing Fields (Firefox AMO, Edge Add-ons, Chrome Web Store)

- **Name**: `PromptDock — AI Chat Folders, /Slash Prompts & Export`
- **Short Summary / Tagline** (132 chars max):
  `Organize ChatGPT, Claude, Gemini & Perplexity chats into folders, insert /slash prompt templates with variables, and export Markdown.`
- **Category**: Productivity
- **Homepage / Website URL**: `https://swarajt2.github.io/promptdock/`
- **Privacy Policy URL**: `https://swarajt2.github.io/promptdock/privacy.html`
- **Support URL**: `https://github.com/swarajt2/promptdock/issues`
- **Terms URL**: `https://swarajt2.github.io/promptdock/terms.html`

### Detailed Description
```text
Stop losing your best AI chats and prompts across 4 different tabs.

PromptDock is a fast, 100% local-first browser extension that works seamlessly across ChatGPT, Claude, Gemini, and Perplexity:

• Unified Cross-AI Folders — Bookmark conversations from ChatGPT, Claude, Gemini, and Perplexity into one organized folder hierarchy (press Alt+P anytime).
• /Slash Prompt Templates with {{Variables}} — Save reusable prompts with custom shortcuts (e.g. /review, /tldr, /email). Type "/" inside any AI chat box, fill in {{variables}} in a quick popup, and insert cleanly in one second.
• 1-Click Clean Markdown & JSON Export — Extract full conversations locally into clean Markdown (.md) or JSON (.json) with zero formatting mess.
• 100% Local-First Privacy — All folders, chats, and prompts stay exclusively in your browser's local storage (chrome.storage.local). Zero analytics, zero telemetry, zero remote chat servers.

FREE FOREVER:
- Works on ChatGPT, Claude, Gemini & Perplexity
- Up to 3 folders, 15 saved chats & 10 /slash prompt templates
- Clean Markdown copy & .md download

PRO LIFETIME ($29 one-time):
- Unlimited folders, saved chats & prompt templates
- JSON conversation export
- Full Vault JSON backup & transfer across browsers
```

### Permission Justifications (for Chrome Web Store / Edge Review Form)
- **`storage`**: Stores the user's folders, saved chat bookmarks, prompt templates, and optional Pro license activation locally on the user's device.
- **Host access (`chatgpt.com`, `chat.openai.com`, `claude.ai`, `gemini.google.com`, `www.perplexity.ai`)**: Renders the optional PromptDock slide-over drawer (`Alt+P`), listens for `/slash` triggers in the chat composer, and extracts conversation text locally when the user clicks Export.
- **Host access (`live.dodopayments.com`)**: Used ONLY when a user voluntarily enters a Pro license key and clicks "Activate Key" in the popup to verify the key against Dodo Payments' public license API. No user chat data or browsing history is ever sent.
- **Remote code**: `No` (all JavaScript is bundled locally inside the extension package).

---

## Visual Assets (Ready to Upload)
- **Store Icon / Cover (1024×1024)**: `docs/product-cover.png`
- **Small Promo Tile (440×280)**: `docs/store-promo-small.png`
- **Screenshot 1 (1280×800 — Unified Cross-AI Folders)**: `docs/store-screenshot-1.png`
- **Screenshot 2 (1280×800 — /Slash Prompts + {{Variables}})**: `docs/store-screenshot-2.png`
- **Screenshot 3 (1280×800 — Markdown/JSON Export & Privacy)**: `docs/store-screenshot-3.png`
- **Social OpenGraph Card (1200×630)**: `docs/og-image.png`

## Store Upload Links
1. **Firefox Add-ons (Free)**: https://addons.mozilla.org/developers/addon/submit/distribution
2. **Microsoft Edge Add-ons (Free)**: https://partner.microsoft.com/en-us/dashboard/microsoftedge/overview
3. **Chrome Web Store ($5 one-time fee)**: https://chrome.google.com/webstore/devconsole
