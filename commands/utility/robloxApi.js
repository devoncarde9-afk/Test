const fs = require("node:fs");
const path = require("node:path");

const COOKIE_FILE = path.resolve(process.env.COOKIE_STORE_PATH || "cookies.json");

function loadCookies() {
  if (!fs.existsSync(COOKIE_FILE)) return {};
  return JSON.parse(fs.readFileSync(COOKIE_FILE, "utf8"));
}

function getUserCookie(userId) {
  return loadCookies()[userId] || null;
}

function saveUserCookie(userId, cookie) {
  const cookies = loadCookies();
  cookies[userId] = cookie.trim();
  fs.mkdirSync(path.dirname(COOKIE_FILE), { recursive: true });
  fs.writeFileSync(COOKIE_FILE, JSON.stringify(cookies, null, 2), "utf8");
}

async function getAuthenticatedUser(cookie) {
  const res = await fetch("https://users.roblox.com/v1/users/authenticated", {
    headers: { Cookie: `.ROBLOSECURITY=${cookie}` },
  });
  if (!res.ok) {
    throw new Error(`Invalid or expired cookie (HTTP ${res.status})`);
  }
  return res.json(); // { id, name, displayName }
}

async function getCsrfToken(cookie) {
  const res = await fetch("https://auth.roblox.com/v2/logout", {
    method: "POST",
    headers: { Cookie: `.ROBLOSECURITY=${cookie}` },
  });
  const token = res.headers.get("x-csrf-token");
  if (!token) {
    throw new Error("Could not retrieve X-CSRF-Token from Roblox.");
  }
  return token;
}

async function uploadAudioWithCookie({ cookie, fileBuffer, fileName, title, description }) {
  const user = await getAuthenticatedUser(cookie);
  const csrf = await getCsrfToken(cookie);

  // Uses Roblox's cookie-authenticated audio publish endpoint.
  // Note: publish.roblox.com/v1/audio expects base64 JSON payload (check limits: <=20 MB, <=7 min, <=48 kHz).
  const payload = {
    name: title,
    file: fileBuffer.toString("base64"),
    groupId: null,
    paymentSource: "User",
    estimatedFileSize: fileBuffer.length,
    estimatedDuration: 0,
    assetPrivacy: 1,
    description: description || "",
  };

  const res = await fetch("https://publish.roblox.com/v1/audio", {
    method: "POST",
    headers: {
      Cookie: `.ROBLOSECURITY=${cookie}`,
      "X-CSRF-TOKEN": csrf,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = data?.errors?.[0]?.message || `HTTP ${res.status}`;
    throw new Error(`Roblox upload failed: ${errMsg}`);
  }

  return {
    assetId: String(data.Id || data.id || "Unknown"),
    creatorName: user.name,
    creatorId: String(user.id),
    fileName,
  };
}

async function fetchAssetStatus(cookie, assetId) {
  const res = await fetch(
    `https://economy.roblox.com/v2/assets/${encodeURIComponent(assetId)}/details`,
    {
      headers: cookie ? { Cookie: `.ROBLOSECURITY=${cookie}` } : {},
    }
  );

  if (!res.ok) {
    return { ok: false, state: "Unavailable / Moderated", httpStatus: res.status };
  }

  const data = await res.json();
  const isModerated =
    data.Name === "[ Content Deleted ]" ||
    data.Description === "[ Content Deleted ]" ||
    data.IsForSale === undefined;

  return {
    ok: true,
    name: data.Name,
    description: data.Description,
    creatorName: data.Creator?.Name || "Unknown",
    creatorId: String(data.Creator?.Id || "0"),
    state: isModerated ? "Moderated" : "Approved",
    updated: data.Updated || null,
  };
}

module.exports = {
  getUserCookie,
  saveUserCookie,
  getAuthenticatedUser,
  uploadAudioWithCookie,
  fetchAssetStatus,
};
