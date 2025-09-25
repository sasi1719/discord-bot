const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');
const fs = require('fs');

const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]
});

require('dotenv').config();
const TOKEN = process.env.TOKEN;
let players = {};

// Load existing data if exists
if (fs.existsSync('players.json')) {
    players = JSON.parse(fs.readFileSync('players.json'));
}

// Role points
const rolePoints = {
    sniper: 3,
    assaulter: 2,
    supporter: 1,
    rusher: 2,
    nader: 1
};

// Save players to file
function savePlayers() {
    fs.writeFileSync('players.json', JSON.stringify(players, null, 2));
}

client.on('messageCreate', async (message) => {
    if (message.author.bot) return;

    const args = message.content.trim().split(/ +/);
    const command = args.shift().toLowerCase();

    // Add kills command
    if (command === '!addkill') {
    const user = message.mentions.users.first();
    const numKills = parseInt(args[1]) || 1; // second arg is number of kills

    if (!user) return message.reply('Usage: !addkill @player [number_of_kills]');

    const member = message.guild.members.cache.get(user.id);
    if (!member) return message.reply('User not found in this server.');

    // Detect role from Discord roles
    const validRoles = ['sniper', 'assaulter', 'supporter', 'rusher', 'nader'];
    const role = member.roles.cache.find(r => validRoles.includes(r.name.toLowerCase()));

    if (!role) return message.reply(`${user.username} does not have a valid game role.`);

    const roleName = role.name.toLowerCase();

    // Add or update player data
    if (!players[user.id]) {
        players[user.id] = { name: user.username, kills: 0, points: 0, role: roleName };
    }

    players[user.id].kills += numKills;
    players[user.id].points += rolePoints[roleName] * numKills;
    players[user.id].role = roleName;

    savePlayers();
    return message.channel.send(`${user.username} got ${numKills} kill(s) as ${roleName}. Total points: ${players[user.id].points}`);
}


    // Table of all players
    if (command === '!table') {
        const allPlayers = Object.values(players);
        if (allPlayers.length === 0) return message.channel.send("No players yet!");

        const embed = new EmbedBuilder()
            .setTitle('📊 Player Table')
            .setColor(0x00FF00);

        allPlayers.forEach(p => {
            embed.addFields({ name: p.name, value: `Role: ${p.role}\nKills: ${p.kills}\nPoints: ${p.points}` });
        });

        return message.channel.send({ embeds: [embed] });
    }

    // Make balanced teams with 1 sniper each
    if (command === '!maketeams') {
        const numTeams = parseInt(args[0]) || 2;

        const snipers = Object.values(players).filter(p => p.role === 'sniper');
        const others = Object.values(players).filter(p => p.role !== 'sniper');

        if (snipers.length < numTeams) return message.channel.send(`Not enough snipers! Need at least ${numTeams}.`);

        others.sort((a, b) => b.points - a.points);

        const teams = Array.from({ length: numTeams }, () => []);

        // Assign 1 sniper per team
        snipers.forEach((s, i) => {
            if (i < numTeams) teams[i].push(s);
        });

        // Assign remaining players to balance total points
        others.forEach(p => {
            // Find team with lowest total points
            let minTeam = teams.reduce((prev, curr) => {
                const prevPoints = prev.reduce((sum, pl) => sum + pl.points, 0);
                const currPoints = curr.reduce((sum, pl) => sum + pl.points, 0);
                return prevPoints <= currPoints ? prev : curr;
            });
            minTeam.push(p);
        });

        // Send teams as embed
        const embed = new EmbedBuilder()
            .setTitle(`⚔️ ${numTeams} Balanced Teams`)
            .setColor(0xFF9900);

        teams.forEach((team, i) => {
            let text = '';
            team.forEach(p => {
                text += `${p.name} - ${p.role} (${p.points} pts)\n`;
            });
            embed.addFields({ name: `Team ${i + 1}`, value: text, inline: true });
        });

        return message.channel.send({ embeds: [embed] });
    }

    // Reset all player data (optional)
    if (command === '!reset') {
        players = {};
        savePlayers();
        return message.channel.send('✅ All player data has been reset.');
    }
});

// Bot ready
client.once('ready', () => {
    console.log(`✅ Logged in as ${client.user.tag}`);
});

client.login(TOKEN);
