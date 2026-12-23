const { SlashCommandBuilder } = require("discord.js");
const fs = require("node:fs");
const path = require("node:path");

const cookieFile = path.resolve(process.env.COOKIE_STORE_PATH || "cookies.json");

function loadCookies() {
  if (!fs.existsSync(cookieFile)) return {};
  return JSON.parse(fs.readFileSync(cookieFile, "utf8"));
}

function saveCookies(data) {
  fs.mkdirSync(path.dirname(cookieFile), { recursive: true });
  fs.writeFileSync(cookieFile, JSON.stringify(data, null, 2), "utf8");
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("addcookie")
    .setDescription("Save your Roblox cookie for audio uploads")
    .addStringOption((option) =>
      option
        .setName("cookie")
        .setDescription("Your .ROBLOSECURITY cookie value")
        .setRequired(true)
    ),

  async execute(interaction) {
    const cookie = interaction.options.getString("cookie", true).trim();
    if (!cookie) {
      await interaction.reply({
        content: "Please provide a valid cookie value.",
        ephemeral: true,
      });
      return;
    }

    const cookies = loadCookies();
    cookies[interaction.user.id] = cookie;
    saveCookies(cookies);

    await interaction.reply({
      content: "Cookie saved privately for your account.",
      ephemeral: true,
    });
  },
};