// robloxStatus.js — lightweight asset status check with no API key
// required. Roblox's public catalog endpoint returns HTTP 400 for an
// asset that's been moderated or deleted; this is what the Creator
// Dashboard itself effectively relies on, and it works for cookie-only
// setups where you don't want to also maintain an Open Cloud API key.

const CATALOG_BASE = 'https://catalog.roblox.com/v1';

async function getCatalogStatus(assetId) {
  const res = await fetch(`${CATALOG_BASE}/catalog/items/${assetId}/details?itemType=Asset`);

  if (res.status === 400) {
    return { assetId, status: 'MODERATED_OR_DELETED', displayName: null, raw: null };
  }
  if (!res.ok) {
    throw new Error(`Catalog lookup failed (${res.status})`);
  }

  const body = await res.json().catch(() => null);
  return {
    assetId,
    status: 'VISIBLE',
    displayName: body?.name ?? null,
    raw: body,
  };
}

module.exports = { getCatalogStatus };
