const CHANNELS=[
{username:"Vpn_Shield",title:"VPN Shield"},{username:"TProxyRU",title:"TProxyRU"},
{username:"danlod_efootball",title:"دانلود eFootball"},{username:"chatnakonn",title:"چت نکنون"},
{username:"ShirokhorshidOfficial",title:"شیروخورشید"},{username:"PES_M",title:"PES M"},
{username:"eFootballl_PES2021",title:"eFootball PES 2021"},{username:"efootbal2030",title:"eFootball 2030"}];
const json=(x,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
function decode(s){return (s||"").replace(/<br\s*\/?>/gi,"\n").replace(/<\/(p|div|blockquote)>/gi,"\n").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n").trim();}
async function scrape(c){
 const r=await fetch("https://t.me/s/"+c.username,{headers:{"user-agent":"Mozilla/5.0 (compatible; ChannelHub/1.2)"}});
 if(!r.ok)throw Error("Telegram HTTP "+r.status);
 const html=await r.text(), chunks=html.split('class="tgme_widget_message_wrap'), out=[];
 for(const raw of chunks.slice(1)){
  const b=raw.slice(0,60000), dp=b.match(/data-post="([^"]+)"/); if(!dp)continue;
  const path=dp[1], mid=Number(path.split("/").pop()); if(!Number.isFinite(mid))continue;
  const tm=b.match(/<div\b(?=[^>]*class="[^"]*\btgme_widget_message_text\b)[^>]*>([\s\S]*?)<\/div>/i);
  const date=b.match(/<time\b[^>]*datetime="([^"]+)"/i);
  const photo=b.match(/background-image:\s*url\(['"]?([^'")]+)['"]?\)/i)||b.match(/<img\b[^>]*src="([^"]+)"/i);
  out.push({id:c.username+":"+mid,channel:c.username,channel_title:c.title,message_id:mid,text:tm?decode(tm[1]):"",date:date?date[1]:null,url:"https://t.me/"+path,image_url:photo?photo[1].replace(/&amp;/g,"&"):null});
 }
 return out;
}
async function refresh(env){
 let saved=0;const errors=[],now=new Date().toISOString();
 for(const c of CHANNELS){try{for(const p of await scrape(c)){await env.DB.prepare(`INSERT INTO posts(id,channel,channel_title,message_id,text,date,url,image_url,fetched_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET text=excluded.text,date=excluded.date,image_url=excluded.image_url,fetched_at=excluded.fetched_at`).bind(p.id,p.channel,p.channel_title,p.message_id,p.text,p.date,p.url,p.image_url,now).run();saved++;}}catch(e){errors.push({channel:c.username,error:String(e.message||e)});}}
 return {saved,errors,refreshed_at:now};
}
export default{
 async fetch(req,env){const u=new URL(req.url);
  if(u.pathname==="/api/health")return json({ok:true,app:"Channel Hub"});
  if(u.pathname==="/api/channels")return json(CHANNELS);
  if(u.pathname==="/api/refresh"&&req.method==="POST")return json(await refresh(env));
  if(u.pathname==="/api/image"){
   const target=u.searchParams.get("url");let p;try{p=new URL(target)}catch{return new Response("Bad image URL",{status:400})}
   const h=p.hostname.toLowerCase();if(p.protocol!=="https:"||!(h.endsWith(".cdn-telegram.org")||h==="cdn-telegram.org"||h.endsWith(".telegram.org")||h==="telegram.org"||h.endsWith(".telesco.pe")||h==="telesco.pe"))return new Response("Image host not allowed",{status:403});
   const r=await fetch(p);if(!r.ok)return new Response("Image unavailable",{status:502});const type=r.headers.get("content-type")||"application/octet-stream";if(!type.startsWith("image/"))return new Response("Not an image",{status:415});
   return new Response(r.body,{headers:{"content-type":type,"content-disposition":'attachment; filename="channel-hub-image"',"cache-control":"public, max-age=3600"}});
  }
  if(u.pathname==="/api/posts"){const c=u.searchParams.get("channel"),q=(u.searchParams.get("q")||"").trim(),limit=Math.min(Number(u.searchParams.get("limit")||100),250);let sql="SELECT * FROM posts",w=[],a=[];if(c){w.push("channel=?");a.push(c)}if(q){w.push("text LIKE ?");a.push("%"+q+"%")}if(w.length)sql+=" WHERE "+w.join(" AND ");sql+=" ORDER BY COALESCE(date,fetched_at) DESC LIMIT ?";a.push(limit);const x=await env.DB.prepare(sql).bind(...a).all();return json({posts:x.results||[]})}
  return env.ASSETS.fetch(req);
 },
 async scheduled(e,env,ctx){ctx.waitUntil(refresh(env))}
};