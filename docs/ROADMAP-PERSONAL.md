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

## Ideas to evaluate

In order of likely value:

1. **Encrypt secrets at rest, tied to this computer.** Today every token and password (Wi-Fi key, Home Assistant,
   Spotify, Plex, Immich, Steam, OBS, MQTT, mail, Slack, remote machine keys) sits in plain text in `config.json`, and
   the TLS keys in `lan-cert.pfx` without a password. Idea: encrypt each secret value with the Windows DPAPI
   (`ProtectedData`, CurrentUser scope), stored as `"dpapi:<base64>"` so the rest of the file stays readable.
   Existing plain values are migrated on the next save. Keychain on macOS and the Secret Service on Linux, with the
   current owner-only file as the fallback (headless machines). Limits: it protects copies of the file (backups,
   cloud sync, a config shared for support, another account), not malware running as the same user; a config copied
   to another PC loses its secrets, which must be typed again. Good candidate to propose upstream.
2. **Full VLC control** through its HTTP interface: playlist, subtitles, audio track, playback speed.
3. **Panel battery health**, following Battery care: temperature, time spent above 80 %, an alert when it runs hot,
   30-day history.
4. ***arr suite** (Sonarr, Radarr) with Jellyfin: upcoming episodes and films, downloads in progress.
5. **Pi-hole / AdGuard Home:** queries blocked today, a "pause blocking for 5 min" button.
6. **Connection quality:** periodic speed test and latency to the router, with a chart.
7. **Syncthing / backups:** sync state per folder, date of the last successful backup.
8. **Windows Update:** pending updates, restart required, a button to postpone.

## Reminder: upstream roadmap items still missing

A list checked against the code on 2026-12-16 (PhoneBox 0.11.6) was made separately. Note that the upstream roadmap is
not up to date: about forty of its items have already shipped.
