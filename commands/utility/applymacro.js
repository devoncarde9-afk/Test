const fs = require('fs');
const path = require('path');
const os = require('os');
const { randomUUID } = require('crypto');
const { SlashCommandBuilder, InteractionContextType, AttachmentBuilder } = require('discord.js');
const { applyMacroChain } = require('./audacityMacro');
const { isAllowedHere } = require('./ownerGuard');

const DEFAULT_MACRO_PATH = path.join(__dirname, '..', 'data', 'default-macro.txt');
const VALID_EXTENSIONS = ['mp3', 'wav', 'ogg', 'flac', 'm4a'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('applymacro')
    .setDescription("Run an Audacity-style macro chain (.txt) on an audio file, via ffmpeg")
    .setContexts(InteractionContextType.Guild, InteractionContextType.BotDM)
    .addAttachmentOption((opt) =>
      opt.setName('audio').setDescription('Audio file to process').setRequired(true)
    )
    .addAttachmentOption((opt) =>
      opt
        .setName('macro')
        .setDescription('Audacity macro chain .txt file (defaults to the de-clipped Louder chain)')
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!isAllowedHere(interaction)) {
      await interaction.reply({ content: "This command isn't available to you here.", ephemeral: true });
      return;
    }

    await interaction.deferReply();

    const audioAttachment = interaction.options.getAttachment('audio');
    const macroAttachment = interaction.options.getAttachment('macro');

    const ext = audioAttachment.name.split('.').pop().toLowerCase();
    if (!VALID_EXTENSIONS.includes(ext)) {
      await interaction.editReply(`"${audioAttachment.name}" isn't a supported audio type — use mp3, wav, ogg, flac, or m4a.`);
      return;
    }

    const workDir = path.join(os.tmpdir(), `macro-${randomUUID()}`);
    fs.mkdirSync(workDir, { recursive: true });
    const inputPath = path.join(workDir, `input.${ext}`);
    const outputPath = path.join(workDir, 'output.wav');

    try {
      // --- fetch the audio file ---
      const audioRes = await fetch(audioAttachment.url);
      if (!audioRes.ok) throw new Error(`couldn't download the audio attachment (${audioRes.status})`);
      fs.writeFileSync(inputPath, Buffer.from(await audioRes.arrayBuffer()));

      // --- fetch the macro file, or fall back to the bundled default ---
      let macroText;
      if (macroAttachment) {
        const macroRes = await fetch(macroAttachment.url);
        if (!macroRes.ok) throw new Error(`couldn't download the macro attachment (${macroRes.status})`);
        macroText = await macroRes.text();
      } else {
        macroText = fs.readFileSync(DEFAULT_MACRO_PATH, 'utf8');
      }

      // --- run it ---
      const { filters, notes, stepCount } = await applyMacroChain(macroText, inputPath, outputPath);

      const outStat = fs.statSync(outputPath);
      const maxBytes = 24 * 1024 * 1024; // stay under Discord's common attachment cap
      if (outStat.size > maxBytes) {
        await interaction.editReply(
          `Processed, but the output is ${(outStat.size / 1024 / 1024).toFixed(1)} MB — ` +
            "too big to attach here. Try a shorter clip or a lossier format."
        );
        return;
      }

      const file = new AttachmentBuilder(outputPath, { name: `processed_${audioAttachment.name.replace(/\.[^.]+$/, '')}.wav` });

      const notesText = notes.length ? `\n\nNotes:\n- ${notes.join('\n- ')}` : '';
      await interaction.editReply({
        content: `Ran ${stepCount} macro step(s) → ${filters.length} ffmpeg filter(s) applied.${notesText}`,
        files: [file],
      });
    } catch (err) {
      console.error(err);
      await interaction.editReply(`Processing failed: ${err.message}`);
    } finally {
      fs.rm(workDir, { recursive: true, force: true }, () => {});
    }
  },
};
