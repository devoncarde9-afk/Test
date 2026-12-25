const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const { setCookie } = require('./cookieStore');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('addcookie')
    .setDescription('Set the Roblox cookie used for cookie-based uploads (DM only, owner only)')
    // BotDM only — on purpose, never Guild. Running this in a server
    // channel would put the raw cookie value in that channel's visible
    // command-invocation line for everyone to see.
    .setContexts(InteractionContextType.BotDM)
    .addStringOption((opt) =>
      opt.setName('cookie').setDescription('Your .ROBLOSECURITY cookie value').setRequired(true)
    ),

  async execute(interaction) {
    if (interaction.user.id !== process.env.OWNER_ID) {
      await interaction.reply({ content: "This command isn't available to you.", ephemeral: true });
      return;
    }

    const cookie = interaction.options.getString('cookie');
    setCookie(cookie);

    await interaction.reply({
      content:
        "Saved. It won't show up in any reply or log from here on.\n" +
        "Heads up: this only survives a plain restart of this machine — a redeploy or " +
        'crash-loop can wipe it (same issue you hit with reportStore.js). For it to ' +
        'survive that too, also run `fly secrets set ROBLOX_COOKIE=...` with the same value.',
      ephemeral: true,
    });
  },
};
