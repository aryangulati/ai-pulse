"use strict";
/* AI Pulse — latest AI news from across the internet.
   Live sources (no API key needed): GDELT, Hacker News (Algolia), DEV Community,
   and publisher RSS feeds read through a public CORS relay. If every source is
   unreachable, evergreen starter guides are shown instead of an empty page. */

const TOPICS = [
  { id:"all",       icon:"🌐", name:"All AI",            color:"#7c5cff", desc:"Everything happening in artificial intelligence, right now.", keys:[] },
  { id:"genai",     icon:"✨", name:"Generative AI",     color:"#ff5ca8", desc:"Text, image, video, music and code generation — models that create.", keys:["generative","genai","gen ai","image generation","video generation","diffusion","midjourney","sora","stable diffusion","text-to","multimodal","dall-e","runway","elevenlabs","synthetic"] },
  { id:"llm",       icon:"🧠", name:"LLMs",              color:"#00d4ff", desc:"Large language models: GPT, Claude, Gemini, Llama, open weights & benchmarks.", keys:["llm","large language model","gpt","claude","gemini","llama","mistral","transformer","token","context window","fine-tuning","fine tuning","rag","embedding","openai","anthropic","deepseek","qwen","chatgpt"] },
  { id:"agents",    icon:"🤖", name:"AI Agents",         color:"#2ee6a8", desc:"Autonomous agents that plan, use tools, browse, code and get work done.", keys:["agent","agentic","autonomous","copilot","assistant","mcp","tool use","multi-agent","workflow automation","computer use"] },
  { id:"vr",        icon:"🥽", name:"AI + VR / XR",      color:"#b388ff", desc:"Spatial computing, headsets, smart glasses and AI worlds you can step into.", keys:["vr","virtual reality","augmented reality","mixed reality","xr","headset","quest","vision pro","smart glasses","spatial","metaverse","ray-ban","hologram"] },
  { id:"quantum",   icon:"⚛️", name:"Quantum + AI",      color:"#ffd166", desc:"Quantum computing meets machine learning — qubits, error correction, breakthroughs.", keys:["quantum","qubit","superconducting","ion trap","quantum computing","quantum machine"] },
  { id:"cloud",     icon:"☁️", name:"AI Cloud",          color:"#4cc9f0", desc:"GPU clouds, inference platforms, MLOps and the infrastructure behind AI.", keys:["cloud","aws","azure","google cloud","gcp","kubernetes","inference","data center","datacenter","mlops","serverless","gpu cloud","bedrock","vertex"] },
  { id:"chips",     icon:"🔌", name:"AI Chips",          color:"#ff9f43", desc:"GPUs, TPUs, NPUs and the silicon race powering every model.", keys:["gpu","chip","nvidia","tpu","npu","semiconductor","blackwell","h100","b200","accelerator","silicon","amd","intel"] },
  { id:"robotics",  icon:"🦾", name:"Robotics",          color:"#ff6b6b", desc:"Humanoids, warehouse bots, self-driving and embodied intelligence.", keys:["robot","humanoid","self-driving","autonomous vehicle","drone","embodied","optimus","figure ai","boston dynamics"] },
  { id:"research",  icon:"🔬", name:"Research",          color:"#06d6a0", desc:"Papers, labs and scientific breakthroughs — arXiv to Nobel-grade work.", keys:["research","paper","arxiv","study","scientists","breakthrough","benchmark","dataset","training","neural network","deep learning","machine learning"] },
  { id:"safety",    icon:"🛡️", name:"Safety & Policy",   color:"#f72585", desc:"Alignment, regulation, deepfakes, privacy and the rules of the AI era.", keys:["safety","regulation","policy","law","ban","deepfake","privacy","alignment","ethics","copyright","lawsuit","eu ai act","governance","bias"] },
  { id:"startups",  icon:"🚀", name:"Startups & Money",  color:"#ffb020", desc:"Funding rounds, valuations, acquisitions and who is winning the AI race.", keys:["startup","funding","raised","valuation","acquisition","acquire","ipo","investor","billion","revenue","deal"] },
  { id:"tools",     icon:"🧰", name:"Tools & Apps",      color:"#8ac926", desc:"New AI products and features you can actually try today.", keys:["launch","launches","released","release","app","tool","feature","update","rolls out","introduces","unveils","now available","beta"] },
];
const topicById = id => TOPICS.find(t => t.id === id) || TOPICS[0];

/* ---------- persistent user state (retention: streak, XP, saves, taste) ---------- */
const store = {
  get(k, d){ try { const v = localStorage.getItem("aipulse:" + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v){ try { localStorage.setItem("aipulse:" + k, JSON.stringify(v)); } catch {} },
};
const S = {
  articles: [], loaded: false, loading: false, lastFetch: 0, sourcesOk: [],
  topic: "all", query: "", sort: "trending", shown: 18,
  saved: new Set(store.get("saved", [])), liked: new Set(store.get("liked", [])),
  read: new Set(store.get("read", [])), affinity: store.get("affinity", {}),
  xp: store.get("xp", 0), font: store.get("font", 16.5),
};
let fbUser = null, fbDb = null, syncTimer = null, authReady = false;
function persist(){
  store.set("saved", [...S.saved]); store.set("liked", [...S.liked]);
  store.set("read", [...S.read].slice(-300)); store.set("affinity", S.affinity);
  store.set("xp", S.xp); store.set("font", S.font);
  document.getElementById("savedCount").textContent = S.saved.size;
  document.getElementById("xpNum").textContent = S.xp;
  if (typeof scheduleSync === "function") scheduleSync();
}
function addXP(n, why){
  S.xp += n; persist();
  if (why) toast(`+${n} XP · ${why} ⭐`);
}
function bumpAffinity(topic, n){ if (topic && topic !== "all") S.affinity[topic] = (S.affinity[topic] || 0) + n; }

/* daily streak */
(function streak(){
  const today = new Date().toDateString();
  const yday = new Date(Date.now() - 864e5).toDateString();
  let days = store.get("visitDays", []);
  if (!days.includes(today)) { days.push(today); days = days.slice(-60); store.set("visitDays", days); }
  let streak = 0; const set = new Set(days);
  for (let d = new Date(); set.has(d.toDateString()); d = new Date(d - 864e5)) streak++;
  if (!set.has(today) && set.has(yday)) streak = 1;
  document.getElementById("streakNum").textContent = Math.max(streak, 1);
})();

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const strip = html => { const d = document.createElement("div"); d.innerHTML = html || ""; return (d.textContent || "").replace(/\s+/g, " ").trim(); };
function timeAgo(ts){
  const s = Math.max(1, (Date.now() - ts) / 1000);
  if (s < 3600) return Math.max(1, Math.round(s / 60)) + "m ago";
  if (s < 86400) return Math.round(s / 3600) + "h ago";
  if (s < 86400 * 7) return Math.round(s / 86400) + "d ago";
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
function hashId(str){ let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0; return h.toString(36); }
let toastTimer;
function toast(msg){
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 1800);
}
async function fetchJSON(url, ms = 9000){
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); }
  finally { clearTimeout(t); }
}
async function fetchText(url, ms = 9000){
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.text(); }
  finally { clearTimeout(t); }
}

function classify(title, summary){
  const text = (title + " " + summary).toLowerCase();
  let best = "research", bestScore = 0;
  for (const t of TOPICS.slice(1)){
    let score = 0;
    for (const k of t.keys) if (text.includes(k)) score += k.length > 5 ? 2 : 1;
    if (score > bestScore){ bestScore = score; best = t.id; }
  }
  return best;
}
function makeArticle({ title, url, source, ts, summary = "", image = "", points = 0, comments = 0, weight = 1 }){
  title = strip(title); if (!title || !url) return null;
  summary = strip(summary).slice(0, 420);
  const topic = classify(title, summary);
  const ageH = Math.max(0.2, (Date.now() - ts) / 36e5);
  const score = Math.round((weight * 60 + Math.min(points, 160) * 1.1 + Math.min(comments, 120) * 2.2) / Math.pow(ageH, 0.55));
  return { id: hashId(url), title, url, source, ts, summary, image, points, comments, topic, score };
}

/* ---------- live sources ---------- */
async function relayText(url, ms = 8000){
  const relays = [
    "https://api.codetabs.com/v1/proxy/?quest=" + encodeURIComponent(url),
    "https://api.allorigins.win/raw?url=" + encodeURIComponent(url),
    "https://corsproxy.io/?url=" + encodeURIComponent(url),
  ];
  let lastErr;
  for (const r of relays){
    try { const t = await fetchText(r, ms); if (t && t.length > 40) return t; } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error("all relays failed");
}
async function fromGDELT(){
  const q = encodeURIComponent('"artificial intelligence" OR "generative AI" OR "AI agents"');
  const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${q}&mode=ArtList&maxrecords=60&timespan=3d&sort=datedesc&format=json`;
  let data;
  try { data = await fetchJSON(url); }
  catch { data = JSON.parse(await relayText(url)); }
  return (data.articles || []).map(a => makeArticle({
    title: a.title, url: a.url, source: a.domain || "Global news",
    ts: Date.parse((a.seendate || "").replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/, "$1-$2-$3T$4:$5:$6Z")) || Date.now(),
    image: a.socialimage || "", weight: 1.1,
  })).filter(Boolean);
}
async function fromArxivAPI(){
  const url = "https://export.arxiv.org/api/query?search_query=cat:cs.AI+OR+cat:cs.CL+OR+cat:cs.LG+OR+cat:quant-ph&sortBy=submittedDate&sortOrder=descending&max_results=30";
  let xml;
  try { xml = await fetchText(url); if (!xml.includes("<entry")) throw new Error("no entries"); }
  catch { xml = await relayText(url); }
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  return [...doc.querySelectorAll("entry")].map(it => {
    const get = sel => it.querySelector(sel)?.textContent?.trim() || "";
    return makeArticle({
      title: get("title"), url: get("id"), source: "arXiv Papers",
      ts: Date.parse(get("published")) || Date.now(), summary: get("summary"), weight: 0.85,
    });
  }).filter(Boolean);
}
async function fromOpenAlex(){
  const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const data = await fetchJSON(`https://api.openalex.org/works?search=artificial%20intelligence%20large%20language%20models&filter=from_publication_date:${since}&sort=publication_date:desc&per-page=20`);
  return (data.results || []).map(w => makeArticle({
    title: w.display_name || w.title, url: w.doi || w.primary_location?.landing_page_url || w.id,
    source: "OpenAlex Research", ts: Date.parse(w.publication_date) || Date.now(),
    summary: (w.concepts || []).slice(0, 4).map(c => c.display_name).join(" · "),
    points: w.cited_by_count || 0, weight: 0.8,
  })).filter(Boolean);
}
async function fromHuggingFace(){
  const data = await fetchJSON("https://huggingface.co/api/daily_papers");
  return (data || []).slice(0, 20).map(d => {
    const paper = d.paper || d;
    return makeArticle({
      title: paper.title, url: "https://huggingface.co/papers/" + paper.id,
      source: "Hugging Face Papers", ts: Date.parse(paper.publishedAt || d.publishedAt) || Date.now(),
      summary: paper.summary || "", points: paper.upvotes || 0, weight: 1.0,
    });
  }).filter(Boolean);
}
async function fromGitHubTrending(){
  const since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
  const batches = await Promise.allSettled(["topic:llm", "topic:ai-agents", "topic:generative-ai"].map(q =>
    fetchJSON(`https://api.github.com/search/repositories?q=${encodeURIComponent(q + " created:>" + since)}&sort=stars&order=desc&per_page=12`)));
  const all = [];
  for (const b of batches) if (b.status === "fulfilled")
    for (const r of b.value.items || []) all.push(makeArticle({
      title: r.full_name + (r.description ? " — " + r.description : ""),
      url: r.html_url, source: "GitHub Trending", ts: Date.parse(r.created_at),
      summary: r.description || "", points: r.stargazers_count || 0, weight: 0.85,
    }));
  return all.filter(Boolean);
}
async function fromHN(){
  const queries = ["artificial intelligence", "LLM", "AI agent", "quantum computing"];
  const batches = await Promise.allSettled(queries.map(q =>
    fetchJSON(`https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=25`)));
  const all = [];
  for (const b of batches) if (b.status === "fulfilled")
    for (const h of b.value.hits || []) if (h.url) all.push(makeArticle({
      title: h.title, url: h.url, source: "Hacker News",
      ts: h.created_at_i * 1000, points: h.points || 0, comments: h.num_comments || 0,
      summary: h.story_text || "", weight: 0.9,
    }));
  return all.filter(Boolean);
}
async function fromDEV(){
  const all = [];
  const batches = await Promise.allSettled(["ai", "machinelearning", "llm"].map(tag =>
    fetchJSON(`https://dev.to/api/articles?tag=${tag}&per_page=20&top=3`)));
  for (const b of batches) if (b.status === "fulfilled")
    for (const a of b.value || []) all.push(makeArticle({
      title: a.title, url: a.url, source: "DEV Community",
      ts: Date.parse(a.published_at), summary: a.description || "",
      image: a.cover_image || a.social_image || "", points: a.positive_reactions_count || 0,
      comments: a.comments_count || 0, weight: 0.8,
    }));
  return all.filter(Boolean);
}
const RSS_FEEDS = [
  ["TechCrunch AI", "https://techcrunch.com/category/artificial-intelligence/feed/"],
  ["VentureBeat AI", "https://venturebeat.com/category/ai/feed/"],
  ["MIT News AI", "https://news.mit.edu/rss/topic/artificial-intelligence2"],
  ["The Verge AI", "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml"],
  ["WIRED AI", "https://www.wired.com/feed/tag/ai/latest/rss"],
  ["OpenAI", "https://openai.com/news/rss.xml"],
  ["Google DeepMind", "https://deepmind.google/blog/rss.xml"],
  ["Hugging Face", "https://huggingface.co/blog/feed.xml"],
  ["arXiv cs.AI", "https://export.arxiv.org/rss/cs.AI"],
  ["arXiv cs.LG", "https://export.arxiv.org/rss/cs.LG"],
  ["arXiv quant-ph", "https://export.arxiv.org/rss/quant-ph"],
  ["Google AI", "https://blog.google/technology/ai/rss/"],
  ["Microsoft AI", "https://blogs.microsoft.com/ai/feed/"],
  ["NVIDIA", "https://blogs.nvidia.com/feed/"],
  ["AWS Machine Learning", "https://aws.amazon.com/blogs/machine-learning/feed/"],
  ["Apple ML Research", "https://machinelearning.apple.com/rss.xml"],
  ["Meta AI", "https://ai.meta.com/blog/rss/"],
  ["Anthropic", "https://www.anthropic.com/news/rss.xml"],
];
async function fromRSS(name, feed){
  const xml = await relayText(feed, 9000);
  if (!/<(item|entry)[ >]/.test(xml)) throw new Error("not a feed");
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const items = [...doc.querySelectorAll("item, entry")].slice(0, 22);
  return items.map(it => {
    const get = sel => it.querySelector(sel)?.textContent?.trim() || "";
    let link = get("link");
    if (!link || !link.startsWith("http")) link = it.querySelector("link")?.getAttribute("href") || link;
    const desc = get("description") || get("summary") || get("content");
    let image = it.querySelector("enclosure")?.getAttribute("url") || "";
    if (!image){
      const media = [...it.getElementsByTagName("*")].find(e => /thumbnail|content/.test(e.localName) && e.getAttribute("url"));
      image = media?.getAttribute("url") || (desc.match(/<img[^>]+src=["']([^"']+)/i)?.[1] || "");
    }
    return makeArticle({
      title: get("title"), url: link, source: name,
      ts: Date.parse(get("pubDate") || get("published") || get("updated") || get("date")) || Date.now(),
      summary: desc, image, weight: name.startsWith("arXiv") ? 0.75 : 1.25,
    });
  }).filter(Boolean);
}

const STARTERS = [
  ["What is Generative AI? A friendly starter guide", "https://en.wikipedia.org/wiki/Generative_artificial_intelligence", "genai"],
  ["Large language models, explained simply", "https://en.wikipedia.org/wiki/Large_language_model", "llm"],
  ["AI agents: software that plans and acts", "https://en.wikipedia.org/wiki/Intelligent_agent", "agents"],
  ["Quantum computing meets machine learning", "https://en.wikipedia.org/wiki/Quantum_machine_learning", "quantum"],
  ["Spatial computing: AI + VR explained", "https://en.wikipedia.org/wiki/Spatial_computing", "vr"],
  ["How AI cloud infrastructure actually works", "https://en.wikipedia.org/wiki/Cloud_computing", "cloud"],
].map(([title, url, topic], i) => ({
  id: hashId(url), title, url, source: "AI Pulse Guide", ts: Date.now() - i * 36e5,
  summary: "Live feeds could not be reached just now, so here is an evergreen starter read. Hit refresh and the latest stories from across the internet will load here.",
  image: "", points: 0, comments: 0, topic, score: 10 - i,
}));

async function loadNews(force = false){
  if (S.loading) return;
  if (S.loaded && !force && Date.now() - S.lastFetch < 5 * 60e3) return;
  S.loading = true;
  $("#refreshBtn").classList.add("spinning");
  const jobs = [
    ["GDELT", fromGDELT()], ["Hacker News", fromHN()], ["DEV", fromDEV()],
    ["arXiv API", fromArxivAPI()], ["OpenAlex", fromOpenAlex()],
    ["Hugging Face Papers", fromHuggingFace()], ["GitHub Trending", fromGitHubTrending()],
    ...RSS_FEEDS.map(([n, f]) => [n, fromRSS(n, f)]),
  ];
  const seen = new Set(), merged = [];
  S.sourcesOk = [];
  let firstPaint = false;
  await Promise.allSettled(jobs.map(([name, promise]) => promise.then(articles => {
    if (!articles.length) return;
    S.sourcesOk.push(name);
    for (const a of articles){
      const key = a.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 70);
      if (seen.has(key) || seen.has(a.url)) continue;
      seen.add(key); seen.add(a.url); merged.push(a);
    }
    // paint as soon as enough stories arrive, then keep enriching in place
    if (merged.length >= 8 && !firstPaint && !location.hash.startsWith("#/article/")){
      firstPaint = true;
      S.articles = [...merged]; S.loaded = true; S.lastFetch = Date.now();
      renderTicker(); route();
    }
  })));
  S.articles = merged.length >= 8 ? merged : STARTERS;
  S.loaded = true; S.loading = false; S.lastFetch = Date.now();
  $("#refreshBtn").classList.remove("spinning");
  renderTicker();
  if (!location.hash.startsWith("#/article/")) route();
  if (force) toast(merged.length >= 8 ? `Fresh stories loaded from ${S.sourcesOk.length} sources ⚡` : "Feeds unreachable — showing starter guides");
}
setInterval(() => loadNews(true), 5 * 60e3); // full sweep; live wire checks every 12s

/* ---------- filtering & cards ---------- */
function filtered(){
  let list = S.articles.filter(a =>
    (S.topic === "all" || a.topic === S.topic) &&
    (!S.query || (a.title + " " + a.summary + " " + a.source).toLowerCase().includes(S.query.toLowerCase())));
  if (S.sort === "latest") list.sort((a, b) => b.ts - a.ts);
  else if (S.sort === "foryou") list.sort((a, b) =>
    (b.score + (S.affinity[b.topic] || 0) * 14 + (S.saved.has(b.id) ? 25 : 0)) -
    (a.score + (S.affinity[a.topic] || 0) * 14 + (S.saved.has(a.id) ? 25 : 0)));
  else list.sort((a, b) => b.score - a.score);
  return list;
}
const topicCount = id => id === "all" ? S.articles.length : S.articles.filter(a => a.topic === id).length;

function cardHTML(a, i = 0, featured = false){
  const t = topicById(a.topic);
  const grad = `background:linear-gradient(135deg,${t.color}55,${t.color}22),radial-gradient(circle at 80% 10%,${t.color}66,transparent 55%)`;
  return `<article class="card ${featured ? "featured" : ""}" style="animation-delay:${Math.min(i * 45, 450)}ms">
    <a href="#/article/${a.id}" class="card-img" style="${grad}" aria-label="${esc(a.title)}">
      <span aria-hidden="true">${t.icon}</span>
      ${a.image ? `<img src="${esc(a.image)}" alt="" loading="lazy" onerror="this.remove()">` : ""}
      <span class="tag">${t.icon} ${esc(t.name)}</span>
      ${a.fresh ? `<span class="score new-badge">● NEW</span>` : a.score >= 55 ? `<span class="score">🔥 ${a.score}</span>` : ""}
    </a>
    <div class="card-body">
      <div class="meta"><b>${esc(a.source)}</b><span>·</span><span>${timeAgo(a.ts)}</span>
        ${a.points ? `<span>· ▲ ${a.points}</span>` : ""}${S.read.has(a.id) ? `<span>· ✓ read</span>` : ""}</div>
      <h3><a href="#/article/${a.id}">${esc(a.title)}</a></h3>
      ${a.summary ? `<p>${esc(a.summary)}</p>` : ""}
      ${impactMiniHTML(a)}
      <div class="card-foot">
        <a class="read-link" href="#/article/${a.id}">Read story →</a>
        <div class="card-actions">
          <button class="mini-btn ${S.liked.has(a.id) ? "on" : ""}" data-act="like" data-id="${a.id}" title="Like">❤️</button>
          <button class="mini-btn ${S.saved.has(a.id) ? "on" : ""}" data-act="save" data-id="${a.id}" title="Save for later">${S.saved.has(a.id) ? "🔖" : "🏷️"}</button>
          <button class="mini-btn" data-act="share" data-id="${a.id}" title="Copy link">↗</button>
        </div>
      </div>
    </div>
  </article>`;
}
function chipsHTML(){
  return `<div class="chips">${TOPICS.map(t =>
    `<button class="chip ${S.topic === t.id ? "active" : ""}" data-topic="${t.id}">${t.icon} ${esc(t.name)}<span class="n">${topicCount(t.id)}</span></button>`).join("")}</div>`;
}

/* daily quiz (rotates by day of year) */
const QUIZZES = [
  { q:"What does the “T” in GPT stand for?", opts:["Transformer","Training","Token","Turbo"], a:0, why:"GPT = Generative Pre-trained Transformer — the architecture behind most modern LLMs." },
  { q:"What is an AI agent?", opts:["A chatbot with a name","AI that plans, uses tools and acts toward a goal","A faster GPU","A type of robot arm"], a:1, why:"Agents loop: think → act with tools → observe → repeat, until the goal is done." },
  { q:"RAG helps an LLM by…", opts:["Making it bigger","Retrieving relevant documents before answering","Removing safety filters","Speeding up the GPU"], a:1, why:"Retrieval-Augmented Generation grounds answers in your own documents." },
  { q:"A qubit differs from a bit because it can be…", opts:["Only 0","Only 1","In a superposition of 0 and 1","Stored in the cloud"], a:2, why:"Superposition + entanglement is what gives quantum computers their power." },
  { q:"What does GPU stand for?", opts:["General Processing Unit","Graphics Processing Unit","Global Prediction Unit","Generative Program Unit"], a:1, why:"GPUs were built for graphics — their parallel math is perfect for AI training." },
  { q:"Hallucination in AI means…", opts:["The model dreams","Confidently stating something false","A VR effect","Overheating hardware"], a:1, why:"Always verify important claims — models predict plausible text, not truth." },
  { q:"Which company makes the H100 AI chip?", opts:["Intel","AMD","NVIDIA","Qualcomm"], a:2, why:"NVIDIA's H100/B200 GPUs power most large AI training clusters." },
];
function quizHTML(){
  const day = Math.floor(Date.now() / 864e5);
  const quiz = QUIZZES[day % QUIZZES.length];
  const done = store.get("quizDay", -1) === day;
  return `<div class="panel"><h3>🧩 Quiz of the day</h3><p class="sub">Answer right, earn +20 XP. New question daily — come back tomorrow!</p>
    <p class="quiz-q">${esc(quiz.q)}</p>
    ${quiz.opts.map((o, i) => `<button class="quiz-opt" data-quiz="${i}" ${done ? "disabled" : ""}>${"ABCD"[i]}. ${esc(o)}</button>`).join("")}
    <p class="quiz-note" id="quizNote">${done ? "✅ Done for today. " + esc(quiz.why) : ""}</p></div>`;
}
function levelInfo(){
  const level = Math.floor(Math.sqrt(S.xp / 100)) + 1;
  const cur = Math.pow(level - 1, 2) * 100, next = Math.pow(level, 2) * 100;
  return { level, pct: Math.min(100, Math.round((S.xp - cur) / (next - cur) * 100)), toNext: next - S.xp };
}

/* ---------- HOME ---------- */
function viewHome(){
  const list = filtered();
  const top5 = [...S.articles].sort((a, b) => b.score - a.score).slice(0, 5);
  const fresh = S.articles.filter(a => Date.now() - a.ts < 6 * 36e5).length;
  const lvl = levelInfo();
  const updated = S.lastFetch ? new Date(S.lastFetch).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "…";
  $("#app").innerHTML = `
  <section class="hero">
    <span class="kicker"><span class="live-dot"></span> LIVE · scanning ${S.sourcesOk.length || "…"} sources · updated ${updated}</span>
    <h1>The latest <span class="grad">AI news</span>,<br>from all over the internet.</h1>
    <p class="sub">Generative AI, LLMs, AI agents, AI + VR, quantum computing, AI cloud, robotics, chips and research — one interactive catalog. Click any story to read it.</p>
    <form class="searchbar" id="searchForm">
      <span>🔎</span>
      <input id="searchInput" type="search" placeholder="Search stories, companies, models…" value="${esc(S.query)}" autocomplete="off">
      <kbd>/</kbd><button class="btn" type="submit">Search</button>
    </form>
    <div class="prompts">
      ${[["🤖","What's new in AI agents?","agents"],["🧠","Latest LLM releases","llm"],["⚛️","Quantum breakthroughs","quantum"],["🥽","AI glasses & VR","vr"],["☁️","AI cloud moves","cloud"],["🚀","Biggest funding news","startups"]].map(([i,label,t]) =>
        `<button class="prompt-chip" data-goto-topic="${t}">${i} ${label}</button>`).join("")}
    </div>
    ${chipsHTML()}
    <div class="hero-stats">
      <div class="hstat"><b data-count="${S.articles.length}">0</b><span>stories live</span></div>
      <div class="hstat"><b data-count="${fresh}">0</b><span>last 6 hours</span></div>
      <div class="hstat"><b data-count="${TOPICS.length - 1}">0</b><span>topic universes</span></div>
      <div class="hstat"><b data-count="${S.read.size}">0</b><span>stories you've read</span></div>
    </div>
  </section>

  <section class="showcase reveal">
    <div class="globe-card">
      <div class="globe-head"><h2>🌍 Fetching from the whole planet</h2>
      <p>Every pulse is a place AI Pulse is scanning right now — company labs, newsrooms and research hubs. Drag to spin · pinch, scroll or double-tap to zoom into the 3D world map.</p></div>
      <div class="globe-wrap">
        <canvas id="globe" width="640" height="640" aria-label="Revolving 3D world globe showing where AI stories are fetched from. Drag to spin, pinch or scroll to zoom."></canvas>
        <div class="zoom-controls">
          <button type="button" data-zoom="in" aria-label="Zoom globe in">+</button>
          <span id="zoomLabel">100%</span>
          <button type="button" data-zoom="out" aria-label="Zoom globe out">−</button>
          <button type="button" data-zoom="reset" aria-label="Reset globe view">⟲</button>
        </div>
      </div>
      <div class="globe-legend" id="globeLegend">📍 San Francisco · London · Toronto · Paris · Bengaluru · Beijing · Tokyo</div>
    </div>
    <div class="live-card">
      <div class="live-head"><span class="live-dot"></span><h2>Live wire</h2>
        <span class="live-count" id="liveCountdown">next check in 12s</span></div>
      <p class="sub">AI Pulse checks a top source every few seconds, rotating through company blogs and the open internet. New stories drop straight into your catalog with a ● NEW badge.</p>
      <div class="source-dots" id="sourceDots"></div>
      <div class="live-log" id="liveLog"><p class="muted">Warming up the wire…</p></div>
      <div class="bento">
        <div class="bento-tile"><b id="bentoSources">${S.sourcesOk.length}</b><span>sources answering</span></div>
        <div class="bento-tile"><b id="bentoNew">${LIVE.newCount}</b><span>new this session</span></div>
        <div class="bento-tile"><b>12s</b><span>between live checks</span></div>
        <div class="bento-tile"><b>${TOPICS.length - 1}</b><span>topic universes</span></div>
      </div>
    </div>
  </section>

  ${featureStripHTML()}
  <section class="briefing">
    <div class="panel">
      <h3>☀️ Your daily briefing</h3>
      <p class="sub">The 5 stories everyone will be talking about today.</p>
      ${top5.map((a, i) => `<a class="brief-item" href="#/article/${a.id}">
        <span class="brief-num">${i + 1}</span>
        <span><h4>${esc(a.title)}</h4>
        <span class="meta"><span class="tag">${topicById(a.topic).icon} ${esc(topicById(a.topic).name)}</span>
        <span>${esc(a.source)}</span><span>${timeAgo(a.ts)}</span><span class="hot">🔥 ${a.score}</span></span></span></a>`).join("")}
    </div>
    <div style="display:flex;flex-direction:column;gap:18px">
      <div class="panel"><div class="level-ring">
        <div class="ring" style="--p:${lvl.pct}%"><span>Lv ${lvl.level}</span></div>
        <div><h3 style="margin:0">⭐ ${S.xp} XP</h3>
        <p class="sub" style="margin:4px 0 0">${lvl.toNext} XP to level ${lvl.level + 1}. Read stories (+10), save them (+5), ace the quiz (+20). Keep the 🔥 streak alive daily!</p></div>
      </div></div>
      ${quizHTML()}
    </div>
  </section>

  <div class="section-head">
    <div><h2>${S.topic === "all" ? "📰 Latest catalog" : topicById(S.topic).icon + " " + esc(topicById(S.topic).name)}</h2>
    <p>${list.length} stories${S.query ? ` matching “${esc(S.query)}”` : ""} · click a card to read</p></div>
    <div class="sortrow">
      ${[["trending","🔥 Trending"],["latest","🕐 Latest"],["foryou","🎯 For You"]].map(([k, label]) =>
        `<button class="sort-btn ${S.sort === k ? "active" : ""}" data-sort="${k}">${label}</button>`).join("")}
    </div>
  </div>
  ${!S.loaded ? `<div class="grid">${'<div class="skel"></div>'.repeat(6)}</div>` :
    list.length ? `<div class="grid" id="grid">${list.slice(0, S.shown).map((a, i) => cardHTML(a, i, i === 0 && S.topic === "all" && !S.query)).join("")}</div>
      ${S.shown < list.length ? `<button class="btn ghost loadmore" id="loadMore">Load more stories ↓ (${list.length - S.shown} left)</button>` : `<p class="empty">🎉 You're all caught up! Check <a href="#/explore" style="color:var(--cyan);font-weight:700">Explore</a> for deeper findings.</p>`}`
    : `<div class="empty"><div class="big">🛰️</div><h3>No stories found</h3><p>Try another topic or search term.</p>
       <button class="btn" id="clearFilters">Show everything</button></div>`}`;
  animateCounts();
}
function animateCounts(){
  document.querySelectorAll("[data-count]").forEach(el => {
    const target = +el.dataset.count; let n = 0;
    const step = Math.max(1, Math.ceil(target / 28));
    const iv = setInterval(() => { n += step; if (n >= target){ n = target; clearInterval(iv); } el.textContent = n; }, 32);
  });
}

/* ---------- EXPLORE (deep findings page) ---------- */
const GLOSSARY = [
  ["LLM", "Large Language Model — AI trained on huge text to predict and generate language."],
  ["AI Agent", "AI that plans steps, uses tools and acts on its own toward a goal."],
  ["RAG", "Retrieval-Augmented Generation — look up documents first, then answer from them."],
  ["Fine-tuning", "Extra training that specialises a general model for one job or style."],
  ["Inference", "Running a trained model to get answers — where most AI cloud cost lives."],
  ["Qubit", "Quantum bit: can be 0 and 1 at once (superposition), unlike a normal bit."],
  ["Diffusion", "Image/video models that start from noise and sculpt it into a picture."],
  ["MCP", "Model Context Protocol — a standard plug so agents can use apps & data."],
  ["Token", "A chunk of text (about ¾ of a word) — the unit LLMs read and bill by."],
  ["Alignment", "Making AI do what humans actually intend — safely and honestly."],
  ["Multimodal", "One model that understands text, images, audio and video together."],
  ["NPU", "Neural Processing Unit — a chip built just for AI math, in phones & laptops."],
];
const PATHS = [
  ["Start with the map", "Read one story from each topic universe below. 15 minutes, whole landscape."],
  ["Go deep on LLMs", "Follow the LLM + Agents feeds daily; learn tokens, RAG and fine-tuning from the flashcards."],
  ["Build something tiny", "Pick a Tools & Apps story and recreate it this weekend. Building beats only reading."],
  ["Track the frontier", "Watch Research + Chips: papers and silicon today become products in 6–12 months."],
  ["Keep the streak", "Daily briefing + quiz every morning. Small daily reps compound fast. 🔥"],
];
function keywordCloud(){
  const stop = new Set("the a an and or of to in for on with is are as at by from that this it its be has have will new ai says say after over into about more than their they you your we our can could".split(" "));
  const freq = {};
  for (const a of S.articles)
    for (const w of a.title.toLowerCase().replace(/[^a-z0-9+ -]/g, "").split(/\s+/))
      if (w.length > 2 && !stop.has(w)) freq[w] = (freq[w] || 0) + 1;
  return Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 34);
}
function viewExplore(){
  const maxCount = Math.max(1, ...TOPICS.slice(1).map(t => topicCount(t.id)));
  const research = S.articles.filter(a => ["research", "quantum"].includes(a.topic) || /arxiv/i.test(a.source))
    .sort((a, b) => b.ts - a.ts).slice(0, 6);
  const launches = S.articles.filter(a => ["tools", "startups"].includes(a.topic))
    .sort((a, b) => b.score - a.score).slice(0, 6);
  const cloud = keywordCloud();
  const maxFreq = Math.max(1, ...cloud.map(c => c[1]));
  $("#app").innerHTML = `
  <section class="hero" style="padding-bottom:6px">
    <span class="kicker">🔭 EXPLORE · deeper findings</span>
    <h1>Every corner of the <span class="grad">AI universe</span></h1>
    <p class="sub">Topic deep-dives, live momentum, research papers, launches, trending words, flashcards and a learning path — all computed from the stories flowing in right now.</p>
  </section>

  <div class="section-head"><div><h2>🪐 Topic universes</h2><p>Tap one to open its live catalog. Bar = how hot it is right now.</p></div></div>
  <div class="topic-grid">
    ${TOPICS.slice(1).map(t => `<button class="topic-card" data-goto-topic="${t.id}"
      style="background:linear-gradient(150deg,${t.color}26,var(--card) 55%)">
      <span class="ico">${t.icon}</span><h3>${esc(t.name)}</h3><p>${esc(t.desc)}</p>
      <span class="count" style="color:${t.color}">${topicCount(t.id)} live ${topicCount(t.id) === 1 ? "story" : "stories"} →</span>
      <div class="momentum-bar"><i style="width:${Math.round(topicCount(t.id) / maxCount * 100)}%;background:${t.color}"></i></div>
    </button>`).join("")}
  </div>

  <div class="two-col" style="margin-top:44px">
    <div class="panel"><h3>📈 Topic momentum</h3><p class="sub">Share of today's incoming stories, by topic.</p>
      <div class="bars">${TOPICS.slice(1).map(t => ({ t, n: topicCount(t.id) })).sort((a, b) => b.n - a.n).map(({ t, n }) =>
        `<div class="bar-row"><span>${t.icon} ${esc(t.name)}</span>
         <span class="bar-track"><span class="bar-fill" style="display:block;width:${Math.round(n / maxCount * 100)}%;background:${t.color}"></span></span>
         <span>${n}</span></div>`).join("")}</div>
    </div>
    <div class="panel"><h3>💬 Trending words</h3><p class="sub">Most-mentioned words in current headlines. Tap one to search it.</p>
      <div class="cloud">${cloud.map(([w, n]) =>
        `<button data-word="${esc(w)}" style="font-size:${13 + Math.round(n / maxFreq * 17)}px;opacity:${0.55 + n / maxFreq * 0.45}">${esc(w)}</button>`).join("") || "<p class='muted'>Loading headlines…</p>"}</div>
      <h3 style="margin-top:26px">🗓️ Freshness check</h3>
      <p class="sub" style="margin:0">${S.articles.filter(a => Date.now() - a.ts < 36e5).length} stories in the last hour ·
      ${S.articles.filter(a => Date.now() - a.ts < 6 * 36e5).length} in 6 hours ·
      ${S.articles.filter(a => Date.now() - a.ts < 864e5).length} today.
      Sources answering: ${esc(S.sourcesOk.join(", ") || "…")}</p>
    </div>
  </div>

  <div class="section-head"><div><h2>🔬 Research & papers</h2><p>Fresh from arXiv and the labs — tomorrow's products start here.</p></div></div>
  <div class="grid">${research.map((a, i) => cardHTML(a, i)).join("") || "<p class='muted'>No papers yet — hit refresh.</p>"}</div>

  <div class="section-head"><div><h2>🚀 Launches, tools & money</h2><p>New products to try and the deals moving the industry.</p></div></div>
  <div class="grid">${launches.map((a, i) => cardHTML(a, i)).join("") || "<p class='muted'>Nothing here yet — hit refresh.</p>"}</div>

  ${companiesHTML()}
  ${historyHTML()}
  <div class="section-head"><div><h2>🃏 AI flashcards</h2><p>Tap a card to flip it. Learn one term a day and you'll sound like an insider in a month.</p></div></div>
  <div class="flash-grid">${GLOSSARY.map(([term, def]) =>
    `<button class="flash" data-flash aria-label="Flashcard ${esc(term)}"><span class="flash-inner">
      <span class="flash-face"><span class="term">${esc(term)}</span><span class="hint">tap to flip ↻</span></span>
      <span class="flash-face back">${esc(def)}</span></span></button>`).join("")}</div>

  <div class="two-col" style="margin-top:44px">
    <div class="panel"><h3>🧭 Your AI learning path</h3><p class="sub">Five steps from curious to dangerous (in a good way).</p>
      <div class="path-steps">${PATHS.map(([h, p], i) =>
        `<div class="path-step"><span class="path-dot">${i + 1}</span><span><h4>${esc(h)}</h4><p>${esc(p)}</p></span></div>`).join("")}</div>
    </div>
    ${quizHTML()}
  </div>`;
}

/* ---------- READER ---------- */
const WHY = {
  genai:"Generative AI is rewriting how content, code and design get made. Moves here quickly become features in the apps you use every day — and new ways for anyone to create.",
  llm:"LLMs are the engine under almost every AI product. A better, cheaper or more open model reshuffles who can build what — and how much it costs.",
  agents:"Agents turn AI from a chat box into a worker. Each step here means more real tasks — research, coding, support, operations — can be delegated end to end.",
  vr:"AI + XR is where computing gets a face: glasses and headsets that see what you see and help in context. This is the next platform fight.",
  quantum:"Quantum + AI could crack problems classical computers can't — drug discovery, materials, optimisation. Early, but the curve is steepening.",
  cloud:"AI cloud decides who gets compute, at what price, and how fast ideas ship. Infrastructure moves quietly shape the whole industry.",
  chips:"Chips are the bottleneck and the moat. Faster, cheaper silicon means bigger models for everyone — and shifts billions in value.",
  robotics:"Embodied AI takes intelligence into the physical world: warehouses, hospitals, homes. Progress here changes labour and logistics.",
  research:"Research today is product in 6–18 months. Watching papers is how you see the future before it launches.",
  safety:"Rules, safety and trust decide how fast AI is allowed to spread — and who is responsible when it goes wrong.",
  startups:"Money is a map of belief. Funding and deals show where smart people think the next platform is forming.",
  tools:"New tools are where AI becomes real for you. The best way to understand a launch is to try it for ten minutes.",
};
function keyTerms(a){
  const text = (a.title + " " + a.summary).toLowerCase();
  const terms = [];
  for (const t of TOPICS.slice(1)) for (const k of t.keys) if (text.includes(k) && k.length > 2) terms.push(k);
  return [...new Set(terms)].slice(0, 8);
}
function viewArticle(id){
  const a = S.articles.find(x => x.id === id);
  if (!a){
    $("#app").innerHTML = `<div class="empty" style="padding-top:90px"><div class="big">🛰️</div>
      <h3>That story rotated out of the live feed</h3><p>Fresh stories arrive constantly — grab the newest catalog.</p>
      <a class="btn" href="#/">Back to latest news</a></div>`;
    return;
  }
  const t = topicById(a.topic);
  const wasRead = S.read.has(a.id);
  S.read.add(a.id); bumpAffinity(a.topic, 2); persist();
  if (!wasRead) addXP(10, "Story read");
  const related = S.articles.filter(x => x.id !== a.id && x.topic === a.topic)
    .sort((x, y) => y.score - x.score).slice(0, 3);
  const next = [...S.articles].sort((x, y) => y.score - x.score).find(x => x.id !== a.id && !S.read.has(x.id));
  document.title = a.title + " · AI Pulse";
  $("#app").innerHTML = `<article class="reader">
    <a class="back-link" href="#/">← Back to catalog</a>
    <div class="meta" style="margin-top:20px"><span class="tag">${t.icon} ${esc(t.name)}</span>
      <b>${esc(a.source)}</b><span>·</span><span>${new Date(a.ts).toLocaleString([], { month:"short", day:"numeric", hour:"numeric", minute:"2-digit" })} (${timeAgo(a.ts)})</span>
      <span class="hot">🔥 ${a.score} pulse score</span></div>
    <h1>${esc(a.title)}</h1>
    <div class="reader-hero" style="background:linear-gradient(135deg,${t.color}66,${t.color}22)">
      <span aria-hidden="true">${t.icon}</span>
      ${a.image ? `<img src="${esc(a.image)}" alt="" onerror="this.remove()">` : ""}
    </div>
    ${a.summary ? `<p class="lead" style="font-size:${S.font + 2.5}px">${esc(a.summary)}</p>` : ""}
    <p class="body" style="font-size:${S.font}px">This story is developing at <b>${esc(a.source)}</b>. AI Pulse tracks it as part of the
      ${esc(t.name)} universe${a.points ? `, where it has picked up ▲ ${a.points} upvotes` : ""}${a.comments ? ` and ${a.comments} comments` : ""} so far.
      Open the original for the full reporting, quotes and details — then come back for the next story in your feed.</p>
    ${keyTerms(a).length ? `<h3 style="font-family:'Space Grotesk'">🔑 Key terms in this story</h3>
      <div class="keyterms">${keyTerms(a).map(k => `<span>${esc(k)}</span>`).join("")}</div>` : ""}
    <div class="why"><h3>💡 Why it matters</h3><p>${esc(WHY[a.topic] || WHY.research)}</p></div>
    ${impactHTML(a)}
    <div class="reader-actions" style="margin-top:0">
      <button class="btn ghost" data-listen="${a.id}">🎧 Listen to this story</button>
      <button class="btn ghost" data-hinglish="${a.id}">🇮🇳 Hinglish me samjho</button>
    </div>
    <div id="hinglishBox"></div>
    <div class="reader-actions">
      <a class="btn" href="${esc(a.url)}" target="_blank" rel="noopener">Read full story at ${esc(a.source)} ↗</a>
      <button class="btn ghost" data-act="save" data-id="${a.id}">${S.saved.has(a.id) ? "🔖 Saved" : "🏷️ Save for later"}</button>
      <button class="btn ghost" data-act="like" data-id="${a.id}">❤️ ${S.liked.has(a.id) ? "Liked" : "Like"}</button>
      <button class="btn ghost" data-act="share" data-id="${a.id}">↗ Copy link</button>
      <span class="fontrow"><button class="mini-btn" data-font="-1" title="Smaller text">A−</button>
      <button class="mini-btn" data-font="1" title="Bigger text">A+</button></span>
    </div>
    ${next ? `<div class="panel" style="text-align:center"><h3>⏭️ Keep your streak going</h3>
      <p class="sub">Next unread trending story (+10 XP):</p>
      <a class="btn" href="#/article/${next.id}">${esc(next.title.slice(0, 80))}${next.title.length > 80 ? "…" : ""} →</a></div>` : ""}
    ${related.length ? `<div class="section-head"><div><h2>More ${esc(t.name)}</h2><p>Related stories from the live feed.</p></div></div>
      <div class="grid">${related.map((r, i) => cardHTML(r, i)).join("")}</div>` : ""}
  </article>`;
  window.scrollTo({ top: 0 });
}

/* ---------- SAVED ---------- */
function viewSaved(){
  const saved = S.articles.filter(a => S.saved.has(a.id));
  const readList = S.articles.filter(a => S.read.has(a.id)).slice(0, 9);
  $("#app").innerHTML = `
  <section class="hero" style="padding-bottom:4px">
    <span class="kicker">🔖 YOUR LIBRARY</span>
    <h1>Saved & <span class="grad">recently read</span></h1>
    <p class="sub">Your personal AI reading list lives on this device. Save stories from any card and they wait for you here.</p>
  </section>
  ${profileHTML()}
  ${saved.length ? `<div class="grid" style="margin-top:30px">${saved.map((a, i) => cardHTML(a, i)).join("")}</div>`
    : `<div class="empty"><div class="big">🏷️</div><h3>Nothing saved yet</h3>
       <p>Tap the tag icon on any story and it will live here.</p><a class="btn" href="#/">Browse latest news</a></div>`}
  ${readList.length ? `<div class="section-head"><div><h2>✓ Recently read</h2><p>Pick up where you left off.</p></div></div>
    <div class="grid">${readList.map((a, i) => cardHTML(a, i)).join("")}</div>` : ""}`;
}

/* ---------- ticker, router, events ---------- */
function renderTicker(){
  const top = [...S.articles].sort((a, b) => b.score - a.score).slice(0, 14);
  const html = top.map(a => `<a href="#/article/${a.id}">${topicById(a.topic).icon} ${esc(a.title)}</a>`).join("");
  $("#tickerTrack").innerHTML = html + html; // duplicated for a seamless loop
}

/* --- welcome (signed-out) + onboarding (first login) --- */
function viewSplash(){
  $("#app").innerHTML = `<section class="splash"><span class="splash-logo">⚡</span>
    <h1>AI <span class="grad">Pulse</span></h1><p>Warming up the live wire…</p>
    <span class="splash-bar"><i></i></span></section>`;
}
const WELCOME_FEATURES = [
  ["🌍","Live globe newsroom","Watch stories being fetched from OpenAI, Google, NVIDIA, Meta & labs worldwide — updating every 12 seconds."],
  ["💬","Ask AI Pulse","10 chat types — General, Gen AI, Agents, Quantum, Hinglish… Answers from today's live news, with sources."],
  ["📱","Shorts mode","Swipe through AI news like Reels. One story, one swipe, zero doom-scroll."],
  ["🏢","Company tracker","OpenAI, Anthropic, xAI, DeepSeek + 8 more — follow them, get alerted on big moves."],
  ["🏆","Model leaderboard","GPT vs Claude vs Gemini vs Grok — compare any two, plus live trending open models."],
  ["🇮🇳","Hinglish mode","Seedhi baat, Hinglish me. Every story explained simply, plus listen-to-briefing audio."],
  ["🔥","Streaks, XP & badges","Daily quiz, levels and shareable cards — reading AI news that feels like a game."],
  ["🎯","For You feed","It learns your taste from what you read, like and save. Your pulse, your feed."],
];
function viewWelcome(){
  const top = [...S.articles].sort((a, b) => b.score - a.score).slice(0, 3);
  $("#app").innerHTML = `
  <section class="welcome-hero reveal">
    <span class="graffiti g1">FRESH!</span><span class="graffiti g2">no FOMO ✦</span>
    <span class="graffiti g3">GEN-AI →</span><span class="graffiti g4">← agents!!</span>
    <span class="graffiti g5">100% LIVE</span><span class="graffiti g6">⚡⚡⚡</span>
    <span class="tag tag-neon">⚡ Live AI news · updated every 12 seconds</span>
    <h1>The AI world,<br><span class="grad">on your pulse.</span></h1>
    <p class="welcome-sub">GenAI, LLM agents, quantum, AI + VR, chips, robotics — every big story from
      20+ sources and the official blogs of OpenAI, Google, Microsoft, NVIDIA, Meta, Anthropic & Apple,
      in one beautiful catalog.</p>
    <div class="cta-wrap"><span class="cta-arrow">tap this!! ↘</span>
    <button class="btn google-btn welcome-cta" id="welcomeGoogle">
      <span class="g-logo">G</span> Continue with Google — it's free</button>
    <span class="cta-stamp">NO SIGNUP = NO PULSE</span></div>
    <p class="welcome-note">One tap · no password · your XP, saves & follows sync everywhere</p>
    <div class="welcome-stats">
      <div><b>${S.articles.length || "200+"}</b><small>stories live now</small></div>
      <div><b>12</b><small>topic universes</small></div>
      <div><b>12s</b><small>live-wire checks</small></div>
      <div><b>10</b><small>chat types</small></div>
    </div>
  </section>
  <div class="marquee" aria-hidden="true"><div class="marquee-track">
    ${"GENAI ✦ LLM AGENTS ✦ QUANTUM ✦ AI + VR ✦ ROBOTICS ✦ AI CHIPS ✦ OPENAI ✦ ANTHROPIC ✦ DEEPSEEK ✦ HINGLISH MODE ✦ ".repeat(2)}
  </div></div>
  ${top.length ? `<section class="panel reveal"><div class="panel-head"><h2>🔥 Happening right now</h2>
    <span class="tag">Sign in to read</span></div>
    <div class="teaser-list">${top.map(a => `
      <button class="teaser" data-welcome-lock>
        <span class="teaser-ic">${topicOf(a.topic).icon}</span>
        <span class="teaser-main"><b>${esc(a.title)}</b><small>${esc(a.source)} · ${ago(a.time)} · impact ${impactOf(a).score}/100</small></span>
        <span class="teaser-lock">🔒</span></button>`).join("")}</div></section>` : ""}
  <section class="reveal"><div class="panel-head" style="margin:8px 2px 14px"><h2>✨ What you unlock</h2></div>
    <div class="welcome-grid">${WELCOME_FEATURES.map(([ic, t, d]) => `
      <article class="welcome-card"><span>${ic}</span><h3>${t}</h3><p>${d}</p></article>`).join("")}</div>
  </section>
  <section class="welcome-final reveal">
    <h2>Your first briefing is <span class="grad">waiting.</span></h2>
    <p>Join free, pick your topics, and AI Pulse builds your feed in 30 seconds.</p>
    <button class="btn google-btn welcome-cta" data-welcome-google>
      <span class="g-logo">G</span> Start with Google</button>
  </section>`;
}
let obStep = 1; const obTopics = new Set(), obCompanies = new Set();
function viewOnboarding(){
  const first = (fbUser?.displayName || "there").split(" ")[0];
  const dots = [1, 2, 3].map(i => `<i class="${i <= obStep ? "on" : ""}"></i>`).join("");
  let body = "";
  if (obStep === 1) body = `
    <h2>What excites you, ${esc(first)}?</h2>
    <p class="sub">Pick your topics — your For You feed and alerts start here. (Pick at least 1)</p>
    <div class="ob-grid">${TOPICS.map(t => `
      <button class="ob-chip ${obTopics.has(t.id) ? "sel" : ""}" data-ob-topic="${t.id}">
        <span>${t.icon}</span>${t.name}</button>`).join("")}</div>`;
  else if (obStep === 2) body = `
    <h2>Follow the giants 🏢</h2>
    <p class="sub">Get alerted when they ship something big. Optional — skip if you like.</p>
    <div class="ob-grid">${COMPANIES.map(c => `
      <button class="ob-chip ${obCompanies.has(c.slug) ? "sel" : ""}" data-ob-company="${c.slug}">
        <span>${c.icon}</span>${c.name}</button>`).join("")}</div>`;
  else body = `
    <h2>Almost there 🎉</h2>
    <p class="sub">Turn on alerts so big stories in your topics find you first.</p>
    <label class="ob-alert"><input type="checkbox" id="obAlerts" checked>
      <span><b>🔔 Breaking alerts</b><small>Toast + notification when followed topics/companies move</small></span></label>
    <label class="ob-alert"><input type="checkbox" id="obHinglish" ${S.hinglish ? "checked" : ""}>
      <span><b>🇮🇳 Hinglish mode</b><small>Explanations in Hinglish, seedhi baat style</small></span></label>
    <div class="ob-bonus">🎁 Welcome bonus: <b>+50 XP</b> when you finish</div>`;
  $("#app").innerHTML = `<section class="onboard reveal">
    <span class="tag">👋 Welcome to AI Pulse · Step ${obStep} of 3</span>
    <div class="ob-dots">${dots}</div>${body}
    <div class="ob-actions">
      ${obStep > 1 ? `<button class="btn ghost" id="obBack">← Back</button>` : `<button class="btn ghost" id="obSkip">Skip setup</button>`}
      ${obStep < 3
        ? `<button class="btn" id="obNext" ${obStep === 1 && !obTopics.size ? "disabled" : ""}>Continue →</button>`
        : `<button class="btn" id="obFinish">🚀 Enter AI Pulse</button>`}
    </div></section>`;
}
function finishOnboarding(){
  obTopics.forEach(id => { S.follows.add("topic:" + id); bumpAffinity(id, 5); });
  obCompanies.forEach(slug => S.follows.add("company:" + slug));
  if ($("#obHinglish")?.checked && !S.hinglish){ S.hinglish = true; }
  store.set("onboarded", true); persist(); persistFollows();
  addXP(50, "Welcome bonus 🎁");
  if ($("#obAlerts")?.checked && "Notification" in window && Notification.permission === "default")
    Notification.requestPermission().catch(() => {});
  obStep = 1; location.hash = "#/"; route();
  toast("🎉 You're in! Your feed is personalised");
}
document.addEventListener("click", e => {
  if (e.target.closest("#welcomeGoogle, [data-welcome-google], [data-welcome-lock]")){ signInGoogle(); return; }
  const ot = e.target.closest("[data-ob-topic]");
  if (ot){ obTopics.has(ot.dataset.obTopic) ? obTopics.delete(ot.dataset.obTopic) : obTopics.add(ot.dataset.obTopic); viewOnboarding(); return; }
  const oc = e.target.closest("[data-ob-company]");
  if (oc){ obCompanies.has(oc.dataset.obCompany) ? obCompanies.delete(oc.dataset.obCompany) : obCompanies.add(oc.dataset.obCompany); viewOnboarding(); return; }
  if (e.target.id === "obNext"){ obStep = Math.min(3, obStep + 1); viewOnboarding(); window.scrollTo({ top: 0 }); return; }
  if (e.target.id === "obBack"){ obStep = Math.max(1, obStep - 1); viewOnboarding(); return; }
  if (e.target.id === "obSkip"){ finishOnboarding(); return; }
  if (e.target.id === "obFinish"){ finishOnboarding(); return; }
});

function route(){
  cancelGlobe();
  const gated = !!window.FIREBASE_CONFIG && (!authReady || !fbUser);
  const onboarding = !!fbUser && !store.get("onboarded", false);
  document.body.classList.toggle("gated", gated || onboarding);
  if (window.FIREBASE_CONFIG && !authReady && store.get("wasSignedIn", false)){ viewSplash(); return; }
  if (window.FIREBASE_CONFIG && !fbUser){ viewWelcome(); initReveal(); return; }
  if (onboarding){ viewOnboarding(); initReveal(); return; }
  const hash = location.hash || "#/";
  document.title = "AI Pulse — Latest AI News, GenAI, LLM Agents, Quantum & More";
  document.querySelectorAll("[data-nav]").forEach(n => n.classList.remove("active"));
  const nav = hash.startsWith("#/explore") ? "explore" : hash.startsWith("#/saved") ? "saved"
    : hash.startsWith("#/ask") ? "ask" : hash.startsWith("#/shorts") ? "shorts" : "home";
  document.querySelectorAll(`[data-nav="${nav}"]`).forEach(n => n.classList.add("active"));
  if (hash.startsWith("#/article/")) viewArticle(hash.slice(10));
  else if (hash.startsWith("#/company/")) viewCompany(hash.slice(10));
  else if (hash.startsWith("#/models")) viewModels();
  else if (nav === "ask") viewAsk();
  else if (nav === "shorts") viewShorts();
  else if (nav === "explore") viewExplore();
  else if (nav === "saved") viewSaved();
  else viewHome();
  initGlobe(); initReveal(); paintLive();
}
window.addEventListener("hashchange", () => { route(); if (!location.hash.startsWith("#/article/")) window.scrollTo({ top: 0 }); });

document.addEventListener("click", async e => {
  const chip = e.target.closest("[data-topic]");
  if (chip){ S.topic = chip.dataset.topic; S.shown = 18; bumpAffinity(S.topic, 1); persist(); viewHome(); return; }
  const sort = e.target.closest("[data-sort]");
  if (sort){ S.sort = sort.dataset.sort; S.shown = 18; viewHome(); return; }
  const goto = e.target.closest("[data-goto-topic]");
  if (goto){ S.topic = goto.dataset.gotoTopic; S.query = ""; S.shown = 18; location.hash = "#/"; route(); return; }
  const word = e.target.closest("[data-word]");
  if (word){ S.query = word.dataset.word; S.topic = "all"; location.hash = "#/"; route(); return; }
  const flash = e.target.closest("[data-flash]");
  if (flash){ flash.classList.toggle("flipped"); return; }
  const font = e.target.closest("[data-font]");
  if (font){ S.font = Math.min(22, Math.max(13, S.font + (+font.dataset.font))); persist(); route(); return; }
  if (e.target.id === "loadMore"){ S.shown += 18; viewHome();
    document.querySelectorAll("#grid .card")[S.shown - 19]?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
  if (e.target.id === "clearFilters"){ S.query = ""; S.topic = "all"; viewHome(); return; }
  const quizBtn = e.target.closest("[data-quiz]");
  if (quizBtn){
    const day = Math.floor(Date.now() / 864e5), quiz = QUIZZES[day % QUIZZES.length];
    const pick = +quizBtn.dataset.quiz;
    document.querySelectorAll("[data-quiz]").forEach((b, i) => {
      b.disabled = true;
      if (i === quiz.a) b.classList.add("right");
      if (i === pick && pick !== quiz.a) b.classList.add("wrong");
    });
    store.set("quizDay", day);
    $("#quizNote").textContent = (pick === quiz.a ? "🎉 Correct! " : "Not quite. ") + quiz.why;
    if (pick === quiz.a) addXP(20, "Quiz aced");
    return;
  }
  const act = e.target.closest("[data-act]");
  if (act){
    e.preventDefault();
    const a = S.articles.find(x => x.id === act.dataset.id); if (!a) return;
    if (act.dataset.act === "save"){
      if (S.saved.has(a.id)){ S.saved.delete(a.id); toast("Removed from saved"); }
      else { S.saved.add(a.id); bumpAffinity(a.topic, 3); addXP(5, "Story saved"); }
    }
    if (act.dataset.act === "like"){
      if (S.liked.has(a.id)) S.liked.delete(a.id);
      else { S.liked.add(a.id); bumpAffinity(a.topic, 2); toast("❤️ Liked — more like this in For You"); }
    }
    if (act.dataset.act === "share"){
      const link = location.origin + location.pathname + "#/article/" + a.id;
      try { await navigator.clipboard.writeText(link); toast("🔗 Link copied — share the pulse!"); }
      catch { toast(link); }
      return;
    }
    persist(); route();
  }
});
document.addEventListener("submit", e => {
  if (e.target.id === "searchForm"){
    e.preventDefault();
    S.query = $("#searchInput").value.trim(); S.shown = 18; viewHome();
    $("#grid")?.scrollIntoView({ behavior: "smooth" });
  }
});
document.addEventListener("input", e => {
  if (e.target.id === "searchInput"){ S.query = e.target.value; S.shown = 18;
    clearTimeout(window._searchT); window._searchT = setTimeout(() => {
      const pos = e.target.selectionStart; viewHome();
      const input = $("#searchInput"); input.focus(); input.setSelectionRange(pos, pos);
    }, 450); }
});
document.addEventListener("keydown", e => {
  if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)){
    e.preventDefault(); if (location.hash !== "#/" && location.hash !== "") location.hash = "#/";
    setTimeout(() => $("#searchInput")?.focus(), 60);
  }
});

/* theme, refresh, scroll helpers */
const savedTheme = store.get("theme", "dark");
document.documentElement.dataset.theme = savedTheme;
$("#themeBtn").textContent = savedTheme === "dark" ? "🌙" : "☀️";
$("#themeBtn").onclick = () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next; store.set("theme", next);
  $("#themeBtn").textContent = next === "dark" ? "🌙" : "☀️";
};
$("#refreshBtn").onclick = () => loadNews(true);
$("#newStoriesBtn").onclick = e => { e.target.classList.remove("show"); route(); window.scrollTo({ top: 0, behavior: "smooth" }); };
$("#bottomRefresh") && ($("#bottomRefresh").onclick = () => { loadNews(true); window.scrollTo({ top: 0, behavior: "smooth" }); });
$("#toTop").onclick = () => window.scrollTo({ top: 0, behavior: "smooth" });
window.addEventListener("scroll", () => {
  $("#toTop").classList.toggle("show", scrollY > 700);
  const h = document.documentElement;
  $("#readProgress").style.width = (scrollY / Math.max(1, h.scrollHeight - innerHeight) * 100) + "%";
}, { passive: true });

$("#footTopics").innerHTML = TOPICS.slice(1).map(t =>
  `<a href="#/" data-foot-topic="${t.id}">${t.icon} ${esc(t.name)}</a>`).join("");
document.addEventListener("click", e => {
  const f = e.target.closest("[data-foot-topic]");
  if (f){ S.topic = f.dataset.footTopic; S.query = ""; S.shown = 18; setTimeout(route, 0); }
});

/* PWA: installable + offline shell (retention) */
if ("serviceWorker" in navigator && location.protocol.startsWith("http"))
  navigator.serviceWorker.register("sw.js?v=17").then(r => r.update()).catch(() => {});


/* ---------- 🌍 revolving globe + ⚡ live wire (checks every 12 seconds) ---------- */
const HUBS = [
  ["OpenAI · Anthropic", 37.77, -122.42], ["Google · NVIDIA", 37.42, -122.08],
  ["Microsoft", 47.64, -122.13], ["Meta", 37.48, -122.15],
  ["MIT · Boston", 42.36, -71.09], ["New York", 40.71, -74.01],
  ["Toronto", 43.65, -79.38], ["DeepMind · London", 51.53, -0.12],
  ["Mistral · Paris", 48.85, 2.35], ["Bengaluru", 12.97, 77.59],
  ["Beijing", 39.90, 116.40], ["Tokyo", 35.68, 139.69],
  ["Sydney", -33.87, 151.21], ["São Paulo", -23.55, -46.63],
];
const SOURCE_HUB = {
  "Hacker News": 0, "DEV Community": 5, "GDELT": 5, "OpenAI": 0, "Anthropic": 0,
  "Google DeepMind": 7, "Google AI": 1, "Microsoft AI": 2, "NVIDIA": 1, "Meta AI": 3,
  "Apple ML Research": 1, "AWS Machine Learning": 2, "Hugging Face": 8,
  "Hugging Face Papers": 8, "GitHub Trending": 0, "TechCrunch AI": 0,
  "VentureBeat AI": 0, "MIT News AI": 4, "The Verge AI": 5, "WIRED AI": 0,
  "arXiv API": 5, "OpenAlex": 7,
};
const LIVE = { newCount: 0, log: [], active: "", nextIn: 12, idx: 0, busy: false };
let globeRAF = null, globePulses = [];

function paintLive(){
  const dots = $("#sourceDots"), log = $("#liveLog");
  if (dots){
    const names = [...new Set([...S.sourcesOk, LIVE.active].filter(Boolean))].slice(0, 14);
    dots.innerHTML = names.map(n =>
      `<span class="source-dot ${n === LIVE.active ? "active" : ""}"><i></i>${esc(n)}</span>`).join("")
      || `<span class="muted">Connecting to sources…</span>`;
  }
  if (log && LIVE.log.length)
    log.innerHTML = LIVE.log.slice(0, 5).map(l =>
      `<div class="live-row"><span>${l.time}</span><b>${esc(l.source)}</b>
       <span class="${l.added ? "added" : "muted"}">${l.added ? `+${l.added} new ●` : "checked ✓"}</span></div>`).join("");
  const bn = $("#bentoNew"); if (bn) bn.textContent = LIVE.newCount;
  const bs = $("#bentoSources"); if (bs) bs.textContent = S.sourcesOk.length;
}
function mergeLive(articles){
  const keys = new Set(S.articles.flatMap(a => [a.url, a.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 70)]));
  const fresh = [];
  for (const a of articles){
    const k = a.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 70);
    if (keys.has(a.url) || keys.has(k)) continue;
    a.fresh = true; fresh.push(a); keys.add(a.url); keys.add(k);
  }
  if (fresh.length){
    S.articles = [...fresh, ...S.articles].slice(0, 420);
    LIVE.newCount += fresh.length;
    checkAlerts(fresh);
    renderTicker();
  }
  return fresh;
}
function liveJobs(){
  return [
    ["Hacker News", () => fromHN()], ["DEV Community", () => fromDEV()],
    ["GDELT", () => fromGDELT()], ["Hugging Face Papers", () => fromHuggingFace()],
    ["GitHub Trending", () => fromGitHubTrending()], ["OpenAlex", () => fromOpenAlex()],
    ...RSS_FEEDS.map(([n, f]) => [n, () => fromRSS(n, f)]),
  ];
}
async function liveCheck(){
  if (LIVE.busy || document.hidden || !S.loaded) return;
  LIVE.busy = true;
  const jobs = liveJobs();
  const [name, run] = jobs[LIVE.idx++ % jobs.length];
  LIVE.active = name; paintLive();
  const hub = HUBS[SOURCE_HUB[name] ?? 0];
  globePulses.push({ lat: hub[1], lon: hub[2], t: performance.now(), label: name });
  const legend = $("#globeLegend");
  if (legend) legend.textContent = `📡 Fetching now: ${name} · ${hub[0]}`;
  try {
    const fresh = mergeLive(await run());
    if (!S.sourcesOk.includes(name)) S.sourcesOk.push(name);
    LIVE.log.unshift({ time: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }), source: name, added: fresh.length });
    if (fresh.length && fbUser && (location.hash === "#/" || location.hash === "")){
      if (scrollY < 1100 && document.activeElement?.id !== "searchInput"){
        const y = scrollY; viewHome(); initGlobe(); initReveal(); paintLive(); scrollTo(0, y);
      } else {
        const btn = $("#newStoriesBtn");
        if (btn){ btn.textContent = `↑ ${fresh.length} new ${fresh.length === 1 ? "story" : "stories"} just landed`; btn.classList.add("show"); }
      }
    }
  } catch { LIVE.log.unshift({ time: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }), source: name, added: 0 }); }
  LIVE.log = LIVE.log.slice(0, 8);
  LIVE.active = ""; LIVE.busy = false; paintLive();
}
setInterval(() => {           // per-second countdown, check every 12 seconds
  LIVE.nextIn--;
  const el = $("#liveCountdown");
  if (el) el.textContent = LIVE.busy ? `checking ${LIVE.active}…` : `next check in ${Math.max(0, LIVE.nextIn)}s`;
  if (LIVE.nextIn <= 0){ LIVE.nextIn = 12; liveCheck(); }
}, 1000);

/* globe: dotted sphere, glowing hubs, fetch pulses, drag to spin */
function cancelGlobe(){ if (globeRAF) cancelAnimationFrame(globeRAF); globeRAF = null; }
const LAND = [
  [[-168,66],[-140,70],[-125,71],[-110,68],[-95,69],[-85,66],[-80,62],[-78,58],[-65,50],[-55,47],[-65,44],[-70,42],[-74,40],[-76,35],[-80,32],[-81,26],[-84,30],[-89,30],[-94,29],[-97,26],[-97,22],[-94,18],[-90,21],[-87,21],[-88,16],[-83,9],[-79,9],[-83,15],[-90,14],[-95,16],[-102,18],[-105,20],[-110,24],[-114,29],[-118,34],[-123,38],[-124,46],[-130,54],[-140,60],[-155,60],[-165,60]],
  [[-58,64],[-45,60],[-32,68],[-22,70],[-25,76],[-45,80],[-60,76],[-55,70]],
  [[-79,9],[-72,12],[-64,10],[-52,5],[-44,-3],[-35,-8],[-39,-13],[-40,-22],[-48,-26],[-52,-33],[-58,-39],[-62,-41],[-65,-45],[-67,-50],[-68,-55],[-71,-54],[-74,-50],[-73,-44],[-72,-37],[-70,-30],[-70,-20],[-75,-15],[-79,-8],[-80,-4],[-80,1],[-77,4]],
  [[-17,15],[-10,31],[0,36],[10,37],[20,32],[30,31],[33,27],[35,24],[38,20],[40,15],[43,12],[48,11],[51,12],[48,5],[42,-2],[40,-10],[39,-18],[36,-22],[33,-27],[28,-33],[20,-35],[17,-32],[15,-27],[12,-18],[13,-12],[9,-1],[9,4],[4,6],[-3,5],[-8,5],[-13,8],[-17,12]],
  [[-9,43],[-9,37],[-2,37],[3,42],[7,44],[10,44],[12,46],[18,40],[19,42],[23,36],[26,38],[30,36],[36,36],[42,38],[48,30],[50,26],[55,24],[58,23],[60,25],[66,25],[72,20],[76,10],[77,8],[80,13],[84,19],[88,22],[92,21],[94,17],[97,16],[100,8],[103,2],[104,9],[107,12],[109,15],[106,20],[110,20],[114,22],[118,25],[122,28],[121,32],[122,37],[126,38],[129,33],[132,33],[135,35],[138,36],[140,40],[142,45],[140,48],[142,52],[150,55],[156,52],[160,55],[162,60],[170,66],[178,65],[170,70],[150,70],[130,72],[110,74],[95,76],[80,73],[66,69],[50,68],[40,67],[32,70],[20,70],[12,65],[5,60],[5,58],[0,52],[-2,50],[-5,48],[-2,44]],
  [[-5,50],[-3,53],[-5,56],[-3,58],[-1,57],[0,53],[1,51]],
  [[130,31],[133,34],[137,35],[140,36],[141,40],[142,44],[140,42],[139,38],[135,34],[131,33]],
  [[95,5],[100,0],[105,-6],[110,-7],[115,-8],[120,-9],[125,-9],[130,-8],[136,-2],[141,-3],[146,-6],[150,-9],[145,-8],[138,-7],[132,-4],[125,-1],[119,-1],[113,1],[107,6],[100,7]],
  [[113,-22],[114,-28],[115,-34],[118,-35],[124,-33],[130,-32],[132,-32],[136,-35],[140,-38],[145,-38],[150,-37],[153,-32],[153,-27],[151,-24],[149,-20],[146,-19],[143,-15],[142,-11],[142,-14],[140,-18],[136,-15],[135,-12],[132,-11],[130,-13],[126,-14],[122,-17],[118,-20],[114,-21]],
  [[167,-46],[171,-44],[174,-41],[176,-38],[178,-37],[175,-37],[173,-39],[169,-43],[166,-46]],
];
function isLand(lat, lon){
  if (lat < -63) return true; // Antarctica
  for (const poly of LAND){
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++){
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}
function initGlobe(){
  const canvas = $("#globe"); if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(2, devicePixelRatio || 1);
  const size = canvas.clientWidth || 320;
  canvas.width = size * dpr; canvas.height = size * dpr;
  const R = size * 0.42 * dpr, cx = canvas.width / 2, cy = canvas.height / 2;
  // fibonacci dotted sphere
  const dots = [], N = 2600, GA = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++){
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = GA * i;
    const x = Math.cos(th) * r, z = Math.sin(th) * r;
    const lat = Math.asin(y) * 180 / Math.PI, lon = Math.atan2(x, z) * 180 / Math.PI;
    dots.push([x, y, z, isLand(lat, lon)]);
  }
  let rotY = 0.6, rotX = 0.32, vel = 0.0035, dragging = false, lastX = 0, lastY = 0;
  let zoom = 1, targetZoom = 1;
  const zoomLabel = $("#zoomLabel");
  const setZoom = z => { targetZoom = Math.max(1, Math.min(2.8, z));
    if (zoomLabel) zoomLabel.textContent = Math.round(targetZoom * 100) + "%"; };
  canvas.parentElement.querySelectorAll("[data-zoom]").forEach(b => b.onclick = () =>
    setZoom(b.dataset.zoom === "in" ? targetZoom * 1.35 : b.dataset.zoom === "out" ? targetZoom / 1.35 : 1));
  canvas.addEventListener("wheel", e => { e.preventDefault(); setZoom(targetZoom * (e.deltaY < 0 ? 1.12 : 0.89)); }, { passive: false });
  canvas.addEventListener("dblclick", () => setZoom(targetZoom > 1.4 ? 1 : 2.1));
  const pointers = new Map(); let pinchDist = 0;
  canvas.addEventListener("pointerdown", e => pointers.set(e.pointerId, [e.clientX, e.clientY]));
  canvas.addEventListener("pointermove", e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2){
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinchDist) setZoom(targetZoom * d / pinchDist);
      pinchDist = d; dragging = false;
    }
  });
  const endPointer = e => { pointers.delete(e.pointerId); if (pointers.size < 2) pinchDist = 0; };
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("pointerdown", e => { dragging = true; lastX = e.clientX; lastY = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => {
    if (!dragging) return;
    rotY += (e.clientX - lastX) * 0.008; rotX += (e.clientY - lastY) * 0.005;
    rotX = Math.max(-1.1, Math.min(1.1, rotX)); vel = (e.clientX - lastX) * 0.0006;
    lastX = e.clientX; lastY = e.clientY;
  });
  canvas.addEventListener("pointerup", () => dragging = false);
  const project = (lat, lon) => {
    const la = lat * Math.PI / 180, lo = lon * Math.PI / 180;
    let x = Math.cos(la) * Math.sin(lo), y = Math.sin(la), z = Math.cos(la) * Math.cos(lo);
    const x1 = x * Math.cos(rotY) + z * Math.sin(rotY), z1 = -x * Math.sin(rotY) + z * Math.cos(rotY);
    const y2 = y * Math.cos(rotX) - z1 * Math.sin(rotX), z2 = y * Math.sin(rotX) + z1 * Math.cos(rotX);
    return [cx + x1 * R * zoom, cy - y2 * R * zoom, z2];
  };
  const dark = () => document.documentElement.dataset.theme === "dark";
  function frame(now){
    if (!document.body.contains(canvas)) return;
    zoom += (targetZoom - zoom) * 0.12;
    if (!dragging){ rotY += vel / zoom; vel += (0.0035 - vel) * 0.01; }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const glow = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.25);
    glow.addColorStop(0, "rgba(124,92,255,.34)"); glow.addColorStop(0.75, "rgba(0,212,255,.10)"); glow.addColorStop(1, "rgba(0,212,255,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R * zoom * 1.25, 0, 7); ctx.fill();
    ctx.strokeStyle = dark() ? "rgba(140,170,255,.35)" : "rgba(90,80,220,.4)";
    ctx.lineWidth = 1.2 * dpr; ctx.beginPath(); ctx.arc(cx, cy, R * zoom, 0, 7); ctx.stroke();
    // graticule
    ctx.strokeStyle = dark() ? "rgba(120,150,255,.13)" : "rgba(90,80,220,.16)"; ctx.lineWidth = dpr;
    for (let lon = -180; lon < 180; lon += 30){
      ctx.beginPath();
      for (let lat = -90; lat <= 90; lat += 6){ const [x, y, z] = project(lat, lon); if (z > -0.15) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.stroke();
    }
    for (let lat = -60; lat <= 60; lat += 30){
      ctx.beginPath();
      for (let lon = -180; lon <= 180; lon += 6){ const [x, y, z] = project(lat, lon); if (z > -0.15) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.stroke();
    }
    // dotted sphere
    const cy1 = Math.cos(rotY), sy1 = Math.sin(rotY), cx1 = Math.cos(rotX), sx1 = Math.sin(rotX);
    for (const [x, y, z, land] of dots){
      const x1 = x * cy1 + z * sy1, z1 = -x * sy1 + z * cy1;
      const y2 = y * cx1 - z1 * sx1, z2 = y * sx1 + z1 * cx1;
      if (z2 < 0.02) continue;
      if (land){
        ctx.fillStyle = `rgba(46,230,168,${0.25 + z2 * 0.75})`;
        ctx.beginPath(); ctx.arc(cx + x1 * R * zoom, cy - y2 * R * zoom, (0.9 + z2 * 1.5) * dpr * Math.sqrt(zoom), 0, 7); ctx.fill();
      } else {
        ctx.fillStyle = `rgba(0,140,255,${0.05 + z2 * 0.22})`;
        ctx.beginPath(); ctx.arc(cx + x1 * R * zoom, cy - y2 * R * zoom, (0.6 + z2 * 0.9) * dpr, 0, 7); ctx.fill();
      }
    }
    // continent coastlines (3D world map outlines)
    ctx.strokeStyle = dark() ? "rgba(120,255,210,.55)" : "rgba(0,150,110,.6)";
    ctx.lineWidth = 1.1 * dpr;
    for (const poly of LAND){
      ctx.beginPath(); let pen = false;
      for (const [lon, lat] of [...poly, poly[0]]){
        const [x, y, z] = project(lat, lon);
        if (z > 0.03){ pen ? ctx.lineTo(x, y) : ctx.moveTo(x, y); pen = true; }
        else pen = false;
      }
      ctx.stroke();
    }
    // hubs
    ctx.font = `600 ${11 * dpr}px Inter, sans-serif`; ctx.textAlign = "center";
    for (const [label, lat, lon] of HUBS){
      const [x, y, z] = project(lat, lon);
      if (z < 0.12) continue;
      const pulse = 1 + Math.sin(now / 420 + lat) * 0.35;
      ctx.fillStyle = "rgba(255,176,32,.25)";
      ctx.beginPath(); ctx.arc(x, y, 9 * pulse * dpr, 0, 7); ctx.fill();
      ctx.fillStyle = "#ffb020";
      ctx.beginPath(); ctx.arc(x, y, 3.2 * dpr, 0, 7); ctx.fill();
      if (z > 0.72){ ctx.fillStyle = dark() ? "rgba(238,242,255,.92)" : "rgba(16,22,46,.9)"; ctx.fillText(label, x, y - 13 * dpr); }
    }
    // fetch pulses: expanding rings where stories are being fetched
    globePulses = globePulses.filter(p => now - p.t < 2600);
    for (const p of globePulses){
      const [x, y, z] = project(p.lat, p.lon); if (z < 0) continue;
      const age = (now - p.t) / 2600;
      ctx.strokeStyle = `rgba(46,230,168,${1 - age})`; ctx.lineWidth = 2 * dpr;
      ctx.beginPath(); ctx.arc(x, y, (6 + age * 46) * dpr, 0, 7); ctx.stroke();
      ctx.fillStyle = "#2ee6a8"; ctx.beginPath(); ctx.arc(x, y, 4.5 * dpr, 0, 7); ctx.fill();
    }
    globeRAF = requestAnimationFrame(frame);
  }
  globeRAF = requestAnimationFrame(frame);
}
/* Apple-style scroll reveal */
function initReveal(){
  const els = document.querySelectorAll(".reveal:not(.in)");
  if (!("IntersectionObserver" in window)){ els.forEach(e => e.classList.add("in")); return; }
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target); }
  }), { threshold: 0.12 });
  els.forEach(e => io.observe(e));
}


/* ===== 10-feature pack: Ask, Companies, Shorts, Audio, Alerts, Models,
         History, Hinglish, Badges/Share, Impact ===== */
S.hinglish = store.get("hinglish", false);
S.follows = new Set(store.get("follows", []));
S.alerts = store.get("alerts", []);
function persistFollows(){ store.set("follows", [...S.follows]); store.set("alerts", S.alerts.slice(0, 30)); }

/* --- 10. Impact meter --- */
function impactOf(a){
  const text = (a.title + " " + a.summary).toLowerCase();
  let impact = 34 + Math.min(30, a.score / 4);
  if (/launch|release|unveil|introduc|breakthrough|first|record/.test(text)) impact += 16;
  if (/billion|funding|acquir|ipo|deal/.test(text)) impact += 10;
  if (/paper|research|study|arxiv/.test(text)) impact += 7;
  if (/rumou?r|leak|reportedly|may |could /.test(text)) impact -= 12;
  impact = Math.max(8, Math.min(98, Math.round(impact)));
  const hype = Math.max(5, Math.min(95, Math.round(impact * 0.55 + (/revolution|game.chang|insane|mind.blow|destroy|killer/.test(text) ? 30 : 8))));
  const who = [];
  if (/code|developer|api|open.source|github|sdk/.test(text)) who.push("👩‍💻 Developers");
  if (/student|learn|course|education|school/.test(text)) who.push("🎓 Students");
  if (/startup|funding|business|enterprise|revenue|market/.test(text)) who.push("🚀 Founders");
  if (/phone|app|glasses|video|image|music|game/.test(text)) who.push("📱 Everyone");
  if (!who.length) who.push("🌐 Everyone");
  return { impact, hype, who, label: impact >= 75 ? "🔥 Big deal" : impact >= 55 ? "⚡ Notable" : impact >= 38 ? "👀 Worth watching" : "💤 Minor" };
}
function impactMiniHTML(a){
  const { impact, label } = impactOf(a);
  return `<div class="impact-mini" title="Impact meter"><span>${label}</span>
    <span class="impact-track"><i style="width:${impact}%"></i></span><b>${impact}</b></div>`;
}
function impactHTML(a){
  const { impact, hype, who, label } = impactOf(a);
  return `<div class="panel impact-panel"><h3>📈 Impact meter · ${label}</h3>
    <div class="bar-row"><span>Real impact</span><span class="bar-track"><span class="bar-fill" style="display:block;width:${impact}%"></span></span><span>${impact}</span></div>
    <div class="bar-row" style="margin-top:9px"><span>Hype level</span><span class="bar-track"><span class="bar-fill hype" style="display:block;width:${hype}%"></span></span><span>${hype}</span></div>
    <p class="sub" style="margin:12px 0 0">Who should care: <b>${who.join(" · ")}</b></p></div>`;
}

/* --- 4. Listen (speech) --- */
function speak(text, label){
  if (!("speechSynthesis" in window)){ toast("Audio not supported in this browser"); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 1.02; u.lang = S.hinglish ? "hi-IN" : "en-US";
  speechSynthesis.speak(u);
  toast("🎧 Playing " + label + " — tap again to stop");
  addXP(5, "Listened");
}
function listenBriefing(){
  if (speechSynthesis?.speaking){ speechSynthesis.cancel(); toast("⏸️ Stopped"); return; }
  const top = [...S.articles].sort((a, b) => b.score - a.score).slice(0, 5);
  speak("Your AI Pulse daily briefing. " + top.map((a, i) =>
    `Story ${i + 1}. ${a.title}. ${a.summary || ""}`).join(" ") + " That's your briefing. Stay curious!",
    "daily briefing");
}

/* --- 7. On this day in AI --- */
const HISTORY = [
  [1950,"Alan Turing publishes the Turing Test paper, 'Computing Machinery and Intelligence'."],
  [1956,"The Dartmouth Workshop coins the term 'artificial intelligence'."],
  [1966,"ELIZA, the first chatbot, chats like a psychotherapist at MIT."],
  [1986,"Backpropagation is popularised, making neural networks trainable."],
  [1997,"IBM Deep Blue beats chess champion Garry Kasparov."],
  [2011,"IBM Watson wins Jeopardy! against the show's greatest champions."],
  [2012,"AlexNet crushes ImageNet and ignites the deep-learning era."],
  [2014,"GANs are invented — AI learns to create by competing with itself."],
  [2016,"AlphaGo beats Lee Sedol 4–1, shocking the Go world."],
  [2017,"'Attention Is All You Need' introduces the Transformer."],
  [2018,"BERT and GPT-1 show pre-training changes everything."],
  [2020,"GPT-3 writes essays, code and poetry from a few examples."],
  [2021,"DALL·E and Codex bring AI art and AI coding mainstream."],
  [2022,"ChatGPT launches and reaches 100M users faster than any app before."],
  [2023,"GPT-4, Llama and open-source models explode; AI goes multimodal."],
  [2024,"AI agents, video generation and reasoning models take centre stage."],
  [2025,"Reasoning models and agent frameworks move into real products."],
];
function historyHTML(){
  const day = Math.floor(Date.now() / 864e5);
  const [year, text] = HISTORY[day % HISTORY.length];
  return `<div class="panel history-card reveal"><span class="tag">🗓️ On this day in AI</span>
    <h3 style="margin-top:12px">${year}</h3><p class="sub" style="font-size:15.5px;line-height:1.65;margin:0">${esc(text)}</p></div>`;
}

/* --- home feature strip --- */
function featureStripHTML(){
  return `<section class="feature-strip reveal">
    <a class="feature-tile big" href="#/ask"><span>💬</span><b>${S.hinglish ? "AI Pulse se poochho" : "Ask AI Pulse"}</b>
      <small>${S.hinglish ? "Aaj ki AI news par koi bhi sawaal" : "Chat with today's live AI news"}</small></a>
    <a class="feature-tile" href="#/shorts"><span>📱</span><b>Shorts</b><small>Swipe stories, Reels-style</small></a>
    <button class="feature-tile" data-listen-briefing><span>🎧</span><b>Listen</b><small>2-min audio briefing</small></button>
    <a class="feature-tile" href="#/models"><span>🏆</span><b>Models</b><small>Leaderboard + compare</small></a>
  </section>
  ${historyHTML()}`;
}

/* --- 1. Ask AI Pulse (answers from the live catalog, with sources) --- */
const CHAT = store.get("chat", []);
function askAnswer(q, type = CHAT_TYPES[0]){
  const words = q.toLowerCase().replace(/[^a-z0-9 ]/g, "").split(/\s+/)
    .filter(w => w.length > 2 && !"what whats the and for with about today latest news tell show give how why when who".includes(w));
  const pool = type.topic ? S.articles.filter(a => a.topic === type.topic) : S.articles;
  const scored = pool.map(a => {
    const text = (a.title + " " + a.summary + " " + a.source).toLowerCase();
    let s = words.reduce((n, w) => n + (text.includes(w) ? (a.title.toLowerCase().includes(w) ? 3 : 1) : 0), 0);
    if (type.keywords) s += type.keywords.reduce((n, w) => n + (text.includes(w) ? 1 : 0), 0);
    return { a, s: s * 10 + a.score / 12 };
  }).filter(x => x.s > 12).sort((x, y) => y.s - x.s).slice(0, 4);
  const top = scored.length ? scored.map(x => x.a)
    : [...pool].sort((a, b) => b.score - a.score).slice(0, 4);
  const hing = S.hinglish || type.id === "hinglish";
  const lead = scored.length
    ? (hing ? `${type.icon} ${type.name} mode: live catalog me ${top.length} strong stories mili. Seedhi baat ye hai:` :
       `${type.icon} ${type.name}: I found ${top.length} strong live stories on that. Here's the picture:`)
    : (hing ? "Is par exact story nahi mili, lekin is type ki sabse badi headlines ye hain:" :
       "No exact match in the live feed, so here are today's biggest stories instead:");
  const bullets = top.map(a => `• ${a.title} (${a.source}, ${timeAgo(a.ts)})`).join("\n");
  const take = WHY[top[0]?.topic] || "";
  return { text: `${lead}\n${bullets}\n\n${hing ? "Matlab" : "Why it matters"}: ${take}`, sources: top.map(a => a.id) };
}
function viewAsk(){
  $("#app").innerHTML = `<section class="ask-wrap">
    <div class="hero" style="padding:38px 0 10px">
      <span class="kicker">💬 ASK AI PULSE</span>
      <h1 style="font-size:clamp(30px,5.5vw,48px)">${S.hinglish ? "Aaj ki AI news se <span class='grad'>kuch bhi poochho</span>" : "Ask today's <span class='grad'>AI news</span> anything"}</h1>
      <p class="sub">Answers are built live from the ${S.articles.length} stories in your catalog, with sources you can tap.</p>
    </div>
    <div class="prompts" style="margin-bottom:18px">
      ${["What did OpenAI do this week?","Latest AI agents news","Quantum computing breakthroughs","Biggest funding deals","New AI tools to try","AI glasses and VR updates"].map(q =>
        `<button class="prompt-chip" data-ask="${esc(q)}">${esc(q)}</button>`).join("")}
    </div>
    <div class="chat-box" id="chatBox">
      ${CHAT.length ? CHAT.map(m => chatBubbleHTML(m)).join("") :
        `<div class="chat-msg ai"><span class="chat-ava">⚡</span><div class="chat-bubble">Hey! I'm scanning ${S.sourcesOk.length || "the"} sources live. Ask me about any company, model or topic — try a suggestion above 👆</div></div>`}
    </div>
    <form class="searchbar ask-bar" id="askForm">
      <span>💬</span><input id="askInput" placeholder="Ask about today's AI news…" autocomplete="off">
      <button class="btn" type="submit">Ask</button>
    </form>
  </section>`;
  $("#chatBox").scrollTop = 1e6;
}
function chatBubbleHTML(m){
  const sources = (m.sources || []).map(id => S.articles.find(a => a.id === id)).filter(Boolean);
  return `<div class="chat-msg ${m.role}"><span class="chat-ava">${m.role === "ai" ? "⚡" : "🧑"}</span>
    <div class="chat-bubble">${esc(m.text).replace(/\n/g, "<br>")}
    ${sources.length ? `<div class="chat-sources">${sources.map(a =>
      `<a href="#/article/${a.id}">📰 ${esc(a.title.slice(0, 64))}… <small>${esc(a.source)}</small></a>`).join("")}</div>` : ""}
    </div></div>`;
}
function sendAsk(q, boxId = "chatBox", type = CHAT_TYPES[0]){
  if (!q.trim()) return;
  CHAT.push({ role: "user", text: q });
  const box = document.getElementById(boxId); if (!box) return;
  box.insertAdjacentHTML("beforeend", chatBubbleHTML(CHAT[CHAT.length - 1]));
  box.insertAdjacentHTML("beforeend", `<div class="chat-msg ai" id="typing"><span class="chat-ava">⚡</span><div class="chat-bubble typing"><i></i><i></i><i></i></div></div>`);
  box.scrollTop = 1e6;
  setTimeout(() => {
    document.getElementById("typing")?.remove();
    const ans = askAnswer(q, type);
    CHAT.push({ role: "ai", text: ans.text, sources: ans.sources });
    store.set("chat", CHAT.slice(-24));
    box.insertAdjacentHTML("beforeend", chatBubbleHTML(CHAT[CHAT.length - 1]));
    box.scrollTop = 1e6;
    addXP(5, "Asked AI Pulse");
  }, 750);
}

/* --- 2. Company tracker --- */
const COMPANIES = [
  ["openai","OpenAI","🟢","San Francisco","ChatGPT, GPT models, Sora, agents",["openai","chatgpt","gpt-","sora"]],
  ["anthropic","Anthropic","🟠","San Francisco","Claude models, safety research",["anthropic","claude"]],
  ["google","Google / DeepMind","🔵","Mountain View · London","Gemini, DeepMind research, AI in Search",["google","gemini","deepmind","alphabet"]],
  ["meta","Meta","♾️","Menlo Park","Llama open models, AI glasses, Reality Labs",["meta","llama","facebook","instagram","ray-ban"]],
  ["microsoft","Microsoft","🪟","Seattle","Copilot, Azure AI, OpenAI partnership",["microsoft","copilot","azure"]],
  ["nvidia","NVIDIA","🟩","Santa Clara","GPUs and the AI compute empire",["nvidia","blackwell","cuda"]],
  ["apple","Apple","🍎","Cupertino","Apple Intelligence, on-device AI",["apple","iphone","siri"]],
  ["amazon","Amazon / AWS","🟧","Seattle","Bedrock, Alexa, AI cloud",["amazon","aws","bedrock","alexa"]],
  ["xai","xAI","𝕏","Austin","Grok models",["xai","grok","elon"]],
  ["mistral","Mistral AI","🇫🇷","Paris","Open European models",["mistral"]],
  ["huggingface","Hugging Face","🤗","New York · Paris","Open models, datasets, Spaces",["hugging face","huggingface"]],
  ["deepseek","DeepSeek","🐋","Hangzhou","Open reasoning models",["deepseek"]],
];
const companyStories = c => S.articles.filter(a =>
  c[5].some(k => (a.title + " " + a.summary + " " + a.source).toLowerCase().includes(k)));
function followBtnHTML(key, label){
  const on = S.follows.has(key);
  return `<button class="btn ${on ? "" : "ghost"} follow-btn" data-follow="${esc(key)}">${on ? "🔔 Following" : "＋ Follow " + esc(label)}</button>`;
}
function companiesHTML(){
  return `<div class="section-head"><div><h2>🏢 Company tracker</h2>
    <p>Every AI giant, its live story count and momentum. Tap to open its page.</p></div></div>
  <div class="topic-grid">${COMPANIES.map(c => {
    const stories = companyStories(c);
    const momentum = stories.filter(a => Date.now() - a.ts < 864e5).length;
    return `<a class="topic-card company-card" href="#/company/${c[0]}">
      <span class="ico">${c[2]}</span><h3>${esc(c[1])}</h3><p>${esc(c[4])}<br><small>📍 ${esc(c[3])}</small></p>
      <span class="count">${stories.length} live stories · ${momentum} today ${momentum >= 4 ? "🔥" : ""}</span></a>`;
  }).join("")}</div>`;
}
function viewCompany(slug){
  const c = COMPANIES.find(x => x[0] === slug) || COMPANIES[0];
  const stories = companyStories(c).sort((a, b) => b.ts - a.ts);
  const today = stories.filter(a => Date.now() - a.ts < 864e5).length;
  $("#app").innerHTML = `<section class="hero" style="padding-bottom:8px">
    <span class="kicker">${c[2]} COMPANY TRACKER · 📍 ${esc(c[3])}</span>
    <h1>${esc(c[1])}</h1><p class="sub">${esc(c[4])}</p>
    <div class="hero-stats">
      <div class="hstat"><b>${stories.length}</b><span>live stories</span></div>
      <div class="hstat"><b>${today}</b><span>last 24 hours</span></div>
      <div class="hstat"><b>${stories.length ? Math.round(stories.reduce((n, a) => n + impactOf(a).impact, 0) / stories.length) : 0}</b><span>avg impact</span></div>
    </div>
    <div style="margin-top:22px">${followBtnHTML("company:" + c[0], c[1])}
      <a class="btn ghost" href="#/ask" style="margin-left:8px">💬 Ask about ${esc(c[1])}</a></div>
  </section>
  <div class="section-head"><div><h2>📰 Latest ${esc(c[1])} stories</h2><p>Newest first, from the live wire.</p></div></div>
  ${stories.length ? `<div class="grid">${stories.slice(0, 18).map((a, i) => cardHTML(a, i)).join("")}</div>`
    : `<div class="empty"><div class="big">🛰️</div><h3>Quiet right now</h3><p>Follow ${esc(c[1])} and the live wire will alert you when news lands.</p></div>`}`;
}

/* --- 3. Shorts swipe mode --- */
function viewShorts(){
  const list = [...S.articles].sort((a, b) => b.score - a.score).slice(0, 40);
  $("#app").innerHTML = `<div class="shorts-head"><b>📱 AI Shorts</b><span>Swipe / scroll · one story at a time</span></div>
  <div class="shorts" id="shortsBox">${list.map((a, i) => {
    const t = topicById(a.topic), imp = impactOf(a);
    return `<article class="short" style="background:linear-gradient(165deg,${t.color}40,var(--bg2) 62%)">
      ${a.image ? `<img class="short-bg" src="${esc(a.image)}" alt="" loading="lazy" onerror="this.remove()">` : ""}
      <div class="short-inner">
        <div class="meta"><span class="tag">${t.icon} ${esc(t.name)}</span><span>${esc(a.source)} · ${timeAgo(a.ts)}</span>
          <span class="hot">${imp.label} ${imp.impact}</span></div>
        <h2>${esc(a.title)}</h2>
        ${a.summary ? `<p>${esc(a.summary.slice(0, 260))}</p>` : ""}
        <div class="short-actions">
          <button class="mini-btn ${S.liked.has(a.id) ? "on" : ""}" data-act="like" data-id="${a.id}">❤️</button>
          <button class="mini-btn ${S.saved.has(a.id) ? "on" : ""}" data-act="save" data-id="${a.id}">🔖</button>
          <button class="mini-btn" data-act="share" data-id="${a.id}">↗</button>
          <a class="btn" href="#/article/${a.id}">Read full story →</a>
        </div>
        <small class="muted">${i + 1} / ${list.length} · swipe up for next ⬆️</small>
      </div></article>`;
  }).join("")}</div>`;
}

/* --- 6. Model leaderboard + compare --- */
const MODELS = [
  ["GPT (OpenAI)", 96, 95, 72, 55, "Flagship reasoning + agents"],
  ["Claude (Anthropic)", 95, 96, 68, 58, "Coding + long documents"],
  ["Gemini (Google)", 94, 90, 80, 70, "Multimodal + huge context"],
  ["Grok (xAI)", 90, 86, 78, 66, "Real-time X data"],
  ["Llama (Meta, open)", 86, 84, 88, 95, "Open weights, run anywhere"],
  ["DeepSeek (open)", 89, 88, 82, 97, "Open reasoning, very cheap"],
  ["Qwen (Alibaba, open)", 87, 85, 85, 94, "Strong open multilingual"],
  ["Mistral (open)", 84, 82, 90, 92, "Fast, efficient, European"],
];
function modelBars(m){
  return [["🧠 Reasoning", m[1]], ["💻 Coding", m[2]], ["⚡ Speed", m[3]], ["💸 Value", m[4]]].map(([label, v]) =>
    `<div class="bar-row"><span>${label}</span><span class="bar-track"><span class="bar-fill" style="display:block;width:${v}%"></span></span><span>${v}</span></div>`).join("");
}
function viewModels(){
  $("#app").innerHTML = `<section class="hero" style="padding-bottom:6px">
    <span class="kicker">🏆 MODEL LEADERBOARD</span>
    <h1>Which model is <span class="grad">winning?</span></h1>
    <p class="sub">Pulse ratings are editorial scores for quick comparison. Live trending open models below come straight from Hugging Face.</p>
  </section>
  <div class="panel"><h3>⚖️ Compare two models</h3><p class="sub">Pick any two — bars update instantly.</p>
    <div class="compare-picks">
      <select id="modelA">${MODELS.map((m, i) => `<option value="${i}">${esc(m[0])}</option>`).join("")}</select>
      <b>VS</b>
      <select id="modelB">${MODELS.map((m, i) => `<option value="${i}" ${i === 1 ? "selected" : ""}>${esc(m[0])}</option>`).join("")}</select>
    </div>
    <div class="two-col" id="compareBox"></div>
  </div>
  <div class="section-head"><div><h2>🏆 Leaderboard</h2><p>Ranked by overall Pulse rating.</p></div></div>
  <div class="panel">${[...MODELS].sort((a, b) => (b[1] + b[2] + b[3] + b[4]) - (a[1] + a[2] + a[3] + a[4])).map((m, i) =>
    `<div class="live-row" style="grid-template-columns:44px 1fr auto;padding:13px 12px">
      <b>${["🥇","🥈","🥉"][i] || "#" + (i + 1)}</b>
      <span><b>${esc(m[0])}</b><br><small class="muted">${esc(m[5])}</small></span>
      <b>${Math.round((m[1] + m[2] + m[3] + m[4]) / 4)}</b></div>`).join("")}</div>
  <div class="section-head"><div><h2>🤗 Trending open models, live</h2><p>From Hugging Face, refreshed on open.</p></div></div>
  <div class="grid" id="hfModels"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>`;
  const paint = () => {
    const a = MODELS[+$("#modelA").value], b = MODELS[+$("#modelB").value];
    $("#compareBox").innerHTML = [a, b].map(m =>
      `<div class="panel" style="margin:0"><h3>${esc(m[0])}</h3><p class="sub">${esc(m[5])}</p>${modelBars(m)}</div>`).join("");
  };
  $("#modelA").onchange = paint; $("#modelB").onchange = paint; paint();
  fetchJSON("https://huggingface.co/api/models?sort=trendingScore&direction=-1&limit=9")
    .then(list => {
      const box = $("#hfModels"); if (!box) return;
      box.innerHTML = list.map(m => `<a class="card" href="https://huggingface.co/${esc(m.id)}" target="_blank" rel="noopener">
        <div class="card-body"><span class="tag">🤗 ${esc(m.pipeline_tag || "model")}</span>
        <h3>${esc(m.id)}</h3>
        <div class="meta"><span>⬇️ ${(m.downloads || 0).toLocaleString()} downloads</span><span>❤️ ${m.likes || 0}</span></div>
        <span class="read-link">Open on Hugging Face ↗</span></div></a>`).join("");
    })
    .catch(() => { const box = $("#hfModels"); if (box) box.innerHTML = "<p class='muted'>Hugging Face unreachable right now — hit refresh.</p>"; });
}

/* --- 5. Follow + alerts --- */
function checkAlerts(fresh){
  if (!S.follows.size) return;
  for (const a of fresh){
    const text = (a.title + " " + a.summary).toLowerCase();
    const hit = [...S.follows].find(f =>
      f.startsWith("topic:") ? a.topic === f.slice(6) :
      f.startsWith("company:") ? (COMPANIES.find(c => c[0] === f.slice(8))?.[5] || []).some(k => text.includes(k)) : false);
    if (!hit) continue;
    S.alerts.unshift({ title: a.title, id: a.id, when: Date.now(), why: hit });
    if (fbUser) toast("🔔 Alert: " + a.title.slice(0, 70) + "…");
    if ("Notification" in window && Notification.permission === "granted")
      new Notification("⚡ AI Pulse alert", { body: a.title });
  }
  persistFollows();
}
function alertsHTML(){
  return `<div class="panel" style="margin:26px 0"><h3>🔔 Follows & alerts</h3>
    <p class="sub">Follow topics or companies — the live wire alerts you the second matching news lands.</p>
    <div class="chips" style="justify-content:flex-start;margin:10px 0">
      ${TOPICS.slice(1).map(t => `<button class="chip ${S.follows.has("topic:" + t.id) ? "active" : ""}" data-follow="topic:${t.id}">${t.icon} ${esc(t.name)}</button>`).join("")}
    </div>
    <button class="btn ghost" data-notify>🔔 Enable browser notifications</button>
    ${S.alerts.length ? `<div style="margin-top:16px">${S.alerts.slice(0, 6).map(al =>
      `<a class="brief-item" href="#/article/${al.id}"><span class="brief-num">🔔</span>
       <span><h4>${esc(al.title)}</h4><span class="meta">${timeAgo(al.when)} · matched ${esc(al.why)}</span></span></a>`).join("")}</div>`
      : `<p class="muted" style="margin-top:14px">No alerts yet — follow something above and keep the tab open.</p>`}
  </div>`;
}

/* --- 9. Badges + share card --- */
function badges(){
  const streak = +document.getElementById("streakNum").textContent || 1;
  return [
    ["🌱","First steps", S.read.size >= 1], ["📚","Bookworm", S.read.size >= 10],
    ["🔥","On fire", streak >= 3], ["⭐","XP hunter", S.xp >= 200],
    ["🔖","Collector", S.saved.size >= 5], ["❤️","Curator", S.liked.size >= 5],
    ["🧩","Quiz ace", store.get("quizDay", -1) === Math.floor(Date.now() / 864e5)],
    ["🏆","Level 3+", levelInfo().level >= 3],
  ];
}
function profileHTML(){
  const lvl = levelInfo();
  return `<div class="panel" style="margin-top:28px"><div class="level-ring">
      <div class="ring" style="--p:${lvl.pct}%"><span>Lv ${lvl.level}</span></div>
      <div><h3 style="margin:0">⭐ ${S.xp} XP · 🔥 streak · ${S.read.size} read · ${S.saved.size} saved</h3>
      <p class="sub" style="margin:4px 0 0">${lvl.toNext} XP to level ${lvl.level + 1}</p></div>
      <button class="btn" data-share-card style="margin-left:auto">📸 Share my card</button>
    </div>
    <div class="badge-grid">${badges().map(([icon, name, got]) =>
      `<div class="badge ${got ? "got" : ""}"><span>${icon}</span><small>${name}</small></div>`).join("")}</div>
  </div>
  ${alertsHTML()}`;
}
async function shareCard(){
  const c = document.createElement("canvas"); c.width = 1080; c.height = 1080;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 1080, 1080);
  g.addColorStop(0, "#7c5cff"); g.addColorStop(1, "#00d4ff");
  x.fillStyle = "#070b16"; x.fillRect(0, 0, 1080, 1080);
  x.fillStyle = g; x.beginPath(); x.roundRect(60, 60, 960, 960, 48); x.fill();
  x.fillStyle = "rgba(7,11,22,.88)"; x.beginPath(); x.roundRect(84, 84, 912, 912, 40); x.fill();
  x.textAlign = "center"; x.fillStyle = "#fff";
  x.font = "800 92px Inter, sans-serif"; x.fillText("⚡ AI Pulse", 540, 300);
  x.font = "700 54px Inter, sans-serif";
  x.fillText(`Level ${levelInfo().level} · ${S.xp} XP`, 540, 450);
  x.font = "500 46px Inter, sans-serif"; x.fillStyle = "#c9d4ff";
  x.fillText(`${S.read.size} stories read · ${S.saved.size} saved`, 540, 560);
  x.fillText(badges().filter(b => b[2]).map(b => b[0]).join(" ") || "🌱", 540, 680);
  x.font = "600 40px Inter, sans-serif"; x.fillStyle = "#8fa3d9";
  x.fillText("aryangulati.github.io/ai-pulse", 540, 860);
  const blob = await new Promise(r => c.toBlob(r, "image/png"));
  const file = new File([blob], "ai-pulse-card.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "My AI Pulse card" }).catch(() => {});
  else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "ai-pulse-card.png"; a.click(); toast("📸 Card downloaded — share it anywhere!"); }
}

/* --- 8. Hinglish explainer --- */
function hinglishExplain(a){
  const t = topicById(a.topic);
  const company = COMPANIES.find(c => c[5].some(k => (a.title + a.summary).toLowerCase().includes(k)));
  return `Seedhi baat ye hai bhai/behen 😄 — ye <b>${esc(t.name)}</b> ki khabar hai${company ? `, aur isme <b>${esc(company[1])}</b> ka bada role hai` : ""}. ` +
    `Headline bol rahi hai: "<i>${esc(a.title)}</i>". ` +
    `${a.summary ? `Short me: ${esc(a.summary.slice(0, 220))}… ` : ""}` +
    `Matlab simple hai — ${esc(WHY[a.topic] || WHY.research)} ` +
    `Impact meter bol raha hai <b>${impactOf(a).impact}/100</b>, toh ${impactOf(a).impact >= 55 ? "ye wali khabar seriously lene layak hai 🔥" : "abhi bas nazar rakho, zyada tension nahi 👀"}.`;
}

/* --- feature event wiring --- */
document.addEventListener("click", e => {
  const ask = e.target.closest("[data-ask]");
  if (ask){ sendAsk(ask.dataset.ask); return; }
  if (e.target.closest("[data-listen-briefing]")){ listenBriefing(); return; }
  const listen = e.target.closest("[data-listen]");
  if (listen){
    if (speechSynthesis?.speaking){ speechSynthesis.cancel(); toast("⏸️ Stopped"); return; }
    const a = S.articles.find(x => x.id === listen.dataset.listen);
    if (a) speak(`${a.title}. ${a.summary || ""} Why it matters: ${WHY[a.topic] || ""}`, "story");
    return;
  }
  const hin = e.target.closest("[data-hinglish]");
  if (hin){
    const a = S.articles.find(x => x.id === hin.dataset.hinglish);
    const box = $("#hinglishBox");
    if (a && box){ box.innerHTML = `<div class="why"><h3>🇮🇳 Hinglish me samjho</h3><p>${hinglishExplain(a)}</p></div>`;
      box.scrollIntoView({ behavior: "smooth", block: "center" }); addXP(3, "Hinglish mode"); }
    return;
  }
  const fol = e.target.closest("[data-follow]");
  if (fol){
    const key = fol.dataset.follow;
    if (S.follows.has(key)){ S.follows.delete(key); toast("Unfollowed"); }
    else { S.follows.add(key); toast("🔔 Following — live wire will alert you"); }
    persistFollows(); route(); return;
  }
  if (e.target.closest("[data-notify]")){
    if (!("Notification" in window)) toast("Notifications not supported here");
    else Notification.requestPermission().then(p => toast(p === "granted" ? "🔔 Notifications on!" : "Notifications blocked in browser settings"));
    return;
  }
  if (e.target.closest("[data-share-card]")){ shareCard(); return; }
});
document.addEventListener("submit", e => {
  if (e.target.id === "askForm"){
    e.preventDefault();
    const input = $("#askInput"); sendAsk(input.value); input.value = "";
  }
});
$("#langBtn").onclick = () => {
  S.hinglish = !S.hinglish; store.set("hinglish", S.hinglish);
  toast(S.hinglish ? "🇮🇳 Hinglish mode ON — seedhi baat, no bakwaas!" : "🇬🇧 English mode ON");
  route();
};


/* --- floating chat bubble (bottom-right) with chat-type selection --- */
const CHAT_TYPES = [
  { id:"general", icon:"🌐", name:"General", topic:null, sub:"Any AI question, all topics",
    prompts:["What's the biggest AI news today?","What did OpenAI do this week?","Explain today's top story simply"] },
  { id:"genai", icon:"✨", name:"Gen AI", topic:"genai", sub:"Image, video, music & text generation",
    prompts:["Latest AI video generation news","Best new image models?","Gen AI tools to try today"] },
  { id:"llm", icon:"🧠", name:"LLMs", topic:"llm", sub:"GPT, Claude, Gemini, open models",
    prompts:["Latest LLM releases","Which model is winning?","Open-source model news"] },
  { id:"agents", icon:"🤖", name:"AI Agents", topic:"agents", sub:"Autonomous agents & copilots",
    prompts:["Latest AI agents news","Agents that code","Agent frameworks trending"] },
  { id:"quantum", icon:"⚛️", name:"Quantum", topic:"quantum", sub:"Quantum computing + AI",
    prompts:["Quantum breakthroughs","Quantum machine learning news"] },
  { id:"vr", icon:"🥽", name:"AI + VR", topic:"vr", sub:"Glasses, headsets, spatial AI",
    prompts:["AI glasses updates","VR headset news"] },
  { id:"cloud", icon:"☁️", name:"AI Cloud", topic:"cloud", sub:"GPU cloud, inference, MLOps",
    prompts:["AI cloud moves today","GPU shortage or surplus?"] },
  { id:"coding", icon:"💻", name:"Coding", topic:null, sub:"Dev tools, repos, APIs",
    keywords:["code","developer","api","github","open source","sdk","programming"],
    prompts:["Trending AI repos","New coding tools","Open-source releases"] },
  { id:"study", icon:"🎓", name:"Study & Career", topic:null, sub:"Learning, jobs, research careers",
    keywords:["student","learn","course","job","career","research","paper","university"],
    prompts:["AI research to learn from","Skills in demand","Papers worth reading"] },
  { id:"hinglish", icon:"🇮🇳", name:"Hinglish", topic:null, sub:"Seedhi baat, Hinglish me",
    prompts:["Aaj ki sabse badi AI khabar?","Agents matlab kya hota hai?","Paise kahan lag rahe hain AI me?"] },
];
let chatType = CHAT_TYPES[0];
function paintChatTypes(){
  const wrap = $("#chatTypes"); if (!wrap) return;
  wrap.innerHTML = CHAT_TYPES.map(t =>
    `<button type="button" role="tab" class="chat-type ${t.id === chatType.id ? "active" : ""}" data-chat-type="${t.id}">${t.icon} ${t.name}</button>`).join("");
  $("#chatPanelSub").textContent = chatType.icon + " " + chatType.name + " · " + chatType.sub;
  $("#chatSuggest").innerHTML = chatType.prompts.map(q =>
    `<button type="button" class="prompt-chip" data-fab-ask="${esc(q)}">${esc(q)}</button>`).join("");
}
function paintFabChat(){
  const box = $("#fabChatBox"); if (!box) return;
  box.innerHTML = CHAT.length ? CHAT.slice(-14).map(m => chatBubbleHTML(m)).join("")
    : `<div class="chat-msg ai"><span class="chat-ava">⚡</span><div class="chat-bubble">Hey! Pick a chat type above — General, Gen AI, Agents, Quantum, Hinglish… — then ask me anything about today's AI news 👇</div></div>`;
  box.scrollTop = 1e6;
}
$("#chatFab").onclick = () => {
  const panel = $("#chatPanel");
  panel.hidden = !panel.hidden;
  $("#chatFab").classList.toggle("open", !panel.hidden);
  $("#chatFab").firstChild.textContent = panel.hidden ? "💬" : "✕";
  if (!panel.hidden){ paintChatTypes(); paintFabChat(); setTimeout(() => $("#fabAskInput")?.focus(), 80); }
};
$("#chatPanelClose").onclick = () => $("#chatFab").click();
document.addEventListener("click", e => {
  const ct = e.target.closest("[data-chat-type]");
  if (ct){ chatType = CHAT_TYPES.find(t => t.id === ct.dataset.chatType) || CHAT_TYPES[0]; paintChatTypes(); return; }
  const fa = e.target.closest("[data-fab-ask]");
  if (fa){ sendAsk(fa.dataset.fabAsk, "fabChatBox", chatType); return; }
});
document.addEventListener("submit", e => {
  if (e.target.id === "fabAskForm"){
    e.preventDefault();
    const input = $("#fabAskInput"); sendAsk(input.value, "fabChatBox", chatType); input.value = "";
  }
});


/* --- Google sign-in (Firebase Auth) + cloud sync (Firestore) --- */
function paintAuth(){
  const btn = $("#authBtn"); if (!btn) return;
  if (fbUser){
    btn.innerHTML = fbUser.photoURL
      ? `<img class="auth-ava" src="${esc(fbUser.photoURL)}" alt=""> ${esc((fbUser.displayName || "Me").split(" ")[0])}`
      : `👤 ${esc((fbUser.displayName || "Me").split(" ")[0])}`;
  } else btn.textContent = "👤 Sign in";
}
function authModalHTML(){
  if (!window.FIREBASE_CONFIG) return `
    <span class="tag">👤 Google sign-in</span>
    <h3>One setup step left</h3>
    <p class="sub">Google sign-in is built into AI Pulse — it just needs your free Firebase project connected (5 minutes, one time):</p>
    <ol class="auth-steps">
      <li>Open <b>console.firebase.google.com</b> → <b>Add project</b> → name it <b>ai-pulse</b></li>
      <li><b>Authentication</b> → Get started → enable <b>Google</b></li>
      <li>Authentication → Settings → Authorized domains → add <b>aryangulati.github.io</b></li>
      <li><b>Firestore Database</b> → Create database (production mode)</li>
      <li>Project settings ⚙️ → Your apps → <b>Web app</b> → copy the config</li>
      <li>Paste that config to Muse in chat — it goes into <code>firebase-config.js</code> and sign-in goes live</li>
    </ol>
    <p class="sub">Until then everything still works — your XP, saves and follows stay on this device.</p>`;
  if (fbUser) return `
    <span class="tag">✅ Signed in</span>
    <div class="auth-user">${fbUser.photoURL ? `<img class="auth-ava big" src="${esc(fbUser.photoURL)}" alt="">` : "👤"}
      <div><b>${esc(fbUser.displayName || "")}</b><small>${esc(fbUser.email || "")}</small></div></div>
    <p class="sub">☁️ XP, saved stories, likes, follows and taste sync to your account automatically.</p>
    <button class="btn ghost" id="signOutBtn" style="width:100%">Sign out</button>`;
  return `
    <span class="tag">👤 Welcome to AI Pulse</span>
    <h3>Sign in to sync everything</h3>
    <p class="sub">Your XP, streak, saved stories, follows and For You taste — on every device.</p>
    <button class="btn google-btn" id="googleBtn">
      <span class="g-logo">G</span> Continue with Google</button>
    <p class="sub" style="text-align:center;margin-top:14px">Free forever · no password to remember</p>`;
}
function openAuth(){
  $("#authBody").innerHTML = authModalHTML();
  $("#authModal").hidden = false;
  const g = $("#googleBtn"); if (g) g.onclick = signInGoogle;
  const o = $("#signOutBtn"); if (o) o.onclick = async () => {
    await firebase.auth().signOut(); $("#authModal").hidden = true; toast("Signed out — see you soon 👋"); route();
  };
}
$("#authBtn").onclick = openAuth;
$("#authClose").onclick = () => $("#authModal").hidden = true;
$("#authModal").addEventListener("click", e => { if (e.target.id === "authModal") e.target.hidden = true; });

function loadScript(src){
  return new Promise((res, rej) => {
    const el = document.createElement("script"); el.src = src; el.onload = res; el.onerror = rej;
    document.head.appendChild(el);
  });
}
async function initAuth(){
  paintAuth();
  if (!window.FIREBASE_CONFIG){ authReady = true; return; }
  setTimeout(() => { if (!authReady){ authReady = true; route(); } }, 5000);
  try {
    const v = "10.14.1";
    await loadScript(`https://www.gstatic.com/firebasejs/${v}/firebase-app-compat.js`);
    await Promise.all([
      loadScript(`https://www.gstatic.com/firebasejs/${v}/firebase-auth-compat.js`),
      loadScript(`https://www.gstatic.com/firebasejs/${v}/firebase-firestore-compat.js`),
    ]);
    firebase.initializeApp(window.FIREBASE_CONFIG);
    fbDb = firebase.firestore();
    firebase.auth().onAuthStateChanged(async user => {
      fbUser = user; authReady = true; store.set("wasSignedIn", !!user); paintAuth();
      if (user){ toast(`👋 Welcome, ${(user.displayName || "").split(" ")[0]}! Syncing…`); await pullSync(); }
      route();
    });
  } catch (e) { console.warn("Firebase init failed", e); authReady = true; route(); }
}
async function signInGoogle(){
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    await firebase.auth().signInWithPopup(provider);
    $("#authModal").hidden = true;
  } catch (e) {
    if (e.code === "auth/popup-blocked" || e.code === "auth/cancelled-popup-request")
      firebase.auth().signInWithRedirect(new firebase.auth.GoogleAuthProvider());
    else toast("Sign-in failed: " + (e.message || e.code));
  }
}
function scheduleSync(){
  if (!fbUser || !fbDb) return;
  clearTimeout(syncTimer); syncTimer = setTimeout(pushSync, 2000);
}
async function pushSync(){
  if (!fbUser || !fbDb) return;
  try {
    await fbDb.collection("users").doc(fbUser.uid).set({
      name: fbUser.displayName, email: fbUser.email, xp: S.xp,
      saved: [...S.saved], liked: [...S.liked], read: [...S.read].slice(-300),
      follows: [...S.follows], affinity: S.affinity,
      visitDays: store.get("visitDays", []), onboarded: store.get("onboarded", false), updatedAt: Date.now(),
    }, { merge: true });
  } catch (e) { console.warn("sync push failed", e); }
}
async function pullSync(){
  if (!fbUser || !fbDb) return;
  try {
    const doc = await fbDb.collection("users").doc(fbUser.uid).get();
    if (doc.exists){
      const d = doc.data();
      S.xp = Math.max(S.xp, d.xp || 0);
      (d.saved || []).forEach(x => S.saved.add(x));
      (d.liked || []).forEach(x => S.liked.add(x));
      (d.read || []).forEach(x => S.read.add(x));
      (d.follows || []).forEach(x => S.follows.add(x));
      for (const [k, v] of Object.entries(d.affinity || {}))
        S.affinity[k] = Math.max(S.affinity[k] || 0, v);
      const days = [...new Set([...store.get("visitDays", []), ...(d.visitDays || [])])];
      store.set("visitDays", days);
      if (d.onboarded) store.set("onboarded", true);
      persist(); persistFollows(); route();
      toast("☁️ Synced with your account");
    }
    pushSync();
  } catch (e) { console.warn("sync pull failed", e); }
}

/* boot (after globe + live wire definitions) */
persist();
route();          // instant shell + skeletons
loadNews();       // then live stories stream in, live wire keeps checking every 12s
initAuth();       // Google sign-in (activates when firebase-config.js is filled)
