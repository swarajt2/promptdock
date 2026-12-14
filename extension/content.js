(function () {
  if (window.__promptDockMounted) return;
  window.__promptDockMounted = true;

  const S = window.PromptDockShared;
  if (!S) return;

  const platform = S.detectPlatform(location.hostname);
  let store = null;
  let license = { valid: false, plan: "free" };
  let activeTab = "prompts";
  let searchQuery = "";
  let selectedFolder = "all";

  function esc(str) {
    return String(str || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function toast(msg) {
    const el = document.createElement("div");
    el.className = "pd-toast";
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2200);
  }

  function findComposer() {
    const selectors = [
      "#prompt-textarea",
      'div[contenteditable="true"].ProseMirror',
      'div.ql-editor[contenteditable="true"]',
      'rich-textarea div[contenteditable="true"]',
      'textarea[placeholder*="Ask"]',
      'textarea[placeholder*="Message"]',
      'div[contenteditable="true"][role="textbox"]',
      "textarea",
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) return el;
    }
    return document.activeElement && (document.activeElement.tagName === "TEXTAREA" || document.activeElement.isContentEditable)
      ? document.activeElement
      : null;
  }

  function readComposerText(el) {
    if (!el) return "";
    return el.tagName === "TEXTAREA" || el.tagName === "INPUT" ? el.value : el.innerText || el.textContent || "";
  }

  function insertIntoComposer(text, replaceSlashToken = false) {
    const el = findComposer();
    if (!el) {
      navigator.clipboard?.writeText(text).catch(() => {});
      toast("Copied prompt to clipboard (composer not focused)");
      return;
    }
    el.focus();
    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
      const cur = el.value;
      const next = replaceSlashToken ? cur.replace(/\/[a-zA-Z0-9_-]*$/, text) : (cur ? cur + "\n" + text : text);
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set;
      if (setter) setter.call(el, next);
      else el.value = next;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      const cur = el.innerText || "";
      const next = replaceSlashToken ? cur.replace(/\/[a-zA-Z0-9_-]*$/, text) : (cur.trim() ? cur + "\n" + text : text);
      el.textContent = next;
      el.dispatchEvent(new InputEvent("input", { bubbles: true, data: text, inputType: "insertText" }));
    }
    toast("Prompt inserted");
  }

  function extractConversationMessages() {
    const msgs = [];
    // ChatGPT
    const gptTurns = document.querySelectorAll("[data-message-author-role]");
    if (gptTurns.length) {
      gptTurns.forEach((node) => {
        const role = node.getAttribute("data-message-author-role") === "user" ? "user" : "assistant";
        const text = (node.innerText || "").trim();
        if (text) msgs.push({ role, text });
      });
      return msgs;
    }
    // Claude
    const claudeTurns = document.querySelectorAll('[data-testid="user-message"], .font-claude-message, .font-claude-response');
    if (claudeTurns.length) {
      claudeTurns.forEach((node) => {
        const role = node.getAttribute("data-testid") === "user-message" ? "user" : "assistant";
        const text = (node.innerText || "").trim();
        if (text) msgs.push({ role, text });
      });
      return msgs;
    }
    // Gemini
    const gemTurns = document.querySelectorAll("user-query, model-response");
    if (gemTurns.length) {
      gemTurns.forEach((node) => {
        const role = node.tagName.toLowerCase() === "user-query" ? "user" : "assistant";
        const text = (node.innerText || "").trim();
        if (text) msgs.push({ role, text });
      });
      return msgs;
    }
    // Perplexity / generic fallback
    const articles = document.querySelectorAll("main article, main [role='article'], main .prose");
    articles.forEach((node, idx) => {
      const text = (node.innerText || "").trim();
      if (text) msgs.push({ role: idx % 2 === 0 ? "user" : "assistant", text });
    });
    return msgs;
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function openVariableModal(prompt, replaceSlash) {
    const vars = S.extractVariables(prompt.body);
    if (!vars.length) {
      insertIntoComposer(prompt.body, replaceSlash);
      return;
    }
    const bg = document.createElement("div");
    bg.id = "pd-modal-bg";
    const modal = document.createElement("div");
    modal.className = "pd-modal";
    modal.innerHTML = `<div style="font-weight:700;font-size:15px;">Fill variables — ${esc(prompt.title)}</div>`;
    const inputs = {};
    for (const v of vars) {
      const lbl = document.createElement("label");
      lbl.style.fontSize = "12px";
      lbl.style.color = "#9aa4b8";
      lbl.textContent = v;
      const inp = document.createElement("textarea");
      inp.className = "pd-textarea";
      inp.style.minHeight = "44px";
      inp.placeholder = `Enter ${v}...`;
      inputs[v] = inp;
      modal.append(lbl, inp);
    }
    const row = document.createElement("div");
    row.className = "pd-row";
    row.style.justifyContent = "flex-end";
    const cancelBtn = document.createElement("button");
    cancelBtn.className = "pd-btn";
    cancelBtn.textContent = "Cancel";
    cancelBtn.onclick = () => bg.remove();
    const goBtn = document.createElement("button");
    goBtn.className = "pd-btn primary";
    goBtn.textContent = "Insert Prompt";
    goBtn.onclick = () => {
      const vals = {};
      for (const v of vars) vals[v] = inputs[v].value;
      insertIntoComposer(S.fillTemplate(prompt.body, vals), replaceSlash);
      bg.remove();
    };
    row.append(cancelBtn, goBtn);
    modal.appendChild(row);
    bg.appendChild(modal);
    bg.addEventListener("click", (e) => {
      if (e.target === bg) bg.remove();
    });
    document.body.appendChild(bg);
    inputs[vars[0]]?.focus();
  }

  // Slash command listener
  let slashMenu = null;
  function hideSlashMenu() {
    if (slashMenu) {
      slashMenu.remove();
      slashMenu = null;
    }
  }

  document.addEventListener("input", (e) => {
    if (!store) return;
    const el = e.target;
    if (!el || (el.tagName !== "TEXTAREA" && !el.isContentEditable)) return;
    const txt = readComposerText(el);
    const m = txt.match(/(?:^|\s)\/([a-zA-Z0-9_-]*)$/);
    if (!m) return hideSlashMenu();
    const q = m[1].toLowerCase();
    const matches = (store.prompts || []).filter(
      (p) => p.shortcut && (p.shortcut.toLowerCase().includes(q) || p.title.toLowerCase().includes(q))
    );
    if (!matches.length) return hideSlashMenu();

    hideSlashMenu();
    const rect = el.getBoundingClientRect();
    slashMenu = document.createElement("div");
    slashMenu.id = "pd-slash-menu";
    slashMenu.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - 350))}px`;
    slashMenu.style.bottom = `${Math.max(60, window.innerHeight - rect.top + 8)}px`;

    for (const p of matches.slice(0, 8)) {
      const item = document.createElement("div");
      item.className = "pd-slash-item";
      item.innerHTML = `<span>${esc(p.title)}</span><span class="pd-slash-cmd">/${esc(p.shortcut)}</span>`;
      item.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        hideSlashMenu();
        openVariableModal(p, true);
      });
      slashMenu.appendChild(item);
    }
    document.body.appendChild(slashMenu);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hideSlashMenu();
    if (e.altKey && e.key.toLowerCase() === "p") {
      e.preventDefault();
      drawer.classList.toggle("open");
    }
  });

  // Mount FAB + Drawer
  const fab = document.createElement("button");
  fab.id = "pd-fab";
  fab.title = "Open PromptDock (Alt+P)";
  fab.innerHTML = `<span>&gt;_</span><span>PromptDock</span>`;
  document.body.appendChild(fab);

  const drawer = document.createElement("aside");
  drawer.id = "pd-drawer";
  document.body.appendChild(drawer);

  fab.addEventListener("click", () => drawer.classList.toggle("open"));

  function isPro() {
    return Boolean(license && license.valid);
  }

  function renderDrawer() {
    if (!store) return;
    drawer.innerHTML = `
      <div class="pd-head">
        <div class="pd-brand">&gt;_ PromptDock <span class="pd-badge ${isPro() ? "pro" : ""}">${isPro() ? "PRO" : "FREE"}</span></div>
        <button class="pd-btn sm" id="pd-close-btn">✕</button>
      </div>
      <div class="pd-tabs">
        <button class="pd-tab ${activeTab === "prompts" ? "active" : ""}" data-tab="prompts">Prompts</button>
        <button class="pd-tab ${activeTab === "chats" ? "active" : ""}" data-tab="chats">Folders</button>
        <button class="pd-tab ${activeTab === "export" ? "active" : ""}" data-tab="export">Export</button>
      </div>
      <div class="pd-body" id="pd-body"></div>
    `;

    drawer.querySelector("#pd-close-btn").onclick = () => drawer.classList.remove("open");
    drawer.querySelectorAll(".pd-tab").forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        renderDrawer();
      };
    });

    const body = drawer.querySelector("#pd-body");
    if (activeTab === "prompts") renderPromptsTab(body);
    else if (activeTab === "chats") renderChatsTab(body);
    else renderExportTab(body);
  }

  function renderPromptsTab(body) {
    const q = searchQuery.toLowerCase();
    const list = (store.prompts || []).filter(
      (p) => !q || p.title.toLowerCase().includes(q) || p.body.toLowerCase().includes(q) || (p.shortcut || "").toLowerCase().includes(q)
    );
    const limitReached = !isPro() && (store.prompts || []).length >= S.FREE_LIMITS.prompts;

    body.innerHTML = `
      <div class="pd-row">
        <input class="pd-input" id="pd-search" placeholder="Search prompts or type /cmd in chat..." value="${esc(searchQuery)}" />
        <button class="pd-btn primary sm" id="pd-add-prompt-toggle">+ New</button>
      </div>
      <div id="pd-new-prompt-form" class="pd-card" style="display:none;">
        <input class="pd-input" id="pd-np-title" placeholder="Prompt title (e.g. Bug Fixer)" />
        <input class="pd-input" id="pd-np-cmd" placeholder="Slash shortcut (e.g. fix)" />
        <textarea class="pd-textarea" id="pd-np-body" placeholder="Prompt text. Use {{var}} for dynamic placeholders..."></textarea>
        <div class="pd-row" style="justify-content:flex-end;">
          <button class="pd-btn sm" id="pd-np-cancel">Cancel</button>
          <button class="pd-btn primary sm" id="pd-np-save">Save Prompt</button>
        </div>
      </div>
      <div id="pd-prompts-list" style="display:flex;flex-direction:column;gap:8px;"></div>
    `;

    body.querySelector("#pd-search").oninput = (e) => {
      searchQuery = e.target.value;
      renderDrawer();
      const s = drawer.querySelector("#pd-search");
      if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
    };

    const form = body.querySelector("#pd-new-prompt-form");
    body.querySelector("#pd-add-prompt-toggle").onclick = () => {
      if (limitReached) {
        toast(`Free limit (${S.FREE_LIMITS.prompts} prompts) reached — upgrade to Pro!`);
        window.open(S.PRO_CHECKOUT_URL, "_blank");
        return;
      }
      form.style.display = form.style.display === "none" ? "flex" : "none";
    };
    body.querySelector("#pd-np-cancel").onclick = () => (form.style.display = "none");
    body.querySelector("#pd-np-save").onclick = async () => {
      const title = body.querySelector("#pd-np-title").value.trim();
      const shortcut = body.querySelector("#pd-np-cmd").value.trim().replace(/^\/+/, "").replace(/\s+/g, "");
      const pBody = body.querySelector("#pd-np-body").value.trim();
      if (!title || !pBody) return toast("Title and prompt text required");
      store.prompts.unshift({
        id: "p-" + Date.now(),
        title,
        shortcut,
        folderId: store.folders[0]?.id || null,
        body: pBody,
        createdAt: new Date().toISOString(),
      });
      await S.saveStore(store);
      toast("Prompt saved");
      renderDrawer();
    };

    const listEl = body.querySelector("#pd-prompts-list");
    for (const p of list) {
      const card = document.createElement("div");
      card.className = "pd-card";
      card.innerHTML = `
        <div class="pd-row" style="justify-content:space-between;">
          <div class="pd-card-title">${esc(p.title)}</div>
          ${p.shortcut ? `<span class="pd-chip">/${esc(p.shortcut)}</span>` : ""}
        </div>
        <div class="pd-card-sub">${esc(p.body.slice(0, 140))}${p.body.length > 140 ? "…" : ""}</div>
        <div class="pd-row" style="justify-content:flex-end;">
          <button class="pd-btn sm danger" data-del="${esc(p.id)}">Delete</button>
          <button class="pd-btn sm primary" data-use="${esc(p.id)}">Insert</button>
        </div>
      `;
      card.querySelector("[data-use]").onclick = () => openVariableModal(p, false);
      card.querySelector("[data-del]").onclick = async () => {
        store.prompts = store.prompts.filter((x) => x.id !== p.id);
        await S.saveStore(store);
        renderDrawer();
      };
      listEl.appendChild(card);
    }
    if (!list.length) {
      listEl.innerHTML = `<div class="pd-card-sub" style="text-align:center;padding:16px;">No prompts found.</div>`;
    }
  }

  function renderChatsTab(body) {
    const folders = store.folders || [];
    const chats = (store.chats || []).filter((c) => selectedFolder === "all" || c.folderId === selectedFolder);

    body.innerHTML = `
      <div class="pd-card">
        <div class="pd-card-title">Save Current ${esc(platform)} Chat</div>
        <div class="pd-row">
          <select class="pd-select" id="pd-save-folder">
            ${folders.map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join("")}
          </select>
          <button class="pd-btn primary sm" id="pd-save-chat-btn">Save</button>
        </div>
      </div>
      <div class="pd-row">
        <select class="pd-select" id="pd-filter-folder">
          <option value="all" ${selectedFolder === "all" ? "selected" : ""}>All Folders (${(store.chats || []).length})</option>
          ${folders.map((f) => `<option value="${esc(f.id)}" ${selectedFolder === f.id ? "selected" : ""}>${esc(f.name)}</option>`).join("")}
        </select>
        <button class="pd-btn sm" id="pd-new-folder-btn">+ Folder</button>
      </div>
      <div id="pd-chats-list" style="display:flex;flex-direction:column;gap:8px;"></div>
    `;

    body.querySelector("#pd-filter-folder").onchange = (e) => {
      selectedFolder = e.target.value;
      renderDrawer();
    };

    body.querySelector("#pd-new-folder-btn").onclick = async () => {
      if (!isPro() && folders.length >= S.FREE_LIMITS.folders) {
        toast(`Free limit (${S.FREE_LIMITS.folders} folders) reached — upgrade to Pro!`);
        window.open(S.PRO_CHECKOUT_URL, "_blank");
        return;
      }
      const name = prompt("New folder name:");
      if (!name || !name.trim()) return;
      store.folders.push({ id: "f-" + Date.now(), name: name.trim(), color: "#6ea8fe" });
      await S.saveStore(store);
      renderDrawer();
    };

    body.querySelector("#pd-save-chat-btn").onclick = async () => {
      if (!isPro() && (store.chats || []).length >= S.FREE_LIMITS.chats) {
        toast(`Free limit (${S.FREE_LIMITS.chats} saved chats) reached — upgrade to Pro!`);
        window.open(S.PRO_CHECKOUT_URL, "_blank");
        return;
      }
      const folderId = body.querySelector("#pd-save-folder").value;
      const title = (document.title || "Untitled Chat").replace(/\s*[-|]\s*(ChatGPT|Claude|Gemini|Perplexity).*$/i, "").trim() || "Untitled Chat";
      const existing = store.chats.find((c) => c.url === location.href);
      if (existing) {
        existing.folderId = folderId;
        existing.title = title;
        existing.savedAt = new Date().toISOString();
      } else {
        store.chats.unshift({
          id: "c-" + Date.now(),
          title,
          url: location.href,
          platform,
          folderId,
          savedAt: new Date().toISOString(),
        });
      }
      await S.saveStore(store);
      toast("Chat saved to folder");
      renderDrawer();
    };

    const listEl = body.querySelector("#pd-chats-list");
    for (const c of chats) {
      const fName = folders.find((f) => f.id === c.folderId)?.name || "General";
      const card = document.createElement("div");
      card.className = "pd-card";
      card.innerHTML = `
        <div class="pd-row" style="justify-content:space-between;">
          <a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer" class="pd-card-title" style="color:#93c5fd;text-decoration:none;">${esc(c.title)}</a>
          <span class="pd-chip">${esc(c.platform)}</span>
        </div>
        <div class="pd-row" style="justify-content:space-between;">
          <span class="pd-card-sub">${esc(fName)}</span>
          <button class="pd-btn sm danger" data-del="${esc(c.id)}">Remove</button>
        </div>
      `;
      card.querySelector("[data-del]").onclick = async () => {
        store.chats = store.chats.filter((x) => x.id !== c.id);
        await S.saveStore(store);
        renderDrawer();
      };
      listEl.appendChild(card);
    }
    if (!chats.length) {
      listEl.innerHTML = `<div class="pd-card-sub" style="text-align:center;padding:16px;">No chats saved in this folder yet.</div>`;
    }
  }

  function renderExportTab(body) {
    body.innerHTML = `
      <div class="pd-card">
        <div class="pd-card-title">Export Current ${esc(platform)} Thread</div>
        <div class="pd-card-sub">100% local extraction — your chat never leaves your browser.</div>
        <div class="pd-row">
          <button class="pd-btn primary" id="pd-copy-md" style="flex:1;">Copy Markdown</button>
          <button class="pd-btn" id="pd-dl-md" style="flex:1;">Download .md</button>
        </div>
        <button class="pd-btn" id="pd-dl-json">Download .json ${isPro() ? "" : "(Pro)"}</button>
      </div>
      <div class="pd-card">
        <div class="pd-card-title">Vault Backup &amp; Pro License</div>
        <div class="pd-card-sub">Plan: <strong>${isPro() ? "Pro Active" : "Free (3 folders, 15 chats, 10 prompts)"}</strong></div>
        <div class="pd-row">
          <button class="pd-btn sm" id="pd-backup-btn" style="flex:1;">Export Vault JSON ${isPro() ? "" : "(Pro)"}</button>
          <a class="pd-btn sm primary" href="${esc(S.PRO_CHECKOUT_URL)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;text-align:center;">${isPro() ? "Pro Info" : "Upgrade to Pro"}</a>
        </div>
      </div>
    `;

    body.querySelector("#pd-copy-md").onclick = async () => {
      const msgs = extractConversationMessages();
      if (!msgs.length) return toast("No messages found on this page yet");
      const md = S.messagesToMarkdown(document.title, platform, location.href, msgs);
      await navigator.clipboard.writeText(md);
      toast(`Copied ${msgs.length} messages as Markdown`);
    };

    body.querySelector("#pd-dl-md").onclick = () => {
      const msgs = extractConversationMessages();
      if (!msgs.length) return toast("No messages found on this page yet");
      const md = S.messagesToMarkdown(document.title, platform, location.href, msgs);
      const slug = (document.title || "chat").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "chat";
      downloadFile(`${slug}.md`, md, "text/markdown;charset=utf-8");
      toast("Downloaded Markdown");
    };

    body.querySelector("#pd-dl-json").onclick = () => {
      if (!isPro()) {
        toast("JSON export is a Pro feature");
        window.open(S.PRO_CHECKOUT_URL, "_blank");
        return;
      }
      const msgs = extractConversationMessages();
      if (!msgs.length) return toast("No messages found on this page yet");
      const data = { title: document.title, platform, url: location.href, exportedAt: new Date().toISOString(), messages: msgs };
      downloadFile("conversation.json", JSON.stringify(data, null, 2), "application/json;charset=utf-8");
      toast("Downloaded JSON");
    };

    body.querySelector("#pd-backup-btn").onclick = () => {
      if (!isPro()) {
        toast("Full Vault backup is a Pro feature");
        window.open(S.PRO_CHECKOUT_URL, "_blank");
        return;
      }
      const copy = { ...store, licenseKey: undefined };
      downloadFile("promptdock-vault-backup.json", JSON.stringify(copy, null, 2), "application/json;charset=utf-8");
      toast("Vault backup downloaded");
    };
  }

  async function init() {
    store = await S.loadStore();
    license = await S.verifyLicenseKey(store.licenseKey);
    renderDrawer();
    if (chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(async (changes) => {
        if (changes.pd_data?.newValue) {
          store = changes.pd_data.newValue;
          license = await S.verifyLicenseKey(store.licenseKey);
          renderDrawer();
        }
      });
    }
  }

  init();
})();
