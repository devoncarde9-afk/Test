const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require("discord.js");
const { getUserCookie, getAuthenticatedUser, fetchAssetStatus } = require("../../utils/robloxApi");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("appeal")
    .setDescription("Check a Roblox audio status and prepare an official appeal.")
    .addStringOption((option) =>
      option.setName("asset_id").setDescription("The Roblox audio Asset ID").setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("reason")
        .setDescription("Brief explanation of why the audio should be re-reviewed")
        .setRequired(true)
    ),

  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    const assetId = interaction.options.getString("asset_id", true).trim();
    const reason = interaction.options.getString("reason", true).trim();
    const cookie = getUserCookie(interaction.user.id);

    let username = "Unknown (link with /addcookie)";
    if (cookie) {
      try {
        const user = await getAuthenticatedUser(cookie);
        username = `${user.name} (${user.id})`;
      } catch {
        username = "Cookie expired — run /addcookie again";
      }
    }

    const status = await fetchAssetStatus(cookie, assetId);
    const assetUrl = `https://www.roblox.com/library/${assetId}`;

    const embed = new EmbedBuilder()
      .setTitle(`Appeal Draft — Asset ${assetId}`)
      .setColor(status.state === "Approved" ? 0x2ecc71 : 0xf39c12)
      .addFields(
        { name: "Account", value: username, inline: true },
        { name: "Live Status", value: `\`${status.state}\``, inline: true },
        { name: "Asset Link", value: assetUrl, inline: false },
        {
          name: "Ready-to-Paste Appeal Text",
          value: [
            `Username: ${username}`,
            `Asset ID: ${assetId}`,
            `Asset Link: ${assetUrl}`,
            `Reason for Appeal: ${reason}`,
          ].join("\n"),
          inline: false,
        }
      )
      .setFooter({ text: "Submit within 30 days of the moderation action (6 months in the EU)." });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setLabel("Roblox Support (Appeals)")
        .setStyle(ButtonStyle.Link)
        .setURL("https://www.roblox.com/support"),
      new ButtonBuilder()
        .setLabel("Violations & Appeals")
        .setStyle(ButtonStyle.Link)
        .setURL("https://www.roblox.com/report-appeals")
    );

    await interaction.editReply({ embeds: [embed], components: [row] });
  },
};