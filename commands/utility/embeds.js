// embeds.js — shared embed/button builder so uploadaudio's refresh button
// and any other command showing asset status render identically.

const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const STATE_LABELS = {
  MODERATION_STATE_APPROVED: '✅ Approved',
  MODERATION_STATE_REVIEWING: '🕒 Reviewing',
  MODERATION_STATE_REJECTED: '❌ Rejected',
};

const STATE_COLORS = {
  MODERATION_STATE_APPROVED: 0x2ecc71,
  MODERATION_STATE_REVIEWING: 0xf1c40f,
  MODERATION_STATE_REJECTED: 0xe74c3c,
};

// Roblox's responses have shown up as both the long form
// ("MODERATION_STATE_REJECTED") and a short form ("Rejected") depending on
// endpoint/version, so normalize instead of exact-matching one string.
function normalizeState(raw) {
  const s = (raw || '').toUpperCase();
  if (s.includes('APPROV')) return 'MODERATION_STATE_APPROVED';
  if (s.includes('REJECT')) return 'MODERATION_STATE_REJECTED';
  if (s.includes('REVIEW')) return 'MODERATION_STATE_REVIEWING';
  return raw || 'UNKNOWN';
}

/**
 * @param {{assetId: string, displayName?: string, moderationState: string}} status
 */
function buildAssetStatusEmbed(status) {
  const state = normalizeState(status.moderationState);
  const label = STATE_LABELS[state] ?? status.moderationState;
  const color = STATE_COLORS[state] ?? 0x00b2ff;

  const embed = new EmbedBuilder()
    .setTitle(status.displayName ?? `Asset ${status.assetId}`)
    .addFields(
      { name: 'Asset ID', value: String(status.assetId), inline: true },
      { name: 'Moderation', value: label, inline: true }
    )
    .setColor(color);

  if (state === 'MODERATION_STATE_REJECTED') {
    embed.addFields({
      name: 'Reason',
      value:
        "Roblox's Open Cloud API doesn't return a rejection reason — only the " +
        'state (Reviewing/Approved/Rejected). If one exists it only shows up on ' +
        'create.roblox.com/dashboard/creations, not through this bot.',
    });
  }

  embed.setFooter({ text: `Last checked ${new Date().toLocaleTimeString()}` });
  return embed;
}

function buildRefreshRow(assetId) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`refreshasset:${assetId}`)
      .setLabel('Refresh status')
      .setEmoji('🔄')
      .setStyle(ButtonStyle.Secondary)
  );
}

module.exports = { buildAssetStatusEmbed, buildRefreshRow, normalizeState };
