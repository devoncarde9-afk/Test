const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const { getAssetStatus } = require('./roblox');
const { buildAssetStatusEmbed, buildRefreshRow } = require('./embeds');
const { isAllowedHere } = require('./ownerGuard');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('monotoraudioid')
    .setDescription("Check an uploaded audio asset's moderation status")
    .setContexts(InteractionContextType.Guild, InteractionContextType.BotDM)
    .addStringOption((opt) =>
      opt.setName('assetid').setDescription('The Roblox asset ID to check').setRequired(true)
    ),

  async execute(interaction) {
    if (!isAllowedHere(interaction)) {
      await interaction.reply({ content: "This command isn't available to you here.", ephemeral: true });
      return;
    }

    await interaction.deferReply();

    const assetId = interaction.options.getString('assetid');

    try {
      const status = await getAssetStatus(assetId);
      const embed = buildAssetStatusEmbed(status);
      const row = buildRefreshRow(assetId);

      await interaction.editReply({ embeds: [embed], components: [row] });
    } catch (err) {
      console.error(err);
      await interaction.editReply(`Couldn't look up asset \`${assetId}\`: ${err.message}`);
    }
  },
};
