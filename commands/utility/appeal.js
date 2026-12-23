const { SlashCommandBuilder, MessageFlags } = require('discord.js');

const APPEALS_URL = 'https://www.roblox.com/report-appeals';
const SUPPORT_URL = 'https://www.roblox.com/support';

module.exports = {
  data: new SlashCommandBuilder()
    .setName('appeal')
    .setDescription('Get Roblox's official appeal page and prepare an appeal for a moderated audio.')
    .addStringOption(option =>
      option.setName('asset_id')
        .setDescription('The moderated Roblox audio asset ID.')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('reason')
        .setDescription('Briefly explain why you believe the moderation decision was incorrect.')
        .setRequired(false)),

  async execute(interaction) {
    const assetId = interaction.options.getString('asset_id', true).trim();
    const reason = interaction.options.getString('reason')?.trim();

    if (!/^\d{1,25}$/.test(assetId)) {
      return interaction.reply({ content: 'Please enter a valid numeric Roblox asset ID.', flags: MessageFlags.Ephemeral });
    }

    const message = [
      `**Roblox audio appeal information**`,
      `Asset ID: \`${assetId}\``,
      `Official appeal page: ${APPEALS_URL}`,
      `If the violation is not listed there, contact Roblox Support: ${SUPPORT_URL}`,
      '',
      '**Suggested appeal text (edit it so it accurately describes your situation):**',
      `I am requesting a review of the moderation decision for audio asset ${assetId}.`,
      reason ? `My explanation: ${reason}` : 'Please review the audio and the moderation decision. I believe it may have been moderated in error.',
      '',
      'Only submit an appeal if you believe the decision was incorrect. Roblox decides whether an appeal is eligible and whether to restore the asset.'
    ];

    return interaction.reply({ content: message.join('\n'), flags: MessageFlags.Ephemeral });
  }
};
