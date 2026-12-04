const express = require("express");
const session = require("express-session");
const crypto = require("node:crypto");
const { ChannelType, PermissionFlagsBits } = require("discord.js");
const config = require("./config");
const db = require("./lib/database");
const sessionStore = require("./lib/sqlite-session-store");
const app = express();
const baseUrl = (process.env.DASHBOARD_BASE_URL || "").replace(/\/$/, "");
const callbackUrl = baseUrl + "/auth/callback";

function escapeHtml(value) {
  const map = { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, char => map[char]);
}
function page(title, body, user) {
  const css = "body{margin:0;background:#0b1020;color:#e8ecf7;font:15px system-ui,sans-serif}header{padding:22px 5vw;border-bottom:1px solid #27314a;display:flex;justify-content:space-between;align-items:center}main{max-width:980px;margin:42px auto;padding:0 20px}.card{background:#141c31;border:1px solid #293550;border-radius:16px;padding:24px;margin:16px 0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px}a,button{color:#fff}a.button,button{display:inline-block;background:#5865f2;border:0;border-radius:9px;padding:11px 16px;text-decoration:none;font-weight:650;cursor:pointer}label{display:block;margin:16px 0 7px;color:#b8c4dc}select{width:100%;padding:12px;border-radius:8px;background:#0c1428;color:#fff;border:1px solid #354361}input[type=checkbox]{transform:scale(1.2);margin-right:8px}.muted{color:#a7b4cc}.brand{font-weight:800;letter-spacing:.3px}.pill{display:inline-block;padding:5px 9px;border-radius:20px;background:#202d49;color:#bfcaff;font-size:12px}footer{color:#8794ad;text-align:center;padding:30px}h1{font-size:30px;margin:0 0 8px}h2{margin-top:0}p{line-height:1.6}";
  return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + escapeHtml(title) + " · Dickson Bot</title><style>" + css + "</style></head><body><header><div class=\"brand\">◆ Dickson Bot <span class=\"pill\">Dashboard</span></div>" + (user ? "<div>" + escapeHtml(user.username) + " · <a href=\"/logout\">Log out</a></div>" : "<a href=\"/auth/login\">Log in</a>") + "</header><main>" + body + "</main><footer>Dickson Bot · Server settings dashboard</footer></body></html>";
}
function canManage(guildData) {
  try { const bits=BigInt(guildData.permissions || "0"); return (bits & 0x8n)!==0n || (bits & 0x20n)!==0n; }
  catch { return false; }
}
async function getAuthorizedGuild(req, guildId, client) {
  const userGuild=(req.session.guilds || []).find(g=>g.id===guildId && canManage(g));
  const guild=client.guilds.cache.get(guildId);
  if (!userGuild || !guild || !req.session.user?.id) return null;
  // OAuth permissions are a snapshot; verify current membership and permissions before every settings read/write.
  const member=await guild.members.fetch(req.session.user.id).catch(()=>null);
  if (!member || (!member.permissions.has(PermissionFlagsBits.Administrator) && !member.permissions.has(PermissionFlagsBits.ManageGuild))) return null;
  return guild;
}
function channelOptions(channels, selected, types) {
  const list=[...channels.values()].filter(channel=>types.includes(channel.type)).sort((a,b)=>a.name.localeCompare(b.name));
  return '<option value="">Not configured</option>' + list.map(channel=>'<option value="' + escapeHtml(channel.id) + '"' + (selected===channel.id?" selected":"") + '>#' + escapeHtml(channel.name) + '</option>').join("");
}
function roleOptions(guild, selected, safeOnly = false) {
  const botTop = guild.members.me?.roles.highest.position ?? -1;
  const unsafe = [PermissionFlagsBits.Administrator,PermissionFlagsBits.ManageGuild,PermissionFlagsBits.ManageRoles,PermissionFlagsBits.ManageChannels,PermissionFlagsBits.BanMembers,PermissionFlagsBits.KickMembers,PermissionFlagsBits.ModerateMembers,PermissionFlagsBits.ManageMessages,PermissionFlagsBits.ManageWebhooks,PermissionFlagsBits.ManageThreads,PermissionFlagsBits.ManageEvents,PermissionFlagsBits.MuteMembers,PermissionFlagsBits.DeafenMembers,PermissionFlagsBits.MoveMembers,PermissionFlagsBits.MentionEveryone];
  const roles = [...guild.roles.cache.values()].filter(role => role.id !== guild.id && !role.managed && role.position < botTop && (!safeOnly || !role.permissions.any(unsafe))).sort((a,b)=>b.position-a.position);
  return '<option value="">Not configured</option>' + roles.map(role=>'<option value="' + escapeHtml(role.id) + '"' + (selected===role.id?" selected":"") + '>@' + escapeHtml(role.name) + '</option>').join("");
}
function startDashboard(client) {
  const secret=process.env.DISCORD_CLIENT_SECRET;
  const sessionSecret=process.env.SESSION_SECRET;
  if(!baseUrl || !secret || !sessionSecret || sessionSecret.length<32) {
    console.warn("Dashboard not started: set DASHBOARD_BASE_URL, DISCORD_CLIENT_SECRET, and a SESSION_SECRET of at least 32 characters.");
    return null;
  }
  app.set("trust proxy",1);
  app.use((req,res,next)=>{
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","same-origin");
    res.setHeader("X-Frame-Options","DENY");
    res.setHeader("Content-Security-Policy","default-src 'self'; style-src 'self' 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'");
    next();
  });
  app.use(express.urlencoded({extended:false,limit:"10kb"}));
  app.use(session({name:"dickson.sid",secret:sessionSecret,resave:false,saveUninitialized:false,store:sessionStore,cookie:{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",maxAge:8*60*60*1000}}));

  app.get("/auth/login",(req,res)=>{
    const state=crypto.randomBytes(24).toString("hex");
    req.session.oauthState=state;
    const url=new URL("https://discord.com/oauth2/authorize");
    url.searchParams.set("client_id",config.clientId());
    url.searchParams.set("redirect_uri",callbackUrl);
    url.searchParams.set("response_type","code");
    url.searchParams.set("scope","identify guilds");
    url.searchParams.set("state",state);
    res.redirect(url.toString());
  });
  app.get("/auth/callback",async(req,res)=>{
    if(!req.query.code || !req.query.state || req.query.state!==req.session.oauthState) return res.status(400).send("Invalid or expired sign-in state. Please return to the dashboard and try again.");
    delete req.session.oauthState;
    try {
      const tokenResponse=await fetch("https://discord.com/api/v10/oauth2/token",{
        method:"POST",
        headers:{"Content-Type":"application/x-www-form-urlencoded"},
        body:new URLSearchParams({client_id:config.clientId(),client_secret:secret,grant_type:"authorization_code",code:String(req.query.code),redirect_uri:callbackUrl})
      });
      if(!tokenResponse.ok) throw new Error("OAuth token exchange failed: "+tokenResponse.status);
      const token=await tokenResponse.json();
      const headers={Authorization:"Bearer "+token.access_token};
      const [userResponse,guildResponse]=await Promise.all([
        fetch("https://discord.com/api/v10/users/@me",{headers}),
        fetch("https://discord.com/api/v10/users/@me/guilds",{headers})
      ]);
      if(!userResponse.ok || !guildResponse.ok) throw new Error("Discord profile request failed.");
      await new Promise((resolve,reject)=>req.session.regenerate(error=>error?reject(error):resolve()));
      req.session.user=await userResponse.json();
      req.session.guilds=(await guildResponse.json()).filter(canManage).map(g=>({id:g.id,name:g.name,icon:g.icon,permissions:g.permissions}));
      req.session.csrf=crypto.randomBytes(24).toString("hex");
      res.redirect("/");
    } catch(error) {
      console.error("Dashboard OAuth failed:",error);
      res.status(502).send("Discord sign-in failed. Please try again.");
    }
  });
  app.get("/logout",(req,res)=>req.session.destroy(()=>res.redirect("/")));
  app.get("/",(req,res)=>{
    if(!req.session.user) return res.send(page("Home",'<section class="card"><h1>Manage your Discord server</h1><p class="muted">Configure welcome messages, moderation logs, anti-spam, and voice rooms from one place.</p><a class="button" href="/auth/login">Continue with Discord</a></section>'));
    const cards=(req.session.guilds || []).filter(g=>client.guilds.cache.has(g.id)).map(g=>'<a class="card" href="/dashboard/' + encodeURIComponent(g.id) + '"><h2>' + escapeHtml(g.name) + '</h2><span class="pill">Manage server</span></a>').join("");
    res.send(page("Your servers",'<h1>Your servers</h1><p class="muted">Choose a server where you have Manage Server or Administrator permission and Dickson Bot is installed.</p><div class="grid">' + (cards || '<div class="card">No manageable servers with Dickson Bot installed were found.</div>') + '</div>',req.session.user));
  });
  app.get("/dashboard/:guildId",async(req,res)=>{
    const guild=await getAuthorizedGuild(req,req.params.guildId,client);
    if(!guild) return res.status(403).send(page("Access denied",'<div class="card"><h1>Access denied</h1><p>You need Manage Server permission and Dickson Bot must be in that server.</p><a href="/">Back to servers</a></div>',req.session.user));
    await Promise.all([guild.channels.fetch().catch(()=>{}),guild.roles.fetch().catch(()=>{})]);
    const settings=db.getSettings(guild.id) || {};
    const textTypes=[ChannelType.GuildText,ChannelType.GuildAnnouncement];
    const voiceTypes=[ChannelType.GuildVoice];
    const form='<section class="card"><h1>' + escapeHtml(guild.name) + '</h1><p class="muted">Server configuration</p><form method="post" action="/dashboard/' + encodeURIComponent(guild.id) + '/settings"><input type="hidden" name="csrf" value="' + escapeHtml(req.session.csrf) + '">' +
      '<label>Welcome channel</label><select name="welcome_channel_id">' + channelOptions(guild.channels.cache,settings.welcome_channel_id,textTypes) + '</select>' +
      '<label>Goodbye channel</label><select name="goodbye_channel_id">' + channelOptions(guild.channels.cache,settings.goodbye_channel_id,textTypes) + '</select>' +
      '<label>Moderation log channel</label><select name="mod_log_channel_id">' + channelOptions(guild.channels.cache,settings.mod_log_channel_id,textTypes) + '</select>' +
      '<label>Join-to-create voice hub</label><select name="voice_hub_channel_id">' + channelOptions(guild.channels.cache,settings.voice_hub_channel_id,voiceTypes) + '</select>' +
      '<label>Verified member role</label><select name="verification_role_id">' + roleOptions(guild,settings.verification_role_id,true) + '</select>' +
      '<label>Ticket support staff role</label><select name="ticket_support_role_id">' + roleOptions(guild,settings.ticket_support_role_id) + '</select>' +
      '<label><input type="checkbox" name="anti_spam_enabled"' + (settings.anti_spam_enabled?" checked":"") + '>Enable burst anti-spam protection</label>' +
      '<label><input type="checkbox" name="anti_raid_enabled"' + (settings.anti_raid_enabled?" checked":"") + '>Enable join-burst raid alerts</label>' +
      '<label><input type="checkbox" name="anti_nuke_enabled"' + (settings.anti_nuke_enabled?" checked":"") + '>Enable destructive-action audit alerts</label><p><button type="submit">Save settings</button></p></form></section>';
    res.send(page(guild.name,'<p><a href="/">← Back to servers</a></p>' + form,req.session.user));
  });
  app.post("/dashboard/:guildId/settings",async(req,res)=>{
    if(!req.session.user || req.body.csrf!==req.session.csrf) return res.status(403).send("Invalid session or security token. Refresh the dashboard.");
    const guild=await getAuthorizedGuild(req,req.params.guildId,client);
    if(!guild) return res.status(403).send("Access denied.");
    await Promise.all([guild.channels.fetch().catch(()=>{}),guild.roles.fetch().catch(()=>{})]);
    const setChannel=(field,types,setter)=>{
      const id=req.body[field] || null;
      if(id) { const channel=guild.channels.cache.get(id); if(!channel || !types.includes(channel.type)) throw new Error("Invalid channel selection: "+field); }
      setter(guild.id,id);
    };
    try {
      // Validate every submitted value before writing anything, so a bad field cannot
      // leave the server with only part of the requested settings applied.
      const textTypes=[ChannelType.GuildText,ChannelType.GuildAnnouncement],voiceTypes=[ChannelType.GuildVoice];
      const validateChannel=(field,types)=>{
        const id=req.body[field] || null;
        if(id){const channel=guild.channels.cache.get(id);if(!channel || !types.includes(channel.type)) throw new Error("Invalid channel selection: "+field);}
        return id;
      };
      const welcomeId=validateChannel("welcome_channel_id",textTypes);
      const goodbyeId=validateChannel("goodbye_channel_id",textTypes);
      const modLogId=validateChannel("mod_log_channel_id",textTypes);
      const voiceHubId=validateChannel("voice_hub_channel_id",voiceTypes);
      const unsafe=[PermissionFlagsBits.Administrator,PermissionFlagsBits.ManageGuild,PermissionFlagsBits.ManageRoles,PermissionFlagsBits.ManageChannels,PermissionFlagsBits.BanMembers,PermissionFlagsBits.KickMembers,PermissionFlagsBits.ModerateMembers,PermissionFlagsBits.ManageMessages,PermissionFlagsBits.ManageWebhooks,PermissionFlagsBits.ManageThreads,PermissionFlagsBits.ManageEvents,PermissionFlagsBits.MuteMembers,PermissionFlagsBits.DeafenMembers,PermissionFlagsBits.MoveMembers,PermissionFlagsBits.MentionEveryone];
      const roleId=req.body.verification_role_id || null;
      if(roleId){const role=guild.roles.cache.get(roleId);if(!role || role.managed || role.position >= guild.members.me.roles.highest.position || role.permissions.any(unsafe)) throw new Error("Invalid verification role selection.");}
      const ticketRoleId=req.body.ticket_support_role_id || null;
      if(ticketRoleId){const role=guild.roles.cache.get(ticketRoleId);if(!role || role.managed || role.position >= guild.members.me.roles.highest.position) throw new Error("Invalid ticket support role selection.");}
      db.setWelcomeChannel(guild.id,welcomeId);
      db.setGoodbyeChannel(guild.id,goodbyeId);
      db.setModLogChannel(guild.id,modLogId);
      db.setVoiceHub(guild.id,voiceHubId);
      db.setVerificationRole(guild.id,roleId);
      db.setTicketSupportRole(guild.id,ticketRoleId);
      db.setAntiSpam(guild.id,req.body.anti_spam_enabled==="on");
      db.setAntiRaid(guild.id,req.body.anti_raid_enabled==="on");
      db.setAntiNuke(guild.id,req.body.anti_nuke_enabled==="on");
      res.redirect("/dashboard/"+encodeURIComponent(guild.id));
    } catch(error) { res.status(400).send(escapeHtml(error.message)); }
  });
  const port=Number(process.env.PORT) || 3000;
  const server=app.listen(port,()=>console.log("Dickson Bot dashboard listening on port "+port));
  return server;
}
module.exports={startDashboard};
