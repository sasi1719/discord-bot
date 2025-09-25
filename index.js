const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');
const fs = require('fs');
const express = require('express');
require('dotenv').config();

const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]
});

const app = express();

// Simple route to respond to pings
app.get('/', (req, res) => {
    res.send('Bot is alive!');
});

// Listen on Railway port or fallback to 3000
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🌐 Web server running on port ${PORT}`);
});

const TOKEN = process.env.TOKEN;
let players = {};

// Load existing data if exists
if (fs.existsSync('players.json')) {
    players = JSON.parse(fs.readFileSync('players.json'));
}

// Role points (add new roles here, automatically recognized)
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

    // ---------- ADD KILL ----------
    if (command === '!addkill') {
        const user = message.mentions.users.first();
        const numKills = parseInt(args[1]) || 1;

        if (!user) return message.reply('Usage: !addkill @player [number_of_kills]');

        const member = message.guild.members.cache.get(user.id);
        if (!member) return message.reply('User not found in this server.');

        // Detect any valid role dynamically from rolePoints
        const roleName = member.roles.cache.find(r => Object.keys(rolePoints).includes(r.name.toLowerCase()))?.name.toLowerCase();
        if (!roleName) return message.reply(`${user.username} does not have a valid game role.`);

        if (!players[user.id]) {
            players[user.id] = { name: user.username, kills: 0, points: 0, role: roleName };
        }

        players[user.id].kills += numKills;
        players[user.id].points += rolePoints[roleName] * numKills;
        players[user.id].role = roleName;

        savePlayers();
        return message.channel.send(`${user.username} got ${numKills} kill(s) as ${roleName}. Total points: ${players[user.id].points}`);
    }

    // ---------- TABLE ----------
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

    // ---------- MAKE TEAMS ----------
    if (command === '!maketeams') {
        const numTeams = parseInt(args[0]) || 2;

        const snipers = Object.values(players).filter(p => p.role === 'sniper');
        const others = Object.values(players).filter(p => p.role !== 'sniper');

        if (snipers.length < numTeams) return message.channel.send(`Not enough snipers! Need at least ${numTeams}.`);

        others.sort((a, b) => b.points - a.points);

        const teams = Array.from({ length: numTeams }, () => []);

        snipers.forEach((s, i) => {
            if (i < numTeams) teams[i].push(s);
        });

        others.forEach(p => {
            let minTeam = teams.reduce((prev, curr) => {
                const prevPoints = prev.reduce((sum, pl) => sum + pl.points, 0);
                const currPoints = curr.reduce((sum, pl) => sum + pl.points, 0);
                return prevPoints <= currPoints ? prev : curr;
            });
            minTeam.push(p);
        });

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

    // ---------- RESET ALL DATA ----------
    if (command === '!reset') {
        players = {};
        savePlayers();
        return message.channel.send('✅ All player data has been reset.');
    }

    // ---------- RESET POINTS ALL ----------
    if (command === '!resetpoints') {
        Object.values(players).forEach(p => p.points = 0);
        savePlayers();
        return message.channel.send('✅ All player points have been reset to 0!');
    }

    // ---------- RESET POINTS SPECIFIC USER ----------
    if (command === '!resetuserpoints') {
        const user = message.mentions.users.first();
        if (!user) return message.reply("Usage: !resetuserpoints @user");

        if (!players[user.id]) return message.reply("User has no data yet.");

        players[user.id].points = 0;
        savePlayers();
        return message.channel.send(`✅ ${user.username}'s points have been reset to 0.`);
    }

    // ---------- LEADERBOARD BY ROLE ----------
    if (command === '!leaderboard') {
        const roleArg = args[0]?.toLowerCase();
        if (!roleArg) return message.channel.send(`Usage: !leaderboard [role]\nValid roles: ${Object.keys(rolePoints).join(', ')}`);

        if (!Object.keys(rolePoints).includes(roleArg)) return message.channel.send("Invalid role!");

        const filteredPlayers = Object.values(players).filter(p => p.role === roleArg);
        if (filteredPlayers.length === 0) return message.channel.send(`No players with role ${roleArg}!`);

        const embed = new EmbedBuilder()
            .setTitle(`🏆 Leaderboard: ${roleArg.charAt(0).toUpperCase() + roleArg.slice(1)}`)
            .setColor(0xFFD700);

        filteredPlayers.sort((a, b) => b.points - a.points);
        filteredPlayers.forEach(p => {
            embed.addFields({ name: p.name, value: `Kills: ${p.kills}\nPoints: ${p.points}` });
        });

        return message.channel.send({ embeds: [embed] });
    }

    // ---------- FULL LEADERBOARD ----------
    if (command === '!fullleaderboard') {
        const allPlayers = Object.values(players);
        if (allPlayers.length === 0) return message.channel.send("No players yet!");

        allPlayers.sort((a, b) => b.points - a.points);

        const embed = new EmbedBuilder()
            .setTitle('🏆 Full Leaderboard')
            .setColor(0xFFD700);

        allPlayers.forEach((p, i) => {
            embed.addFields({ name: `${i + 1}. ${p.name}`, value: `Role: ${p.role}\nKills: ${p.kills}\nPoints: ${p.points}` });
        });

        return message.channel.send({ embeds: [embed] });
    }

    // ---------- ASSIGN ROLE ----------
    if (command === '!assignrole') {
        const user = message.mentions.members.first();
        const roleName = args[1]?.toLowerCase();
        if (!user || !roleName) return message.reply("Usage: !assignrole @user [role]");

        let role = message.guild.roles.cache.find(r => r.name.toLowerCase() === roleName);

        if (!role) {
            role = await message.guild.roles.create({
                name: roleName,
                color: 0x00FF00,
                reason: 'New game role added dynamically',
            });
        }

        await user.roles.add(role);

        // Automatically add role to rolePoints if missing with default points
        if (!rolePoints[roleName]) rolePoints[roleName] = 1;

        return message.channel.send(`✅ ${user.user.username} has been given the role ${role.name}`);
    }

    // ---------- HELP ----------
    if (command === '!help') {
        const embed = new EmbedBuilder()
            .setTitle('📖 Bot Commands')
            .setColor(0x00FFFF)
            .setDescription(`
**!addkill @player [number]** - Add kills to a player  
**!table** - Show all players with their roles, kills, and points  
**!maketeams [number]** - Make balanced teams with 1 sniper each  
**!reset** - Reset all player data  
**!resetpoints** - Reset points to 0 for all players  
**!resetuserpoints @user** - Reset points for a specific user  
**!leaderboard [role]** - Show leaderboard for a specific role  
**!fullleaderboard** - Show leaderboard for all players  
**!assignrole @user [role]** - Assign a role to a user (creates role if missing)
        `);
        return message.channel.send({ embeds: [embed] });
    }
});

// Bot ready
client.once('ready', () => {
    console.log(`✅ Logged in as ${client.user.tag}`);
});

client.login(TOKEN);
