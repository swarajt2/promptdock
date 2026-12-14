(async function () {
  const S = window.PromptDockShared;
  const $ = (id) => document.getElementById(id);
  let store = await S.loadStore();

  async function refresh() {
    const lic = await S.verifyLicenseKey(store.licenseKey);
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
    const res = await S.verifyLicenseKey(key);
    if (!key) {
      store.licenseKey = "";
      await S.saveStore(store);
      $("lic-msg").className = "msg";
      $("lic-msg").textContent = "License cleared (Free plan)";
      return refresh();
    }
    if (!res.valid) {
      $("lic-msg").className = "msg err";
      $("lic-msg").textContent = res.reason === "expired" ? "License key expired" : "Invalid license key";
      return;
    }
    store.licenseKey = key;
    await S.saveStore(store);
    $("lic-msg").className = "msg";
    $("lic-msg").textContent = "Pro activated!";
    await refresh();
  });

  await refresh();
})();
