const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getAssetStatus } = require('../roblox');

// Known values per Roblox's docs/examples. If Roblox adds more states this
// just falls back to printing the raw string, so nothing breaks.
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

module.exports = {
  data: new SlashCommandBuilder()
    .setName('monotoraudioid')
    .setDescription("Check an uploaded audio asset's moderation status")
    .addStringOption((opt) =>
      opt.setName('assetid').setDescription('The Roblox asset ID to check').setRequired(true)
    ),

  async execute(interaction) {
    await interaction.deferReply();

    const assetId = interaction.options.getString('assetid');

    try {
      const status = await getAssetStatus(assetId);
      const label = STATE_LABELS[status.moderationState] ?? status.moderationState;
      const color = STATE_COLORS[status.moderationState] ?? 0x00b2ff;

      const embed = new EmbedBuilder()
        .setTitle(status.displayName ?? `Asset ${assetId}`)
        .addFields(
          { name: 'Asset ID', value: String(status.assetId), inline: true },
          { name: 'Moderation', value: label, inline: true }
        )
        .setColor(color);

      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      console.error(err);
      await interaction.editReply(`Couldn't look up asset \`${assetId}\`: ${err.message}`);
    }
  },
};
