// ownerGuard.js — lets a command work in DMs, but ONLY for you.
// Guild usage is untouched: this check only fires when there's no guildId
// (i.e. the interaction happened in a DM), so it never affects how the
// command behaves inside a server.

function isAllowedHere(interaction) {
  if (interaction.guildId) return true; // in a guild — no extra restriction
  return interaction.user.id === process.env.OWNER_ID;
}

module.exports = { isAllowedHere };
