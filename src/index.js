
const DEFAULT_CHANNELS = [
  { username: "Vpn_Shield", title: "VPN Shield" },
  { username: "TProxyRU", title: "TProxyRU" },
  { username: "danlod_efootball", title: "دانلود eFootball" },
  { username: "chatnakonn", title: "چت نکنون" },
  { username: "ShirokhorshidOfficial", title: "شیروخورشید" },
  { username: "PES_M", title: "PES M" },
  { username: "eFootballl_PES2021", title: "eFootball PES 2021" },
  { username: "efootbal2030", title: "eFootball 2030" }
];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400"
};

const json = (x, s = 200) =>
  new Response(JSON.stringify(x), {
    status: s,
    headers: {
      ...CORS,
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });

const clean = s =>
  (s || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|blockquote)>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

function decodeAttr(s) {
  return (s || "")
    .replace(/&amp;/g, "&")
    .replace(/&#(\d+);/g, (_, n) =>
      String.fromCharCode(+n)
    );
}

async function getChannels(env) {
  const r = await env.DB
    .prepare("SELECT username,title FROM channels WHERE enabled=1 ORDER BY added_at")
    .all();

  if (r.results?.length) return r.results;

  for (const c of DEFAULT_CHANNELS) {
    await env.DB
      .prepare("INSERT OR IGNORE INTO channels(username,title,enabled,added_at) VALUES(?,?,1,?)")
      .bind(c.username, c.title, new Date().toISOString())
      .run();
  }

  return DEFAULT_CHANNELS;
}

function extractPosts(html, c) {
  const chunks = html.split('class="tgme_widget_message_wrap');
  const out = [];

  for (const raw of chunks.slice(1)) {
    const b = raw.slice(0, 100000);
    const dp = b.match(/data-post="([^"]+)"/);

    if (!dp) continue;

    const path = dp[1];
    const mid = Number(path.split("/").pop());

    if (!Number.isFinite(mid)) continue;

    const tm = b.match(
      /<div\b(?=[^>]*class="[^"]*\btgme_widget_message_text\b)[^>]*>([\s\S]*?)<\/div>/i
    );

    const date = b.match(/<time\b[^>]*datetime="([^"]+)"/i);

    const photoBlock =
      (b.match(/<a\b(?=[^>]*class="[^"]*tgme_widget_message_photo_wrap[^"]*)[^>]*>/i) || [])[0] || "";

    const photoStyle =
      (photoBlock.match(/style="([^"]+)"/i) || [])[1] || "";

    let image =
      (photoStyle.match(/background-image:\s*url\(['"]?([^'")]+)['"]?\)/i) || [])[1] || "";

    if (!image) {
      const m = b.match(/<img\b[^>]*src="([^"]+)"/i);
      if (m) image = m[1];
    }

    if (!image) {
      const m = b.match(
        /(https:\/\/[a-z0-9.-]*(?:cdn-telegram|telegram-cdn)[a-z0-9.-]*\/[^"' ]+\.(?:jpg|jpeg|png|webp)(?:\?[^"' ]*)?)/i
      );
      if (m) image = m[1];
    }

    const doc =
      (b.match(/<a\b(?=[^>]*class="[^"]*tgme_widget_message_document[^"]*)[^>]*>/i) || [])[0] || "";

    let fileUrl = (doc.match(/href="([^"]+)"/i) || [])[1] || "";

    if (!fileUrl) {
      const m = b.match(
        /<a\b[^>]*href="([^"]+)"[^>]*>(?:(?!<\/a>)[\s\S])*?(?:Download|دانلود)/i
      );
      if (m) fileUrl = m[1];
    }

    const fileName =
      (b.match(/class="tgme_widget_message_document_name"[^>]*>([\s\S]*?)<\/div>/i) || [])[1] || "";

    const fileType =
      (b.match(/class="tgme_widget_message_document_extra"[^>]*>([\s\S]*?)<\/div>/i) || [])[1] || "";

    out.push({
      id: c.username + ":" + mid,
      channel: c.username,
      channel_title: c.title,
      message_id: mid,
      text: tm ? clean(tm[1]) : "",
      date: date ? date[1] : null,
      url: "https://t.me/" + path,
      image_url: decodeAttr(image),
      file_url: decodeAttr(fileUrl),
      file_name: clean(fileName),
      file_type: clean(fileType)
    });
  }

  return out;
}

async function scrape(c) {
  const r = await fetch("https://t.me/s/" + c.username, {
    headers: {
      "user-agent": "Mozilla/5.0 (compatible; ChannelHub/1.3)"
    }
  });

  if (!r.ok) throw Error("Telegram HTTP " + r.status);

  return extractPosts(await r.text(), c);
}

async function refresh(env, force = false) {
  const state = await env.DB
    .prepare("SELECT last_fetch FROM fetch_state WHERE key='global'")
    .first();

  if (!force && state &&
      Date.now() - Date.parse(state.last_fetch) < 8 * 60 * 1000) {
    return {
      skipped: true,
      reason: "cooldown",
      last_fetch: state.last_fetch
    };
  }

  await env.DB
    .prepare("INSERT OR IGNORE INTO fetch_state(key,last_fetch) VALUES('lock',?)")
    .bind(new Date().toISOString())
    .run();

  const lockRow = await env.DB
    .prepare("SELECT last_fetch FROM fetch_state WHERE key='lock'")
    .first();

  if (
    lockRow &&
    Date.now() - Date.parse(lockRow.last_fetch) < 4 * 60 * 1000 &&
    Date.now() - Date.parse(lockRow.last_fetch) > 5000
  ) {
    return { skipped: true, reason: "already_running" };
  }

  await env.DB
    .prepare("INSERT OR REPLACE INTO fetch_state(key,last_fetch) VALUES('lock',?)")
    .bind(new Date().toISOString())
    .run();

  let added = 0;
  let updated = 0;
  const errors = [];

  try {
    const channels = await getChannels(env);

    for (const c of channels) {
      try {
        const posts = await scrape(c);

        for (const p of posts) {
          const old = await env.DB
            .prepare("SELECT id FROM posts WHERE id=?")
            .bind(p.id)
            .first();

          await env.DB.prepare(`
            INSERT INTO posts(
              id,channel,channel_title,message_id,text,date,url,
              image_url,file_url,file_name,file_type,fetched_at
            )
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET
              text=excluded.text,
              date=excluded.date,
              image_url=COALESCE(excluded.image_url,posts.image_url),
              file_url=COALESCE(excluded.file_url,posts.file_url),
              file_name=COALESCE(excluded.file_name,posts.file_name),
              file_type=COALESCE(excluded.file_type,posts.file_type),
              fetched_at=excluded.fetched_at
          `).bind(
            p.id, p.channel, p.channel_title, p.message_id,
            p.text, p.date, p.url, p.image_url || null,
            p.file_url || null, p.file_name || null,
            p.file_type || null, new Date().toISOString()
          ).run();

          if (old) updated++;
          else added++;
        }
      } catch (e) {
        errors.push({
          channel: c.username,
          error: String(e.message || e)
        });
      }
    }

    await env.DB
      .prepare("INSERT OR REPLACE INTO fetch_state(key,last_fetch) VALUES('global',?)")
      .bind(new Date().toISOString())
      .run();

    return { added, updated, errors };

  } finally {
    await env.DB
      .prepare("DELETE FROM fetch_state WHERE key='lock'")
      .run();
  }
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);

    // Handle browser CORS preflight requests.
    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: CORS
      });
    }

    if (u.pathname === "/api/health") {
      return json({ ok: true, app: "Channel Hub" });
    }

    if (u.pathname === "/api/channels") {
      return json(await getChannels(env));
    }

    if (u.pathname === "/api/refresh" && req.method === "POST") {
      return json(await refresh(env, true));
    }

    if (u.pathname === "/api/add-channel" && req.method === "POST") {
      let body;

      try {
        body = await req.json();
      } catch {
        return json({ error: "JSON نامعتبر" }, 400);
      }

      let value = String(body.url || "").trim();

      const m = value.match(
        /(?:https?:\/\/)?t\.me\/(?:s\/)?([A-Za-z0-9_]{5,})\/?(?:\?.*)?$/i
      );

      if (!m) {
        return json({
          error: "لینک کانال عمومی t.me معتبر وارد کن."
        }, 400);
      }

      const username = m[1];

      try {
        const r = await fetch("https://t.me/s/" + username, {
          headers: { "user-agent": "Mozilla/5.0" }
        });

        if (!r.ok) {
          return json({
            error: "کانال پیدا نشد یا پیش‌نمایش عمومی ندارد."
          }, 400);
        }

        const html = await r.text();

        if (!html.includes("tgme_widget_message_wrap")) {
          return json({
            error: "پستی در پیش‌نمایش عمومی این کانال پیدا نشد."
          }, 400);
        }

        const title =
          (html.match(/<meta property="og:title" content="([^"]+)"/i) || [])[1] || username;

        await env.DB
          .prepare("INSERT OR REPLACE INTO channels(username,title,enabled,added_at) VALUES(?,?,1,?)")
          .bind(username, clean(title), new Date().toISOString())
          .run();

        return json({
          ok: true,
          username,
          title: clean(title)
        });

      } catch (e) {
        return json({ error: String(e.message || e) }, 502);
      }
    }

    if (u.pathname === "/api/media") {
      const target = u.searchParams.get("url");

      const isAllowed = value => {
        try {
          const p = new URL(value);
          const host = p.hostname.toLowerCase();
          return p.protocol === "https:" && (
            host === "telegram.org" || host.endsWith(".telegram.org") ||
            host === "telegram-cdn.org" || host.endsWith(".telegram-cdn.org") ||
            host === "telesco.pe" || host.endsWith(".telesco.pe")
          );
        } catch {
          return false;
        }
      };

      if (!isAllowed(target)) {
        return new Response("Media URL not allowed", { status: 403, headers: CORS });
      }

      // Validate every redirect so this endpoint cannot become an open proxy.
      let currentUrl = target;
      let r;
      for (let i = 0; i < 4; i++) {
        r = await fetch(currentUrl, {
          headers: { "user-agent": "Mozilla/5.0 (compatible; ChannelHub/1.4)" },
          redirect: "manual"
        });
        if (![301, 302, 303, 307, 308].includes(r.status)) break;
        const location = r.headers.get("location");
        if (!location) break;
        const nextUrl = new URL(location, currentUrl).toString();
        if (!isAllowed(nextUrl)) {
          return new Response("Redirect host not allowed", { status: 403, headers: CORS });
        }
        currentUrl = nextUrl;
      }

      if (!r || !r.ok) {
        return new Response("Media unavailable", { status: 502, headers: CORS });
      }

      const type = (r.headers.get("content-type") || "application/octet-stream")
        .split(";")[0].trim().toLowerCase();
      if (!(type.startsWith("image/") || type.startsWith("video/") ||
            type.startsWith("audio/") || type === "application/octet-stream" ||
            type === "application/pdf")) {
        return new Response("Unsupported media", { status: 415, headers: CORS });
      }

      const requestedName = (u.searchParams.get("name") || "channel-hub-media")
        .replace(/[\\/:*?"<>|\r\n]/g, "_").slice(0, 150);
      const asciiName = requestedName.replace(/[^\x20-\x7E]/g, "_") || "channel-hub-media";
      const disposition = u.searchParams.get("download") === "1" ? "attachment" : "inline";

      return new Response(r.body, {
        headers: {
          ...CORS,
          "content-type": type,
          "content-disposition": `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(requestedName)}`,
          "cache-control": "public,max-age=1800",
          "x-content-type-options": "nosniff"
        }
      });
    }

    if (u.pathname === "/api/posts") {
      const c = u.searchParams.get("channel");
      const q = (u.searchParams.get("q") || "").trim();
      const limit = Math.min(
        Number(u.searchParams.get("limit") || 150),
        250
      );

      let sql = "SELECT * FROM posts";
      const w = [];
      const a = [];

      if (c) {
        w.push("channel=?");
        a.push(c);
      }

      if (q) {
        w.push("text LIKE ?");
        a.push("%" + q + "%");
      }

      if (w.length) sql += " WHERE " + w.join(" AND ");

      sql += " ORDER BY COALESCE(date,fetched_at) DESC LIMIT ?";
      a.push(limit);

      const r = await env.DB.prepare(sql).bind(...a).all();

      return json({ posts: r.results || [] });
    }

    return env.ASSETS.fetch(req);
  },

  async scheduled(e, env, ctx) {
    ctx.waitUntil(refresh(env, false));
  }
};
