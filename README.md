<<<<<<< HEAD
# මහා මැරතන් තරගය | MAHA MARATHAN THARAGAYA 🇱🇰

A 3D Sri Lankan Sinhala & Tamil New Year (*Avurudu*) village marathon racing game built with **Three.js**, **Vite**, **Web Audio API**, and a standalone **Node.js + Socket.IO** online friends multiplayer backend.

## Features

- **Single-Player & Online Friends Multiplayer (Up to 8 Human Players)**:
  - Create temporary private rooms with unique 6-character codes, copy/share invite links (`?room=CODE`), host controls (lap count `1/2/3/5/10`, optional AI runners, player kick, Ready gate), synchronized 3-2-1-GO countdown, 3D remote runners with nametags & custom back bibs, smooth interpolation, disconnect grace-window reconnection, automatic host transfer, and automatic temporary room cleanup.
- **Authentic Sri Lankan Avurudu 3D World**: 1,000m closed-loop rural village circuit across 8 zones (Starting Village, Village Main Road, Flooded Emerald Paddy Fields, Coconut Plantation, Tropical Forest Path, Avurudu Festival Section, Final Road, Finish Arena) with realistic Sri Lankan men, women, children, and elderly cheering/clapping/waving spectators.
- **Custom Race Bib Number**: Enter any custom marathon number (`01`, `99`, `2026`, etc.), saved to `LocalStorage` and rendered live on your 3D runner's back & front bib.
- **Dual Camera Modes**: Switch anytime between **Third-Person** (Near/Normal/Wide via `C`) and immersive **First-Person** (eye-level with swinging arms/hands & handheld bottle/glucose animations via `V` or the mobile `CAM` button).
- **250m Water Stations & Strictly 2-Use Glucose Tables**: Collect & drink water from roadside volunteers while running (independent per player in multiplayer, restocks every lap) and collect village Glucose packs with strictly **2 uses** per pack (`F` or tap `GLUCOSE`).
- **Bilingual Sinhala & English UI + Low/Medium/High Graphics** (optimized for Intel Core i7 1st Gen + GTX 650 1GB VRAM & mobile browsers).

---

## Local Development (Frontend + Multiplayer Backend)

### 1. Install Dependencies
```bash
npm install
npm --prefix server install
```

### 2. Start the Multiplayer Server (Terminal 1)
```bash
npm run dev:server
```
The authoritative Socket.IO server runs on `http://localhost:3001` (health check: `http://localhost:3001/health`).

### 3. Start the Vite Frontend (Terminal 2)
```bash
npm run dev
```
Open `http://localhost:5173/` in Chrome or Edge. Vite automatically proxies `/socket.io` WebSocket traffic to `http://localhost:3001`. Open two tabs (or two browser windows) to test Friends Multiplayer locally!

---

## Production Deployment

> **Important:** The multiplayer server uses persistent stateful WebSockets (`Socket.IO`) and in-memory temporary rooms. Deploy `server/` to a **persistent Node.js host** (e.g., **Render**, **Railway**, **Fly.io**, or a VPS) — do **not** deploy `server/` as a stateless serverless function.

### 1. Deploy the Multiplayer Backend (`server/`)
- Root directory: `server`
- Build command: `npm install`
- Start command: `npm start`
- Environment variables:
  - `PORT` (automatically provided by Render/Railway/Fly, default `3001`)
  - `ALLOWED_ORIGINS` (comma-separated frontend origins, e.g. `https://yourusername.github.io`)
  - `ROOM_IDLE_TIMEOUT_MS` (optional, default `1200000` = 20 minutes)
  - `DISCONNECT_GRACE_MS` (optional, default `25000` = 25 seconds)

### 2. Build & Deploy the Frontend (GitHub Pages / Static Host)
Create `.env.production` (see `.env.example`):
```env
VITE_MULTIPLAYER_SERVER_URL=https://your-deployed-server-url.onrender.com
```
Then build and publish `dist/`:
```bash
npm run build
```
Serve `dist/` on GitHub Pages, Netlify, Cloudflare Pages, or any static host (HTTPS automatically upgrades Socket.IO to secure `wss://`).
=======
# maha-marathan.LK
>>>>>>> d1e01c926bbd419a4f692015421fa730b41efc3f
