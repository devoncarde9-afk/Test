const { SlashCommandBuilder, EmbedBuilder, InteractionContextType } = require('discord.js');
const { getAssetStatus } = require('./roblox');
const { logAppeal, getAppealsForAsset } = require('./reportStore');
const { isAllowedHere } = require('./ownerGuard');

// Roblox doesn't expose a public Open Cloud endpoint for moderation
// appeals — this just logs the appeal locally and hands you a
// ready-to-paste write-up plus where to actually file it.
const APPEAL_LINK = 'https://create.roblox.com/dashboard/creations';

module.exports = {
  data: new SlashCommandBuilder()
    .setName('appealaudio')
    .setDescription('Log an appeal for a rejected audio asset and get a ready-to-file write-up')
    .setContexts(InteractionContextType.Guild, InteractionContextType.BotDM)
    .addStringOption((opt) =>
      opt.setName('assetid').setDescription('The Roblox asset ID').setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('reason').setDescription('Why you believe this was mis-flagged').setRequired(true)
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
      const state = (status.moderationState || '').toUpperCase();

      if (!state.includes('REJECT')) {
        await interaction.editReply(
          `Asset \`${assetId}\` is currently **${status.moderationState}**, not Rejected — ` +
            `an appeal only makes sense once something's actually been rejected. ` +
            `Check back with /monotoraudioid once it lands on Rejected.`
        );
        return;
      }

      logAppeal({
        assetId,
        userId: interaction.user.id,
        userTag: interaction.user.tag,
        reason,
        moderationState: status.moderationState,
      });

      const appealCount = getAppealsForAsset(assetId).length;

      const writeUp =
        `Asset ID: ${assetId}\n` +
        `Asset name: ${status.displayName ?? '(unknown)'}\n` +
        `Current status: Rejected\n\n` +
        `Appeal reason:\n${reason}`;

      const embed = new EmbedBuilder()
        .setTitle(`Appeal logged — ${status.displayName ?? `Asset ${assetId}`}`)
        .addFields(
          { name: 'Asset ID', value: assetId, inline: true },
          { name: 'Appeals on file for this asset', value: String(appealCount), inline: true },
          { name: 'Ready-to-paste write-up', value: `\`\`\`\n${writeUp}\n\`\`\`` },
          { name: 'File it here', value: APPEAL_LINK }
        )
        .setFooter({ text: 'This does not auto-submit anywhere — Roblox has no public appeal API.' })
        .setColor(0xe74c3c);

      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      console.error(err);
      await interaction.editReply(`Couldn't log an appeal for \`${assetId}\`: ${err.message}`);
    }
  },
};
