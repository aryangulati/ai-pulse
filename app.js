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
function persist(){
  store.set("saved", [...S.saved]); store.set("liked", [...S.liked]);
  store.set("read", [...S.read].slice(-300)); store.set("affinity", S.affinity);
  store.set("xp", S.xp); store.set("font", S.font);
  document.getElementById("savedCount").textContent = S.saved.size;
  document.getElementById("xpNum").textContent = S.xp;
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
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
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
function route(){
  cancelGlobe();
  const hash = location.hash || "#/";
  document.title = "AI Pulse — Latest AI News, GenAI, LLM Agents, Quantum & More";
  document.querySelectorAll("[data-nav]").forEach(n => n.classList.remove("active"));
  const nav = hash.startsWith("#/explore") ? "explore" : hash.startsWith("#/saved") ? "saved" : "home";
  document.querySelectorAll(`[data-nav="${nav}"]`).forEach(n => n.classList.add("active"));
  if (hash.startsWith("#/article/")) viewArticle(hash.slice(10));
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
$("#bottomRefresh").onclick = () => { loadNews(true); window.scrollTo({ top: 0, behavior: "smooth" }); };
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
  navigator.serviceWorker.register("sw.js?v=5").catch(() => {});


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
    if (fresh.length && (location.hash === "#/" || location.hash === "")){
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

/* boot (after globe + live wire definitions) */
persist();
route();          // instant shell + skeletons
loadNews();       // then live stories stream in, live wire keeps checking every 12s
