const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { uploadAudioAsset } = require('../roblox');

const VALID_EXTENSIONS = ['mp3', 'ogg', 'wav', 'flac'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('uploadaudio')
    .setDescription('Upload an audio file to your Roblox profile')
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

      const embed = new EmbedBuilder()
        .setTitle('Uploaded to Roblox')
        .addFields(
          { name: 'Name', value: displayName },
          { name: 'Asset ID', value: String(assetId), inline: true },
          { name: 'Moderation', value: moderationState, inline: true }
        )
        .setFooter({ text: 'Moderation can take a while — check back with /monotoraudioid' })
        .setColor(0x00b2ff);

      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      console.error(err);
      await interaction.editReply(`Upload failed: ${err.message}`);
    }
  },
};
