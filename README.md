<div align="center">
  <br />
  <a href="https://github.com/Tempomailusa/lumeo-mobile/releases/latest">
    <img src="./docs/assets/lumeo-banner.png" alt="Lumeo — Amber Star Logo & Banner" width="760" />
  </a>

  <h1>Lumeo Mobile</h1>

  <p>
    <strong>Frosted-glass Android & Android TV media player, multi-source catalog hub, offline downloader, and WebRTC caster.</strong>
  </p>

  <p>
    <a href="https://github.com/Tempomailusa/lumeo-mobile/releases/latest">
      <img src="https://img.shields.io/badge/Release-v1.0.3-FFB52E?style=for-the-badge&logo=android&logoColor=0B0C10&labelColor=14161D" alt="Release v1.0.3" />
    </a>
    <a href="https://github.com/Tempomailusa/lumeo-mobile/stargazers">
      <img src="https://img.shields.io/github/stars/Tempomailusa/lumeo-mobile?style=for-the-badge&logo=github&color=FFE45C&labelColor=14161D" alt="GitHub Stars" />
    </a>
    <a href="https://github.com/Tempomailusa/lumeo-mobile/releases">
      <img src="https://img.shields.io/github/downloads/Tempomailusa/lumeo-mobile/total?style=for-the-badge&color=38BDF8&labelColor=14161D" alt="Downloads" />
    </a>
    <a href="#license">
      <img src="https://img.shields.io/badge/License-Apache_2.0-A7F3D0?style=for-the-badge&labelColor=14161D" alt="Apache 2.0 License" />
    </a>
  </p>

  <p>
    <a href="https://github.com/Tempomailusa/lumeo-mobile/releases/latest">
      <img src="https://img.shields.io/badge/Download_APK_(Universal)-v1.0.3-14161D?style=for-the-badge&logo=googleplay&logoColor=FFB52E" alt="Download Lumeo v1.0.3 APK" />
    </a>
    &nbsp;
    <a href="https://github.com/Tempomailusa/lumeo-cast-web">
      <img src="https://img.shields.io/badge/Lumeo_Cast_Web-WebRTC-14161D?style=for-the-badge&logo=webrtc&logoColor=38BDF8" alt="Lumeo Cast Web" />
    </a>
    &nbsp;
    <a href="https://github.com/Tempomailusa/lumeo-providers">
      <img src="https://img.shields.io/badge/Providers-Install_Sources-14161D?style=for-the-badge&logo=puzzle&logoColor=FFE45C" alt="Lumeo Providers" />
    </a>
  </p>

  <p>
    <a href="#highlights">Features</a> &bull;
    <a href="#screens">Real Emulator Screens</a> &bull;
    <a href="#whats-new-in-v102">What's New in v1.0.3</a> &bull;
    <a href="#ecosystem">Ecosystem</a> &bull;
    <a href="#build-from-source">Build from Source</a> &bull;
    <a href="#support">Support</a>
  </p>
</div>

---

<a id="screens"></a>
<div align="center">
  <h2>App Showcase (Captured Live on Android Emulator)</h2>
  <p>Zero mocked renders — every frame below comes straight from <code>Lumeo-v1.0.1.apk</code> running on Android API 36.</p>
  <br />
  <img src="./docs/assets/showcase-hero.png" alt="Lumeo Discover, Multi-Source Search, and Title Details Showcase" width="100%" />
  <br /><br />
  <img src="./docs/assets/showcase-experience.png" alt="Lumeo Animated Splash, 35-Language Settings, and About & UPI Support Showcase" width="100%" />
</div>

---

<a id="whats-new-in-v102"></a>
## What's New in `v1.0.2`

<table>
  <thead>
    <tr>
      <th width="28%">Release Area</th>
      <th width="72%">Changelog &amp; Improvements</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Live Foreground Download Notification (DATA_SYNC)</strong></td>
      <td>Added native <code>DownloadForegroundService</code> (API 36 <code>dataSync</code>) with a live Android notification progress bar (percentage, transferred MB, and speed) plus completion alerts so offline transfers stay visible outside the app.</td>
    </tr>
    <tr>
      <td><strong>Home App Update Card &amp; In-App Installer</strong></td>
      <td>Added automatic GitHub Releases update detection on Discover with a dismissible amber update card, unknown-app install permission prompt, ABI-matched APK download progress bar, and native <code>FileProvider</code> install handoff (automatically replaced with Google Play Store updates when built with <code>APP_VARIANT=playstore</code>).</td>
    </tr>
    <tr>
      <td><strong>Accurate Switch Source Matching</strong></td>
      <td>Cleaned release noise (resolution, codecs, audio tags, region tags) and added strict multi-provider similarity scoring so switching sources on Bollywood or regional titles always finds true alternate streams instead of unrelated fallback cards.</td>
    </tr>
    <tr>
      <td><strong>Smart Picker (Movie of the Day &amp; Selected for You)</strong></td>
      <td>Zero-prompt, privacy-preserving on-device taste ranking powers a daily <strong>Movie of the Day</strong> spotlight card and personalized <strong>Selected for You</strong> rail tailored naturally from what you open, bookmark, and watch.</td>
    </tr>
    <tr>
      <td><strong>Anonymous Telemetry &amp; Control</strong></td>
      <td>Added lightweight batched session, funnel drop-off, playback completion, and download analytics with a clear opt-out toggle in <strong>Settings &rarr; Preferences &rarr; Usage analytics</strong>.</td>
    </tr>
    <tr>
      <td><strong>Custom Brand &amp; Animated Splash</strong></td>
      <td>Amber star-with-play-cutout launcher icon across Android &amp; Android TV, dark BootSplash (<code>#0B0C10</code>), smooth eased bottom bar navigation, 35 pre-bundled languages, byte-range download pause/resume, and UPI/Web support links.</td>
    </tr>
  </tbody>
</table>

---

<a id="highlights"></a>
## Core Capabilities

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Sandboxed Media &amp; Playback</h3>
      <ul>
        <li><strong>Isolated WebView Runtime:</strong> Runs community JavaScript provider modules safely outside native privileges.</li>
        <li><strong>Adaptive Player:</strong> Built on ExoPlayer / Expo Video with gesture brightness &amp; volume seek, PiP mode, lock screen controls, and live quality switching.</li>
        <li><strong>Subtitle Controls:</strong> Local <code>.srt</code> / <code>.vtt</code> import, delay offsets, font sizing, and preferred audio/subtitle defaults.</li>
        <li><strong>Local Video Playback:</strong> Open local <code>.mp4</code>, <code>.mkv</code>, and <code>.webm</code> files straight from Discover or Library.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Discovery, Network &amp; Privacy</h3>
      <ul>
        <li><strong>Unified Cross-Source Search:</strong> Query every installed extension at once with per-provider chips and source pickers.</li>
        <li><strong>Built-In Censorship Bypass:</strong> Optional <strong>Cloudflare WARP</strong>, <strong>AntiDPI Mode</strong>, and selectable <strong>DNS over HTTPS</strong> resolvers.</li>
        <li><strong>Offline Download Manager:</strong> Multi-stream queuing, pause/resume, concurrent chunk downloads, and direct storage export.</li>
        <li><strong>Multi-Profile &amp; PIN Lock:</strong> Separate watch history and Watchlist libraries with optional 18+ catalog filtering.</li>
      </ul>
    </td>
  </tr>
</table>

---

## Tech Stack

<div align="center">
  <img src="https://img.shields.io/badge/Expo-SDK_57-14161D?style=flat-square&logo=expo&logoColor=white" alt="Expo SDK 57" />
  <img src="https://img.shields.io/badge/React_Native-Hermes-14161D?style=flat-square&logo=react&logoColor=61DAFB" alt="React Native Hermes" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-14161D?style=flat-square&logo=typescript&logoColor=3178C6" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Reanimated_4-60fps-14161D?style=flat-square&logo=lightning&logoColor=FFB52E" alt="Reanimated 4" />
  <img src="https://img.shields.io/badge/ExoPlayer-Adaptive_HLS-14161D?style=flat-square&logo=googlechrome&logoColor=34D399" alt="ExoPlayer" />
  <img src="https://img.shields.io/badge/FFmpegKit-Muxing-14161D?style=flat-square&logo=ffmpeg&logoColor=4ADE80" alt="FFmpegKit" />
  <img src="https://img.shields.io/badge/NativeWind-Tailwind-14161D?style=flat-square&logo=tailwindcss&logoColor=38BDF8" alt="NativeWind" />
  <img src="https://img.shields.io/badge/Zustand_+_MMKV-Fast_State-14161D?style=flat-square&logo=databricks&logoColor=F59E0B" alt="Zustand and MMKV" />
</div>

---

<a id="ecosystem"></a>
## Lumeo Ecosystem

<table>
  <thead>
    <tr>
      <th>Repository</th>
      <th>Role</th>
      <th>Status</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><a href="https://github.com/Tempomailusa/lumeo-mobile"><code>lumeo-mobile</code></a></td>
      <td>Android &amp; Android TV player, downloader, and provider runtime</td>
      <td><a href="https://github.com/Tempomailusa/lumeo-mobile/releases/latest"><strong>v1.0.2 Live</strong></a></td>
    </tr>
    <tr>
      <td><a href="https://github.com/Tempomailusa/lumeo-providers"><code>lumeo-providers</code></a></td>
      <td>Community media catalog extensions (type <code>lumeo</code> in Add Source)</td>
      <td>Active</td>
    </tr>
    <tr>
      <td><a href="https://github.com/Tempomailusa/lumeo-plugins"><code>lumeo-plugins</code></a></td>
      <td>Self-hosted &amp; open media plugins (Jellyfin, Plex, WebDAV, Internet Archive, NASA)</td>
      <td>Active</td>
    </tr>
    <tr>
      <td><a href="https://github.com/Tempomailusa/lumeo-cast-web"><code>lumeo-cast-web</code></a></td>
      <td>Browser WebRTC media receiver and signaling worker for casting</td>
      <td>Active</td>
    </tr>
    <tr>
      <td><a href="https://github.com/Tempomailusa/lumeo-provider-sdk"><code>lumeo-provider-sdk</code></a></td>
      <td>TypeScript SDK and CLI test harness for authoring Lumeo extensions</td>
      <td>Active</td>
    </tr>
    <tr>
      <td><a href="https://github.com/Tempomailusa/lumeo-portal"><code>lumeo-portal</code></a></td>
      <td>Project landing hub, guide, and 1-click source installer deep-links</td>
      <td>Active</td>
    </tr>
  </tbody>
</table>

---

<a id="build-from-source"></a>
## Build from Source

Prerequisites: **Node.js 20+**, **JDK 17**, **Android SDK (API 35/36)**.

```bash
# 1. Clone the repository
git clone https://github.com/Tempomailusa/lumeo-mobile.git
cd lumeo-mobile

# 2. Install dependencies & run TypeScript verification
npm install
npx tsc --noEmit

# 3. Compile release APK (requires keystore config in android/gradle.properties)
cd android
./gradlew assembleRelease
```

---

<a id="support"></a>
## Creator & Support

<p>Built and maintained by <strong>Mo Waseem</strong> (<a href="https://tempomailusa.com">TempoMailUSA.com</a>).</p>

<table>
  <tr>
    <td><strong>Direct Support (UPI — India)</strong></td>
    <td><code>mowaseem8085-1@okaxis</code> &mdash; or tap <em>Open with UPI app</em> inside <strong>Settings &rarr; About Lumeo</strong></td>
  </tr>
  <tr>
    <td><strong>Web Contribution</strong></td>
    <td><a href="https://tempomailusa.com/pay">https://tempomailusa.com/pay</a></td>
  </tr>
  <tr>
    <td><strong>Contact &amp; Inquiries</strong></td>
    <td><a href="mailto:support@tempomailusa.com">support@tempomailusa.com</a> &bull; <a href="https://github.com/Tempomailusa">github.com/Tempomailusa</a></td>
  </tr>
</table>

---

## Star History

<div align="center">
  <a href="https://www.star-history.com/#Tempomailusa/lumeo-mobile&Date">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=Tempomailusa/lumeo-mobile&type=Date&theme=dark" />
      <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=Tempomailusa/lumeo-mobile&type=Date" />
      <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=Tempomailusa/lumeo-mobile&type=Date" width="680" />
    </picture>
  </a>
</div>

---

<a id="license"></a>
<details>
  <summary><strong>Disclaimer, Content Notice &amp; License (Apache 2.0)</strong></summary>
  <br />
  <p>
    <strong>No Hosted Content:</strong> Lumeo is an open-source media playback client and WebView extension sandbox. It does not host, upload, index, or distribute copyrighted media files. All catalogs and streams originate strictly from third-party repositories added explicitly by the user.
  </p>
  <p>
    <strong>License:</strong> Source code is licensed under the <a href="./LICENSE">Apache License 2.0</a>. Users remain solely responsible for complying with applicable local copyright laws in their jurisdiction.
  </p>
</details>
