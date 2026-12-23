// robloxCookie.js — cookie-based (legacy) Roblox audio publishing.
//
// Uses publish.roblox.com's /v1/audio + /v1/audio/verify. Roblox's own
// docs flag this as a legacy, cookie-authenticated API that "can
// incorporate breaking changes without notice" and explicitly say it's
// "not recommended" for production use.
//
// Known rough edge: at least one developer (Roblox devforum, 2023) hit
// a "request did not contain a file to be uploaded" error on this exact
// endpoint using JSON with a base64 file field, with no public
// resolution in that thread. This implementation follows Roblox's
// documented request shape as-is — if it throws that same error, the
// most reliable next step is capturing the real network request that
// roblox.com's own audio upload page sends (via browser devtools) while
// manually uploading a file, and comparing it against what's built
// here so this can be adjusted to match.

const PUBLISH_BASE = 'https://publish.roblox.com/v1';
const AUTH_BASE = 'https://auth.roblox.com/v2';

function cookieHeader(cookie) {
  return `.ROBLOSECURITY=${cookie}`;
}

/**
 * Roblox's cookie-authenticated endpoints require an X-CSRF-TOKEN header.
 * Trick: send a throwaway POST without the token — Roblox 403s and hands
 * the correct token back in a response header. Reuse that for the real call.
 */
async function getCsrfToken(cookie) {
  const res = await fetch(`${AUTH_BASE}/logout`, {
    method: 'POST',
    headers: { Cookie: cookieHeader(cookie) },
  });
  const token = res.headers.get('x-csrf-token');
  if (!token) {
    throw new Error(
      'Could not get a CSRF token — the cookie is likely invalid or expired. ' +
        'Re-run /addcookie with a fresh .ROBLOSECURITY value.'
    );
  }
  return token;
}

async function publishRequest(cookie, csrfToken, apiPath, body) {
  const res = await fetch(`${PUBLISH_BASE}${apiPath}`, {
    method: 'POST',
    headers: {
      Cookie: cookieHeader(cookie),
      'X-CSRF-TOKEN': csrfToken,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, body: json };
}

/** Step 1: verify the file — returns eligibility + price info. */
async function verifyAudio(cookie, csrfToken, { fileBuffer, displayName, groupId }) {
  const payload = {
    name: displayName,
    file: fileBuffer.toString('base64'),
    groupId: groupId ?? 0,
    paymentSource: 'User',
    estimatedFileSize: fileBuffer.length,
  };
  return publishRequest(cookie, csrfToken, '/audio/verify', payload);
}

/**
 * Step 2: actually publish. This can spend Robux — the caller decides
 * whether to proceed based on verifyAudio()'s reported price, this
 * function doesn't auto-confirm anything on its own.
 */
async function publishAudio(cookie, csrfToken, { fileBuffer, displayName, groupId, assetPrivacy }) {
  const payload = {
    name: displayName,
    file: fileBuffer.toString('base64'),
    groupId: groupId ?? 0,
    paymentSource: 'User',
    estimatedFileSize: fileBuffer.length,
    assetPrivacy: assetPrivacy ?? 1,
  };
  return publishRequest(cookie, csrfToken, '/audio', payload);
}

/**
 * High-level helper: verify, surface price if nonzero and not yet
 * confirmed, otherwise publish directly.
 */
async function uploadAudioViaCookie(cookie, { fileBuffer, displayName, groupId, confirmPurchase }) {
  const csrfToken = await getCsrfToken(cookie);

  const verifyRes = await verifyAudio(cookie, csrfToken, { fileBuffer, displayName, groupId });
  if (!verifyRes.ok) {
    throw new Error(`Verify failed (${verifyRes.status}): ${JSON.stringify(verifyRes.body)}`);
  }

  const price = verifyRes.body?.price ?? verifyRes.body?.Price ?? 0;
  if (price > 0 && !confirmPurchase) {
    return { needsConfirmation: true, price, verifyResponse: verifyRes.body };
  }

  const publishRes = await publishAudio(cookie, csrfToken, { fileBuffer, displayName, groupId });
  if (!publishRes.ok) {
    throw new Error(`Publish failed (${publishRes.status}): ${JSON.stringify(publishRes.body)}`);
  }

  return { needsConfirmation: false, result: publishRes.body };
}

module.exports = { getCsrfToken, verifyAudio, publishAudio, uploadAudioViaCookie };
