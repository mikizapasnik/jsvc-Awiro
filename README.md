# VoiceLink 🎙️

Prywatny, szyfrowany czat głosowy w stylu Discord. Brak rejestracji, brak bazy danych — tylko pokój z kodem i rozmowa.

## Funkcje

- 🔒 Prywatne pokoje z 32-znakowym kodem hex
- 👥 Max 2 osoby na pokój
- 🎙️ Transmisja PCM przez Socket.IO
- ⏱️ Pokoje wygasają automatycznie po 30 minutach
- 🎨 UI w stylu Discord/Messenger

## Deployment na Render

1. Wrzuć repozytorium na GitHub
2. Na [render.com](https://render.com) kliknij **New → Web Service**
3. Połącz repo z GitHubem
4. Render wykryje `render.yaml` automatycznie
5. Kliknij **Deploy** — gotowe!

## Lokalnie

```bash
npm install
npm start
# → http://localhost:3000
```

## Struktura

```
├── server.js      # Serwer Express + Socket.IO + UI
├── package.json   # Zależności i skrypt startowy
├── render.yaml    # Konfiguracja Render.com
└── .gitignore
```
