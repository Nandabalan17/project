"use strict";

const API_BASE_URL = "/api";

const elements = {
  form: document.querySelector("#searchForm"),
  input: document.querySelector("#searchInput"),
  message: document.querySelector("#formMessage"),
  resultsGrid: document.querySelector("#resultsGrid"),
  resultsTitle: document.querySelector("#resultsTitle"),
  resultCount: document.querySelector("#resultCount"),
  emptyState: document.querySelector("#emptyState"),
  loadingState: document.querySelector("#loadingState"),
  toastRegion: document.querySelector("#toastRegion"),
  header: document.querySelector(".site-header"),
  menuToggle: document.querySelector(".menu-toggle"),
  navLinks: document.querySelector(".nav-links")
};

let lastRenderedCertificates = [];

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function setLoading(isLoading) {
  elements.loadingState.hidden = !isLoading;
  elements.form.querySelector("button[type='submit']").disabled = isLoading;

  if (isLoading) {
    elements.emptyState.hidden = true;
    elements.resultsGrid.innerHTML = "";
  }
}

function showEmptyState(title, message) {
  elements.emptyState.querySelector("h3").textContent = title;
  elements.emptyState.querySelector("p").textContent = message;
  elements.emptyState.hidden = false;
  elements.resultsGrid.innerHTML = "";
  elements.resultCount.textContent = "0 certificates";
}

function showToast(message, type = "success") {
  const toast = document.createElement("div");
  toast.className = `toast ${type === "error" ? "error" : ""}`;
  toast.textContent = message;
  elements.toastRegion.append(toast);
  window.setTimeout(() => toast.remove(), 3200);
}

function certificateActionUrl(certificateId, action) {
  return `${API_BASE_URL}/certificate/${encodeURIComponent(certificateId)}/${action}`;
}

function isPdfUrl(url) {
  return String(url).split("?")[0].toLowerCase().endsWith(".pdf");
}

async function fetchCertificatesByName(name) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}/certificates?name=${encodeURIComponent(name)}`);
  } catch {
    const openedDirectly = window.location.protocol === "file:";
    throw new Error(openedDirectly
      ? "Open the website at http://localhost:3000 instead of opening index.html directly."
      : "Cannot connect to the certificate server. Start it with node server.js.");
  }

  const data = await response.json().catch(() => ({
    message: "The certificate server returned an invalid response."
  }));

  if (!response.ok) {
    throw new Error(data.message || "Unable to find certificates for this name.");
  }

  return data.certificates;
}

function shareOnLinkedIn(certificate) {
  const shareText = "Happy to share my Coursera certification";
  const shareUrl = `${window.location.origin}/share/${encodeURIComponent(certificate.certificateId)}`;
  const params = new URLSearchParams({
    url: shareUrl
  });

  navigator.clipboard?.writeText(shareText).catch(() => {});
  window.open(`https://www.linkedin.com/sharing/share-offsite/?${params}`, "_blank", "noopener,noreferrer");
  showToast("Opening LinkedIn post share. Caption copied.");
}

function downloadCertificate(certificate) {
  if (!certificate.previewImage) {
    showToast("Add a preview image/PDF first, then download will be available.", "error");
    return;
  }

  const link = document.createElement("a");
  link.href = certificate.previewImage;
  link.download = `${certificate.certificateId}-${certificate.name}`;
  document.body.append(link);
  link.click();
  link.remove();
  showToast("Certificate download started");
}

function renderCertificates(certificates, query) {
  lastRenderedCertificates = certificates;
  elements.resultsTitle.textContent = `Certificates for "${query}"`;
  elements.resultCount.textContent = `${certificates.length} certificate${certificates.length === 1 ? "" : "s"}`;
  elements.emptyState.hidden = true;

  elements.resultsGrid.innerHTML = certificates.map((certificate, index) => {
    const safeName = escapeHtml(certificate.name);
    const safeCertificateId = escapeHtml(certificate.certificateId);
    const previewUrl = certificate.previewImage?.trim();
    const safePreviewUrl = previewUrl ? escapeHtml(previewUrl) : "";
    const previewMarkup = safePreviewUrl
      ? isPdfUrl(safePreviewUrl)
        ? `<iframe title="Certificate preview for ${safeName}" src="${safePreviewUrl}" loading="lazy"></iframe>`
        : `<img src="${safePreviewUrl}" alt="Certificate preview for ${safeName}" loading="lazy">`
      : `
        <div class="preview-placeholder">
          <strong>Preview image not added yet</strong>
          <span>Send the certificate screenshot or add a direct image/PDF path in backend .json.</span>
        </div>
      `;
    const downloadDisabled = safePreviewUrl ? "" : "disabled";

    return `
      <article class="result-card certificate-result" style="animation-delay:${index * 70}ms">
        <div class="card-top">
          <div class="participant-avatar">${safeName.split(" ").map(part => part[0]).slice(0, 2).join("")}</div>
          <span class="status-badge status-verified">Found</span>
        </div>
        <h3>${safeName}</h3>
        <p class="event">Certificate holder</p>
        <div class="card-meta">
          <div><span>Certificate ID</span><strong>${safeCertificateId}</strong></div>
        </div>
        <div class="certificate-preview">
          ${previewMarkup}
        </div>
        <div class="result-actions">
          <button class="view-btn" type="button" data-download-id="${safeCertificateId}" ${downloadDisabled}>Download Certificate</button>
          <button class="view-btn secondary-action" type="button" data-linkedin-id="${safeCertificateId}">Share on LinkedIn</button>
        </div>
      </article>
    `;
  }).join("");
}

async function searchByName(rawName) {
  const name = rawName.trim();
  elements.message.textContent = "";

  if (name.length < 2) {
    elements.message.textContent = "Enter at least 2 characters of the participant name.";
    elements.input.focus();
    return;
  }

  setLoading(true);
  elements.resultsTitle.textContent = `Searching for "${name}"`;
  document.querySelector("#results").scrollIntoView({ behavior: "smooth", block: "start" });

  try {
    const certificates = await fetchCertificatesByName(name);
    renderCertificates(certificates, name);
    showToast("Certificate records loaded");
  } catch (error) {
    elements.resultsTitle.textContent = "No certificates found";
    showEmptyState("No certificates found", error.message);
    showToast(error.message, "error");
  } finally {
    setLoading(false);
  }
}

elements.form.addEventListener("submit", event => {
  event.preventDefault();
  searchByName(elements.input.value);
});

document.querySelectorAll("[data-demo-name]").forEach(button => {
  button.addEventListener("click", () => {
    elements.input.value = button.dataset.demoName;
    searchByName(button.dataset.demoName);
  });
});

elements.resultsGrid.addEventListener("click", event => {
  const downloadButton = event.target.closest("[data-download-id]");
  const linkedinButton = event.target.closest("[data-linkedin-id]");

  if (downloadButton) {
    const certificate = lastRenderedCertificates.find(
      record => record.certificateId === downloadButton.dataset.downloadId
    );
    if (certificate) downloadCertificate(certificate);
  }

  if (linkedinButton) {
    const certificate = lastRenderedCertificates.find(
      record => record.certificateId === linkedinButton.dataset.linkedinId
    );
    if (certificate) shareOnLinkedIn(certificate);
  }
});

elements.menuToggle.addEventListener("click", () => {
  const isOpen = elements.navLinks.classList.toggle("open");
  elements.menuToggle.setAttribute("aria-expanded", String(isOpen));
});

elements.navLinks.addEventListener("click", () => {
  elements.navLinks.classList.remove("open");
  elements.menuToggle.setAttribute("aria-expanded", "false");
});

window.addEventListener("scroll", () => {
  elements.header.classList.toggle("scrolled", window.scrollY > 20);
});

document.querySelector("#currentYear").textContent = new Date().getFullYear();
