const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const db = require("../lib/database");
const xpAt = level => Math.pow(level / 0.1, 2);
module.exports = [
 { data:new SlashCommandBuilder().setName("level").setDescription("Show your or another member's level").addUserOption(o=>o.setName("user").setDescription("Member to check")), async execute(i) {
   const user=i.options.getUser("user")||i.user; const s=db.getMemberStats(i.guildId,user.id);
   const need=Math.max(0,Math.ceil(xpAt(s.level+1)-s.xp));
   const embed=new EmbedBuilder().setColor(0x5865F2).setTitle(user.username+"'s Level").setThumbnail(user.displayAvatarURL({size:256}))
    .addFields({name:"Level",value:String(s.level),inline:true},{name:"Total XP",value:s.xp.toLocaleString(),inline:true},{name:"XP to next level",value:need.toLocaleString(),inline:true});
   await i.reply({embeds:[embed]});
 }},
 { data:new SlashCommandBuilder().setName("leaderboard").setDescription("Show this server's top 10 XP members"), async execute(i) {
   const rows=db.getLeaderboard(i.guildId); const lines=rows.map((r,n)=>"**"+(n+1)+".** <@"+r.user_id+"> — Level "+r.level+" · "+r.xp.toLocaleString()+" XP");
   await i.reply({embeds:[new EmbedBuilder().setColor(0xF1C40F).setTitle("🏆 Server XP Leaderboard").setDescription(lines.join("\n")||"No XP earned yet. Start chatting to appear here!")]});
 }},
 { data:new SlashCommandBuilder().setName("daily").setDescription("Claim your daily coins"), async execute(i) {
   const result=db.claimDaily(i.guildId,i.user.id,new Date().toISOString(),100);
   if(!result.claimed) { const h=Math.floor(result.remaining/3600000); const m=Math.ceil((result.remaining%3600000)/60000); return i.reply({content:"Your next daily reward is available in "+h+"h "+m+"m.",ephemeral:true}); }
   await i.reply({content:"🪙 You claimed **100 coins**! Your balance is **"+result.balance+" coins**."});
 }},
 { data:new SlashCommandBuilder().setName("balance").setDescription("Check a member's coin balance").addUserOption(o=>o.setName("user").setDescription("Member to check")), async execute(i) {
   const user=i.options.getUser("user")||i.user; const s=db.getMemberStats(i.guildId,user.id);
   await i.reply({content:"🪙 **"+user.username+"** has **"+s.coins.toLocaleString()+" coins**."});
 }}
 ,
 { data:new SlashCommandBuilder().setName("coinleaderboard").setDescription("Show this server's top 10 coin balances"), async execute(i) {
   const rows=db.getCoinLeaderboard(i.guildId);
   const lines=rows.map((r,n)=>"**"+(n+1)+".** <@"+r.user_id+"> — "+r.coins.toLocaleString()+" coins");
   await i.reply({embeds:[new EmbedBuilder().setColor(0xF1C40F).setTitle("🪙 Server Coin Leaderboard").setDescription(lines.join("\\n")||"No coins earned yet. Use /daily and /work to get started.")]});
 }}

];
