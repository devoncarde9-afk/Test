// reportStore.js — tiny JSON-file-backed log for asset reports/appeals.
// No retry/resubmit logic here on purpose: this just records what was
// filed and when, so you (or a mod) can look back at a history.

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const REPORTS_FILE = path.join(DATA_DIR, 'reports.json');
const APPEALS_FILE = path.join(DATA_DIR, 'appeals.json');

function ensureFile(file) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(file)) fs.writeFileSync(file, '[]');
}

function readAll(file) {
  ensureFile(file);
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return [];
  }
}

function appendEntry(file, entry) {
  const all = readAll(file);
  all.push(entry);
  fs.writeFileSync(file, JSON.stringify(all, null, 2));
  return all.length; // running count for this assetId is computed by caller
}

function logReport({ assetId, userId, userTag, reason, moderationState }) {
  const entry = {
    assetId,
    userId,
    userTag,
    reason,
    moderationStateAtReport: moderationState,
    timestamp: new Date().toISOString(),
  };
  appendEntry(REPORTS_FILE, entry);
  return entry;
}

function logAppeal({ assetId, userId, userTag, reason, moderationState }) {
  const entry = {
    assetId,
    userId,
    userTag,
    reason,
    moderationStateAtAppeal: moderationState,
    timestamp: new Date().toISOString(),
  };
  appendEntry(APPEALS_FILE, entry);
  return entry;
}

function getReportsForAsset(assetId) {
  return readAll(REPORTS_FILE).filter((r) => r.assetId === assetId);
}

function getAppealsForAsset(assetId) {
  return readAll(APPEALS_FILE).filter((a) => a.assetId === assetId);
}

module.exports = { logReport, logAppeal, getReportsForAsset, getAppealsForAsset };
