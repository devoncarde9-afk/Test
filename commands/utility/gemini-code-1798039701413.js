const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require("discord.js");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const {
  getUserCookie,
  uploadAudioWithCookie,
  fetchAssetStatus,
} = require("../../utils/robloxApi");

const execFileAsync = promisify(execFile);

async function probeAudio(filePath) {
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v", "error",
      "-select_streams", "a:0",
      "-show_entries", "stream=codec_name,sample_rate,bit_rate:format=duration",
      "-of", "json",
      filePath,
    ]);
    const info = JSON.parse(stdout);
    const stream = info.streams?.[0] || {};
    const format = info.format || {};

    const durationSec = Number(format.duration || 0);
    const mins = Math.floor(durationSec / 60);
    const secs = Math.floor(durationSec % 60).toString().padStart(2, "0");

    const sampleRateKhz = stream.sample_rate
      ? `${(Number(stream.sample_rate) / 1000).toFixed(1)}kHz`
      : "N/A";
    const bitrate = stream.bit_rate
      ? `${Math.round(Number(stream.bit_rate) / 1000)} kbps`
      : "N/A";
    const codec = (stream.codec_name || "AUDIO").toUpperCase();

    return {
      duration: durationSec ? `${mins}:${secs}` : "N/A",
      format: `${codec} ${sampleRateKhz}`,
      bitrate,
    };
  } catch {
    return { duration: "N/A", format: "AUDIO", bitrate: "N/A" };
  }
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("upload")
    .setDescription("Upload an audio file to your linked Roblox account")
    .addAttachmentOption((option) =>
      option.setName("file").setDescription("Audio file (.mp3, .ogg, .wav, .flac)").setRequired(true)
    )
    .addStringOption((option) =>
      option.setName("title").setDescription("Asset title").setRequired(true)
    )
    .addStringOption((option) =>
      option.setName("description").setDescription("Optional description").setRequired(false)
    )
    .addStringOption((option) =>
      option.setName("label").setDescription("Optional upload label").setRequired(false)
    ),

  async execute(interaction) {
    const cookie = getUserCookie(interaction.user.id);
    if (!cookie) {
      await interaction.reply({
        content: "No cookie saved. Run `/addcookie` first.",
        ephemeral: true,
      });
      return;
    }

    await interaction.deferReply();

    const attachment = interaction.options.getAttachment("file", true);
    const title = interaction.options.getString("title", true);
    const description = interaction.options.getString("description") || "";
    const label = interaction.options.getString("label");

    const tmpPath = path.join(os.tmpdir(), `rblx_${Date.now()}_${path.basename(attachment.name)}`);
    let buffer;
    try {
      const dl = await fetch(attachment.url);
      if (!dl.ok) throw new Error(`Failed to download attachment (HTTP ${dl.status})`);
      buffer = Buffer.from(await dl.arrayBuffer());
      fs.writeFileSync(tmpPath, buffer);

      const stats = await probeAudio(tmpPath);
      const sizeMb = `${(buffer.length / (1024 * 1024)).toFixed(2)} MB`;

      const uploaded = await uploadAudioWithCookie({
        cookie,
        fileBuffer: buffer,
        fileName: attachment.name,
        title,
        description,
      });

      const liveStatus = await fetchAssetStatus(cookie, uploaded.assetId);
      const statusText =
        liveStatus.state === "Approved"
          ? "✅ Approved"
          : liveStatus.state === "Moderated"
          ? "⛔ Moderated"
          : "⏳ Pending / Reviewing";

      const embed = new EmbedBuilder()
        .setTitle(title)
        .setDescription(description || "*No description*")
        .setColor(liveStatus.state === "Moderated" ? 0xe74c3c : 0x2ecc71)
        .addFields(
          { name: "ID", value: `\`${uploaded.assetId}\``, inline: true },
          { name: "Status", value: statusText, inline: true },
          {
            name: "Creator",
            value: `${uploaded.creatorName} (\`${uploaded.creatorId}\`)`,
            inline: true,
          },
          { name: "Size", value: sizeMb, inline: true },
          { name: "Format", value: stats.format, inline: true },
          { name: "Bitrate", value: stats.bitrate, inline: true },
          { name: "Duration", value: stats.duration, inline: true },
          { name: "File", value: `\`${attachment.name}\``, inline: true },
          { name: "Moderation State", value: `\`${liveStatus.state}\``, inline: false }
        )
        .setFooter({
          text: `${label ? `Uploaded via label: ${label} • ` : ""}${new Date().toLocaleTimeString(
            [],
            { hour: "numeric", minute: "2-digit" }
          )}`,
        });

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setLabel("Creator Hub")
          .setStyle(ButtonStyle.Link)
          .setURL(`https://create.roblox.com/dashboard/creations/store/${uploaded.assetId}/configure`)
      );

      await interaction.editReply({ embeds: [embed], components: [row] });
    } catch (err) {
      await interaction.editReply({
        content: `Upload failed: ${err.message}`,
      });
    } finally {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    }
  },
};