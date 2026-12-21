const STORAGE_KEY = "laesespillet-v1";

const SHOP_ITEMS = [
  { emoji: "🍭", name: "Slik", price: 4 },
  { emoji: "🍦", name: "Is", price: 5 },
  { emoji: "🎈", name: "Ballon", price: 8 },
  { emoji: "🧸", name: "Bamse", price: 10 },
  { emoji: "🪁", name: "Drage", price: 12 },
  { emoji: "🎁", name: "Gave", price: 15 },
  { emoji: "🛼", name: "Rulleskøjter", price: 18 },
  { emoji: "🚀", name: "Raket", price: 20 },
  { emoji: "🐶", name: "Hvalp", price: 25 },
  { emoji: "👑", name: "Krone", price: 30 }
];

const state = {
  storyIndex: 0,
  sentenceIndex: 0,
  progress: loadProgress(),
  recognition: null,
  listening: false,
  heardBuffer: "",
  coinsThisStory: 0
};

function loadProgress() {
  const defaults = { stories: {}, coins: 0, owned: [] };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return Object.assign(defaults, JSON.parse(raw));
  } catch (e) { /* ignore */ }
  return defaults;
}

function saveProgress() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
}

function storyDone(storyId) {
  const s = state.progress.stories[storyId];
  return s ? s.done : 0;
}

function totalCoins() {
  return state.progress.coins || 0;
}

function addCoins(n) {
  state.progress.coins = totalCoins() + n;
  saveProgress();
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach(el => el.classList.remove("active"));
  document.getElementById(id).classList.add("active");
}

function route() {
  const hash = location.hash;
  const storyMatch = /^#\/historie\/(\d+)$/.exec(hash);
  if (storyMatch) {
    const index = parseInt(storyMatch[1], 10);
    if (index >= 0 && index < STORIES.length) {
      startStory(index, true);
      return;
    }
  }
  if (hash === "#/butik") {
    renderShop();
    return;
  }
  renderHome();
}

let programmaticHash = false;

function syncHash(hash) {
  if (location.hash !== hash) {
    programmaticHash = true;
    location.hash = hash;
    setTimeout(() => { programmaticHash = false; }, 0);
  }
}

window.addEventListener("hashchange", () => {
  if (!programmaticHash) route();
});

function normalize(text) {
  return text.toLowerCase().replace(/[.,!?;:"'«»()\-]/g, " ").replace(/æ/g, "ae").replace(/ø/g, "oe").replace(/å/g, "aa").split(/\s+/).filter(Boolean);
}

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[m][n];
}

function wordSimilarity(a, b) {
  if (a === b) return 1;
  const dist = levenshtein(a, b);
  return 1 - dist / Math.max(a.length, b.length);
}

function matchScore(targetText, heardText) {
  const target = normalize(targetText);
  const heard = normalize(heardText);
  if (!target.length || !heard.length) return 0;
  let matched = 0;
  let cursor = 0;
  for (const tw of target) {
    let best = 0, bestIdx = -1;
    for (let i = cursor; i < heard.length; i++) {
      const sim = wordSimilarity(tw, heard[i]);
      if (sim > best) { best = sim; bestIdx = i; }
    }
    if (best >= 0.6) {
      matched++;
      cursor = bestIdx + 1;
    }
  }
  return matched / target.length;
}

function coinsFor(score) {
  if (score >= 0.9) return 3;
  if (score >= 0.7) return 2;
  return 1;
}

function renderHome() {
  document.getElementById("total-coins").textContent = `👛 🪙 ${totalCoins()} mønter`;
  const owned = state.progress.owned || [];
  document.getElementById("owned-items").textContent =
    owned.length ? owned.join(" ") : "Ingen ting endnu — køb noget i butikken!";
  const list = document.getElementById("story-list");
  list.innerHTML = "";
  STORIES.forEach((story, i) => {
    const done = storyDone(story.id) >= story.sentences.length;
    const card = document.createElement("div");
    card.className = "story-card" + (done ? " done" : "");
    card.innerHTML = `<span>${done ? "🏆" : story.place || "📖"} ${story.title}</span>`;
    card.addEventListener("click", () => startStory(i));
    list.appendChild(card);
  });
  showScreen("screen-home");
  syncHash("#/");
}

function startStory(index, fromRoute) {
  state.storyIndex = index;
  const done = storyDone(STORIES[index].id);
  state.sentenceIndex = fromRoute ? Math.min(done, STORIES[index].sentences.length) : 0;
  if (fromRoute && state.sentenceIndex >= STORIES[index].sentences.length) {
    renderHome();
    return;
  }
  state.heardBuffer = "";
  state.coinsThisStory = 0;
  stopListening();
  const story = STORIES[index];
  document.getElementById("story-title").textContent = story.title;
  renderStory();
  showScreen("screen-story");
  if (!fromRoute) syncHash(`#/historie/${index}`);
}

function renderStory() {
  const story = STORIES[state.storyIndex];
  const textEl = document.getElementById("story-text");
  textEl.innerHTML = "";
  story.sentences.forEach((s, i) => {
    const span = document.createElement("span");
    span.className = "sentence" + (i < state.sentenceIndex ? " done" : i === state.sentenceIndex ? " current" : "");
    span.textContent = s + " ";
    textEl.appendChild(span);
  });
  updatePath();
  updateCoinPurse();
}

function updateCoinPurse() {
  document.getElementById("purse-count").textContent = totalCoins();
}

function animateCoinGain(n) {
  const purse = document.getElementById("coin-purse");
  const from = document.getElementById("feedback").getBoundingClientRect();
  const to = purse.getBoundingClientRect();
  const fly = document.createElement("div");
  fly.className = "coin-fly";
  fly.textContent = `+${n} 🪙`;
  const startX = from.left + from.width / 2;
  const startY = from.top + from.height / 2;
  fly.style.left = startX + "px";
  fly.style.top = startY + "px";
  document.body.appendChild(fly);
  requestAnimationFrame(() => {
    fly.style.transform = `translate(${to.left + to.width / 2 - startX}px, ${to.top + to.height / 2 - startY}px) scale(0.5)`;
    fly.style.opacity = "0.8";
  });
  setTimeout(() => {
    fly.remove();
    purse.classList.remove("pop");
    void purse.offsetWidth;
    purse.classList.add("pop");
    updateCoinPurse();
  }, 650);
}

function updatePath() {
  const story = STORIES[state.storyIndex];
  const pct = (state.sentenceIndex / story.sentences.length) * 100;
  document.getElementById("path-marker").style.left = pct + "%";
  document.getElementById("progress-fill").style.width = pct + "%";
}

function setFeedback(msg, cls) {
  const el = document.getElementById("feedback");
  el.textContent = msg;
  el.className = "feedback" + (cls ? " " + cls : "");
}

function advanceSentence(score) {
  const story = STORIES[state.storyIndex];
  const coins = coinsFor(score);
  addCoins(coins);
  state.coinsThisStory += coins;
  const entry = state.progress.stories[story.id] || { done: 0 };
  entry.done = Math.min(entry.done + 1, story.sentences.length);
  state.progress.stories[story.id] = entry;
  saveProgress();

  animateCoinGain(coins);

  const pct = Math.round(score * 100);
  if (coins === 3) setFeedback(`Perfekt! ${pct}% rigtigt — +3 🪙`, "good");
  else if (coins === 2) setFeedback(`Godt! ${pct}% rigtigt — +2 🪙`, "good");
  else setFeedback(`Delvist rigtigt (${pct}%) — +1 🪙 Prøv igen næste gang!`, "ok");

  state.sentenceIndex++;
  state.heardBuffer = "";
  if (state.sentenceIndex >= story.sentences.length) {
    setTimeout(showCelebration, 900);
  } else {
    setTimeout(() => { renderStory(); setFeedback("", ""); }, 900);
  }
}

function showCelebration() {
  stopListening();
  document.getElementById("celebration-coins").textContent = `+${state.coinsThisStory} 🪙 mønter tjent!`;
  const nextBtn = document.getElementById("btn-next-story");
  const nextIndex = state.storyIndex + 1;
  nextBtn.style.display = nextIndex < STORIES.length ? "" : "none";
  nextBtn.onclick = () => startStory(nextIndex);
  showScreen("screen-celebration");
}

function setupSpeech() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    document.getElementById("speech-status").textContent =
      "Stemmegenkendelse virker ikke i denne browser — brug ⌨️ Skriv-knappen.";
    document.getElementById("btn-listen").style.display = "none";
    return false;
  }
  const rec = new SR();
  rec.lang = "da-DK";
  rec.continuous = true;
  rec.interimResults = true;
  rec.onresult = (event) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) state.heardBuffer += " " + transcript;
      else interim += " " + transcript;
    }
    const story = STORIES[state.storyIndex];
    const target = story.sentences[state.sentenceIndex];
    if (!target) return;
    const score = matchScore(target, state.heardBuffer + interim);
    if (score >= 0.6) {
      advanceSentence(score);
    }
  };
  rec.onerror = (e) => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") {
      document.getElementById("speech-status").textContent =
        "Mikrofonen skal tillades for at spille med stemme. Brug ⌨️ Skriv i stedet.";
      stopListening();
    }
  };
  rec.onend = () => {
    state.listening = false;
    document.getElementById("btn-listen").classList.remove("listening");
    if (state.listening) return;
  };
  state.recognition = rec;
  return true;
}

function startListening() {
  if (!state.recognition) return;
  state.heardBuffer = "";
  try {
    state.recognition.start();
    state.listening = true;
    document.getElementById("btn-listen").classList.add("listening");
    document.getElementById("speech-status").textContent = "Lytter… læs sætningen højt! 🎤";
  } catch (e) { /* already started */ }
}

function stopListening() {
  state.listening = false;
  if (state.recognition) {
    try { state.recognition.stop(); } catch (e) { /* ignore */ }
  }
  const btn = document.getElementById("btn-listen");
  if (btn) btn.classList.remove("listening");
}

function speakSentence() {
  const story = STORIES[state.storyIndex];
  const target = story.sentences[state.sentenceIndex];
  if (!target || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(target);
  utter.lang = "da-DK";
  utter.rate = 0.85;
  window.speechSynthesis.speak(utter);
}

function submitTyped() {
  const input = document.getElementById("typing-input");
  const story = STORIES[state.storyIndex];
  const target = story.sentences[state.sentenceIndex];
  if (!target || !input.value.trim()) return;
  const score = matchScore(target, input.value);
  input.value = "";
  advanceSentence(score);
}

function renderShop() {
  document.getElementById("shop-coins").textContent = `🪙 ${totalCoins()}`;
  const grid = document.getElementById("shop-grid");
  grid.innerHTML = "";
  SHOP_ITEMS.forEach((item, i) => {
    const owned = (state.progress.owned || []).includes(item.emoji);
    const card = document.createElement("button");
    card.type = "button";
    card.className = "shop-item" + (owned ? " owned" : "");
    card.innerHTML = `<span class="shop-emoji">${item.emoji}</span><span class="shop-name">${item.name}</span><span class="shop-price">${owned ? "Ejer ✔" : "🪙 " + item.price}</span>`;
    card.addEventListener("click", () => buyItem(i));
    grid.appendChild(card);
  });
  const fb = document.getElementById("shop-feedback");
  fb.textContent = "";
  fb.className = "feedback";
  showScreen("screen-shop");
  syncHash("#/butik");
}

function buyItem(i) {
  const item = SHOP_ITEMS[i];
  const fb = document.getElementById("shop-feedback");
  if ((state.progress.owned || []).includes(item.emoji)) {
    fb.textContent = `Du ejer allerede ${item.emoji} ${item.name}!`;
    fb.className = "feedback ok";
    return;
  }
  if (totalCoins() < item.price) {
    fb.textContent = `Ikke nok mønter til ${item.emoji} ${item.name} — du mangler 🪙 ${item.price - totalCoins()}!`;
    fb.className = "feedback ok";
    return;
  }
  state.progress.coins = totalCoins() - item.price;
  state.progress.owned.push(item.emoji);
  saveProgress();
  renderShop();
  fb.textContent = `Du købte ${item.emoji} ${item.name}! 🎉`;
  fb.className = "feedback good";
}

function init() {
  document.getElementById("btn-back").addEventListener("click", () => { stopListening(); renderHome(); });
  document.getElementById("btn-home").addEventListener("click", renderHome);
  document.getElementById("btn-shop").addEventListener("click", renderShop);
  document.getElementById("btn-shop-back").addEventListener("click", renderHome);
  document.getElementById("btn-listen").addEventListener("click", () => {
    if (state.listening) stopListening();
    else startListening();
  });
  document.getElementById("btn-hear").addEventListener("click", speakSentence);
  document.getElementById("btn-type").addEventListener("click", () => {
    document.getElementById("typing-area").classList.toggle("hidden");
    document.getElementById("typing-input").focus();
  });
  document.getElementById("btn-type-ok").addEventListener("click", submitTyped);
  document.getElementById("typing-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") submitTyped();
  });
  setupSpeech();
  route();
}

document.addEventListener("DOMContentLoaded", init);
