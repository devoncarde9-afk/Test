const {
    SlashCommandBuilder,
    AttachmentBuilder
} = require('discord.js');

const fs = require('node:fs');
const path = require('node:path');

const ROBLOX_API_KEY = process.env.ROBLOX_API_KEY;
const ROBLOX_CREATOR_ID = process.env.ROBLOX_CREATOR_ID;
const ROBLOX_CREATOR_TYPE = (process.env.ROBLOX_CREATOR_TYPE || 'user').toLowerCase();

module.exports = {
    data: new SlashCommandBuilder()
        .setName('upload')
        .setDescription('Upload an audio file to Roblox using the Open Cloud API')
        .addAttachmentOption(option =>
            option.setName('audio')
                .setDescription('Audio file to upload')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('name')
                .setDescription('Name for the Roblox audio')
                .setRequired(true)
                .setMaxLength(50))
        .addStringOption(option =>
            option.setName('description')
                .setDescription('Description for the Roblox audio')
                .setRequired(false)
                .setMaxLength(1000)),

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });

        if (!ROBLOX_API_KEY || !ROBLOX_CREATOR_ID) {
            return interaction.editReply(
                'Missing ROBLOX_API_KEY or ROBLOX_CREATOR_ID environment variables.'
            );
        }

        if (!['user', 'group'].includes(ROBLOX_CREATOR_TYPE)) {
            return interaction.editReply(
                'ROBLOX_CREATOR_TYPE must be either "user" or "group".'
            );
        }

        const attachment = interaction.options.getAttachment('audio', true);
        const name = interaction.options.getString('name', true);
        const description = interaction.options.getString('description') || '';

        const allowedTypes = [
            'audio/mpeg',
            'audio/mp3',
            'audio/ogg',
            'audio/wav',
            'audio/x-wav',
            'audio/flac',
            'audio/mp4',
            'audio/aac'
        ];

        if (attachment.contentType && !allowedTypes.includes(attachment.contentType)) {
            return interaction.editReply(
                'That file does not look like a supported audio file. Try MP3, WAV, OGG, or FLAC.'
            );
        }

        if (attachment.size > 20 * 1024 * 1024) {
            return interaction.editReply('The audio file must be 20 MB or smaller.');
        }

        try {
            const fileResponse = await fetch(attachment.url);
            if (!fileResponse.ok) {
                throw new Error(`Discord file download failed (${fileResponse.status}).`);
            }

            const audioBuffer = Buffer.from(await fileResponse.arrayBuffer());

            const creator = ROBLOX_CREATOR_TYPE === 'group'
                ? { groupId: Number(ROBLOX_CREATOR_ID) }
                : { userId: Number(ROBLOX_CREATOR_ID) };

            if (!Number.isSafeInteger(Number(ROBLOX_CREATOR_ID)) || Number(ROBLOX_CREATOR_ID) <= 0) {
                return interaction.editReply('ROBLOX_CREATOR_ID must be a valid positive numeric ID.');
            }

            const requestMetadata = {
                assetType: 'Audio',
                displayName: name,
                description,
                creationContext: { creator }
            };

            const form = new FormData();
            form.append('request', new Blob(
                [JSON.stringify(requestMetadata)],
                { type: 'application/json' }
            ));
            form.append('fileContent', new Blob(
                [audioBuffer],
                { type: attachment.contentType || 'application/octet-stream' }
            ), attachment.name || 'audio.mp3');

            const response = await fetch('https://apis.roblox.com/assets/v1/assets', {
                method: 'POST',
                headers: { 'x-api-key': ROBLOX_API_KEY },
                body: form
            });

            const result = await response.json().catch(() => ({}));

            if (!response.ok) {
                const message = result.message || result.error || `Roblox API returned HTTP ${response.status}`;
                throw new Error(message);
            }

            const operationPath = result.path;
            if (!operationPath) {
                throw new Error('Roblox did not return an upload operation path.');
            }

            const operationId = operationPath.split('/').pop();
            let operation = result;
            let attempts = 0;

            while (attempts < 30) {
                if (operation.done) break;

                await new Promise(resolve => setTimeout(resolve, 2000));

                const statusResponse = await fetch(
                    `https://apis.roblox.com/assets/v1/operations/${encodeURIComponent(operationId)}`,
                    { headers: { 'x-api-key': ROBLOX_API_KEY } }
                );

                operation = await statusResponse.json().catch(() => ({}));

                if (!statusResponse.ok) {
                    throw new Error(
                        operation.message || `Could not check upload status (HTTP ${statusResponse.status}).`
                    );
                }

                attempts++;
            }

            if (!operation.done) {
                return interaction.editReply(
                    `Roblox is still processing the upload. Operation ID: \`${operationId}\`. Check the operation status again later.`
                );
            }

            if (operation.error) {
                throw new Error(operation.error.message || 'Roblox could not process the audio.');
            }

            const assetId = operation.response?.assetId;
            if (!assetId) {
                return interaction.editReply(
                    `Roblox finished processing, but did not return an asset ID. Operation: \`${operationId}\`.`
                );
            }

            return interaction.editReply(
                `Upload submitted successfully!\n**Asset ID:** \`${assetId}\`\n**Name:** ${name}\nhttps://create.roblox.com/store/asset/${assetId}`
            );
        } catch (error) {
            console.error('Roblox audio upload error:', error);
            return interaction.editReply(
                `Upload failed: ${String(error.message || error).slice(0, 1500)}`
            );
        }
    }
};
