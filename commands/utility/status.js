const { SlashCommandBuilder, MessageFlags } = require('discord.js');

const API_KEY = process.env.ROBLOX_OPEN_CLOUD_API_KEY;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('status')
    .setDescription('Check a Roblox asset upload operation and moderation status.')
    .addStringOption(option =>
      option.setName('operation_id')
        .setDescription('The operation ID returned by Roblox when the audio was uploaded.')
        .setRequired(true)),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    if (!API_KEY) {
      return interaction.editReply('The bot owner must set ROBLOX_OPEN_CLOUD_API_KEY with an Open Cloud API key that has asset:read permission.');
    }

    const operationId = interaction.options.getString('operation_id', true).trim();
    // Accept either the bare ID or the operations/<ID> path returned by Roblox.
    const cleanId = operationId.replace(/^operations\//i, '');
    if (!/^[A-Za-z0-9-]{8,100}$/.test(cleanId)) {
      return interaction.editReply('That operation ID does not look valid. Paste the ID from the upload response.');
    }

    try {
      const response = await fetch(`https://apis.roblox.com/assets/v1/operations/${encodeURIComponent(cleanId)}`, {
        headers: { 'x-api-key': API_KEY }
      });
      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        const message = body?.message || body?.error?.message || `HTTP ${response.status}`;
        return interaction.editReply(`Roblox could not check that operation: ${message}. Check that the key has asset:read permission and belongs to the account that created the upload.`);
      }

      if (!body.done) {
        return interaction.editReply(`⏳ **Upload processing**\nOperation: \`${cleanId}\`\nRoblox has not finished processing this upload yet. Run /status again in a little while.`);
      }

      if (body.error) {
        const reason = body.error.message || body.error.code || 'Roblox reported an upload error.';
        return interaction.editReply(`❌ **Upload failed**\nOperation: \`${cleanId}\`\n${reason}`);
      }

      const asset = body.response || {};
      const assetId = asset.assetId || (asset.path && asset.path.split('/').pop());
      const moderation = asset.moderationResult?.moderationState || 'Not provided by Roblox';
      const normalized = String(moderation).toLowerCase();
      let emoji = 'ℹ️';
      if (normalized === 'approved') emoji = '✅';
      else if (normalized === 'rejected') emoji = '❌';
      else if (normalized === 'reviewing' || normalized === 'pending') emoji = '⏳';

      const lines = [
        `${emoji} **Roblox upload complete**`,
        assetId ? `Asset ID: \`${assetId}\`` : null,
        `Moderation: **${moderation}**`,
        `Operation: \`${cleanId}\``
      ].filter(Boolean);

      if (normalized === 'rejected') {
        lines.push('If you believe this decision was incorrect, review the official Roblox Violations & Appeals page: https://www.roblox.com/report-appeals');
      }
      return interaction.editReply(lines.join('\n'));
    } catch (error) {
      console.error('Roblox /status error:', error);
      return interaction.editReply('Could not reach Roblox right now. Please try again later.');
    }
  }
};
