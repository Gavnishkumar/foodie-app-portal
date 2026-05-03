const SUPPORT_EMAIL = "gk991789@gmail.com";
const FOUNDER_NAME = "Gavnish Kumar";
const MAX_IMAGE_COUNT = 4;
const MAX_IMAGE_SIZE = 4 * 1024 * 1024;

const state = {
  manifest: null,
  search: "",
  platform: "all",
  channel: "all"
};

const nodes = {
  brandName: document.querySelector("#brandName"),
  introPanel: document.querySelector("#introPanel"),
  toolbar: document.querySelector("#toolbar"),
  summaryStrip: document.querySelector("#summaryStrip"),
  appView: document.querySelector("#appView"),
  detailView: document.querySelector("#detailView"),
  pageView: document.querySelector("#pageView"),
  searchInput: document.querySelector("#searchInput"),
  platformFilter: document.querySelector("#platformFilter"),
  channelFilter: document.querySelector("#channelFilter"),
  appCount: document.querySelector("#appCount"),
  buildCount: document.querySelector("#buildCount"),
  latestCount: document.querySelector("#latestCount"),
  emptyTemplate: document.querySelector("#emptyTemplate")
};

const manifestUrl = new URLSearchParams(window.location.search).get("manifest") || "data/builds.json";

async function loadManifest() {
  const response = await fetch(manifestUrl, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Unable to load manifest from ${manifestUrl}`);
  }
  state.manifest = await response.json();
  nodes.brandName.textContent = state.manifest.company?.name || "Foodie";
  hydrateFilters();
  render();
}

function allVersions() {
  return state.manifest.apps.flatMap((app) =>
    app.versions.map((version) => ({
      ...version,
      appId: app.id,
      appName: app.name,
      appIcon: app.icon,
      appIconImage: app.iconImage,
      accent: app.accent
    }))
  );
}

function latestVersions(app) {
  return app.versions.filter((version) => version.status.toLowerCase() === "latest");
}

function hydrateFilters() {
  const platforms = new Set();
  const channels = new Set();

  for (const version of allVersions()) {
    platforms.add(version.platform);
    channels.add(version.channel);
  }

  for (const platform of [...platforms].sort()) {
    nodes.platformFilter.append(new Option(platform, platform));
  }

  for (const channel of [...channels].sort()) {
    nodes.channelFilter.append(new Option(channel, channel));
  }
}

function matchesFilters(app) {
  const query = state.search.trim().toLowerCase();
  const versions = app.versions.filter((version) => {
    const platformMatch = state.platform === "all" || version.platform === state.platform;
    const channelMatch = state.channel === "all" || version.channel === state.channel;
    return platformMatch && channelMatch;
  });

  if (!versions.length) return false;
  if (!query) return true;

  const haystack = [
    app.name,
    app.summary,
    app.platforms.join(" "),
    ...versions.flatMap((version) => [
      version.version,
      version.build,
      version.platform,
      version.channel,
      version.fileType,
      version.notes.join(" ")
    ])
  ].join(" ").toLowerCase();

  return haystack.includes(query);
}

function render() {
  const route = getRoute();
  const apps = state.manifest.apps;
  const builds = allVersions();

  nodes.appCount.textContent = apps.length;
  nodes.buildCount.textContent = builds.length;
  nodes.latestCount.textContent = builds.filter((version) => version.status.toLowerCase() === "latest").length;

  setActiveNav(route);

  if (route.type === "detail") {
    renderDetail(route.id);
    return;
  }

  if (route.type === "about") {
    renderAbout();
    return;
  }

  if (route.type === "contact") {
    renderContact();
    return;
  }

  renderAppList(route.latestOnly);
}

function getRoute() {
  const hash = window.location.hash.replace(/^#\/?/, "");
  if (!hash) return { type: "list", latestOnly: false };
  if (hash === "latest") return { type: "list", latestOnly: true };
  if (hash === "about") return { type: "about" };
  if (hash === "contact") return { type: "contact" };
  return { type: "detail", id: hash };
}

function setActiveNav(route) {
  document.querySelectorAll(".nav-link").forEach((link) => link.classList.remove("active"));
  const selector =
    route.type === "about" ? '[href="#about"]' :
    route.type === "contact" ? '[href="#contact"]' :
    route.latestOnly ? '[href="#latest"]' :
    route.type === "list" ? '[href="#/"]' :
    "";
  if (selector) document.querySelector(selector)?.classList.add("active");
}

function showCatalogChrome(show) {
  nodes.introPanel.hidden = !show;
  nodes.toolbar.hidden = !show;
  nodes.summaryStrip.hidden = !show;
}

function renderAppList(latestOnly = false) {
  showCatalogChrome(true);
  nodes.detailView.hidden = true;
  nodes.pageView.hidden = true;
  nodes.appView.hidden = false;
  nodes.appView.replaceChildren();

  const apps = state.manifest.apps.filter((app) => {
    const hasLatest = !latestOnly || latestVersions(app).length > 0;
    return hasLatest && matchesFilters(app);
  });

  if (!apps.length) {
    nodes.appView.append(nodes.emptyTemplate.content.cloneNode(true));
    return;
  }

  for (const app of apps) {
    nodes.appView.append(createAppCard(app, latestOnly));
  }
}

function createAppCard(app, latestOnly = false) {
  const latest = latestVersions(app);
  const card = document.createElement("article");
  card.className = "app-card";
  card.style.setProperty("--accent", app.accent || "#0f766e");

  const latestLabel = latest.length ? `${latest.length} latest build${latest.length > 1 ? "s" : ""}` : "No latest build";
  const primary = latest[0] || app.versions[0];

  card.innerHTML = `
    <header>
      <div class="app-title">
        ${appIconMarkup(app)}
        <div>
          <h2>${escapeHtml(app.name)}</h2>
          <p>${escapeHtml(app.summary)}</p>
        </div>
      </div>
      <span class="pill latest">${escapeHtml(latestLabel)}</span>
    </header>
    <div class="pill-row">
      ${app.platforms.map((platform) => `<span class="pill">${escapeHtml(platform)}</span>`).join("")}
      <span class="pill">${app.versions.length} builds</span>
    </div>
    <div class="meta">Newest: ${primary ? `${escapeHtml(primary.version)} for ${escapeHtml(primary.platform)}` : "Coming soon"}</div>
    <div class="card-actions">
      <a class="button primary" href="#/${encodeURIComponent(app.id)}">${latestOnly ? "View app" : "View versions"}</a>
      ${primary ? `<a class="button" href="${escapeAttribute(primary.downloadUrl)}" target="_blank" rel="noopener">Download latest</a>` : ""}
    </div>
  `;

  return card;
}

function renderDetail(id) {
  const app = state.manifest.apps.find((item) => item.id === id);

  showCatalogChrome(true);
  nodes.appView.hidden = true;
  nodes.pageView.hidden = true;
  nodes.detailView.hidden = false;
  nodes.detailView.replaceChildren();

  if (!app) {
    const empty = nodes.emptyTemplate.content.cloneNode(true);
    empty.querySelector("h2").textContent = "App not found";
    nodes.detailView.append(empty);
    return;
  }

  nodes.detailView.style.setProperty("--accent", app.accent || "#0f766e");

  const head = document.createElement("header");
  head.className = "detail-head";
  head.innerHTML = `
    <div class="detail-title">
      ${appIconMarkup(app)}
      <div class="detail-copy">
        <h1>${escapeHtml(app.name)}</h1>
        <p>${escapeHtml(app.summary)}</p>
      </div>
    </div>
    <a class="button" href="#/">Back to apps</a>
  `;

  const list = document.createElement("div");
  list.className = "version-list";

  for (const version of filteredVersions(app)) {
    list.append(createVersionCard(version));
  }

  if (!list.children.length) {
    list.append(nodes.emptyTemplate.content.cloneNode(true));
  }

  nodes.detailView.append(head, list);
}

function filteredVersions(app) {
  return app.versions
    .filter((version) => state.platform === "all" || version.platform === state.platform)
    .filter((version) => state.channel === "all" || version.channel === state.channel)
    .filter((version) => {
      const query = state.search.trim().toLowerCase();
      if (!query) return true;
      return [
        version.version,
        version.build,
        version.platform,
        version.channel,
        version.fileType,
        version.notes.join(" ")
      ].join(" ").toLowerCase().includes(query);
    })
    .sort((a, b) => new Date(b.releasedAt) - new Date(a.releasedAt));
}

function createVersionCard(version) {
  const card = document.createElement("article");
  card.className = "version-card";
  card.innerHTML = `
    <div class="version-head">
      <div>
        <h3>Version ${escapeHtml(version.version)}</h3>
        <div class="version-meta">
          <span>Build ${escapeHtml(version.build)}</span>
          <span>${escapeHtml(version.platform)}</span>
          <span>${escapeHtml(version.fileType)}</span>
          <span>${formatDate(version.releasedAt)}</span>
          <span>${escapeHtml(version.size)}</span>
          <span>${escapeHtml(version.minOs)}</span>
        </div>
      </div>
      <div class="pill-row">
        <span class="pill latest">${escapeHtml(version.status)}</span>
        <span class="pill">${escapeHtml(version.channel)}</span>
      </div>
    </div>
    <ul class="notes">
      ${version.notes.map((note) => `<li>${escapeHtml(note)}</li>`).join("")}
    </ul>
    <div class="checksum">Checksum: ${escapeHtml(version.checksum || "Not provided")}</div>
    <div class="download-actions">
      <a class="button primary" href="${escapeAttribute(version.downloadUrl)}" target="_blank" rel="noopener" data-download>Download</a>
      <button class="button" type="button" data-copy="${escapeAttribute(version.downloadUrl)}">Copy link</button>
    </div>
  `;

  card.querySelector("[data-copy]").addEventListener("click", async (event) => {
    const url = event.currentTarget.dataset.copy;
    await navigator.clipboard.writeText(url);
    showToast("Download link copied");
  });

  return card;
}

function renderAbout() {
  showStandalonePage();
  nodes.pageView.innerHTML = `
    <section class="about-hero">
      <div>
        <p class="eyebrow">About Foodie</p>
        <h1>Foodie is a premium social platform for the complete culinary journey.</h1>
        <p>It combines the visual engagement of a modern social feed with the utility of a professional recipe book, all powered by a dish-aware AI Chef Assistant.</p>
        <div class="founder-card">
          <strong>Founder</strong>
          <span>${FOUNDER_NAME}</span>
          <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>
        </div>
      </div>
      <div class="chef-panel">
        <span>AI Chef</span>
        <strong>Cook with context</strong>
        <p>Ask for recipes, substitutions, cooking tips, and saved guidance while viewing any dish post.</p>
      </div>
    </section>

    <section class="section-block">
      <div class="section-head">
        <p class="eyebrow">Project Overview</p>
        <h2>From discovery to cooking help in one app</h2>
      </div>
      <div class="feature-grid">
        ${featureCard("Dish-contextual AI", "Every post has an AI Chef action. The assistant understands the exact dish, keeps cooking-session memory, and answers recipe, substitution, and technique questions.")}
        ${featureCard("Rich social ecosystem", "Foodie supports personalized feeds, high-quality media posts, likes, comments, follows, and 1-5 star dish ratings for deeper community feedback.")}
        ${featureCard("Smart discovery", "SEO-friendly post slugs make shared dishes look professional, while search helps users find recipes, dishes, and food creators quickly.")}
        ${featureCard("Enterprise security", "Email OTP verification, Google authentication, Redis-backed token handling, and real-time notifications support a reliable user experience.")}
      </div>
    </section>

    <section class="section-block split-block">
      <div>
        <p class="eyebrow">Technical Stack</p>
        <h2>Built for scale</h2>
        <p>The Foodie user app is built with React Native and Expo for Android and iOS. Behind the scenes, it is powered by a fast Go service with Gin, PostgreSQL for structured data, Redis for caching and auth workflows, AWS S3 for media, AWS EC2 for hosting, and Docker for reliable deployments.</p>
      </div>
      <div class="stack-list">
        <span>React Native</span>
        <span>Expo</span>
        <span>Zustand</span>
        <span>Go</span>
        <span>Gin</span>
        <span>PostgreSQL</span>
        <span>Redis</span>
        <span>AWS S3</span>
        <span>AWS EC2</span>
        <span>Docker</span>
      </div>
    </section>

    <section class="section-block">
      <div class="section-head">
        <p class="eyebrow">Audience</p>
        <h2>Designed for people who live through food</h2>
      </div>
      <div class="audience-row">
        ${featureCard("Home cooks", "Find inspiration and get real-time help while cooking.")}
        ${featureCard("Food bloggers", "Publish culinary creations in a dedicated food-first community.")}
        ${featureCard("Everyday foodies", "Discover dishes, creators, and places to try next.")}
      </div>
    </section>
  `;
}

function renderContact() {
  showStandalonePage();
  nodes.pageView.innerHTML = `
    <section class="contact-layout">
      <div class="contact-copy">
        <p class="eyebrow">Support</p>
        <h1>Contact Foodie support</h1>
        <p>Send app issues, download problems, build questions, or screenshots directly to ${SUPPORT_EMAIL}.</p>
        <div class="support-box">
          <strong>Founder</strong>
          <span>${FOUNDER_NAME}</span>
        </div>
        <div class="support-box">
          <strong>Support email</strong>
          <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>
        </div>
      </div>

      <form id="contactForm" class="contact-form" enctype="multipart/form-data">
        <label>
          Your email
          <input name="email" type="email" placeholder="you@example.com" required />
        </label>
        <label>
          Issue title
          <input name="title" type="text" placeholder="Download link is not working" required maxlength="120" />
        </label>
        <label>
          Description
          <textarea name="description" placeholder="Tell us what happened, which version you used, and what you expected." required rows="7"></textarea>
        </label>
        <label>
          Images
          <input id="imageInput" name="images" type="file" accept="image/*" multiple />
        </label>
        <div id="imagePreview" class="image-preview" aria-live="polite"></div>
        <p id="contactStatus" class="form-status" role="status"></p>
        <button class="button primary" type="submit">Send support request</button>
      </form>
    </section>
  `;

  wireContactForm();
}

function featureCard(title, body) {
  return `
    <article class="info-card">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(body)}</p>
    </article>
  `;
}

function appIconMarkup(app) {
  if (app.iconImage) {
    return `<img class="app-icon image" src="${escapeAttribute(app.iconImage)}" alt="${escapeAttribute(app.name)} logo" />`;
  }

  return `<span class="app-icon">${escapeHtml(app.icon || app.name.slice(0, 2))}</span>`;
}

function showStandalonePage() {
  showCatalogChrome(false);
  nodes.appView.hidden = true;
  nodes.detailView.hidden = true;
  nodes.pageView.hidden = false;
  nodes.pageView.replaceChildren();
}

function wireContactForm() {
  const form = document.querySelector("#contactForm");
  const input = document.querySelector("#imageInput");
  const preview = document.querySelector("#imagePreview");
  const status = document.querySelector("#contactStatus");

  input.addEventListener("change", () => {
    const result = validateImages([...input.files]);
    if (!result.ok) {
      status.textContent = result.message;
      input.value = "";
      preview.replaceChildren();
      return;
    }

    status.textContent = "";
    preview.replaceChildren(...[...input.files].map(createImagePreview));
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.textContent = "";

    const result = validateImages([...input.files]);
    if (!result.ok) {
      status.textContent = result.message;
      return;
    }

    const button = form.querySelector("button[type='submit']");
    button.disabled = true;
    button.textContent = "Sending...";

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        body: new FormData(form)
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Support request could not be sent.");
      }

      form.reset();
      preview.replaceChildren();
      status.textContent = "Support request sent successfully.";
      showToast("Support request sent");
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
      button.textContent = "Send support request";
    }
  });
}

function validateImages(files) {
  if (files.length > MAX_IMAGE_COUNT) {
    return { ok: false, message: `Please attach up to ${MAX_IMAGE_COUNT} images.` };
  }

  for (const file of files) {
    if (!file.type.startsWith("image/")) {
      return { ok: false, message: "Only image files are allowed." };
    }
    if (file.size > MAX_IMAGE_SIZE) {
      return { ok: false, message: `${file.name} is larger than 4 MB.` };
    }
  }

  return { ok: true };
}

function createImagePreview(file) {
  const item = document.createElement("span");
  item.textContent = `${file.name} (${formatBytes(file.size)})`;
  return item;
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value) {
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "numeric"
  }).format(new Date(value));
}

function showToast(message) {
  document.querySelector(".toast")?.remove();
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.body.append(toast);
  window.setTimeout(() => toast.remove(), 2200);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttribute(value) {
  return escapeHtml(value).replaceAll("`", "&#096;");
}

nodes.searchInput.addEventListener("input", (event) => {
  state.search = event.target.value;
  render();
});

nodes.platformFilter.addEventListener("change", (event) => {
  state.platform = event.target.value;
  render();
});

nodes.channelFilter.addEventListener("change", (event) => {
  state.channel = event.target.value;
  render();
});

window.addEventListener("hashchange", render);

loadManifest().catch((error) => {
  showCatalogChrome(false);
  nodes.appView.hidden = false;
  nodes.appView.innerHTML = `
    <div class="empty-state">
      <h2>Manifest could not be loaded</h2>
      <p>${escapeHtml(error.message)}</p>
    </div>
  `;
});
