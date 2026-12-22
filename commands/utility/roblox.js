// roblox.js — Roblox Open Cloud Assets API helpers
// Docs: https://create.roblox.com/docs/cloud/guides/usage-assets
//       https://create.roblox.com/docs/reference/cloud/assets/v1

const ROBLOX_ASSETS_BASE = 'https://apis.roblox.com/assets/v1';

function apiKeyHeaders() {
  if (!process.env.ROBLOX_API_KEY) {
    throw new Error('ROBLOX_API_KEY is not set in your environment');
  }
  return { 'x-api-key': process.env.ROBLOX_API_KEY };
}

function guessContentType(fileName) {
  const ext = fileName.split('.').pop().toLowerCase();
  return (
    {
      mp3: 'audio/mpeg',
      ogg: 'audio/ogg',
      wav: 'audio/wav',
      flac: 'audio/flac',
    }[ext] ?? 'audio/mpeg'
  );
}

/**
 * Uploads an audio file to Roblox via Open Cloud and polls the create-asset
 * operation until it finishes (this just means "processing done", NOT that
 * moderation has finished — audio moderation can take much longer. Use
 * getAssetStatus() later to check the final moderation result).
 *
 * @param {Buffer} fileBuffer   raw audio bytes
 * @param {string} fileName     original filename (used for content-type + extension)
 * @param {string} displayName  Roblox asset display name
 * @param {string} [description]
 * @returns {Promise<{assetId: string, moderationState: string, raw: object}>}
 */
async function uploadAudioAsset(fileBuffer, fileName, displayName, description = '') {
  const contentType = guessContentType(fileName);

  const requestPayload = {
    assetType: 'Audio',
    displayName,
    description,
    creationContext: {
      creator: {
        // Use groupId instead of userId here if you want this uploaded to a group.
        userId: process.env.ROBLOX_CREATOR_USER_ID,
      },
    },
  };

  const form = new FormData();
  form.append('request', JSON.stringify(requestPayload));
  form.append('fileContent', new Blob([fileBuffer], { type: contentType }), fileName);

  const createRes = await fetch(`${ROBLOX_ASSETS_BASE}/assets`, {
    method: 'POST',
    headers: apiKeyHeaders(),
    body: form,
  });

  const createBody = await createRes.json().catch(() => null);
  if (!createRes.ok) {
    throw new Error(`Roblox create-asset failed (${createRes.status}): ${JSON.stringify(createBody)}`);
  }

  // createBody.path looks like "operations/1234567890123456789"
  const operationId = createBody.path.split('/').pop();
  const operation = await pollOperation(operationId);

  if (operation.error) {
    throw new Error(`Roblox asset upload failed: ${JSON.stringify(operation.error)}`);
  }
  if (!operation.done) {
    throw new Error(
      `Roblox is still processing this upload (operation ${operationId} not done yet) — ` +
        `the asset ID isn't known yet, try re-checking in a bit.`
    );
  }

  const assetPath = operation.response.path; // "assets/2205400862"
  const assetId = operation.response.assetId ?? assetPath.split('/').pop();
  const moderationState = operation.response.moderationResult?.moderationState ?? 'UNKNOWN';

  return { assetId, moderationState, raw: operation };
}

/**
 * Polls GET /v1/operations/{operationId} until done, or until timeoutMs elapses.
 * Returns whatever the last poll returned (caller should check body.done).
 */
async function pollOperation(operationId, { intervalMs = 2000, timeoutMs = 60000 } = {}) {
  const start = Date.now();

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const res = await fetch(`${ROBLOX_ASSETS_BASE}/operations/${operationId}`, {
      headers: apiKeyHeaders(),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(`Roblox get-operation failed (${res.status}): ${JSON.stringify(body)}`);
    }
    if (body.done) return body;
    if (Date.now() - start > timeoutMs) return body; // give up for now, not an error
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

/**
 * Fetches a single asset's current metadata/moderation status.
 * This is what /monotoraudioid should call with an existing asset ID.
 * @param {string} assetId
 */
async function getAssetStatus(assetId) {
  const res = await fetch(`${ROBLOX_ASSETS_BASE}/assets/${assetId}`, {
    headers: apiKeyHeaders(),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(`Roblox get-asset failed (${res.status}): ${JSON.stringify(body)}`);
  }
  return {
    assetId,
    displayName: body.displayName,
    moderationState: body.moderationResult?.moderationState ?? 'UNKNOWN',
    state: body.state,
    raw: body,
  };
}

module.exports = { uploadAudioAsset, getAssetStatus, pollOperation };
