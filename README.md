# Awiro VC 🎙️

Silnik audio dla połączeń głosowych Awiro. Sam relay PCM przez Socket.IO — kto-do-kogo-dzwoni i avatary/nazwy są zarządzane przez osobny serwis (Vercel signaling API), który odpytuje `ms` (messenger) o tokeny i dane userów.

## Architektura

```
ms (PHP, InfinityFree)  →  Vercel API (signaling: ringing/accept/reject)  →  Awiro VC (ten serwis, audio relay)
```

Ten serwis **nie wie nic** o tym kto z kim się przyjaźni, kto kogo zaprosił czy jak wygląda jego profil — dostaje tylko `roomId` i opcjonalnie nazwę/avatar peera do wyświetlenia w UI. Cała logika "czy możesz zadzwonić do tej osoby" i autoryzacja żyje w `ms` + Vercel.

## Funkcje

- 🔒 Prywatne pokoje z 32-znakowym kodem hex
- 👥 Max 2 osoby na pokój
- 🎙️ Transmisja PCM przez Socket.IO
- ⏱️ Pokoje wygasają automatycznie po 30 minutach
- 🪪 Wyświetla nazwę i avatar drugiej osoby (przekazane w URL przez Vercel)
- ⚡ Auto-start mikrofonu po przyjściu z zaakceptowanego połączenia

## Parametry URL pokoju

Po zaakceptowaniu połączenia przez Vercel signaling, front przekierowuje usera na:

```
https://twoj-awiro-vc.onrender.com/{roomId}?peerName=Jan&peerAvatar=https%3A%2F%2Fms.awiro.xyz%2F%3Fpage%3Davatar%26f%3Dxxx.jpg&selfName=Ty&autoStart=1
```

| Parametr | Opis |
|---|---|
| `peerName` | Wyświetlana nazwa drugiej osoby |
| `peerAvatar` | Pełny, publiczny URL do avatara drugiej osoby (np. z `ms`) |
| `selfName` | Twoja własna nazwa wyświetlana w UI |
| `autoStart` | `1` = mikrofon startuje automatycznie, bez klikania |

Wejście bez parametrów wciąż działa jak dawniej (manualny "Start rozmowy", generyczne ikony) — przydatne do testów lub bezpośredniego linku.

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
├── package.json    # Zależności i skrypt startowy
├── render.yaml     # Konfiguracja Render.com
└── .gitignore
```
