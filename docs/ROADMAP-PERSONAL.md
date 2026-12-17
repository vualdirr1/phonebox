# Personal roadmap (`custom` branch)

My own roadmap, kept next to the upstream project's ([ROADMAP.md](ROADMAP.md)), which stays as upstream wrote it and is
not changed here. This file only lists what I want to add or change on my branch.

Ideas follow the [integration guide](INTEGRATION-GUIDE.md): a feature that several vendors offer becomes **one widget
with a source choice**, not one widget per vendor.

## Already done on `custom`

- French translations corrected, missing texts added, tray menu texts fixed.
- Battery care: says when it cannot work or when Android already limits charging, and logs a repeated failure once.
- Now playing: a browser whose id happens to contain "vlc" is no longer taken for VLC.

## Planned

### 1. "Server" widget, with Unraid as the first source

A native widget, without going through Home Assistant.

- **Source:** Unraid's GraphQL API, built in from Unraid 7.2 (the Unraid Connect plugin before that). Address
  `http(s)://server/graphql`, API key in the `x-api-key` header, created under Settings › Management Access › API Keys.
  A key with the `guest` role is enough for reading. Docs: <https://docs.unraid.net/API/how-to-use-the-api>.
- **Shows:** array state, capacity and usage, each disk (state, temperature, errors), parity check progress and result,
  Docker containers and their state. VMs are not shown in the docs yet: check the schema.
- **Actions** (off by default, confirmed with a second tap): start or stop a container, start a parity check. No array
  stop from the phone at first.
- **Rules:** disk above a temperature, disk in error, parity check failed.
- **Integration:** the same pattern as Jellyfin and Gitea. Address and key set in Settings › Connections, the key
  write-only and never sent to the phone. The agent reads only while the widget is shown, and accepts only https or a
  private address (Tailscale included). Add a PRIVACY.md row.
- **Later:** more sources in the same widget (TrueNAS, Proxmox).
- **Before coding:** query my own server with a `guest` key to record what my version really returns.
- **Effort:** a medium pull request, comparable to the Jellyfin widget: GraphQL reader in the agent, the widget, a
  Settings card, strings in 25 languages, tests against recorded answers.

### 2. "Downloads" widget, multi-client

Instead of the qBittorrent-only widget planned upstream (#1243).

- **Clients:** qBittorrent (Web API), Deluge (web UI JSON-RPC), Transmission (RPC). A `client` choice in the widget,
  one reader per client in the agent.
- **Shows:** download and upload speeds, torrent counts by state, a short list (name, progress, time left).
- **Actions** (off by default): pause and resume. Remove with a second tap, never deleting files unless a separate
  option is on.
- Credentials stay on the computer; local address or https only.

### 3. "Dev version" for builds from a fork

A build made from a fork should know it, and never be replaced by the official release behind my back. I plan to
propose this upstream as issues; until then it lives here. Notes: `upstream-drafts/idee-mises-a-jour-fork.md` in the
project files.

- **Origin recorded at build time:** repository, branch, commit and the official version it is based on.
- **Version shown:** an official build is unchanged. A fork build shows its own version, for example
  "custom · based on 0.11.6", and next to it "official: 0.11.8 available", for information only.
- **Branch choice:** pick which branch of the fork to follow (for example `custom`, `preview` or `main`), and switch
  between them from Settings.
- **Update button:** on a fork build it installs only builds of the fork and of the chosen branch. It never installs
  the official release, which would overwrite my version; for that one it only says "merge it into your fork".
- **Auto-update off by default** on a fork build (`Updates.Auto`, today `true` for everyone), still possible to turn
  on in Settings.
- **Fork badge** in the panel, the About screen and bug reports, so a screenshot shows at once that it is a fork.
- **Related ideas** from the same notes: a dated config backup before each update, going back to the previous version,
  the changelog shown before installing, and waiting a few days after a release.

### 4. Protect sensitive data and harden risky paths

Goal: every file that holds sensitive data is encrypted, tied to this computer and user, and the risky cases found in
the security overview of 2026-12-17 get a mitigation. Good candidate to propose upstream, piece by piece.

**Encrypt at rest.** Windows DPAPI (`ProtectedData`, CurrentUser scope), Keychain on macOS, Secret Service on Linux,
and today's owner-only file as the fallback on headless machines. Plain files keep loading and are encrypted on the
next save. Files to cover, on the computer:

- `config.json`: Wi-Fi and webhook keys, Home Assistant, Spotify, Plex, Immich, Steam, OBS, Discord, MQTT, mail and
  Slack secrets, remote machine keys. Per field (`"dpapi:<base64>"`) so the file stays readable.
- `lan-cert.pfx`: the Wi-Fi TLS private key, today without a password.
- `discord-token.json`, `codex-mcp.key`: tokens and keys of their own.
- `browsers.json`, `usb-phones.json`, `wifi-adb-phones.json`, `usb-handoff.json`: paired browsers and phones.
- `computer-time.json` and other usage history: not secret, but personal (apps used, hours).
- `agent.log`: check that no token, URL with `?token=` or clipboard content is ever written; rotate and cap it.

On the phone: the Wi-Fi keys and pinned fingerprints are in plain `SharedPreferences`. Wrap them with an Android
Keystore key (API 23+), plain storage kept for Android 5 and 6.

Limits: it protects copies of the files (backups, cloud sync, a config shared for support, a stolen disk, another
account), not malware running as the same user. A config moved to another computer loses its secrets.

**Other mitigations, by risk:**

1. *Update authenticity (Windows, Linux).* Before installing, check the Authenticode signer of `PhoneBoxAgent.exe`
   and require the same certificate as the running binary, as macOS already does. On fork builds, auto-update off
   (see section 3).
2. *A stolen phone key controls the PC.* Blocking a phone already rotates the shared Wi-Fi key, so every other phone
   must fetch the new one. One key per phone would revoke only the lost one. Optional confirmation on the computer,
   or a PIN on the phone, for the dangerous actions: command widgets, Claude Code approvals, launching apps.
3. *Local port without a password.* Command widgets off until switched on in Settings; a tray notification when a
   command widget is added or changed; optional local secret for writes to `/api/settings`.
4. *Wi-Fi port on every interface.* Option to listen only on the chosen network (home Wi-Fi or Tailscale) instead
   of `0.0.0.0`.
5. *Old Android WebView (tablet project).* Warn in Settings when the panel's WebView is too old to get security
   fixes; plain `http` pages in Custom HTML widgets only when switched on.

## Ideas to evaluate

In order of likely value:

1. **Full VLC control** through its HTTP interface: playlist, subtitles, audio track, playback speed.
2. **Panel battery health**, following Battery care: temperature, time spent above 80 %, an alert when it runs hot,
   30-day history.
3. ***arr suite** (Sonarr, Radarr) with Jellyfin: upcoming episodes and films, downloads in progress.
4. **Pi-hole / AdGuard Home:** queries blocked today, a "pause blocking for 5 min" button.
5. **Connection quality:** periodic speed test and latency to the router, with a chart.
6. **Syncthing / backups:** sync state per folder, date of the last successful backup.
7. **Windows Update:** pending updates, restart required, a button to postpone.

## Reminder: upstream roadmap items still missing

A list checked against the code on 2026-12-16 (PhoneBox 0.11.6) was made separately. Note that the upstream roadmap is
not up to date: about forty of its items have already shipped.
