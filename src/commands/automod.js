const { SlashCommandBuilder, PermissionFlagsBits, AutoModerationRuleTriggerType, AutoModerationActionType } = require("discord.js");
const RULE_PREFIX = "Dickson Bot · ";
module.exports = [{
  data: new SlashCommandBuilder().setName("automod").setDescription("Configure Discord native AutoMod protections.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s=>s.setName("setup").setDescription("Enable invite-link and mention-spam filters."))
    .addSubcommand(s=>s.setName("disable").setDescription("Disable Dickson Bot AutoMod rules."))
    .addSubcommand(s=>s.setName("status").setDescription("List current AutoMod rules.")),
  async execute(i) {
    const action=i.options.getSubcommand();
    if(action==="status"){
      const rules=await i.guild.autoModerationRules.fetch();
      const managed=rules.filter(rule=>rule.name.startsWith(RULE_PREFIX));
      return i.reply({content:managed.size?managed.map(rule=>(rule.enabled?"🟢 ":"⚪ ")+rule.name).join("\n"):"No Dickson Bot AutoMod rules are configured.",ephemeral:true});
    }
    if(action==="disable"){
      const rules=await i.guild.autoModerationRules.fetch();
      const managed=rules.filter(rule=>rule.name.startsWith(RULE_PREFIX));
      for(const rule of managed.values()) await rule.delete("Disabled by "+i.user.tag);
      return i.reply({content:"Disabled "+managed.size+" Dickson Bot AutoMod rule(s).",ephemeral:true});
    }
    const rules=await i.guild.autoModerationRules.fetch();
    const inviteName=RULE_PREFIX+"Invite links";
    const mentionName=RULE_PREFIX+"Mention spam";
    const inviteExisting=rules.find(rule=>rule.name===inviteName);
    const mentionExisting=rules.find(rule=>rule.name===mentionName);
    const inviteConfig={name:inviteName,eventType:1,triggerType:AutoModerationRuleTriggerType.Keyword,triggerMetadata:{keywordFilter:["discord.gg/*","discord.com/invite/*"]},actions:[{type:AutoModerationActionType.BlockMessage,metadata:{customMessage:"Invite links are blocked by this server."}}],enabled:true,reason:"Dickson Bot AutoMod setup"};
    const mentionConfig={name:mentionName,eventType:1,triggerType:AutoModerationRuleTriggerType.MentionSpam,triggerMetadata:{mentionTotalLimit:5,mentionRaidProtectionEnabled:true},actions:[{type:AutoModerationActionType.BlockMessage,metadata:{customMessage:"Please avoid mass-mentioning members."}}],enabled:true,reason:"Dickson Bot AutoMod setup"};
    if(inviteExisting) await inviteExisting.edit({name:inviteName,triggerMetadata:inviteConfig.triggerMetadata,actions:inviteConfig.actions,enabled:true,reason:"Dickson Bot AutoMod setup"}); else await i.guild.autoModerationRules.create(inviteConfig);
    if(mentionExisting) await mentionExisting.edit({name:mentionName,triggerMetadata:mentionConfig.triggerMetadata,actions:mentionConfig.actions,enabled:true,reason:"Dickson Bot AutoMod setup"}); else await i.guild.autoModerationRules.create(mentionConfig);
    await i.reply({content:"🛡️ Discord AutoMod is configured to block invite links and messages that mass-mention members.",ephemeral:true});
  }
}];
