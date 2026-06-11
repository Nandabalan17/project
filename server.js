"use strict";

const path = require("node:path");
const fs = require("node:fs/promises");
const http = require("node:http");

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = __dirname;
const CERTIFICATES_FILE = path.join(ROOT_DIR, "backend .json");

const CONTENT_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".pdf": "application/pdf"
};

function setCorsHeaders(response) {
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function sendJson(response, statusCode, body) {
  setCorsHeaders(response);
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(body));
}

async function loadCertificates() {
  const fileContents = await fs.readFile(CERTIFICATES_FILE, "utf8");
  const certificates = JSON.parse(fileContents);

  if (!Array.isArray(certificates)) {
    throw new TypeError("backend .json must contain a JSON array.");
  }

  const ids = new Set();
  certificates.forEach((certificate, index) => {
    const isValid = certificate
      && typeof certificate.certificateId === "string"
      && typeof certificate.name === "string"
      && typeof certificate.pdfUrl === "string"
      && (certificate.previewImage === undefined || typeof certificate.previewImage === "string");

    if (!isValid) throw new TypeError(`Invalid certificate record at index ${index}.`);

    const normalizedId = certificate.certificateId.toUpperCase();
    if (ids.has(normalizedId)) throw new TypeError(`Duplicate certificate ID: ${certificate.certificateId}.`);

    const pdfUrl = new URL(certificate.pdfUrl);
    if (!["http:", "https:"].includes(pdfUrl.protocol)) {
      throw new TypeError(`Invalid certificate URL for ${certificate.certificateId}.`);
    }

    ids.add(normalizedId);
  });

  return certificates;
}

async function findCertificateById(certificateId) {
  const certificates = await loadCertificates();
  return certificates.find(record => record.certificateId.toUpperCase() === certificateId.toUpperCase());
}

function sanitizeFilename(value) {
  return String(value)
    .replace(/[^a-z0-9-_]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function absoluteUrl(request, relativeOrAbsoluteUrl) {
  if (!relativeOrAbsoluteUrl) return "";
  try {
    return new URL(relativeOrAbsoluteUrl).href;
  } catch {
    const origin = `http://${request.headers.host || `localhost:${PORT}`}`;
    return new URL(relativeOrAbsoluteUrl, origin).href;
  }
}

function sendHtml(response, statusCode, html) {
  response.writeHead(statusCode, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(html);
}

function rewriteRootRelativeHtmlAssets(html, sourceUrl) {
  const origin = new URL(sourceUrl).origin;
  return html
    .replaceAll('src="/', `src="${origin}/`)
    .replaceAll("src='/", `src='${origin}/`)
    .replaceAll('href="/', `href="${origin}/`)
    .replaceAll("href='/", `href='${origin}/`);
}

async function proxyCertificateFile(response, certificate, disposition) {
  const upstreamResponse = await fetch(certificate.pdfUrl);

  if (!upstreamResponse.ok) {
    sendJson(response, 502, {
      success: false,
      message: "Unable to load the remote certificate file."
    });
    return;
  }

  const contentType = upstreamResponse.headers.get("content-type") || "application/octet-stream";
  const extension = contentType.includes("pdf") ? "pdf" : "html";
  const filename = `${sanitizeFilename(certificate.certificateId)}-${sanitizeFilename(certificate.name)}.${extension}`;
  const isHtml = contentType.includes("text/html");
  const body = isHtml
    ? Buffer.from(rewriteRootRelativeHtmlAssets(await upstreamResponse.text(), certificate.pdfUrl), "utf8")
    : Buffer.from(await upstreamResponse.arrayBuffer());

  setCorsHeaders(response);
  response.writeHead(200, {
    "Content-Type": contentType,
    "Content-Disposition": `${disposition}; filename="${filename}"`
  });
  response.end(body);
}

async function handleSharePageRequest(request, response, pathname) {
  const match = pathname.match(/^\/share\/([^/]+)$/);
  if (!match || request.method !== "GET") return false;

  const certificateId = decodeURIComponent(match[1]).trim().toUpperCase();
  const certificate = await findCertificateById(certificateId);

  if (!certificate) {
    sendHtml(response, 404, "<h1>Certificate not found</h1>");
    return true;
  }

  const title = "Happy to share my Coursera certification";
  const description = `${certificate.name} has shared a Coursera certification from Aurelia Learning Institute.`;
  const shareUrl = absoluteUrl(request, `/share/${certificate.certificateId}`);
  const imageUrl = absoluteUrl(request, certificate.previewImage || "");

  sendHtml(response, 200, `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(shareUrl)}">
  ${imageUrl ? `<meta property="og:image" content="${escapeHtml(imageUrl)}">` : ""}
  ${imageUrl ? `<meta name="twitter:image" content="${escapeHtml(imageUrl)}">` : ""}
  <meta name="twitter:card" content="summary_large_image">
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f5fb;color:#111827;font-family:Arial,sans-serif}
    main{width:min(920px,calc(100% - 32px));padding:28px;border-radius:24px;background:white;box-shadow:0 22px 60px rgba(34,29,96,.12);text-align:center}
    img{max-width:100%;border-radius:18px;border:1px solid #e7e9f2}
    h1{margin:0 0 10px;font-size:clamp(1.8rem,4vw,3rem)}
    p{color:#667085}
    a{display:inline-block;margin-top:18px;padding:12px 18px;border-radius:12px;background:#5b4df7;color:white;text-decoration:none;font-weight:700}
  </style>
</head>
<body>
  <main>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(description)}</p>
    ${imageUrl ? `<img src="${escapeHtml(imageUrl)}" alt="Certificate preview for ${escapeHtml(certificate.name)}">` : ""}
    <br>
    <a href="/">Back to certificate portal</a>
  </main>
</body>
</html>`);
  return true;
}

async function handleApiRequest(request, response, pathname) {
  const searchRoute = pathname === "/api/certificates";
  const detailMatch = pathname.match(/^\/api\/certificate\/([^/]+)$/);
  const previewMatch = pathname.match(/^\/api\/certificate\/([^/]+)\/preview$/);
  const downloadMatch = pathname.match(/^\/api\/certificate\/([^/]+)\/download$/);

  if (request.method !== "GET") {
    sendJson(response, 405, { success: false, message: "Method not allowed." });
    return;
  }

  if (searchRoute) {
    const url = new URL(request.url, `http://${request.headers.host || `localhost:${PORT}`}`);
    const originalName = url.searchParams.get("name") || "";
    const name = originalName.trim().toLowerCase();

    if (name.length < 2) {
      sendJson(response, 400, {
        success: false,
        message: "Enter at least 2 characters of the participant name."
      });
      return;
    }

    const certificates = await loadCertificates();
    const matches = certificates.filter(record => record.name.toLowerCase().includes(name));

    if (!matches.length) {
      sendJson(response, 404, {
        success: false,
        message: `No certificates found for "${originalName}".`
      });
      return;
    }

    sendJson(response, 200, { success: true, certificates: matches });
    return;
  }

  if (detailMatch || previewMatch || downloadMatch) {
    const match = detailMatch || previewMatch || downloadMatch;
    const certificateId = decodeURIComponent(match[1]).trim().toUpperCase();
    const certificate = await findCertificateById(certificateId);

    if (!certificate) {
      sendJson(response, 404, {
        success: false,
        message: `No certificate found for ID ${certificateId}.`
      });
      return;
    }

    if (detailMatch) {
      sendJson(response, 200, { success: true, certificate });
      return;
    }

    await proxyCertificateFile(response, certificate, previewMatch ? "inline" : "attachment");
    return;
  }

  sendJson(response, 404, { success: false, message: "API endpoint not found." });
}

async function serveStaticFile(response, pathname) {
  const requestedPath = pathname === "/" ? "index.html" : pathname.slice(1);
  const normalizedPath = path.normalize(requestedPath);
  const filePath = path.resolve(ROOT_DIR, normalizedPath);

  if (!filePath.startsWith(`${ROOT_DIR}${path.sep}`)) {
    sendJson(response, 403, { success: false, message: "Forbidden." });
    return;
  }

  try {
    const file = await fs.readFile(filePath);
    const contentType = CONTENT_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    response.writeHead(200, { "Content-Type": contentType });
    response.end(file);
  } catch (error) {
    if (error.code === "ENOENT") {
      sendJson(response, 404, { success: false, message: "Page not found." });
      return;
    }
    throw error;
  }
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || `localhost:${PORT}`}`);

    if (request.method === "OPTIONS") {
      setCorsHeaders(response);
      response.writeHead(204);
      response.end();
      return;
    }

    if (url.pathname.startsWith("/api/")) {
      await handleApiRequest(request, response, url.pathname);
      return;
    }

    if (await handleSharePageRequest(request, response, url.pathname)) {
      return;
    }

    if (request.method !== "GET") {
      sendJson(response, 405, { success: false, message: "Method not allowed." });
      return;
    }

    await serveStaticFile(response, url.pathname);
  } catch (error) {
    console.error(`[${new Date().toISOString()}]`, error);
    sendJson(response, 500, {
      success: false,
      message: "An unexpected server error occurred."
    });
  }
});

async function startServer() {
  try {
    await loadCertificates();
    server.listen(PORT, () => {
      console.log(`Certificate portal running at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Unable to start the certificate server:", error);
    process.exitCode = 1;
  }
}

startServer();
