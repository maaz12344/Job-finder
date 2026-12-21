// Runs inside the currently active browser tab when explicitly triggered by the user.
(() => {
  function textOf(selectors) {
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.textContent && el.textContent.trim()) {
        return el.textContent.trim().replace(/\s+/g, " ");
      }
    }
    return "";
  }

  function cleanHtmlText(el) {
    if (!el) return "";
    return (el.innerText || el.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
  }

  function inferSkills(text) {
    const known = [
      "Python", "TypeScript", "JavaScript", "React", "Next.js", "Node.js", "FastAPI",
      "Django", "PostgreSQL", "MySQL", "SQL", "Docker", "Kubernetes", "AWS", "GCP",
      "Azure", "Terraform", "GraphQL", "Redis", "Go", "Java", "Spring Boot", "Git",
      "CI/CD", "Tailwind CSS", "Playwright", "Machine Learning", "PyTorch", "REST APIs"
    ];
    const lower = (text || "").toLowerCase();
    return known.filter((sk) => {
      const esc = sk.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(?:^|\\W)${esc}(?:$|\\W)`, "i").test(lower);
    });
  }

  function inferCountry(loc, host) {
    const low = (loc || "").toLowerCase();
    if (
      host.includes("naukri.") ||
      host.includes("in.indeed.") ||
      /\b(india|bengaluru|bangalore|hyderabad|mumbai|pune|delhi|noida|gurgaon|gurugram|chennai|kolkata)\b/.test(low)
    ) {
      return "India";
    }
    if (/\b(united states|usa|san francisco|new york|seattle|austin|boston)\b/.test(low)) return "United States";
    if (/\b(united kingdom|uk|london)\b/.test(low)) return "United Kingdom";
    if (/\b(canada|toronto|vancouver)\b/.test(low)) return "Canada";
    if (/\b(germany|berlin|munich)\b/.test(low)) return "Germany";
    if (/\b(netherlands|amsterdam)\b/.test(low)) return "Netherlands";
    if (/\b(australia|sydney|melbourne)\b/.test(low)) return "Australia";
    if (/\b(singapore)\b/.test(low)) return "Singapore";
    if (/\b(uae|dubai|abu dhabi)\b/.test(low)) return "UAE";
    if (/\b(remote|worldwide|global)\b/.test(low)) return "Worldwide Remote";
    return "";
  }

  function detectPortal(host) {
    if (host.includes("linkedin.com")) return "linkedin";
    if (host.includes("naukri.com")) return "naukri";
    if (host.includes("indeed.")) return "indeed";
    if (host.includes("greenhouse.io")) return "greenhouse";
    if (host.includes("lever.co")) return "lever";
    if (host.includes("ashbyhq.com")) return "ashby";
    return "company_website";
  }

  function parseJsonLdJob() {
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    const stack = [];
    for (const sc of scripts) {
      try {
        stack.push(JSON.parse(sc.textContent || "{}"));
      } catch {
        // ignore invalid blocks
      }
    }
    while (stack.length > 0) {
      const node = stack.shift();
      if (Array.isArray(node)) {
        stack.push(...node);
      } else if (node && typeof node === "object") {
        const typ = node["@type"];
        const types = Array.isArray(typ) ? typ : [typ];
        if (types.some((t) => typeof t === "string" && t.toLowerCase() === "jobposting")) {
          return node;
        }
        if (node["@graph"]) stack.push(node["@graph"]);
      }
    }
    return null;
  }

  function extractSingleJob() {
    const host = window.location.hostname.toLowerCase();
    const portal = detectPortal(host);
    const url = window.location.href;
    const ld = parseJsonLdJob();

    let title = "";
    let company = "";
    let location = "";
    let description = "";
    let workplace = "hybrid";

    if (ld) {
      title = String(ld.title || "").trim();
      if (ld.hiringOrganization && typeof ld.hiringOrganization === "object") {
        company = String(ld.hiringOrganization.name || "").trim();
      }
      const loc = Array.isArray(ld.jobLocation) ? ld.jobLocation[0] : ld.jobLocation;
      if (loc && loc.address) {
        const a = loc.address;
        location = [a.addressLocality, a.addressRegion, a.addressCountry].filter(Boolean).join(", ");
      }
      const rawDesc = String(ld.description || "");
      if (rawDesc) {
        const tmp = document.createElement("div");
        tmp.innerHTML = rawDesc;
        description = cleanHtmlText(tmp);
      }
      if (String(ld.jobLocationType || "").toUpperCase() === "TELECOMMUTE") {
        workplace = "remote";
      }
    }

    if (portal === "linkedin") {
      title =
        title ||
        textOf([
          ".job-details-jobs-unified-top-card__job-title h1",
          ".job-details-jobs-unified-top-card__job-title",
          ".top-card-layout__title",
          "h1",
        ]);
      company =
        company ||
        textOf([
          ".job-details-jobs-unified-top-card__company-name a",
          ".job-details-jobs-unified-top-card__company-name",
          ".topcard__org-name-link",
          'a[href*="/company/"]',
        ]);
      location =
        location ||
        textOf([
          ".job-details-jobs-unified-top-card__primary-description-container .tvm__text",
          ".job-details-jobs-unified-top-card__bullet",
          ".topcard__flavor--bullet",
        ]);
      if (!description) {
        const descEl =
          document.querySelector("#job-details") ||
          document.querySelector(".jobs-description__content") ||
          document.querySelector(".show-more-less-html__markup");
        description = cleanHtmlText(descEl);
      }
    } else if (portal === "naukri") {
      title =
        title ||
        textOf([
          'h1[class*="jd-header-title"]',
          "h1.jd-header-title",
          "header h1",
          "h1",
        ]);
      company =
        company ||
        textOf([
          'div[class*="jd-header-comp-name"] a',
          'a[class*="jd-header-comp-name"]',
          ".jd-header-comp-name a",
          'a[title*="Reviews"]',
        ]);
      location =
        location ||
        textOf([
          'span[class*="jhc__location"]',
          'div[class*="jhc__loc"]',
          ".location .locWdth",
          ".loc",
        ]);
      if (!description) {
        const descEl =
          document.querySelector('section[class*="job-desc"]') ||
          document.querySelector('div[class*="JDC__dang-inner-html"]') ||
          document.querySelector(".job-desc");
        description = cleanHtmlText(descEl);
      }
    } else if (portal === "indeed") {
      title =
        title ||
        textOf([
          '[data-testid="jobsearch-JobInfoHeader-title"]',
          "h1.jobsearch-JobInfoHeader-title",
          "h1",
        ]);
      company =
        company ||
        textOf([
          '[data-testid="inlineHeader-companyName"]',
          '[data-company-name="true"]',
        ]);
      location =
        location ||
        textOf([
          '[data-testid="inlineHeader-companyLocation"]',
          '[data-testid="job-location"]',
        ]);
      if (!description) {
        const descEl = document.querySelector("#jobDescriptionText");
        description = cleanHtmlText(descEl);
      }
    } else {
      title = title || textOf(["h1", 'meta[property="og:title"]']);
      if (!company) {
        const ogSite = document.querySelector('meta[property="og:site_name"]');
        company = (ogSite && ogSite.getAttribute("content")) || host.replace(/^www\./, "").split(".")[0];
      }
      if (!description) {
        const mainEl = document.querySelector("main") || document.querySelector("article") || document.body;
        description = cleanHtmlText(mainEl).slice(0, 4500);
      }
    }

    const combined = `${title} ${location} ${description.slice(0, 500)}`.toLowerCase();
    if (/\bremote\b/.test(combined)) workplace = "remote";
    else if (/\bhybrid\b/.test(combined)) workplace = "hybrid";
    else if (/\bon-?site\b|\bin office\b/.test(combined)) workplace = "on_site";

    return {
      mode: "single",
      job: {
        title: title || document.title.split("|")[0].trim(),
        company_name: company || host.replace(/^www\./, ""),
        location: location || (portal === "naukri" ? "India" : "Remote"),
        country: inferCountry(location, host),
        workplace_type: workplace,
        source_name: portal,
        required_skills: inferSkills(`${title} ${description}`),
        application_url: url,
        original_job_url: url,
        description: description || `${title} at ${company}`.trim(),
      },
    };
  }

  function extractVisibleSearchCards() {
    const host = window.location.hostname.toLowerCase();
    const portal = detectPortal(host);
    const results = [];
    const seenUrls = new Set();

    const pushCard = (title, company, location, href, summary) => {
      if (!title || !href || seenUrls.has(href)) return;
      seenUrls.add(href);
      results.push({
        title: title.trim(),
        company_name: (company || "Employer").trim(),
        location: (location || (portal === "naukri" ? "India" : "Remote")).trim(),
        country: inferCountry(location, host),
        workplace_type: /remote/i.test(`${title} ${location}`) ? "remote" : "hybrid",
        source_name: portal,
        required_skills: inferSkills(`${title} ${summary || ""}`),
        application_url: href,
        original_job_url: href,
        description:
          (summary && summary.trim()) ||
          `${title.trim()} at ${(company || "Employer").trim()} (${location || "Open Location"}).`,
      });
    };

    if (portal === "linkedin") {
      document.querySelectorAll(".jobs-search-results__list-item, .job-card-container, li[data-occludable-job-id]").forEach((card) => {
        const link = card.querySelector('a[href*="/jobs/view/"]');
        const title = (link && link.textContent) || textFrom(card, [".job-card-list__title", "strong"]);
        const company = textFrom(card, [".job-card-container__primary-description", ".artdeco-entity-lockup__subtitle"]);
        const location = textFrom(card, [".job-card-container__metadata-wrapper li", ".artdeco-entity-lockup__caption"]);
        if (link) {
          const absUrl = new URL(link.getAttribute("href"), window.location.origin).href.split("?")[0];
          pushCard(title, company, location, absUrl, "");
        }
      });
    } else if (portal === "naukri") {
      document.querySelectorAll(".srp-jobtuple-wrapper, article.jobTuple, div[class*='cust-job-tuple']").forEach((card) => {
        const link = card.querySelector("a.title, a[href*='job-listings']");
        const title = link ? link.textContent : "";
        const company = textFrom(card, ["a.comp-name", ".comp-name", "a[class*='comp-name']"]);
        const location = textFrom(card, [".locWdth", "span[class*='loc']"]);
        const desc = textFrom(card, [".job-desc", "span[class*='job-desc']"]);
        if (link && link.getAttribute("href")) {
          const absUrl = new URL(link.getAttribute("href"), window.location.origin).href;
          pushCard(title, company, location, absUrl, desc);
        }
      });
    } else if (portal === "indeed") {
      document.querySelectorAll(".job_seen_beacon, td.resultContent").forEach((card) => {
        const link = card.querySelector("a.jcs-JobTitle, h2.jobTitle a");
        const title = link ? link.textContent : "";
        const company = textFrom(card, ['[data-testid="company-name"]', ".companyName"]);
        const location = textFrom(card, ['[data-testid="text-location"]', ".companyLocation"]);
        const desc = textFrom(card, [".job-snippet"]);
        if (link && link.getAttribute("href")) {
          const absUrl = new URL(link.getAttribute("href"), window.location.origin).href;
          pushCard(title, company, location, absUrl, desc);
        }
      });
    }

    function textFrom(root, sels) {
      for (const s of sels) {
        const el = root.querySelector(s);
        if (el && el.textContent && el.textContent.trim()) {
          return el.textContent.trim().replace(/\s+/g, " ");
        }
      }
      return "";
    }

    return { mode: "batch", cards: results.slice(0, 25) };
  }

  window.__globalhireClipperExtract = {
    extractSingleJob,
    extractVisibleSearchCards,
  };
})();
