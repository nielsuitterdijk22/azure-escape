# Cloud Escape

**Night shift at Contoso Cloud.** A free, browser-based escape room in the spirit of
[Admin Escape](https://azureblog.co.uk/play/): pick your console — **Azure** or **AWS** —
and work six fictional-but-realistic incidents on that cloud, each with three locks —
**Investigate** (find the cause), **Change** (fix it), **Test** (prove it).

First open shows an **opening screen**: put a name on the night-shift roster and pick
your console. You can switch consoles from the home screen at any time — progress,
stars and scoreboard entries are kept separately per cloud.

## The six rooms

| # | Room | The real failure mode |
|---|------|------------------------|
| 1 | The Silent 500 | AFD → AppGW (re-encrypt): the AppGW's **origin cert** expired while AFD's front cert stayed valid — customers just get a plain 500 with a green padlock |
| 2 | Who Moved My DNS? | A Policy `modify` effect **replaced** a Private Endpoint's DNS zone group instead of appending — the record moved to the central zone, so the isolated VNet gets the public answer |
| 3 | The Hairpin | AZFW migration moved the spoke UDRs but not the VM's own public IP — inbound arrives at the VM directly, its replies die at the firewall (asymmetric by construction) |
| 4 | Seven Minutes After | App Service SKU change changed the outbound IPs; SQL/Key Vault firewalls still trusted the old ones |
| 5 | Quota Quandary | AKS cluster autoscaler blocked — StandardDSv3Family vCPU quota exhausted in-region |
| 6 | No Room at the Registry | New AKS nodes fail to provision — firewall allow-list blocks MCR data endpoints (`*.mcr.microsoft.com`, `*.cdn.mscr.io`) |

## The six AWS rooms

The AWS floor mirrors the same six failure modes on AWS services — the same night,
the same mistakes, a different console.

| # | Room | The real failure mode |
|---|------|------------------------|
| 1 | The Silent 502 | CloudFront → ALB (re-encrypt): the ALB listener's **imported** ACM cert expired — imported certs never auto-renew — while the ACM-issued front cert stayed valid, so the edge serves blank 502s behind a green padlock |
| 2 | Who Moved My DNS? | A central-DNS Terraform apply flipped the RDS interface endpoint to `private_dns_enabled = false` — the isolated, NAT-less VPC resolves the database's **public** IP and its SYNs go nowhere |
| 3 | The Hairpin | A Network Firewall inspection rollout repointed the **public** subnet's default route at the firewall while the host kept its EIP — replies arrive at the stateful engine with no matching flow and are dropped (asymmetric by construction) |
| 4 | Seven Minutes After | An instance refresh moved the app fleet into new subnets; the RDS/ElastiCache security groups still allow the **old subnet CIDR** — the durable fix is an SG-reference rule, not another CIDR |
| 5 | Quota Quandary | Karpenter can't scale EKS — the account's EC2 **On-Demand Standard vCPU quota** (Service Quotas, buried at 2am) is exhausted 64/64 |
| 6 | No Room at the Registry | New EKS nodes join but every pod hits ImagePullBackOff — the ecr.dkr **VPC endpoint policy** allow-lists only the old node group's IAM role |

## Play

No build step, no dependencies, no sign-in, no tracking.

```bash
cd escaperoom
python3 -m http.server 8123
# open http://localhost:8123
```

(Or just open `index.html` directly in a browser.)

## How it works

- On first open you get an **opening screen**: a name for the scoreboard and an
  **Azure / AWS toggle** — pick the console for tonight's shift.
- Every room has a **mock cloud console** (Azure portal or AWS Management Console,
  styled for each): a Home dashboard (service tiles, clickable recent resources, a
  service-health card), resource nav on the left, and portal-style resource pages —
  side menus grouped into sections (Overview, activity, monitoring, settings, plus
  resource-specific config). Clues and red herrings both live in there; finding them
  is the investigation. Wrong answers cost **damage**.
- Every room has a **par time**. Hints are available everywhere — every lock, every
  stage, and one in the portal header — and each asks you to **confirm** before it
  adds **1:00** to your clock.
- Stars: 1 for escaping, 2 for zero damage, 3 for beating par. Hints don't cost stars,
  they cost time — and time is the score: your best time per room is kept on the home
  screen.
- **Scoreboard**: every escape lands on the per-room top 10: name, time, stars,
  damage, hints. Open the 🏆 Scoreboard from the home screen. Kept in `localStorage`
  on your device only, like all progress.
- Room 1 and all rooms unlock. Progress is kept in `localStorage` on your device only,
  per cloud: Azure rooms and AWS rooms track separately.
- Each room ends with a **debrief**: what happened, the real fix, how to prevent it,
  and links to the Microsoft Learn or AWS documentation.
- Keyboard: `1`–`9` pick an option, `H` asks for a hint, `Esc` leaves the room.

## Files

```
index.html          shell
css/styles.css      night theme (Azure) + AWS console theme
js/rooms.js         game bootstrap (GAME.rooms + GAME.awsRooms)
js/rooms-1.js       Azure rooms 1–3 (content)
js/rooms-2.js       Azure rooms 4–6 (content)
js/aws-rooms-1.js   AWS rooms 1–3 (content)
js/aws-rooms-2.js   AWS rooms 4–6 (content)
js/app.js           engine: provider toggle, mock portal, locks, timer, damage, hints, stars, save
tools/validate-rooms.js  sanity-checks all room content against the engine's data contract
```

## Deploy

It's a static site — any static host works: GitHub Pages, Azure Static Web Apps,
AWS S3 + CloudFront (`aws s3 sync . s3://your-bucket`), or
`az storage blob upload-batch` into a `$web` container.

## Adding a room

Duplicate a room object in the content files (`js/rooms-1.js`/`js/rooms-2.js` for
Azure, `js/aws-rooms-1.js`/`js/aws-rooms-2.js` for AWS) and push it to
`GAME.rooms` or `GAME.awsRooms`.
A room needs: `briefing`, `portal` (`home` body plus `resources[]` — name, kind, icon
and `tabs[]` with `{ name, body, kql? }`; mix real clues and dead ends), three `locks`
(one `choice` for the investigation, two `steps` for change and test — each option
needs `text`, `ok`, `why`, and optionally an `output` shown on a correct pick), and a
`debrief`.
