# Personal roadmap (`custom` branch)

My own roadmap, kept next to the upstream project's ([ROADMAP.md](ROADMAP.md)), which stays as upstream wrote it and is
not changed here. This file only lists what I want to add or change on my branch.

Ideas follow the [integration guide](INTEGRATION-GUIDE.md): a feature that several vendors offer becomes **one widget
with a source choice**, not one widget per vendor.

## Already done on `custom`

- French translations corrected, missing texts added, tray menu texts fixed.
- Battery care: says when it cannot work or when Android already limits charging, and logs a repeated failure once.
- Tray: opens the log and `config.json` without Notepad.
- Now playing: a browser whose id happens to contain "vlc" is no longer taken for VLC.
- Settings › System › Translations: an editor for my own corrections of the interface text, in any language, kept in
  `config.json` (`translations`) and sent to the phones. Each correction must keep exactly the placeholders (`{n}`) and
  tags (`<b>`) of the English text: the agent refuses a save that breaks this, and the settings page and the panel
  ignore such a correction and show the shipped text. Covers the dictionary keys and the catalog and panel texts keyed
  by their English text. Filters (overridden, needs review after an update, not translated yet, same as English,
  inconsistent): names such as Claude Code or Jellyfin are left out of both English lists. Find and replace, import of a
  `translations.json` with a preview, export as `translations.json` or as a diff for a pull request.
  Not done yet: "Show on phone" (outlining a string on the phone).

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
