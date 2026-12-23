// cookieStore.js — holds the single Roblox .ROBLOSECURITY cookie used
// for cookie-based uploads. Never logged, never echoed back in any
// Discord reply or console.log.
//
// It's cached in memory and backed by a local file so it survives a
// plain restart of the same machine — but note: on Fly, a crash-loop
// or fresh deploy can spin up a brand-new machine with a clean
// filesystem, wiping this file (you've hit this exact issue already
// with reportStore.js). Also set ROBLOX_COOKIE as a Fly secret
// (`fly secrets set ROBLOX_COOKIE=...`) so it reloads from there even
// if the file doesn't survive.

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const COOKIE_FILE = path.join(DATA_DIR, 'roblox-cookie.json');

let cached = null;

function loadFromDisk() {
  try {
    const raw = fs.readFileSync(COOKIE_FILE, 'utf8');
    return JSON.parse(raw).cookie ?? null;
  } catch {
    return null;
  }
}

function getCookie() {
  if (cached) return cached;
  const fromDisk = loadFromDisk();
  if (fromDisk) {
    cached = fromDisk;
    return cached;
  }
  if (process.env.ROBLOX_COOKIE) {
    cached = process.env.ROBLOX_COOKIE;
    return cached;
  }
  return null;
}

function setCookie(cookie) {
  cached = cookie;
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(COOKIE_FILE, JSON.stringify({ updatedAt: new Date().toISOString(), cookie }));
}

module.exports = { getCookie, setCookie };
