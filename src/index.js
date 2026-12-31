const CHANNELS = [
  { username: "Vpn_Shield", title: "VPN Shield" },
  { username: "TProxyRU", title: "TProxyRU" },
  { username: "danlod_efootball", title: "دانلود eFootball" },
  { username: "chatnakonn", title: "چت نکنون" },
  { username: "ShirokhorshidOfficial", title: "شیروخورشید" }
];

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

function cleanText(value) {
  return (value || "").replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function attr(tag, name) {
  const m = tag.match(new RegExp(name + '="([^"]*)"', "i"));
  return m ? m[1].replace(/&amp;/g, "&") : "";
}

async function scrapeChannel(channel) {
  const response = await fetch(`https://t.me/s/${channel.username}`, {
    headers: { "user-agent": "Mozilla/5.0 (compatible; ChannelHub/1.0)" }
  });
  if (!response.ok) throw new Error(`Telegram returned ${response.status}`);
  const html = await response.text();
  const chunks = html.split('class="tgme_widget_message_wrap');
  const posts = [];

  for (const chunk of chunks.slice(1)) {
    const end = chunk.indexOf("</div>\n</div>");
    const block = end >= 0 ? chunk.slice(0, end + 12) : chunk.slice(0, 30000);
    const dataPost = block.match(/data-post="([^"]+)"/);
    if (!dataPost) continue;

    const postPath = dataPost[1];
    const messageId = Number(postPath.split("/").pop());
    if (!Number.isFinite(messageId)) continue;

    const textMatch = block.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    const text = textMatch ? cleanText(textMatch[1]) : "";
    const timeMatch = block.match(/<time[^>]*datetime="([^"]+)"/);
    const date = timeMatch ? timeMatch[1] : null;
    const photoMatch = block.match(/background-image:url\('([^']+)'\)/);
    const imageUrl = photoMatch ? photoMatch[1].replace(/&amp;/g, "&") : null;

    posts.push({
      id: `${channel.username}:${messageId}`,
      channel: channel.username,
      channel_title: channel.title,
      message_id: messageId,
      text,
      date,
      url: `https://t.me/${postPath}`,
      image_url: imageUrl
    });
  }
  return posts;
}

async function refresh(env) {
  const fetchedAt = new Date().toISOString();
  let saved = 0;
  const errors = [];

  for (const channel of CHANNELS) {
    try {
      const posts = await scrapeChannel(channel);
      for (const post of posts) {
        await env.DB.prepare(
          `INSERT INTO posts (id, channel, channel_title, message_id, text, date, url, image_url, fetched_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             text=excluded.text, date=excluded.date, image_url=excluded.image_url, fetched_at=excluded.fetched_at`
        ).bind(post.id, post.channel, post.channel_title, post.message_id, post.text,
          post.date, post.url, post.image_url, fetchedAt).run();
        saved++;
      }
    } catch (error) {
      errors.push({ channel: channel.username, error: String(error.message || error) });
    }
  }
  return { saved, errors, refreshed_at: fetchedAt };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") return json({ ok: true, app: "Channel Hub" });

    if (url.pathname === "/api/channels") return json(CHANNELS);

    if (url.pathname === "/api/refresh" && request.method === "POST") {
      const result = await refresh(env);
      return json(result);
    }

    if (url.pathname === "/api/posts") {
      const channel = url.searchParams.get("channel");
      const q = (url.searchParams.get("q") || "").trim();
      const limit = Math.min(Number(url.searchParams.get("limit") || 100), 250);
      let sql = "SELECT * FROM posts";
      const conditions = [];
      const params = [];
      if (channel) { conditions.push("channel = ?"); params.push(channel); }
      if (q) { conditions.push("text LIKE ?"); params.push(`%${q}%`); }
      if (conditions.length) sql += " WHERE " + conditions.join(" AND ");
      sql += " ORDER BY COALESCE(date, fetched_at) DESC LIMIT ?";
      params.push(limit);
      const result = await env.DB.prepare(sql).bind(...params).all();
      return json({ posts: result.results || [] });
    }

    return env.ASSETS.fetch(request);
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(refresh(env));
  }
};
