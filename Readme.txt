README.md

# Roll4Civ — v0.3.00

**Status:** Stable build ✅  
**Android Package ID:** `com.roll4civ.game`  
**Expo SDK:** 53  
**Build type:** Managed workflow (EAS-ready)  

---

## 📜 Overview
Roll4Civ is a low-fantasy, tile-based civilization game where actions are resolved by an AI narrator (GPT-4o-mini by default) or offline RNG logic. You select your race, place your starting city, explore tiles, gather resources, build defenses, and survive events.

---

## 🚀 Getting Started

### 1. Install dependencies
```bash
npm install

2. Start the project in Expo
npx expo start -c


Scan the QR code in Expo Go on your phone.

📦 Building an APK

We use EAS Build for Android APKs.

Login to EAS:

npx eas login


Build the preview APK:

npx eas build -p android --profile preview


Once done, download the APK from the EAS build dashboard and install it on your phone.

⚙ Environment Variables

The game expects your OpenAI API key to be stored as a system environment variable:

EXPO_PUBLIC_OPENAI_API_KEY=sk-yourkeyhere


If this is not set, the game will default to offline narration mode.

🛠 Features in v0.3.00

Tile-based map with fog of war

Race selection with biome bonuses

Choose starting city location

Resource gathering, building, and defense systems

Morale and defense stats

AI-powered narration (GPT-4o-mini)

Offline mode with generic events

Scrollable action history log

Static bottom-half UI

Version text in-game

🗺 Roadmap

More AI prompt variety

Expanded offline events for full gameplay without API

Additional tech tree branches

AI-driven random world events

© 2025 Roll4Civ Project Team


---