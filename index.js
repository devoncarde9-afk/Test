
const fs = require('node:fs');
const path = require('node:path');

const {
    Client,
    Collection,
    GatewayIntentBits,
    REST,
    Routes
} = require('discord.js');

const { clientId, guildId } = require('./config.json');

const token = process.env.DISCORD_TOKEN;

if (!token) {
    throw new Error('DISCORD_TOKEN is missing from Fly.io secrets!');
}

if (!clientId || !guildId) {
    throw new Error('clientId or guildId is missing from config.json!');
}

// Collect commands
const commands = [];
const foldersPath = path.join(__dirname, 'commands');

function collectCommandFiles(dir) {
    const files = [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);

        if (entry.isDirectory()) {
            files.push(...collectCommandFiles(fullPath));
        } else if (entry.isFile() && entry.name.endsWith('.js')) {
            files.push(fullPath);
        }
    }

    return files;
}

const commandFilePaths = collectCommandFiles(foldersPath);

// Load command files
for (const filePath of commandFilePaths) {
    const command = require(filePath);

    if ('data' in command && 'execute' in command) {
        commands.push(command.data.toJSON());
    } else {
        console.log(
            `[WARNING] Command at ${filePath} is missing data or execute.`
        );
    }
}

// Register slash commands
const rest = new REST({ version: '10' }).setToken(token);

async function deployCommands() {
    try {
        console.log(`Started refreshing ${commands.length} slash commands.`);

        const data = await rest.put(
            Routes.applicationGuildCommands(clientId, guildId),
            { body: commands }
        );

        console.log(`Successfully registered ${data.length} slash commands.`);
    } catch (error) {
        console.error('Command registration failed:', error);
    }
}

// Create Discord client
const client = new Client({
    intents: [GatewayIntentBits.Guilds],
    presence: {
        status: 'online',
        activities: []
    }
});

client.commands = new Collection();

// Load commands into client
for (const filePath of commandFilePaths) {
    const command = require(filePath);

    if ('data' in command && 'execute' in command) {
        client.commands.set(command.data.name, command);
    } else {
        console.log(
            `[WARNING] Command at ${filePath} is missing data or execute.`
        );
    }
}

// Load events
const eventsPath = path.join(__dirname, 'events');

const eventFiles = fs.readdirSync(eventsPath)
    .filter(file => file.endsWith('.js'));

for (const file of eventFiles) {
    const filePath = path.join(eventsPath, file);
    const event = require(filePath);

    if (event.once) {
        client.once(event.name, (...args) =>
            event.execute(...args)
        );
    } else {
        client.on(event.name, (...args) =>
            event.execute(...args)
        );
    }
}

// Start bot
async function startBot() {
    await deployCommands();
    await client.login(token);
}

startBot().catch(error => {
    console.error('Bot startup failed:', error);
});
