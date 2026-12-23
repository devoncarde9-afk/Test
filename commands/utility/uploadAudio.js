const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const { uploadAudioAsset } = require('./roblox');
const { buildAssetStatusEmbed, buildRefreshRow } = require('./embeds');
const { isAllowedHere } = require('./ownerGuard');

const VALID_EXTENSIONS = ['mp3', 'ogg', 'wav', 'flac'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('uploadaudio')
    .setDescription('Upload an audio file to your Roblox profile')
    // Allow this to run in a guild AND in a DM with the bot. Pairing this
    // with isAllowedHere() below is what actually locks DM use to you —
    // setContexts alone just makes DM invocation possible.
    .setContexts(InteractionContextType.Guild, InteractionContextType.BotDM)
    .addAttachmentOption((opt) =>
      opt
        .setName('file')
        .setDescription('Audio file (mp3/ogg/wav/flac, up to 7 minutes)')
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('name').setDescription('Display name for the Roblox asset').setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('description').setDescription('Optional description').setRequired(false)
    ),

  async execute(interaction) {
    if (!isAllowedHere(interaction)) {
      await interaction.reply({ content: "This command isn't available to you here.", ephemeral: true });
      return;
    }

    await interaction.deferReply();

    const attachment = interaction.options.getAttachment('file');
    const displayName = interaction.options.getString('name');
    const description = interaction.options.getString('description') ?? '';

    const ext = attachment.name.split('.').pop().toLowerCase();
    if (!VALID_EXTENSIONS.includes(ext)) {
      await interaction.editReply(
        `"${attachment.name}" isn't a supported audio type — use mp3, ogg, wav, or flac.`
      );
      return;
    }

    try {
      const fileRes = await fetch(attachment.url);
      if (!fileRes.ok) {
        throw new Error(`couldn't download the attachment from Discord (${fileRes.status})`);
      }
      const fileBuffer = Buffer.from(await fileRes.arrayBuffer());

      const { assetId, moderationState } = await uploadAudioAsset(
        fileBuffer,
        attachment.name,
        displayName,
        description
      );

      const embed = buildAssetStatusEmbed({ assetId, displayName, moderationState });
      const row = buildRefreshRow(assetId);

      await interaction.editReply({ embeds: [embed], components: [row] });
    } catch (err) {
      console.error(err);
      await interaction.editReply(`Upload failed: ${err.message}`);
    }
  },
};
