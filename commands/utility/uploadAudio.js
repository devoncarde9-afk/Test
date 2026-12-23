const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const { uploadAudioAsset } = require('./roblox');
const { uploadAudioViaCookie } = require('./robloxCookie');
const { getCookie } = require('./cookieStore');
const { buildAssetStatusEmbed, buildRefreshRow } = require('./embeds');
const { isAllowedHere } = require('./ownerGuard');

const VALID_EXTENSIONS = ['mp3', 'ogg', 'wav', 'flac'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('uploadaudio')
    .setDescription('Upload an audio file to your Roblox profile')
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
      opt
        .setName('method')
        .setDescription('How to upload (default: Open Cloud)')
        .addChoices(
          { name: 'Open Cloud (default, moderated via API key)', value: 'opencloud' },
          { name: 'Cookie (legacy, uses /addcookie value)', value: 'cookie' }
        )
    )
    .addStringOption((opt) =>
      opt.setName('description').setDescription('Optional description').setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('confirm_purchase')
        .setDescription("Cookie method only: confirm spending Robux if this upload isn't free")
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
    const method = interaction.options.getString('method') ?? 'opencloud';
    const confirmPurchase = interaction.options.getBoolean('confirm_purchase') ?? false;

    const ext = attachment.name.split('.').pop().toLowerCase();
    if (!VALID_EXTENSIONS.includes(ext)) {
      await interaction.editReply(
        `"${attachment.name}" isn't a supported audio type — use mp3, ogg, wav, or flac.`
      );
      return;
    }

    let fileBuffer;
    try {
      const fileRes = await fetch(attachment.url);
      if (!fileRes.ok) {
        throw new Error(`couldn't download the attachment from Discord (${fileRes.status})`);
      }
      fileBuffer = Buffer.from(await fileRes.arrayBuffer());
    } catch (err) {
      await interaction.editReply(`Couldn't read that attachment: ${err.message}`);
      return;
    }

    if (method === 'cookie') {
      const cookie = getCookie();
      if (!cookie) {
        await interaction.editReply('No Roblox cookie is set yet — use /addcookie in a DM with me first.');
        return;
      }

      try {
        const outcome = await uploadAudioViaCookie(cookie, {
          fileBuffer,
          displayName,
          groupId: 0,
          confirmPurchase,
        });

        if (outcome.needsConfirmation) {
          await interaction.editReply(
            `This upload isn't free — Roblox wants **${outcome.price} Robux** to publish it. ` +
              'Re-run the same command with confirm_purchase set to true if you want to proceed.'
          );
          return;
        }

        const resultText = JSON.stringify(outcome.result, null, 2).slice(0, 1500);
        await interaction.editReply(
          `Uploaded via cookie. Raw response from Roblox:\n\`\`\`json\n${resultText}\n\`\`\`\n` +
            "This path doesn't go through Open Cloud, so /monotoraudioid may not recognize the " +
            'resulting asset the same way — check what the response above actually contains.'
        );
      } catch (err) {
        console.error(err);
        await interaction.editReply(`Cookie upload failed: ${err.message}`);
      }
      return;
    }

    // --- Open Cloud path (default) ---
    try {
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
