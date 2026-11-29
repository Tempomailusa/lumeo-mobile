# Privacy Policy for Lumeo

**Effective Date:** November 29, 2026  
**Developer:** Mo Waseem (TempoMailUSA)  
**Contact:** support@tempomailusa.com  
**Package ID:** `com.omedvasi.lumeo`

## 1. Overview
Lumeo is a media player and personal catalog client for Android. We value user transparency and keep personal data on your device whenever possible.

## 2. Information Stored Locally on Your Device
All core app preferences and library states stay locally in encrypted/application storage on your device, including:
- Playback progress, watch history, bookmarks, custom collections, and local download queue states.
- App appearance, subtitle styles, language preference, and connected user-added provider extensions.
- On-device recommendation signals (derived solely from genres/tags of items you browse or watch inside Lumeo to populate "Movie of the Day" and "Selected for You"). These viewing preference profiles never leave your device unless you manually export a local backup file.

## 3. Optional Anonymous Usage & Performance Diagnostics
To improve app stability, identify playback failures, and understand which screens users find most helpful, Lumeo sends anonymous usage diagnostics to `https://tempomailusa.com/api/v1/lumeo/analytics/collect`.

This telemetry includes:
- A randomly generated app installation UUID (`install_id`) and session UUID — **no hardware IMEI, Android advertising ID, contacts, phone number, SMS, files, or precise GPS location** is collected.
- Basic device attributes (`app_version`, Android OS version, device brand/model, screen dimensions, UI language, network type such as Wi-Fi vs cellular).
- Aggregated screen navigation transitions, playback completion percentages, download start/completion counts, and extension install events.
- Approximate country/city inferred server-side from the HTTPS request header and hashed cleanly without retaining raw personal profiles.

**Opt-Out Control:** You can disable usage analytics at any time under **Settings → Preferences → Usage analytics**.

## 4. Third-Party Services & User-Added Sources
- **Public Metadata & Open Catalogs:** Optional metadata lookups (such as trailers, cast, ratings, or subtitle lookup) query public metadata endpoints without sending personal account identifiers.
- **User-Added Extensions / Personal Servers:** When you install community plugins or connect personal media servers (such as Jellyfin, Plex, WebDAV, Internet Archive, or custom repositories), network requests for media streams go directly to the endpoints configured by those sources. Lumeo does not host, control, or operate third-party media servers.
- **Support Links:** Tapping *Open with UPI app* or *Pay on website* in the About screen opens external payment apps or `https://tempomailusa.com/pay` in your device browser at your explicit request.

## 5. Children's Privacy
Lumeo includes an optional Kids / Profile PIN mode for local family management and does not knowingly collect personal identifiable information from children.

## 6. Data Deletion & Support
Because Lumeo does not require user registration or accounts, uninstalling the app or clearing app storage immediately erases all local data and resets the anonymous installation identifier. For questions or privacy requests, email **support@tempomailusa.com**.
