const DEFAULT_API_BASE = "http://localhost:3000/api/v1";

const el = (id) => document.getElementById(id);

let state = {
  apiBase: DEFAULT_API_BASE,
  token: null,
  userEmail: null,
  scannedCards: [],
};

function showFeedback(msg, isError = false) {
  const box = el("feedbackBox");
  box.textContent = msg;
  box.className = `feedback ${isError ? "err" : "ok"}`;
  box.classList.remove("hidden");
}

function clearFeedback() {
  el("feedbackBox").classList.add("hidden");
  el("openLinkWrap").classList.add("hidden");
}

function getAppOrigin(apiBase) {
  try {
    const u = new URL(apiBase);
    return u.origin.includes(":8000") ? u.origin.replace(":8000", ":3000") : u.origin;
  } catch {
    return "http://localhost:3000";
  }
}

async function loadState() {
  const saved = await chrome.storage.local.get(["ghApiBase", "ghToken", "ghUserEmail"]);
  state.apiBase = (saved.ghApiBase || DEFAULT_API_BASE).replace(/\/$/, "");
  state.token = saved.ghToken || null;
  state.userEmail = saved.ghUserEmail || null;
  el("apiBaseInput").value = state.apiBase;
  renderAuthView();
}

function renderAuthView() {
  if (state.token) {
    el("authSection").classList.add("hidden");
    el("clipperSection").classList.remove("hidden");
    el("userBadge").textContent = `Connected: ${state.userEmail || "Candidate"}`;
  } else {
    el("authSection").classList.remove("hidden");
    el("clipperSection").classList.add("hidden");
  }
}

async function injectAndRun(mode) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) throw new Error("No active browser tab found.");
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ["extractor.js"],
  });
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (m) => {
      if (!window.__globalhireClipperExtract) return null;
      return m === "batch"
        ? window.__globalhireClipperExtract.extractVisibleSearchCards()
        : window.__globalhireClipperExtract.extractSingleJob();
    },
    args: [mode],
  });
  return result;
}

el("toggleSettingsBtn").addEventListener("click", () => {
  el("settingsPanel").classList.toggle("hidden");
});

document.querySelectorAll(".chip-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    el("apiBaseInput").value = btn.getAttribute("data-url");
  });
});

el("saveSettingsBtn").addEventListener("click", async () => {
  const nextUrl = el("apiBaseInput").value.trim().replace(/\/$/, "") || DEFAULT_API_BASE;
  state.apiBase = nextUrl;
  await chrome.storage.local.set({ ghApiBase: nextUrl });
  el("settingsPanel").classList.add("hidden");
  showFeedback(`API endpoint saved: ${nextUrl}`);
});

el("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearFeedback();
  const email = el("emailInput").value.trim();
  const password = el("passwordInput").value;
  el("loginBtn").disabled = true;
  try {
    const res = await fetch(`${state.apiBase}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Sign-in failed.");
    state.token = data.access_token;
    state.userEmail = data.user?.email || email;
    await chrome.storage.local.set({ ghToken: state.token, ghUserEmail: state.userEmail });
    renderAuthView();
    showFeedback("Connected to GlobalHire AI.");
  } catch (err) {
    showFeedback(err.message || "Could not reach GlobalHire API.", true);
  } finally {
    el("loginBtn").disabled = false;
  }
});

el("logoutBtn").addEventListener("click", async () => {
  state.token = null;
  state.userEmail = null;
  await chrome.storage.local.remove(["ghToken", "ghUserEmail"]);
  clearFeedback();
  renderAuthView();
});

el("tabSingle").addEventListener("click", () => {
  el("tabSingle").classList.add("active");
  el("tabBatch").classList.remove("active");
  el("singleMode").classList.remove("hidden");
  el("batchMode").classList.add("hidden");
});

el("tabBatch").addEventListener("click", () => {
  el("tabBatch").classList.add("active");
  el("tabSingle").classList.remove("active");
  el("batchMode").classList.remove("hidden");
  el("singleMode").classList.add("hidden");
});

el("extractBtn").addEventListener("click", async () => {
  clearFeedback();
  try {
    const out = await injectAndRun("single");
    if (!out || !out.job) throw new Error("Could not extract job fields from this page.");
    const j = out.job;
    el("jobTitle").value = j.title || "";
    el("jobCompany").value = j.company_name || "";
    el("jobLocation").value = j.location || "";
    el("jobCountry").value = j.country || "";
    el("jobWorkplace").value = j.workplace_type || "hybrid";
    el("jobPortal").value = j.source_name || "chrome_clipper";
    el("jobSkills").value = (j.required_skills || []).join(", ");
    el("jobUrl").value = j.application_url || "";
    el("jobDesc").value = j.description || "";
    showFeedback(`Extracted from ${j.source_name}. Review details below and click Save.`);
  } catch (err) {
    showFeedback(err.message || "Extraction failed on this tab.", true);
  }
});

el("saveJobForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearFeedback();
  const payload = {
    title: el("jobTitle").value.trim(),
    company_name: el("jobCompany").value.trim(),
    location: el("jobLocation").value.trim() || null,
    country: el("jobCountry").value.trim() || null,
    workplace_type: el("jobWorkplace").value,
    source_name: el("jobPortal").value.trim() || "chrome_clipper",
    required_skills: el("jobSkills")
      .value.split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    application_url: el("jobUrl").value.trim(),
    original_job_url: el("jobUrl").value.trim(),
    description: el("jobDesc").value.trim(),
  };

  el("saveJobBtn").disabled = true;
  try {
    const res = await fetch(`${state.apiBase}/jobs/import`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${state.token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Failed to save job.");
    showFeedback(`Saved "${data.title}" (${data.company_name}) to GlobalHire AI!`);
    el("openJobLink").href = `${getAppOrigin(state.apiBase)}/jobs/${data.id}`;
    el("openLinkWrap").classList.remove("hidden");
  } catch (err) {
    showFeedback(err.message || "Save failed.", true);
  } finally {
    el("saveJobBtn").disabled = false;
  }
});

el("scanCardsBtn").addEventListener("click", async () => {
  clearFeedback();
  try {
    const out = await injectAndRun("batch");
    const cards = (out && out.cards) || [];
    state.scannedCards = cards;
    const listEl = el("cardsList");
    listEl.innerHTML = "";

    if (cards.length === 0) {
      el("importSelectedBtn").classList.add("hidden");
      showFeedback("No visible job cards detected. Open a LinkedIn, Naukri, or Indeed search results tab.", true);
      return;
    }

    cards.forEach((c, idx) => {
      const row = document.createElement("label");
      row.className = "card-item";
      row.innerHTML = `
        <input type="checkbox" checked data-idx="${idx}" />
        <div>
          <div class="card-title">${escapeHtml(c.title)}</div>
          <div class="card-meta">${escapeHtml(c.company_name)} · ${escapeHtml(c.location)}</div>
        </div>
      `;
      listEl.appendChild(row);
    });
    el("importSelectedBtn").classList.remove("hidden");
    showFeedback(`Found ${cards.length} visible job cards on this tab.`);
  } catch (err) {
    showFeedback(err.message || "Could not scan cards on this tab.", true);
  }
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mergeUniqueSkills(primary, secondary) {
  const seen = new Set();
  const out = [];
  for (const sk of [...(primary || []), ...(secondary || [])]) {
    const clean = String(sk || "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out.slice(0, 15);
}

function parseStaticHtmlJob(html, baseCard) {
  try {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const scripts = doc.querySelectorAll('script[type="application/ld+json"]');
    const stack = [];
    scripts.forEach((sc) => {
      try {
        stack.push(JSON.parse(sc.textContent || "{}"));
      } catch {
        // ignore
      }
    });
    while (stack.length > 0) {
      const node = stack.shift();
      if (Array.isArray(node)) {
        stack.push(...node);
      } else if (node && typeof node === "object") {
        const typ = node["@type"];
        const types = Array.isArray(typ) ? typ : [typ];
        if (types.some((t) => typeof t === "string" && t.toLowerCase() === "jobposting")) {
          const tmp = doc.createElement("div");
          tmp.innerHTML = String(node.description || "");
          const desc = (tmp.textContent || "").replace(/\s+/g, " ").trim();
          if (desc.length >= 280) {
            const locObj = Array.isArray(node.jobLocation) ? node.jobLocation[0] : node.jobLocation;
            const addr = locObj && locObj.address;
            const locText = addr
              ? [addr.addressLocality, addr.addressRegion, addr.addressCountry].filter(Boolean).join(", ")
              : "";
            return {
              ...baseCard,
              title: String(node.title || "").trim() || baseCard.title,
              company_name:
                (node.hiringOrganization && node.hiringOrganization.name) || baseCard.company_name,
              location: locText || baseCard.location,
              workplace_type:
                String(node.jobLocationType || "").toUpperCase() === "TELECOMMUTE"
                  ? "remote"
                  : baseCard.workplace_type,
              description: desc.slice(0, 5000),
            };
          }
        }
        if (node["@graph"]) stack.push(node["@graph"]);
      }
    }

    const fallbackSelectors = [
      "#jobDescriptionText",
      ".description__text",
      ".show-more-less-html__markup",
      'section[class*="job-desc"]',
    ];
    for (const sel of fallbackSelectors) {
      const el = doc.querySelector(sel);
      const txt = el ? (el.textContent || "").replace(/\s+/g, " ").trim() : "";
      if (txt.length >= 280) {
        return {
          ...baseCard,
          description: txt.slice(0, 5000),
        };
      }
    }
  } catch {
    // fallback to tab enrichment
  }
  return null;
}

async function fetchViaBackgroundTab(card) {
  let tempTab = null;
  try {
    tempTab = await chrome.tabs.create({ url: card.application_url, active: false });
    if (!tempTab || !tempTab.id) return card;
    const tabId = tempTab.id;

    let bestResult = null;
    for (let attempt = 0; attempt < 15; attempt++) {
      await sleep(450);
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ["extractor.js"],
        });
        const [{ result }] = await chrome.scripting.executeScript({
          target: { tabId },
          func: () =>
            window.__globalhireClipperExtract
              ? window.__globalhireClipperExtract.extractSingleJob()
              : null,
        });
        if (result && result.job) {
          bestResult = result.job;
          const descLen = (result.job.description || "").trim().length;
          if (descLen >= Math.max(260, (card.description || "").length + 40)) {
            break;
          }
        }
      } catch {
        // page still loading/navigating; retry next poll
      }
    }

    if (!bestResult) return card;
    const mergedDesc =
      (bestResult.description || "").length > (card.description || "").length
        ? bestResult.description
        : card.description;
    return {
      ...card,
      title: bestResult.title || card.title,
      company_name: bestResult.company_name || card.company_name,
      location: bestResult.location || card.location,
      country: bestResult.country || card.country,
      workplace_type: bestResult.workplace_type || card.workplace_type,
      required_skills: mergeUniqueSkills(bestResult.required_skills, card.required_skills),
      description: mergedDesc,
    };
  } catch {
    return card;
  } finally {
    if (tempTab && tempTab.id) {
      chrome.tabs.remove(tempTab.id).catch(() => {});
    }
  }
}

async function enrichCardDetails(card) {
  try {
    const res = await fetch(card.application_url, { credentials: "include" });
    if (res.ok) {
      const html = await res.text();
      const parsed = parseStaticHtmlJob(html, card);
      if (parsed) return parsed;
    }
  } catch {
    // ignore fetch error and fall back to background tab
  }
  return fetchViaBackgroundTab(card);
}

el("importSelectedBtn").addEventListener("click", async () => {
  clearFeedback();
  const checked = Array.from(el("cardsList").querySelectorAll('input[type="checkbox"]:checked')).map((cb) =>
    state.scannedCards[Number(cb.getAttribute("data-idx"))]
  );
  if (checked.length === 0) return;

  const shouldEnrich = el("enrichBatchChk").checked;
  const progressEl = el("batchProgress");
  progressEl.classList.remove("hidden");
  el("importSelectedBtn").disabled = true;

  let imported = 0;
  for (let i = 0; i < checked.length; i++) {
    let job = checked[i];
    if (shouldEnrich) {
      progressEl.textContent = `Fetching full details (${i + 1}/${checked.length}): ${job.title}...`;
      job = await enrichCardDetails(job);
      await sleep(250);
    } else {
      progressEl.textContent = `Importing (${i + 1}/${checked.length}): ${job.title}...`;
    }
    try {
      const res = await fetch(`${state.apiBase}/jobs/import`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${state.token}`,
        },
        body: JSON.stringify(job),
      });
      if (res.ok) imported += 1;
    } catch {
      // continue importing remaining selections
    }
  }

  progressEl.classList.add("hidden");
  el("importSelectedBtn").disabled = false;
  showFeedback(`Imported ${imported} of ${checked.length} selected jobs with full details into GlobalHire AI!`);
  el("openJobLink").href = `${getAppOrigin(state.apiBase)}/jobs`;
  el("openLinkWrap").classList.remove("hidden");
});

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

void loadState();
