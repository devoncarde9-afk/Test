const { SlashCommandBuilder, EmbedBuilder, InteractionContextType } = require('discord.js');
const { getAssetStatus } = require('./roblox');
const { logReport, getReportsForAsset } = require('./reportStore');
const { isAllowedHere } = require('./ownerGuard');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('reportasset')
    .setDescription('Log that an asset needs a second look (does NOT resubmit or retry anything)')
    .setContexts(InteractionContextType.Guild, InteractionContextType.BotDM)
    .addStringOption((opt) =>
      opt.setName('assetid').setDescription('The Roblox asset ID').setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('reason').setDescription('Why this needs a look').setRequired(true)
    ),

  async execute(interaction) {
    if (!isAllowedHere(interaction)) {
      await interaction.reply({ content: "This command isn't available to you here.", ephemeral: true });
      return;
    }

    await interaction.deferReply();

    const assetId = interaction.options.getString('assetid');
    const reason = interaction.options.getString('reason');

    try {
      const status = await getAssetStatus(assetId);

      logReport({
        assetId,
        userId: interaction.user.id,
        userTag: interaction.user.tag,
        reason,
        moderationState: status.moderationState,
      });

      const totalReports = getReportsForAsset(assetId).length;

      const embed = new EmbedBuilder()
        .setTitle(`Report logged — ${status.displayName ?? `Asset ${assetId}`}`)
        .addFields(
          { name: 'Asset ID', value: assetId, inline: true },
          { name: 'Current status', value: status.moderationState, inline: true },
          { name: 'Reports on file for this asset', value: String(totalReports), inline: true },
          { name: 'Reason filed', value: reason }
        )
        .setFooter({ text: 'This only logs the report — it does not resubmit or retry the asset.' })
        .setColor(0xf1c40f);

      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      console.error(err);
      await interaction.editReply(`Couldn't log that report for \`${assetId}\`: ${err.message}`);
    }
  },
};
