const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const db = require("../lib/database");
const shop = [
  { key: "bronze_badge", name: "Bronze Badge", cost: 250, description: "A collectible Bronze Badge." },
  { key: "silver_badge", name: "Silver Badge", cost: 750, description: "A collectible Silver Badge." },
  { key: "gold_badge", name: "Gold Badge", cost: 1500, description: "A collectible Gold Badge." },
  { key: "star_token", name: "Star Token", cost: 400, description: "A shiny collectible Star Token." },
  { key: "mystery_box", name: "Mystery Box", cost: 1000, description: "A collectible Mystery Box." }
];
module.exports = [
  { data: new SlashCommandBuilder().setName("work").setDescription("Earn coins with a one-hour cooldown."),
    async execute(i) { const reward=50+Math.floor(Math.random()*101), result=db.claimWork(i.guildId,i.user.id,new Date().toISOString(),reward); if(!result.claimed){const m=Math.ceil(result.remaining/60000);return i.reply({content:"You can work again in about "+m+" minute(s).",ephemeral:true});} await i.reply({content:"🛠️ You earned **"+reward+" coins**. Balance: **"+result.balance+"**."}); }
  },
  { data: new SlashCommandBuilder().setName("pay").setDescription("Send coins to another server member.")
      .addUserOption(o=>o.setName("user").setDescription("Recipient").setRequired(true))
      .addIntegerOption(o=>o.setName("amount").setDescription("Amount to send").setMinValue(1).setMaxValue(1000000).setRequired(true)),
    async execute(i) { const user=i.options.getUser("user",true), amount=i.options.getInteger("amount",true); if(user.bot)return i.reply({content:"You cannot send coins to bots.",ephemeral:true}); const recipient=await i.guild.members.fetch(user.id).catch(()=>null); if(!recipient)return i.reply({content:"The recipient must be a member of this server.",ephemeral:true}); const result=db.transferCoins(i.guildId,i.user.id,user.id,amount); if(!result.ok)return i.reply({content:result.reason==="self"?"You cannot pay yourself.":"You do not have enough coins.",ephemeral:true}); await i.reply({content:"💸 Sent **"+amount+" coins** to <@"+user.id+">.",allowedMentions:{users:[user.id]}}); }
  },
  { data: new SlashCommandBuilder().setName("shop").setDescription("Browse the server collectible shop."),
    async execute(i) { const description=shop.map(item=>"**"+item.name+"** — "+item.cost+" coins\n"+item.description+" · ID: `"+item.key+"`").join("\n\n"); await i.reply({embeds:[new EmbedBuilder().setColor(0xF1C40F).setTitle("🛒 Dickson Shop").setDescription(description)]}); }
  },
  { data: new SlashCommandBuilder().setName("buy").setDescription("Buy a collectible from the shop.")
      .addStringOption(o=>o.setName("item").setDescription("Shop item ID").setRequired(true).addChoices(...shop.map(item=>({name:item.name+" — "+item.cost+" coins",value:item.key})))),
    async execute(i) { const key=i.options.getString("item",true), item=shop.find(entry=>entry.key===key); if(!item)return i.reply({content:"That item is not available.",ephemeral:true}); const ok=db.buyInventoryItem(i.guildId,i.user.id,key,item.cost); if(!ok)return i.reply({content:"You do not have enough coins for that item.",ephemeral:true}); await i.reply({content:"🛍️ Purchased **"+item.name+"** for "+item.cost+" coins. Use /inventory to view your collectibles."}); }
  },
  { data: new SlashCommandBuilder().setName("inventory").setDescription("View your or another member collectibles.")
      .addUserOption(o=>o.setName("user").setDescription("Member to inspect")),
    async execute(i) { const user=i.options.getUser("user")||i.user, rows=db.getInventory(i.guildId,user.id); const text=rows.map(row=>{const item=shop.find(entry=>entry.key===row.item_key);return (item?.name||row.item_key)+" × "+row.quantity;}).join("\n"); await i.reply({embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle(user.username+"’s Inventory").setDescription(text||"No collectibles yet. Visit /shop to browse.") ]}); }
  }
];