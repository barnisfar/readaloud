# Læsespillet 📖

🎮 **[Spil det her](https://barnisfar.github.io/readaloud/)**

Et læsespil til 1. klasses niveau. Barnet læser korte historier højt, og hver læst sætning giver fremdrift i spillet (en figur går hen ad en sti) samt 1–3 mønter 🪙 i pungen 👛.

## Funktioner

- 4 korte historier på 1. klasses niveau, opdelt i sætninger — hver historie er et sted på kortet 🗺️ (forsiden er et område med dit hjem 🏠, butikken 🛒 og historie-stederne)
- Stemmegenkendelse via Web Speech API (`da-DK`) — browserens tilgængelighedsværktøj lytter til det læste
- Delvist match tæller også: ordene sammenlignes ét for ét, og sætningen godkendes ved ≥60 % match (3 mønter ved ≥90 %, 2 ved ≥70 %, ellers 1)
- Hver læst sætning giver mønter 🪙 (1–3 efter hvor godt det gik) — mønterne flyver med en festlig animation ind i pungen 👛, som altid er synlig mens du læser
- Butikken 🛒: brug mønterne til at købe emoji-ting (🍭🍦🎈🧸🪁🎁🛼🚀🐶👑), som vises ved dit hjem på kortet
- "Hør sætningen" læser sætningen op med `speechSynthesis`
- Fallback: skriv sætningen, hvis mikrofon/stemmegenkendelse ikke er tilgængelig
- Fremskridt, mønter og købte ting gemmes i `localStorage`

## Sådan køres det

Åbn `index.html` i en browser (Chrome/Edge anbefales for dansk stemmegenkendelse). Ingen build eller afhængigheder.

## Filer

- `index.html` — sider: forside, historie, fejring
- `css/style.css` — styling
- `js/stories.js` — historierne
- `js/game.js` — spillogik, tale-matching, localStorage
