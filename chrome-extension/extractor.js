// Runs inside the currently active browser tab when explicitly triggered by the user.
(() => {
  const KNOWN_SKILLS = [
    "MERN", "MEAN", "MongoDB", "Express.js", "React", "Next.js", "Node.js", "TypeScript",
    "JavaScript", "Redux", "Angular", "Vue.js", "NestJS", "HTML", "CSS", "Tailwind CSS",
    "Python", "FastAPI", "Django", "Flask", "PostgreSQL", "MySQL", "SQL", "Redis",
    "Docker", "Kubernetes", "AWS", "GCP", "Azure", "Terraform", "GraphQL", "REST APIs",
    "Microservices", "Go", "Java", "Spring Boot", "C#", ".NET", "PHP", "Laravel",
    "Git", "CI/CD", "Playwright", "Cypress", "Jest", "Machine Learning", "PyTorch", "LLM"
  ];

  function textOf(selectors, root = document) {
    for (const sel of selectors) {
      const el = root.querySelector(sel);
      if (el && el.textContent && el.textContent.trim()) {
        return el.textContent.trim().replace(/\s+/g, " ");
      }
    }
    return "";
  }

  function textsOf(selectors, root = document) {
    const out = [];
    const seen = new Set();
    for (const sel of selectors) {
      root.querySelectorAll(sel).forEach((el) => {
        const val = (el.textContent || "").trim().replace(/\s+/g, " ");
        if (val && val.length >= 2 && val.length <= 48) {
          const key = val.toLowerCase();
          if (!seen.has(key) && !["key skills", "skills", "save", "apply", "report"].includes(key)) {
            seen.add(key);
            out.push(val);
          }
        }
      });
    }
    return out;
  }

  function cleanHtmlText(el) {
    if (!el) return "";
    return (el.innerText || el.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
  }

  function inferSkills(text) {
    const lower = (text || "").toLowerCase();
    const matched = KNOWN_SKILLS.filter((sk) => {
      const esc = sk.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(?:^|\\W)${esc}(?:$|\\W)`, "i").test(lower);
    });
    if (/\bmern\b/i.test(lower)) {
      for (const mernPart of ["MongoDB", "Express.js", "React", "Node.js"]) {
        if (!matched.some((s) => s.toLowerCase() === mernPart.toLowerCase())) {
          matched.push(mernPart);
        }
      }
    }
    return matched;
  }

  function mergeSkills(explicitTags, text) {
    const out = [];
    const seen = new Set();
    for (const sk of [...(explicitTags || []), ...inferSkills(text)]) {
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

  function inferCountry(loc, host) {
    const low = (loc || "").toLowerCase();
    if (
      host.includes("naukri.") ||
      host.includes("in.indeed.") ||
      /\b(india|bengaluru|bangalore|hyderabad|mumbai|pune|delhi|noida|gurgaon|gurugram|chennai|kolkata|ahmedabad|jaipur|indore|kochi)\b/.test(low)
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
    let explicitSkills = [];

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
      explicitSkills = textsOf([
        ".job-details-how-you-match__skills-item-subtitle",
        ".job-details-skill-match-status-list li",
      ]);
      if (!description) {
        const descEl =
          document.querySelector("#job-details") ||
          document.querySelector(".jobs-description__content") ||
          document.querySelector(".jobs-box__html-content") ||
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
          'span[class*="jhc__location"] a',
          'span[class*="jhc__location"]',
          'div[class*="jhc__loc"]',
          ".location .locWdth",
          ".loc",
        ]);
      explicitSkills = textsOf([
        'div[class*="key-skill"] a',
        'div[class*="key-skill"] span',
        'section[class*="key-skill"] a',
        'a[class*="chip"]',
      ]);
      const expText = textOf(['div[class*="jhc__exp"]', 'span[class*="exp"]']);
      const salText = textOf(['div[class*="jhc__salary"]', 'span[class*="salary"]']);
      const detailsEl =
        document.querySelector('section[class*="job-desc"]') ||
        document.querySelector('div[class*="JDC__dang-inner-html"]') ||
        document.querySelector('div[class*="dang-inner-html"]') ||
        document.querySelector(".job-desc");
      const rawJd = cleanHtmlText(detailsEl);
      if (rawJd && (!description || rawJd.length > description.length)) {
        const metaLines = [
          expText ? `Experience: ${expText}` : "",
          salText ? `Compensation: ${salText}` : "",
          explicitSkills.length > 0 ? `Key Skills: ${explicitSkills.join(", ")}` : "",
        ].filter(Boolean);
        description = metaLines.length > 0 ? `${metaLines.join("\n")}\n\n${rawJd}` : rawJd;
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
      const salText = textOf(["#salaryInfoAndJobType", '[data-testid="attribute_snippet_testid"]']);
      const descEl =
        document.querySelector("#jobDescriptionText") ||
        document.querySelector(".jobsearch-JobComponent-description");
      const rawJd = cleanHtmlText(descEl);
      if (rawJd && (!description || rawJd.length > description.length)) {
        description = salText ? `Details: ${salText}\n\n${rawJd}` : rawJd;
      }
    } else {
      title = title || textOf(["h1", 'meta[property="og:title"]']);
      if (!company) {
        const ogSite = document.querySelector('meta[property="og:site_name"]');
        company = (ogSite && ogSite.getAttribute("content")) || host.replace(/^www\./, "").split(".")[0];
      }
      if (!description) {
        const mainEl = document.querySelector("main") || document.querySelector("article") || document.body;
        description = cleanHtmlText(mainEl).slice(0, 5000);
      }
    }

    const combined = `${title} ${location} ${description.slice(0, 600)}`.toLowerCase();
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
        required_skills: mergeSkills(explicitSkills, `${title} ${description}`),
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

    const textFrom = (root, sels) => {
      for (const s of sels) {
        const el = root.querySelector(s);
        if (el && el.textContent && el.textContent.trim()) {
          return el.textContent.trim().replace(/\s+/g, " ");
        }
      }
      return "";
    };

    const pushCard = (title, company, location, href, summary, cardSkills = []) => {
      if (!title || !href || seenUrls.has(href)) return;
      seenUrls.add(href);
      const cleanSummary = (summary && summary.trim()) || "";
      results.push({
        title: title.trim(),
        company_name: (company || "Employer").trim(),
        location: (location || (portal === "naukri" ? "India" : "Remote")).trim(),
        country: inferCountry(location, host),
        workplace_type: /remote/i.test(`${title} ${location}`) ? "remote" : "hybrid",
        source_name: portal,
        required_skills: mergeSkills(cardSkills, `${title} ${cleanSummary}`),
        application_url: href,
        original_job_url: href,
        description:
          cleanSummary ||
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
        const exp = textFrom(card, [".expwdth", "span[class*='exp']"]);
        const sal = textFrom(card, [".sal-wrap span", "span[class*='sal']"]);
        const snippet = textFrom(card, [".job-desc", "span[class*='job-desc']"]);
        const cardSkills = textsOf(["ul.tags-gt li", "li.dot-gt", "ul[class*='tags'] li"], card);
        const summaryParts = [
          exp ? `Experience: ${exp}` : "",
          sal ? `Compensation: ${sal}` : "",
          cardSkills.length ? `Skills: ${cardSkills.join(", ")}` : "",
          snippet || "",
        ].filter(Boolean);

        if (link && link.getAttribute("href")) {
          const absUrl = new URL(link.getAttribute("href"), window.location.origin).href;
          pushCard(title, company, location, absUrl, summaryParts.join("\n"), cardSkills);
        }
      });
    } else if (portal === "indeed") {
      document.querySelectorAll(".job_seen_beacon, td.resultContent").forEach((card) => {
        const link = card.querySelector("a.jcs-JobTitle, h2.jobTitle a");
        const title = link ? link.textContent : "";
        const company = textFrom(card, ['[data-testid="company-name"]', ".companyName"]);
        const location = textFrom(card, ['[data-testid="text-location"]', ".companyLocation"]);
        const sal = textFrom(card, [".salary-snippet-container", '[data-testid="attribute_snippet_testid"]']);
        const desc = textFrom(card, [".job-snippet"]);
        const summaryParts = [sal ? `Compensation: ${sal}` : "", desc || ""].filter(Boolean);
        if (link && link.getAttribute("href")) {
          const absUrl = new URL(link.getAttribute("href"), window.location.origin).href;
          pushCard(title, company, location, absUrl, summaryParts.join("\n"));
        }
      });
    }

    return { mode: "batch", cards: results.slice(0, 25) };
  }

  window.__globalhireClipperExtract = {
    extractSingleJob,
    extractVisibleSearchCards,
  };
})();
