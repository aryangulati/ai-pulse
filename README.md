# ⚡ AI Pulse — Latest AI News, From All Over the Internet

**Live site: https://aryangulati.github.io/ai-pulse/**

AI Pulse is an interactive web app that finds the **latest AI news from across the
internet** and presents it as a clickable catalog. Click any story to open its
reader page, then keep exploring — Generative AI, LLMs, AI agents, AI + VR/XR,
quantum computing, AI cloud, chips, robotics, research, safety & policy,
startups and tools.

![AI Pulse](https://img.shields.io/badge/AI%20Pulse-live-7c5cff) ![No API key](https://img.shields.io/badge/API%20key-not%20needed-00d4ff) ![PWA](https://img.shields.io/badge/PWA-installable-2ee6a8)

## ✨ What it does

- **Live catalog** — stories stream in from 18 sources (below), de-duplicated,
  auto-classified into 12 topic universes, and ranked by a pulse score
  (recency × source weight × community signals). Auto-refreshes every 10 minutes.
- **Reader page** — click any card for the summary, key terms, "why it matters",
  related stories, a next-story button, adjustable text size, save / like / share,
  and a link to the full original article.
- **Explore page** — deeper findings: topic universes with live momentum bars,
  trending-word cloud from current headlines, research & papers (arXiv),
  launches/tools/money, AI flashcards, and a 5-step learning path.
- **🌍 Revolving globe** — a draggable dotted globe with glowing hubs (OpenAI/Anthropic SF, DeepMind London, Toronto, Bengaluru, Beijing…); a green pulse rings the exact place being fetched, live.
- **⚡ Live wire** — every 12 seconds AI Pulse checks the next top source in rotation (company blogs from Google, Microsoft, NVIDIA, Meta, Anthropic, Apple, AWS + the open internet), with a per-second countdown, a live check log, and new stories dropping into the catalog with a ● NEW badge. Full sweep every 5 minutes.
- **Search & filters** — instant search (`/` shortcut), topic chips with live
  counts, and Trending / Latest / For You sorting.

## 🎁 The 10-feature pack

1. **💬 Ask AI Pulse** — chat over today's live catalog, answers with tappable sources
2. **🏢 Company tracker** — OpenAI, Anthropic, Google, Meta, NVIDIA, Apple, Amazon, xAI, Mistral, Hugging Face, DeepSeek, Microsoft: live counts, momentum, timelines
3. **📱 Shorts mode** — full-screen vertical swipe stories
4. **🎧 Listen** — audio daily briefing + per-story narration (Web Speech)
5. **🔔 Follow & alerts** — follow topics/companies; live wire alerts + browser notifications
6. **🏆 Model leaderboard** — compare any two models + live trending open models from Hugging Face
7. **🗓️ On this day in AI** — a daily history card, 1950 → today
8. **🇮🇳 Hinglish mode** — toggle + "Hinglish me samjho" explainer on every story
9. **🎖️ Badges + share card** — earn badges, export a shareable PNG profile card
10. **📈 Impact meter** — real impact vs hype, and who should care, on every story

## 🔁 Built for retention

- **Daily briefing** — the 5 stories everyone will talk about today
- **🔥 Reading streak** + **⭐ XP & levels** for reading, saving and quizzes
- **🧩 Quiz of the day** — a new question daily, +20 XP
- **🎯 For You feed** — learns your topic taste from clicks, likes and saves
- **🔖 Saved library** + recently-read shelf (stored on-device, no account)
- **⚡ Trending ticker**, live counters, dark/light themes
- **📱 Installable PWA** with an offline shell for instant repeat visits

## 🛰️ Live sources (no API key, no backend)

| Source | What it brings |
|---|---|
| GDELT | Global news coverage of AI, updated every 15 minutes |
| Hacker News (Algolia) | Community-ranked stories with points & comments |
| DEV Community | Builder articles on AI / ML / LLMs |
| TechCrunch, VentureBeat, MIT News, The Verge, WIRED | Publisher AI coverage (RSS) |
| OpenAI, Google DeepMind, Hugging Face | Lab & platform announcements (RSS) |
| arXiv cs.AI / cs.LG / quant-ph | Fresh research papers, incl. quantum |
| OpenAlex + Hugging Face Daily Papers | New research, ranked by the community |
| GitHub Trending | Fastest-rising new LLM / agent / GenAI repos |

Everything runs in the browser: `index.html` + `styles.css` + `app.js`.
If every feed is unreachable, evergreen starter guides are shown instead of a
blank page.

## 🚀 Run it yourself

```bash
git clone https://github.com/aryangulati/ai-pulse.git
cd ai-pulse
python3 -m http.server 8000
# open http://localhost:8000
```

Or just fork it and enable **Settings → Pages → Deploy from branch (main, /root)**.

## 🛠️ Tech

Vanilla HTML/CSS/JS · hash routing (home / explore / reader / saved) ·
`localStorage` personalisation · service worker · zero dependencies, zero build step.

Built by [Aryan Gulati](https://github.com/aryangulati). Headlines and summaries
belong to their publishers — AI Pulse always links to the original story.
