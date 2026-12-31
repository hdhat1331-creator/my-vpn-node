const $ = s => document.querySelector(s);
let selected = "", search = "", limit = 100, channels = [];

async function loadChannels() {
  const res = await fetch("/api/channels");
  channels = await res.json();
  const tabs = $("#tabs");
  tabs.innerHTML = `<button class="active" data-channel="">همه</button>` +
    channels.map(c => `<button data-channel="${c.username}">${escapeHtml(c.title)}</button>`).join("");
  tabs.addEventListener("click", e => {
    const btn = e.target.closest("button[data-channel]");
    if (!btn) return;
    selected = btn.dataset.channel;
    tabs.querySelectorAll("button").forEach(b => b.classList.toggle("active", b === btn));
    limit = 100; loadPosts();
  });
}

function escapeHtml(s="") {
  return s.replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function formatDate(d) {
  if (!d) return "";
  const date = new Date(d);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("fa-IR");
}
function renderPost(p) {
  const text = p.text ? `<div class="post-text">${escapeHtml(p.text)}</div>` : `<div class="post-text">این پست متن قابل نمایشی ندارد.</div>`;
  const img = p.image_url ? `<img loading="lazy" src="${escapeHtml(p.image_url)}" alt="تصویر پست">` : "";
  return `<article class="post">
    <div class="post-head"><span class="channel">${escapeHtml(p.channel_title)}</span><time class="date">${formatDate(p.date)}</time></div>
    ${text}${img}
    <div class="actions"><button class="copy" data-text="${encodeURIComponent(p.text || "")}">کپی متن</button><a href="${escapeHtml(p.url)}" target="_blank" rel="noopener">مشاهده در تلگرام ↗</a></div>
  </article>`;
}
async function loadPosts() {
  $("#status").textContent = "در حال بارگذاری...";
  const params = new URLSearchParams({limit, ...(selected ? {channel:selected}:{}), ...(search ? {q:search}:{})});
  try {
    const res = await fetch("/api/posts?" + params);
    const data = await res.json();
    $("#posts").innerHTML = data.posts.length ? data.posts.map(renderPost).join("") : `<div class="empty">هنوز پیامی ذخیره نشده است. دکمه بروزرسانی را بزن.</div>`;
    $("#status").textContent = `${data.posts.length} پیام`;
    $("#more").hidden = data.posts.length < limit;
  } catch {
    $("#status").textContent = "خطا در دریافت اطلاعات؛ تنظیمات سرور را بررسی کن.";
  }
}
$("#posts").addEventListener("click", async e => {
  const btn = e.target.closest(".copy");
  if (!btn) return;
  try {
    await navigator.clipboard.writeText(decodeURIComponent(btn.dataset.text));
    btn.textContent = "کپی شد ✓";
    setTimeout(() => btn.textContent = "کپی متن", 1400);
  } catch { btn.textContent = "کپی ناموفق"; }
});
let debounce;
$("#search").addEventListener("input", e => {
  clearTimeout(debounce);
  debounce = setTimeout(() => { search = e.target.value.trim(); limit = 100; loadPosts(); }, 350);
});
$("#more").addEventListener("click", () => { limit = Math.min(limit + 100, 250); loadPosts(); });
$("#refresh").addEventListener("click", async () => {
  const btn = $("#refresh"); btn.disabled = true; btn.textContent = "در حال بروزرسانی...";
  try {
    await fetch("/api/refresh", {method:"POST"});
    await loadPosts();
  } finally { btn.disabled = false; btn.textContent = "↻ بروزرسانی"; }
});
(async () => {
  await loadChannels();
  await loadPosts();
})();