(async function () {
  const S = window.PromptDockShared;
  const $ = (id) => document.getElementById(id);
  let store = await S.loadStore();

  async function refresh() {
    const lic = await S.resolveLicenseStatus(store);
    const badge = $("plan-badge");
    badge.textContent = lic.valid ? "PRO" : "FREE";
    badge.classList.toggle("pro", lic.valid);
    $("st-prompts").textContent = String((store.prompts || []).length);
    $("st-chats").textContent = String((store.chats || []).length);
    $("st-folders").textContent = String((store.folders || []).length);
    $("lic-input").value = store.licenseKey || "";
    if (lic.valid) {
      $("lic-msg").className = "msg";
      $("lic-msg").textContent = `Pro active (${lic.plan})${lic.email ? " · " + lic.email : ""}`;
    }
  }

  $("lic-save").addEventListener("click", async () => {
    const key = $("lic-input").value.trim();
    const btn = $("lic-save");
    if (!key) {
      store.licenseKey = "";
      store.dodoActivation = null;
      await S.saveStore(store);
      $("lic-msg").className = "msg";
      $("lic-msg").textContent = "License cleared (Free plan)";
      return refresh();
    }
    btn.disabled = true;
    btn.textContent = "Activating…";
    try {
      if (key.startsWith("PD1.")) {
        const res = await S.verifyLicenseKey(key);
        if (!res.valid) {
          $("lic-msg").className = "msg err";
          $("lic-msg").textContent = res.reason === "expired" ? "License key expired" : "Invalid license key";
          return;
        }
        store.licenseKey = key;
        store.dodoActivation = null;
        await S.saveStore(store);
      } else {
        const res = await S.activateDodoLicense(key, "PromptDock Browser");
        if (!res.valid) {
          $("lic-msg").className = "msg err";
          $("lic-msg").textContent = res.reason || "Invalid license key";
          return;
        }
        store.licenseKey = key;
        store.dodoActivation = { ...res, key };
        await S.saveStore(store);
      }
      $("lic-msg").className = "msg";
      $("lic-msg").textContent = "Pro activated!";
      await refresh();
    } finally {
      btn.disabled = false;
      btn.textContent = "Activate Key";
    }
  });

  await refresh();
})();
