const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require("discord.js");
const fs = require("node:fs");
const path = require("node:path");

const cookieFile = path.resolve(process.env.COOKIE_STORE_PATH || "cookies.json");

function getUserCookie(userId) {
  if (!fs.existsSync(cookieFile)) return null;
  const cookies = JSON.parse(fs.readFileSync(cookieFile, "utf8"));
  return cookies[userId] || null;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("upload")
    .setDescription("Upload an audio file to Roblox")
    .addAttachmentOption((option) =>
      option
        .setName("file")
        .setDescription("Audio file to upload")
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("title")
        .setDescription("Asset title")
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("description")
        .setDescription("Optional asset description")
        .setRequired(false)
    )
    .addStringOption((option) =>
      option
        .setName("label")
        .setDescription("Optional upload label (e.g. test)")
        .setRequired(false)
    ),

  async execute(interaction) {
    const userCookie = getUserCookie(interaction.user.id);
    if (!userCookie) {
      await interaction.reply({
        content: "No cookie found for your account. Run `/addcookie` first.",
        ephemeral: true,
      });
      return;
    }

    await interaction.deferReply();

    const attachment = interaction.options.getAttachment("file", true);
    const title = interaction.options.getString("title", true);
    const description = interaction.options.getString("description");
    const label = interaction.options.getString("label");

    const sizeMb = `${(attachment.size / (1024 * 1024)).toFixed(2)} MB`;
    const exportedName = `${path.parse(attachment.name).name}_export.ogg`;

    // Replace these placeholders with your upload + audio inspection logic
    const assetId = "000000000000000";
    const creatorName = "CreatorName";
    const creatorId = "000000000";

    const embed = new EmbedBuilder()
      .setTitle(title)
      .setDescription(description || "*No description*")
      .setColor(0x2ecc71)
      .addFields(
        { name: "ID", value: `\`${assetId}\``, inline: true },
        { name: "Status", value: "✅ Approved", inline: true },
        { name: "Creator", value: `${creatorName} (\`${creatorId}\`)`, inline: true },

        { name: "bait", value: "False", inline: true },
        { name: "Sequence", value: "`Main`", inline: true },
        { name: "Duration", value: "0:00", inline: true },

        { name: "Size", value: sizeMb, inline: true },
        { name: "Format", value: "OGG 44.1kHz", inline: true },
        { name: "Bitrate", value: "128 kbps", inline: true },

        { name: "Loudness", value: "-14.0 LUFS", inline: true },
        { name: "Peak", value: "-1.0 dBFS", inline: true },
        { name: "Exported OGG", value: `\`${exportedName}\``, inline: true },

        { name: "Moderation State", value: "`Approved` (5 checks)", inline: false }
      )
      .setFooter({
        text: `${label ? `Uploaded via label: ${label} • ` : ""}${new Date().toLocaleTimeString([], {
          hour: "numeric",
          minute: "2-digit",
        })}`,
      });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setLabel("Creator Hub")
        .setStyle(ButtonStyle.Link)
        .setURL("https://create.roblox.com/dashboard/creations")
    );

    await interaction.editReply({ embeds: [embed], components: [row] });
  },
};