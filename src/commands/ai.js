const { SlashCommandBuilder } = require("discord.js");
const cooldowns = new Map();
module.exports = [{
  data: new SlashCommandBuilder().setName("ask").setDescription("Ask Dickson Bot an AI-powered question.")
    .addStringOption(o=>o.setName("question").setDescription("What would you like help with?").setMinLength(3).setMaxLength(1500).setRequired(true)),
  async execute(i) {
    const apiKey=process.env.OPENAI_API_KEY;
    if(!apiKey)return i.reply({content:"AI chat is not configured yet. The server owner must add OPENAI_API_KEY to the bot hosting environment.",ephemeral:true});
    const now=Date.now(), previous=cooldowns.get(i.user.id)||0;
    if(now-previous<15000)return i.reply({content:"Please wait "+Math.ceil((15000-(now-previous))/1000)+" seconds before asking another AI question.",ephemeral:true});
    cooldowns.set(i.user.id,now);
    if(cooldowns.size>5000) {
      for(const [userId,timestamp] of cooldowns) if(now-timestamp>60000) cooldowns.delete(userId);
    }
    await i.deferReply({ephemeral:true});
    const question=i.options.getString("question",true);
    try {
      const response=await fetch("https://api.openai.com/v1/chat/completions",{
        method:"POST",
        headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json"},
        signal:AbortSignal.timeout(20000),
        body:JSON.stringify({model:process.env.OPENAI_MODEL||"gpt-4o-mini",max_tokens:450,temperature:0.6,messages:[
          {role:"system",content:"You are Dickson Bot, a helpful, respectful Discord server assistant. Keep answers clear and concise. Do not claim to perform server actions. Do not reveal secrets or private data."},
          {role:"user",content:question}
        ]})
      });
      if(!response.ok){console.error("AI API returned HTTP "+response.status+".");return i.editReply({content:"The AI service is temporarily unavailable. Please try again later."});}
      const data=await response.json();
      const answer=data.choices?.[0]?.message?.content?.trim();
      if(!answer)return i.editReply({content:"The AI service returned an empty answer. Please try again."});
      await i.editReply({content:answer.slice(0,1900),allowedMentions:{parse:[]}});
    } catch(error) {
      console.error("AI request failed:",error);
      await i.editReply({content:"I could not reach the AI service. Please try again later."});
    }
  }
}];
