# Freebox

The **Freebox** widget shows a Freebox, the internet box of the French provider [Free](https://www.free.fr), read through
Freebox OS's own API ([dev.freebox.fr](https://dev.freebox.fr/sdk/os/)). It only reads: it changes no setting, never
restarts the box and never starts a Wi-Fi scan (a scan cuts the Wi-Fi for a moment).

The widget's **Show** option picks the view; add the widget several times to see several.

| View | What it shows |
|---|---|
| **Overview** | The connection, the live download and upload with the last minutes as a line, the devices online, how long the box has been up and its hottest temperature |
| **Connection** | The rates against the line's own speed, the data exchanged since the connection started, the fibre's light, and with **Show the public IP addresses** (off by default) the IPv4 and IPv6 addresses |
| **Connected devices** | Each device with its rate, its Wi-Fi signal, link speed, data used and time connected, the busiest first; **Also list devices that left** adds the others with when they were last seen |
| **Ethernet ports** | Each port's link speed, rate, errors and the devices behind it |
| **Wi-Fi** | Each band's networks, channel, how busy the channels are, and the networks nearby as the box last saw them |
| **System** | The model, firmware, uptime, temperatures and fans |
| **History** | The internet traffic, the Ethernet ports' or the temperatures over the last hour, 24 hours or 7 days, from the box's own record |

## Connect it

1. The computer must be on the Freebox's network.
2. In **Settings › Connections › Internet provider**, turn on **Read a Freebox** and press **Connect the Freebox**.
3. The Freebox asks on its own front whether to accept **PhoneBox**: accept it there. There is no password to type.
   If Settings says that applications are blocked, Freebox OS refuses new requests: allow them in **Gestion des accès**,
   connect, then turn that off again if you like. The access already granted keeps working.
4. Save, and add the **Freebox** widget to a page.

## What it can do, and how to undo it

The Freebox gives every new application its default permissions. PhoneBox needs none of them: reading is always allowed.
In **Freebox OS › Gestion des accès › Applications** you can untick them all for PhoneBox, or remove PhoneBox to withdraw
its access. **Forget this Freebox** in Settings only makes this computer forget the access.

The access is kept in `freebox-token.json` next to your settings, readable by your user only. It is never shown, never sent
to the phone, and never sent to the box itself (the box gets a proof computed from it). The agent talks to the box over
HTTPS only and trusts only the certificate authorities Free publishes, so no other device can pass for it.

## Limits

- The rate of a device comes from the Freebox's Wi-Fi or its repeater. A wired device shows its
  port's rate, so only when it is alone on that port: behind another switch, the port still shows the total.
- What a box has depends on its model: a part it does not have is left out.
- Free marks the history as unstable in its API, so it may change with a firmware update.
