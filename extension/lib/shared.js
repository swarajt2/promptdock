/**
 * Shared storage, template, Markdown export, and offline ECDSA P-256 Pro license verification
 * for PromptDock (MV3 Chrome / Edge / Brave / Firefox).
 */
(function (global) {
  const FREE_LIMITS = {
    folders: 3,
    chats: 15,
    prompts: 10,
  };

  // Embedded ECDSA P-256 Public Key (private key never ships in extension)
  const LICENSE_PUB_JWK = {
    kty: "EC",
    crv: "P-256",
    x: "2_wjS62oWTCgNRIPuLOxA-OGiGqdQLa7fR7oulcgGc8",
    y: "6oobv41zGkBZiHrQQT0Yo9qU_7VPM28ZoJTQcEDX0Vw",
  };

  const DODO_PRODUCT_ID = "pdt_0Nu5OnmykmH63ovHaBwUj";
  const DODO_API_BASE = "https://live.dodopayments.com";
  const PRO_CHECKOUT_URL = `https://checkout.dodopayments.com/buy/${DODO_PRODUCT_ID}?quantity=1`;

  const DEFAULT_DATA = {
    folders: [
      { id: "f-work", name: "Work & Coding", color: "#6ea8fe" },
      { id: "f-research", name: "Research", color: "#a78bfa" },
    ],
    chats: [],
    prompts: [
      {
        id: "p-review",
        title: "Code Review",
        shortcut: "review",
        folderId: "f-work",
        body: "Review this {{language}} code for bugs, edge cases, and security issues. Keep feedback concise and actionable:\n\n```{{language}}\n{{code}}\n```",
        createdAt: "2026-12-14T00:00:00Z",
      },
      {
        id: "p-summarize",
        title: "Executive Summary",
        shortcut: "tldr",
        folderId: "f-research",
        body: "Summarize the following for {{audience}} in 5 crisp bullet points with key takeaways and action items:\n\n{{text}}",
        createdAt: "2026-12-14T00:00:00Z",
      },
      {
        id: "p-rewrite",
        title: "Polish Message",
        shortcut: "polish",
        folderId: "f-work",
        body: "Rewrite this message to sound {{tone}} and concise without losing meaning:\n\n{{draft}}",
        createdAt: "2026-12-14T00:00:00Z",
      },
    ],
    licenseKey: "",
    dodoActivation: null,
  };

  function b64UrlToBytes(str) {
    const pad = "=".repeat((4 - (str.length % 4)) % 4);
    const b64 = (str + pad).replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function verifyLicenseKey(rawKey) {
    const key = String(rawKey || "").trim();
    if (!key) return { valid: false, plan: "free", reason: "empty" };
    const parts = key.split(".");
    if (parts.length !== 3 || parts[0] !== "PD1") {
      return { valid: false, plan: "free", reason: "invalid_format" };
    }
    try {
      const payloadStr = parts[1];
      const sigBytes = b64UrlToBytes(parts[2]);
      const pubKey = await crypto.subtle.importKey(
        "jwk",
        LICENSE_PUB_JWK,
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["verify"]
      );
      const dataBytes = new TextEncoder().encode(`PD1.${payloadStr}`);
      const ok = await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        pubKey,
        sigBytes,
        dataBytes
      );
      if (!ok) return { valid: false, plan: "free", reason: "bad_signature" };

      const payloadJson = new TextDecoder().decode(b64UrlToBytes(payloadStr));
      const payload = JSON.parse(payloadJson);
      if (payload.exp && Date.now() > Number(payload.exp)) {
        return { valid: false, plan: "free", reason: "expired", exp: payload.exp };
      }
      return {
        valid: true,
        plan: payload.plan || "pro",
        email: payload.email || null,
        exp: payload.exp || null,
      };
    } catch {
      return { valid: false, plan: "free", reason: "verify_error" };
    }
  }

  function extractVariables(template) {
    const vars = [];
    const seen = new Set();
    const re = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
    let m;
    while ((m = re.exec(String(template || ""))) !== null) {
      if (!seen.has(m[1])) {
        seen.add(m[1]);
        vars.push(m[1]);
      }
    }
    return vars;
  }

  function fillTemplate(template, values) {
    return String(template || "").replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_, k) =>
      values && values[k] !== undefined ? String(values[k]) : `{{${k}}}`
    );
  }

  function detectPlatform(hostname) {
    const h = String(hostname || "").toLowerCase();
    if (h.includes("chatgpt.com") || h.includes("chat.openai.com")) return "ChatGPT";
    if (h.includes("claude.ai")) return "Claude";
    if (h.includes("gemini.google.com")) return "Gemini";
    if (h.includes("perplexity.ai")) return "Perplexity";
    return "Web";
  }

  function messagesToMarkdown(title, platform, url, messages) {
    const lines = [
      `# ${title || "AI Conversation"}`,
      "",
      `- **Platform:** ${platform}`,
      `- **URL:** ${url}`,
      `- **Exported:** ${new Date().toISOString()}`,
      "",
      "---",
      "",
    ];
    for (const m of messages || []) {
      const label = m.role === "user" ? "User" : platform;
      lines.push(`### ${label}`, "", String(m.text || "").trim(), "", "---", "");
    }
    return lines.join("\n").trim() + "\n";
  }

  async function loadStore() {
    if (typeof chrome === "undefined" || !chrome.storage?.local) {
      return JSON.parse(JSON.stringify(DEFAULT_DATA));
    }
    return new Promise((resolve) => {
      chrome.storage.local.get(["pd_data"], (res) => {
        if (res && res.pd_data) {
          resolve({
            ...JSON.parse(JSON.stringify(DEFAULT_DATA)),
            ...res.pd_data,
          });
        } else {
          const fresh = JSON.parse(JSON.stringify(DEFAULT_DATA));
          chrome.storage.local.set({ pd_data: fresh }, () => resolve(fresh));
        }
      });
    });
  }

  async function saveStore(data) {
    if (typeof chrome === "undefined" || !chrome.storage?.local) return;
    return new Promise((resolve) => {
      chrome.storage.local.set({ pd_data: data }, () => resolve());
    });
  }

  async function activateDodoLicense(rawKey, instanceName = "PromptDock Browser") {
    const key = String(rawKey || "").trim();
    if (!key) return { valid: false, plan: "free", reason: "empty" };
    try {
      const res = await fetch(`${DODO_API_BASE}/licenses/activate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ license_key: key, name: instanceName }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.id) {
        return {
          valid: false,
          plan: "free",
          reason: data?.message || data?.error || `Activation failed (HTTP ${res.status})`,
        };
      }
      if (data.product?.product_id && data.product.product_id !== DODO_PRODUCT_ID) {
        return { valid: false, plan: "free", reason: "Key belongs to a different product" };
      }
      return {
        valid: true,
        plan: "pro-lifetime",
        provider: "dodo",
        instanceId: data.id,
        licenseKeyId: data.license_key_id || null,
        email: data.customer?.email || null,
        activatedAt: data.created_at || new Date().toISOString(),
      };
    } catch (err) {
      return { valid: false, plan: "free", reason: `Network error: ${err.message}` };
    }
  }

  async function resolveLicenseStatus(storeData) {
    if (!storeData || !storeData.licenseKey) {
      return { valid: false, plan: "free", reason: "empty" };
    }
    const key = String(storeData.licenseKey).trim();
    if (key.startsWith("PD1.")) {
      return verifyLicenseKey(key);
    }
    if (
      storeData.dodoActivation &&
      storeData.dodoActivation.valid &&
      storeData.dodoActivation.key === key &&
      storeData.dodoActivation.instanceId
    ) {
      return {
        valid: true,
        plan: storeData.dodoActivation.plan || "pro-lifetime",
        email: storeData.dodoActivation.email || null,
        provider: "dodo",
      };
    }
    return { valid: false, plan: "free", reason: "not_activated" };
  }

  const api = {
    FREE_LIMITS,
    DODO_PRODUCT_ID,
    PRO_CHECKOUT_URL,
    DEFAULT_DATA,
    verifyLicenseKey,
    activateDodoLicense,
    resolveLicenseStatus,
    extractVariables,
    fillTemplate,
    detectPlatform,
    messagesToMarkdown,
    loadStore,
    saveStore,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    global.PromptDockShared = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
