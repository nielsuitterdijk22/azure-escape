# Azure Escape

**Night shift at Contoso Cloud.** A free, browser-based Azure escape room in the spirit of
[Admin Escape](https://azureblog.co.uk/play/): six fictional-but-realistic Azure incidents,
each with three locks — **Investigate** (find the cause), **Change** (fix it), **Test** (prove it).

## The six rooms

| # | Room | The real failure mode |
|---|------|------------------------|
| 1 | The Silent 500 | AFD → AppGW (re-encrypt): the AppGW's **origin cert** expired while AFD's front cert stayed valid — customers just get a plain 500 with a green padlock |
| 2 | Who Moved My DNS? | A Policy `modify` effect **replaced** a Private Endpoint's DNS zone group instead of appending — the record moved to the central zone, so the isolated VNet gets the public answer |
| 3 | The Hairpin | AZFW migration moved the spoke UDRs but not the VM's own public IP — inbound arrives at the VM directly, its replies die at the firewall (asymmetric by construction) |
| 4 | Seven Minutes After | App Service SKU change changed the outbound IPs; SQL/Key Vault firewalls still trusted the old ones |
| 5 | Quota Quandary | AKS cluster autoscaler blocked — StandardDSv3Family vCPU quota exhausted in-region |
| 6 | No Room at the Registry | New AKS nodes fail to provision — firewall allow-list blocks MCR data endpoints (`*.mcr.microsoft.com`, `*.cdn.mscr.io`) |

## Play

No build step, no dependencies, no sign-in, no tracking.

```bash
cd escaperoom
python3 -m http.server 8123
# open http://localhost:8123
```

(Or just open `index.html` directly in a browser.)

## How it works

- Every room has a **mock Azure portal**: a Home dashboard (Azure-services tiles, clickable recent
  resources, a service-health card), resource nav on the left, and real portal-style resource
  blades — side menus grouped into General / Monitoring / Settings sections (Overview, Activity
  log, IAM, Tags, Alerts, Logs with KQL preloaded, plus resource-specific config). Clues and red
  herrings both live in there; finding them is the investigation. Wrong answers cost **damage**.
- Every room has a **par time**. Hints are available everywhere — every lock, every stage, and one
  in the portal header — and each asks you to **confirm** before it adds **1:00** to your clock.
- Stars: 1 for escaping, 2 for zero damage, 3 for beating par. Hints don't cost stars, they cost
  time — and time is the score: your best time per room is kept on the home screen.
- **Scoreboard**: set your name when you first open the app ("night shift roster") — every escape
  then lands on the per-room top 10: name, time, stars, damage, hints. Open the 🏆 Scoreboard from
  the home screen. Kept in `localStorage` on your device only, like all progress.
- Escape Room 1 and all rooms unlock. Progress is kept in `localStorage` on your device only.
- Each room ends with a **debrief**: what happened, the real fix, how to prevent it, and
  links to the Microsoft Learn documentation.
- Keyboard: `1`–`9` pick an option, `H` asks for a hint, `Esc` leaves the room.

## Files

```
index.html        shell
css/styles.css    Azure-night theme
js/rooms.js       game bootstrap
js/rooms-1.js     rooms 1–3 (content)
js/rooms-2.js     rooms 4–6 (content)
js/app.js         engine: mock portal, locks, timer, damage, hints, stars, save
```

## Deploy

It's a static site — any static host works: GitHub Pages, Azure Static Web Apps, or
`az storage blob upload-batch` into a `$web` container.

## Adding a room

Duplicate a room object in `js/rooms-1.js` / `js/rooms-2.js` and push it to `GAME.rooms`.
A room needs: `briefing`, `portal` (`home` body plus `resources[]` — name, kind, icon and `tabs[]`
with `{ name, body, kql? }`; mix real clues and dead ends), three `locks` (one `choice` for the
investigation, two `steps` for change and test — each option needs `text`, `ok`, `why`, and
optionally an `output` shown on a correct pick), and a `debrief`.
