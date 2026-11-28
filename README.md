# Lumeo Mobile

Modern Glassmorphism Android & Android TV media player, downloader, and casting application built with Expo SDK 57, React Native, Hermes, ExoPlayer, FFmpegKit, and an isolated WebView JavaScript extension sandbox.

## Features
- **Glassmorphism Dark & Light UI** with floating pill navigation and warm amber highlights
- **Sandboxed Extension Engine**: Install, auto-update, and configure GitHub/Codeberg/GitLab/custom provider repositories with per-provider settings (`kvStore`) & WAF WebView solver
- **Discovery**: Home category filter chips, Trending Top-10 outlined rail, Anime trending, and Airing Today release calendar
- **Player**: ExoPlayer + FFmpeg software fallback, brightness/volume swipe HUD, double-tap seek ripples, live subtitle offset (`-0.5s / +0.5s`), OpenSubtitles search, per-title orientation & fit memory, and docked In-App Mini-Player
- **Profiles & Privacy**: Multi-profile support, Kids Mode, 4-digit PIN & Biometric lock, Hide 18+ providers
- **Network Freedom**: Built-in Cloudflare WARP, AntiDPI (ByeDPI), and DNS-over-HTTPS
- **Downloads & Casting**: Multi-connection HTTP/HLS/Torrent downloads, Wi-Fi-only scheduler, queue priority reorder, storage breakdown, Google Cast, and DLNA

## Build
```bash
npm install --legacy-peer-deps
npm run build:sandbox
npx expo prebuild --platform android
```
