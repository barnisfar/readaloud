const STORAGE_KEY = "laesespillet-v1";

// MIME-type til drag'n'drop af dekorationer (bakke -> bog, bog -> bog)
const DRAG_MIME = "application/x-readaloud-item";

const STICKERS = [
  { emoji: "⭐", name: "Stjerne", price: 4 },
  { emoji: "🌈", name: "Regnbue", price: 5 },
  { emoji: "🍓", name: "Jordbær", price: 6 },
  { emoji: "🦄", name: "Enhjørning", price: 8 },
  { emoji: "🐞", name: "Mariehøne", price: 10 },
  { emoji: "🚀", name: "Raket", price: 12 },
  { emoji: "🌸", name: "Blomst", price: 14 },
  { emoji: "⚽", name: "Fodbold", price: 16 },
  { emoji: "🎈", name: "Ballon", price: 18 },
  { emoji: "👑", name: "Krone", price: 30 }
];

// Bogomslag som rene CSS-baggrundsmønstre — se .cover-* i style.css
const COVERS = [
  { id: "stripes", name: "Striber", price: 6 },
  { id: "dots", name: "Prikker", price: 8 },
  { id: "checker", name: "Tern", price: 10 },
  { id: "zigzag", name: "Zigzag", price: 12 }
];

const state = {
  storyIndex: 0,
  sentenceIndex: 0,
  progress: loadProgress(),
  recognition: null,
  listening: false,
  heardBuffer: "",
  coinsThisStory: 0,
  pendingItem: null
};

function loadProgress() {
  const defaults = { stories: {}, coins: 0, owned: [], ownedCovers: [], stickers: {}, covers: {} };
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

// Slå op på et element uden at kaste en kryptisk TypeError hvis HTML og JS
// ikke hænger sammen (f.eks. cachede filer efter et deploy)
function el(id) {
  const node = document.getElementById(id);
  if (!node) console.error(`readaloud: #${id} findes ikke i HTML'en — ryd browsercache og prøv igen`);
  return node;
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
  const coins = el("total-coins");
  if (!coins) return;
  coins.textContent = `👛 🪙 ${totalCoins()} mønter`;
  renderTray();
  const shelf = el("shelf");
  if (!shelf) return;
  shelf.innerHTML = "";
  STORIES.forEach((story, i) => {
    const done = storyDone(story.id) >= story.sentences.length;
    const book = document.createElement("div");
    book.className = "book" + (done ? " done" : "") + coverClassFor(story.id);
    book.dataset.index = i;

    const cover = document.createElement("div");
    cover.className = "book-cover";
    cover.textContent = story.place || "📖";
    book.appendChild(cover);

    const title = document.createElement("div");
    title.className = "book-title";
    title.textContent = story.title;
    book.appendChild(title);

    const stickers = document.createElement("div");
    stickers.className = "book-stickers";
    (state.progress.stickers[story.id] || []).forEach(emoji => {
      const s = document.createElement("span");
      s.className = "book-sticker";
      s.textContent = emoji;
      s.title = "Klik for at tage klistermærket af igen — eller træk det hen på en anden bog";
      s.draggable = true;
      s.addEventListener("dragstart", (e) => {
        e.stopPropagation();
        e.dataTransfer.setData(DRAG_MIME, JSON.stringify({ type: "sticker", value: emoji, label: emoji, fromStory: story.id }));
        e.dataTransfer.effectAllowed = "move";
      });
      s.addEventListener("click", (e) => {
        e.stopPropagation();
        removeStickerFromBook(story.id, emoji);
      });
      stickers.appendChild(s);
    });
    book.appendChild(stickers);

    // Sample af bogomslagets mønster, vist på bogen under dekorationerne
    const coverId = (state.progress.covers || {})[story.id];
    if (coverId) {
      const coverDef = COVERS.find(c => c.id === coverId);
      const sample = document.createElement("div");
      sample.className = "book-cover-sample";
      sample.title = `Bogomslag: ${coverDef ? coverDef.name : coverId}`;
      const swatch = document.createElement("span");
      swatch.className = `cover-preview cover-${coverId}`;
      sample.appendChild(swatch);
      book.appendChild(sample);
    }

    if (done) {
      const trophy = document.createElement("div");
      trophy.className = "book-trophy";
      trophy.textContent = "🏆";
      book.appendChild(trophy);
    }

    book.addEventListener("dragover", (e) => {
      if (e.dataTransfer.types.includes(DRAG_MIME)) {
        e.preventDefault();
        // dropEffect skal være tilladt af kildens effectAllowed, ellers afvises drop
        const allowed = e.dataTransfer.effectAllowed || "copy";
        e.dataTransfer.dropEffect = allowed.includes("move") ? "move" : "copy";
        book.classList.add("drag-over");
      }
    });
    book.addEventListener("dragleave", () => book.classList.remove("drag-over"));
    book.addEventListener("drop", (e) => {
      const raw = e.dataTransfer.getData(DRAG_MIME);
      book.classList.remove("drag-over");
      if (!raw) return;
      e.preventDefault();
      try {
        const item = JSON.parse(raw);
        if (item && item.type) applyItemToBook(item, i);
      } catch (err) { /* ugyldig drag-data — ignorer */ }
    });

    book.addEventListener("click", () => {
      if (state.pendingItem) applyPendingToBook(i);
      else startStory(i);
    });
    shelf.appendChild(book);
  });
  showScreen("screen-home");
  syncHash("#/");
}

function coverClassFor(storyId) {
  const coverId = (state.progress.covers || {})[storyId];
  return coverId ? ` cover-${coverId}` : "";
}

function renderTray() {
  const wrap = el("sticker-tray-wrap");
  const tray = el("sticker-tray");
  const hint = el("decorate-hint");
  if (!wrap || !tray || !hint) return;
  tray.innerHTML = "";
  const owned = state.progress.owned || [];
  const ownedCovers = state.progress.ownedCovers || [];
  if (!owned.length && !ownedCovers.length) {
    wrap.classList.add("hidden");
    hint.classList.add("hidden");
    return;
  }
  wrap.classList.remove("hidden");
  owned.forEach(emoji => tray.appendChild(trayChip({ type: "sticker", value: emoji, label: emoji })));
  ownedCovers.forEach(id => {
    const cover = COVERS.find(c => c.id === id);
    if (cover) tray.appendChild(trayChip({ type: "cover", value: id, label: cover.name, previewClass: `cover-${id}` }));
  });
  if (state.pendingItem) {
    hint.textContent = `Sæt ${state.pendingItem.label} på en bog — træk den hen på bogen, eller klik på bogen 👆`;
    hint.classList.remove("hidden");
  } else {
    hint.classList.add("hidden");
  }
}

function trayChip(item) {
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "tray-chip" + (item.previewClass ? " " + item.previewClass : "") +
    (state.pendingItem && state.pendingItem.type === item.type && state.pendingItem.value === item.value ? " selected" : "");
  chip.innerHTML = item.previewClass
    ? `<span class="chip-preview ${item.previewClass}"></span><span class="chip-name">${item.label}</span>`
    : `<span class="chip-emoji">${item.label}</span>`;
  chip.draggable = true;
  chip.addEventListener("dragstart", (e) => {
    e.dataTransfer.setData(DRAG_MIME, JSON.stringify({ type: item.type, value: item.value, label: item.label }));
    e.dataTransfer.effectAllowed = "copy";
  });
  chip.addEventListener("click", () => {
    if (state.pendingItem && state.pendingItem.type === item.type && state.pendingItem.value === item.value) {
      state.pendingItem = null;
    } else {
      state.pendingItem = item;
    }
    renderTray();
  });
  return chip;
}

function applyPendingToBook(index) {
  applyItemToBook(state.pendingItem, index);
}

function applyItemToBook(item, index) {
  const story = STORIES[index];
  if (!item) return;
  if (item.type === "sticker") {
    // Trækkes klistermærket fra en anden bog, fjernes det der først
    if (item.fromStory && item.fromStory !== story.id) {
      const src = state.progress.stickers[item.fromStory] || [];
      const idx = src.indexOf(item.value);
      if (idx >= 0) src.splice(idx, 1);
    }
    const arr = state.progress.stickers[story.id] || (state.progress.stickers[story.id] = []);
    if (!arr.includes(item.value)) arr.push(item.value);
  } else if (item.type === "cover") {
    state.progress.covers[story.id] = item.value;
  }
  saveProgress();
  state.pendingItem = null;
  renderHome();
}

function removeStickerFromBook(storyId, emoji) {
  const arr = state.progress.stickers[storyId] || [];
  const idx = arr.indexOf(emoji);
  if (idx >= 0) arr.splice(idx, 1);
  saveProgress();
  renderHome();
}

function startStory(index, fromRoute) {
  state.pendingItem = null;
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
  const shopCoins = el("shop-coins");
  const stickerGrid = el("sticker-grid");
  const coverGrid = el("cover-grid");
  const fb = el("shop-feedback");
  if (!shopCoins || !stickerGrid || !coverGrid || !fb) return;
  shopCoins.textContent = `🪙 ${totalCoins()}`;
  stickerGrid.innerHTML = "";
  STICKERS.forEach((item, i) => {
    const owned = (state.progress.owned || []).includes(item.emoji);
    const card = document.createElement("button");
    card.type = "button";
    card.className = "shop-item" + (owned ? " owned" : "");
    card.innerHTML = `<span class="shop-emoji">${item.emoji}</span><span class="shop-name">${item.name}</span><span class="shop-price">${owned ? "Ejer ✔" : "🪙 " + item.price}</span>`;
    card.addEventListener("click", () => buySticker(i));
    stickerGrid.appendChild(card);
  });
  coverGrid.innerHTML = "";
  COVERS.forEach((cover, i) => {
    const owned = (state.progress.ownedCovers || []).includes(cover.id);
    const card = document.createElement("button");
    card.type = "button";
    card.className = "shop-item cover-item" + (owned ? " owned" : "");
    card.innerHTML = `<span class="shop-emoji cover-preview cover-${cover.id}"></span><span class="shop-name">${cover.name}</span><span class="shop-price">${owned ? "Ejer ✔" : "🪙 " + cover.price}</span>`;
    card.addEventListener("click", () => buyCover(i));
    coverGrid.appendChild(card);
  });
  fb.textContent = "";
  fb.className = "feedback";
  showScreen("screen-shop");
  syncHash("#/butik");
}

function buySticker(i) {
  const item = STICKERS[i];
  const fb = el("shop-feedback");
  if (!fb) return;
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
  fb.textContent = `Du købte klistermærket ${item.emoji} ${item.name}! Gå til reolen og sæt det på en bog 🎉`;
  fb.className = "feedback good";
}

function buyCover(i) {
  const cover = COVERS[i];
  const fb = el("shop-feedback");
  if (!fb) return;
  if ((state.progress.ownedCovers || []).includes(cover.id)) {
    fb.textContent = `Du ejer allerede omslaget ${cover.name}!`;
    fb.className = "feedback ok";
    return;
  }
  if (totalCoins() < cover.price) {
    fb.textContent = `Ikke nok mønter til omslaget ${cover.name} — du mangler 🪙 ${cover.price - totalCoins()}!`;
    fb.className = "feedback ok";
    return;
  }
  state.progress.coins = totalCoins() - cover.price;
  state.progress.ownedCovers.push(cover.id);
  saveProgress();
  renderShop();
  fb.textContent = `Du købte bogomslaget ${cover.name}! Gå til reolen og læg det på en bog 🎨`;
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
