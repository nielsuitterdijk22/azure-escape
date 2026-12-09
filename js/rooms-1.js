/* Rooms 1–3: AppGW certificate expiry, Private Endpoint DNS policy, Azure Firewall hairpin */

/* ============================================================
   ROOM 1 — AFD → AppGW: the origin certificate expired (plain 500s)
   ============================================================ */
GAME.rooms.push({
  id: "appgw",
  num: 1,
  name: "The Silent 500",
  topic: "Azure Front Door · Application Gateway",
  difficulty: "Medium",
  par: 360,
  runHint: "Start with what a customer sees, then work backwards from who answered.",
  briefing: [
    "00:47, Tuesday night. Users report shop.contoso.com returning a plain 500. The alert storm started forty-two minutes ago.",
    "The app team says the app is healthy — every dashboard green. Nobody has deployed since Friday.",
    "Marta messages: “Healthy apps don't serve 500s to every customer. Something is refusing to serve and it isn't telling us why. Find it, fix it without making things worse, and prove it before the 01:15 status update.”",
    "Open the three locks: find the cause, apply the fix, prove it works. Wrong moves cost you."
  ],
  portal: {
    home: `Subscription: Contoso-Production (pay-as-you-go) · West Europe
All resources: 23 · <span class="t-bad">1 service health event: shop.contoso.com availability (active, since 00:05)</span>

<span class="t-dim">-- Pick a resource on the left to investigate. Clues and dead ends both live in here.</span>`,
    alert: { title: "Availability — shop.contoso.com is failing (HTTP 500)", detail: "Front Door is serving 500s to all customers. Backend and origin health under investigation.", time: "fired 00:05 · Service health" },
    resources: [
      {
        name: "afd-shop",
        kind: "Front Door profile",
        icon: "&#127760;",
        group: "rg-shop",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Front Door profile     afd-shop (Standard)
State                  Active
Frontend endpoint      shop.contoso.com
TLS certificate        CN=shop.contoso.com — expires <span class="t-ok">2027-11-30 ✅</span>
WAF policy             waf-shop (Prevention)
Origin groups          og-shop → origin: appgw-shop (HTTPS 443)

<span class="t-dim">-- The padlock customers see is fine. Whatever serves the 500 sits behind this.</span>` },
              { name: "Activity log", body: `2026-11-30 09:12   Microsoft.Cdn/profiles/write   certbot   "renewed front certificate"
(no operations since)

<span class="t-dim">-- The front cert was renewed on schedule. Nothing else touched this profile.</span>` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   storefront
owner      platform-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Frontend domains", body: `Endpoint        shop.contoso.com
Domains        shop.contoso.com (validated)
Certificate    shop-contoso-com — expires <span class="t-ok">2027-11-30 ✅</span>
State          Enabled` },
              { name: "Origin groups", body: `og-shop   → origin: appgw-shop   protocol HTTPS 443
  health probe: path /healthz · interval 60s · tolerated failures 3` },
              { name: "Origins", body: `origin name             appgw-shop
type                    App Gateway
hostname                origin-shop.contoso.net
origin host header      origin-shop.contoso.net
protocol / port         HTTPS / 443
certificate name check  Enabled

<span class="t-dim">-- Protocol and port here apply to the edge-to-origin leg, not the customer leg.</span>` },
              { name: "Origin health", body: `origin                    appgw-shop
state                     <span class="t-bad">UNHEALTHY</span>
probe success rate (5m)   <span class="t-bad">0%</span>
last probe                10 seconds ago
error detail              — (none shown)

<span class="t-dim">-- Probes run every 60s; three consecutive failures mark the origin down.</span>` },
              { name: "WAF policy", body: `Mode                   Prevention
OWASP 3.2 ruleset      Enabled (all rule groups)
Blocked requests (1h)  <span class="t-ok">0</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Alerts", body: `1 fired alert (active):
  og-shop origin health — Degraded    fired 00:05

<span class="t-dim">-- A green dashboard everywhere else — and one red light here.</span>` },
              { name: "Logs", body: `500   14,203
200       41   <span class="t-dim">(health probes / internal)</span>

<span class="t-dim">-- The 500s are served by the edge itself. The origin never answered a single request.</span>`, kql: "AzureFrontDoorAccessLog | where TimeGenerated > ago(1h) | summarize Requests = count() by HttpStatusCode_s" }
            ]
          },
        ]
      },
      {
        name: "appgw-shop",
        kind: "Application Gateway",
        icon: "&#128737;&#65039;",
        group: "rg-shop",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Application Gateway    appgw-shop
State                 Running
Tier                  WAF_v2 (automatic scaling)
Backend pool          vmss-shop (4 targets)` },
              { name: "Activity log", body: `(no operations in the last 24 hours)
Last write: 2026-11-27 — listener config touch-up (platform-deploy)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   storefront
owner      platform-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Backend health", body: `pool 'vmss-shop': <span class="t-ok">4/4 targets Healthy</span> — "Probe OK, Http 200"

<span class="t-dim">-- All four targets answer 200 on /healthz, same as the last 24 hours.</span>` },
              { name: "Listeners", body: `Listener           https-443 (HTTPS)
Protocol           HTTPS, port 443
Certificate        origin-shop-contoso-net
Secret URI         https://kv-contoso-night.vault.azure.net/certificates/origin-shop-contoso-net
Version pinned?    No — resolves to the newest version

<span class="t-dim">-- One listener on 443; the secret reference is not pinned to a version.</span>` },
              { name: "HTTP settings", body: `appgw-httpsettings:  protocol HTTPS · port 443 · probe /healthz (30s) · cookie affinity off` },
              { name: "SSL certificates", body: `1 certificate attached:
  origin-shop-contoso-net — source: Key Vault (kv-contoso-night)
  <span class="t-dim">(the gateway holds the reference; the expiry lives in the vault)</span>` },
              { name: "WAF", body: `WAF mode               Prevention
blocked requests (1h)  <span class="t-ok">0</span>

<span class="t-dim">-- The WAF blocked nothing tonight.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Alerts", body: `0 fired alerts · 2 rules active (CPU 80%, 5xx rate)` }
            ]
          },
        ]
      },
      {
        name: "kv-contoso-night",
        kind: "Key Vault",
        icon: "&#128273;",
        group: "rg-shop",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Key Vault      kv-contoso-night (Premium)
Access model   Azure RBAC
Purge          protection on
Soft delete    90 days` },
              { name: "Activity log", body: `2026-11-30 09:12   Certificates/import   certbot   shop-contoso-com (new version)
(no further operations — last 9 days)

<span class="t-dim">-- Certificates/import is the only certificate operation in this window.</span>` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   secrets
owner      platform-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Certificates", body: `Name                     Status        Expires
shop-contoso-com         enabled       <span class="t-ok">2027-11-30 23:59:59</span>
origin-shop-contoso-net  enabled       <span class="t-bad">2026-12-08 23:59:59 — EXPIRED</span>

<span class="t-dim">-- The public cert gets all the attention. The origin cert is a cert too — it just failed its first birthday.</span>` },
              { name: "Secrets", body: `7 secrets (names only — values are never displayed here)` },
              { name: "Keys", body: `3 keys — HSM-backed · rotation enabled` },
              { name: "Networking", body: `Vault firewall: allow from jump subnet only — unchanged for months.

<span class="t-dim">-- Nothing wrong here tonight.</span>` }
            ]
          },
        ]
      },
      {
        name: "vmss-shop",
        kind: "VM scale set",
        icon: "&#128230;",
        group: "rg-shop",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `VM scale set          vmss-shop
Instances             <span class="t-ok">4 (all Running)</span>
SKU                   Standard_D4s_v5
Orchestration         Uniform
Latest image update   2026-11-30

<span class="t-dim">-- The storefront fleet is up. Zero problems here.</span>` },
              { name: "Activity log", body: `2026-11-30 22:04   virtualMachineScaleSets/write   platform-deploy   "node image update"
(no operations since)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   storefront
owner      platform-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Instances", body: `vmss-shop_0 … _3 — all Running · no failed provisioning events` },
              { name: "Autoscale", body: `min 4 / max 8 / current 4 — scale policy: default` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Alerts", body: `0 fired alerts` }
            ]
          },
        ]
      },
      {
        name: "Cloud Shell",
        kind: "Terminal",
        icon: "&#9000;",
        menu: [
          {
            section: "Sessions",
            items: [
              { name: "customer view", body: `<span class="t-prompt">$</span> curl -v https://shop.contoso.com
* Connected to shop.contoso.com (13.107.236.10) port 443
<span class="t-ok">* SSL connection using TLSv1.3 — certificate OK: CN=shop.contoso.com, expires Nov 2027</span>
&gt; GET / HTTP/2
<span class="t-bad">&lt; HTTP/2 500</span>
&lt; x-azure-ref: 0XFR1ZQAAAA…   RequestId: 7c2f9e…
&lt; (unbranded error page — no HTML from the app, no hint of why)

<span class="t-dim">-- Front Door answered (x-azure-ref) — not the app. By itself, the 500 tells you almost nothing.</span>` },
              { name: "network checks", body: `<span class="t-prompt">$</span> curl -v https://origin-shop.contoso.net
* Connected to origin-shop.contoso.net (20.72.19.201) port 443
* TLSv1.3 (IN), TLS alert, certificate expired (55):
<span class="t-bad">* SSL certificate problem: certificate has expired</span>
<span class="t-bad">curl: (60) SSL peer certificate or SSH remote key is not OK</span>

<span class="t-dim">-- The origin host presents its own certificate during the handshake. The vault lists every certificate and its expiry date.</span>` },
              { name: "dns check", body: `<span class="t-prompt">$</span> dig +short shop.contoso.com
13.107.236.10
<span class="t-prompt">$</span> dig +short origin-shop.contoso.net
20.72.19.201

<span class="t-dim">-- Both hostnames resolve to routable addresses.</span>` }
            ]
          },
        ]
      }
    ]
  },
  locks: [
    {
      id: "investigate",
      kind: "choice",
      label: "Lock 1 · Investigate",
      title: "Find the cause",
      prompt: "Users report plain 500s. The app's dashboards are all green. What is the cause?",
      options: [
        {
          text: "The storefront app crashed — the fleet is returning 500s from the app tier.",
          ok: false,
          why: "The app never saw a request tonight — Front Door can't reach the App Gateway at all, and the App Gateway's backends are 4/4 healthy with 200s. Wrong direction: this 500 never came from the app."
        },
        {
          text: "A Front Door routing change broke the path between customers and the backend pool.",
          ok: false,
          why: "The Front Door config hasn't changed in weeks — and the origin health probe is failing, not the route."
        },
        {
          text: "The WAF on the App Gateway is blocking Front Door's origin health probes.",
          ok: false,
          why: "The WAF log shows zero blocked requests. The probes die during the TLS handshake — before any HTTP exists for a WAF to inspect."
        },
        {
          text: "The App Gateway's origin certificate expired at 23:59 — Front Door can't reach it.",
          ok: true,
          why: "Right. Re-encryption means two TLS handshakes per request: customer↔Front Door (fine — that's the green padlock) and Front Door↔AppGW (expired since 23:59:59). Front Door marked the origin unhealthy and served 500s. The cert everyone watches was fine; the cert nobody watched wasn't."
        }
      ],
      hints: [
        "A 500 served by the edge means the edge couldn't get an answer from its origin. What sits between Front Door and the app — and does it have its own TLS handshake?",
        "The edge dials the origin hostname itself, over HTTPS. The terminal has a second session — run it."
      ]
    },
    {
      id: "change",
      kind: "steps",
      label: "Lock 2 · Change",
      title: "Fix it",
      intro: "You know what expired. The CA issued a fresh certificate an hour ago — serve it without dropping anyone.",
      stages: [
        {
          prompt: "Before you touch anything, which view shows the edge's own verdict on the origin?",
          options: [
            {
              text: "The app's deployment history — roll back whatever shipped today.",
              ok: false,
              why: "Nothing shipped, and the app never saw a request. You'd be rolling back the wrong layer of the stack."
            },
            {
              text: "Front Door's origin health — the edge's view of the origin.",
              ok: true,
              why: "Unhealthy at 0% probe success. Front Door won't tell you WHY the probes fail — it only tells you THAT they fail. The why came from your own curl to the origin. Watch this panel: it's your recovery signal once the cert is rotated.",
              output: `<span class="t-prompt">$</span> (portal) og-shop → origin appgw-shop:
  State: <span class="t-bad">UNHEALTHY</span>   probe success rate (5 min): <span class="t-bad">0%</span>
  <span class="t-dim">-- no error detail shown; Front Door reports THAT, not WHY</span>`
            },
            {
              text: "The front certificate on Front Door — i.e. what the padlock shows.",
              ok: false,
              why: "That cert is valid until November 2027 and was rotated last month. It has been fine all night. The padlock is exactly the green herring that misled everyone."
            }
          ]
        },
        {
          prompt: "Your curl to the origin says “certificate expired” — but which certificate, and where does it live?",
          options: [
            {
              text: "The front cert in Front Door — its secret or Key Vault reference.",
              ok: false,
              why: "It was rotated in November and is valid to 2027 — the cert customers see. Checking it again won't un-expire the origin."
            },
            {
              text: "Switch the origin to HTTP while you figure it out, so the site comes back.",
              ok: false,
              why: "You'd route production storefront traffic in plaintext from the edge to origin. Security will veto that in about four seconds. Damage."
            },
            {
              text: "The certificate the App Gateway's listener presents — held in Key Vault.",
              ok: true,
              why: "Right — re-encrypt means two handshakes: customer↔Front Door (healthy) and Front Door↔AppGW (expired at 23:59:59). The origin cert is the one nobody rotated.",
              output: `<span class="t-prompt">$</span> az network application-gateway ssl-cert list -g rg-shop -n appgw-shop
[
  {
    "name": "origin-shop-contoso-net",
    "keyVaultSecretId": "https://kv-contoso-night.vault.azure.net/certificates/origin-shop-contoso-net"
  }
]

<span class="t-prompt">$</span> az keyvault certificate show --vault-name kv-contoso-night \\
    --name origin-shop-contoso-net --query "attributes.expires"
"2026-12-08T23:59:59Z"`
            }
          ]
        },
        {
          prompt: "The CA issued a fresh origin certificate. Serve it tonight — without giving up Key Vault rotation for next year.",
          options: [
            {
              text: "Import it into the vault as a new version, then refresh the listener.",
              ok: true,
              why: "The listener follows the secret without a pinned version — the gateway serves the new certificate, and Front Door's probes recover on the next cycle. No downtime, no listener surgery.",
              output: `<span class="t-prompt">$</span> az keyvault certificate import --vault-name kv-contoso-night \\
    --name origin-shop-contoso-net --file origin-shop-contoso-net.pfx
{
  "attributes": { "expires": "2027-12-08T23:59:59Z" },
  "version": "9b4de0c27a1f48b3a6e5f7d8c9e0f1a2"
}

<span class="t-prompt">$</span> az network application-gateway ssl-cert update -g rg-shop \\
    --gateway-name appgw-shop --name origin-shop-contoso-net \\
    --key-vault-secret-id "https://kv-contoso-night.vault.azure.net/secrets/origin-shop-contoso-net"
'Succeeded' — TLS config updated with zero dropped connections.
<span class="t-dim">(next probe cycle) originGroup og-shop: probeResult: HEALTHY ×4</span>`
            },
            {
              text: "Upload the new PFX directly into the App Gateway, bypassing the vault.",
              ok: false,
              why: "It would work tonight — and put you right back here next year. A static PFX upload loses Key Vault rotation, versioning and expiry tracking. Damage."
            },
            {
              text: "Delete and recreate the App Gateway's HTTPS listener with the new cert.",
              ok: false,
              why: "You'd take the origin's front door off its hinges during a live incident to swap a certificate you can rotate in place. Damage."
            }
          ]
        },
        {
          prompt: "Probes are green and customers can buy again. Before the 01:15 update, one more thing:",
          options: [
            {
              text: "Nothing — the front cert gets renewed; that's what matters.",
              ok: false,
              why: "The front cert is the one that DIDN'T cause this. It's the invisible certs that page you. Ask why the origin cert's expiry wasn't watched."
            },
            {
              text: "Switch Front Door's health probe to TCP so TLS failures stop paging anyone.",
              ok: false,
              why: "You'd blind yourself to exactly the failure that broke the site tonight. Probes exist to tell the truth. Damage."
            },
            {
              text: "Set expiry alerts on every cert in the chain — front and origin alike.",
              ok: true,
              why: "Every TLS termination point is a certificate with an expiry date. A chain is only as monitored as its least-watched certificate — and tonight, the least-watched one won.",
              output: `<span class="t-prompt">$</span> az monitor metrics alert create --name cert-expiry-30d-all \\
    --scope "/subscriptions/…/vaults/kv-contoso-night" …
"cert-expiry-30d-all" — fires 30 days before ANY Key Vault certificate expires.
Runbook updated: renewal checklist now covers both TLS termination points (Front Door + AppGW origin).`
            }
          ]
        }
      ],
      hints: [
        "The x-azure-ref header means the edge answered — the app never spoke. Front Door has an origin health view: can the edge even reach the origin?",
        "The origin config gives you a hostname over HTTPS — re-encrypt means the origin presents its own certificate. Which cert in the vault has a matching name?",
        "The listener pulls its cert from Key Vault by secret. A new version in the vault beats surgery on the gateway.",
        "Whatever broke tonight had a date in the vault. What tells you before the next date arrives?"
      ]
    },
    {
      id: "test",
      kind: "steps",
      label: "Lock 3 · Test",
      title: "Prove it",
      intro: "Marta wants proof before the 01:15 status update. Prove customers can buy again — properly.",
      stages: [
        {
          prompt: "How do you prove the fix?",
          options: [
            {
              text: "Check the padlock — the front certificate is valid.",
              ok: false,
              why: "It was valid all night, right through the outage. The padlock is what misled everyone at 00:47; it cannot be what closes the incident at 01:15."
            },
            {
              text: "Backend health on the App Gateway, same as during the outage.",
              ok: false,
              why: "4/4 healthy since the beginning — that was true during the outage too. Warm half-evidence is how this incident hid in plain sight."
            },
            {
              text: "curl the public URL end to end, and check the origin health view.",
              ok: true,
              why: "The full chain, edge to origin: one customer, two handshakes, one answer.",
              output: `<span class="t-prompt">$</span> curl -sv https://shop.contoso.com -o /dev/null 2>&1 | grep -E "subject|expire|HTTP/"
<span class="t-ok">*  subject: CN=shop.contoso.com   expire date: Nov 2027</span>
*  SSL connection using TLSv1.3   <span class="t-dim">← customer ↔ Front Door</span>
<span class="t-ok">&lt; HTTP/2 200</span>                        <span class="t-dim">← Front Door ↔ AppGW ↔ VMSS</span>

<span class="t-prompt">$</span> (Front Door diagnostics)  originGroup og-shop:  probeResult: <span class="t-ok">HEALTHY ×4</span>`
            }
          ]
        },
        {
          prompt: "Which result closes the incident?",
          options: [
            {
              text: "The site loads for you — that's all the proof anyone needs.",
              ok: false,
              why: "Close on the full evidence: a Front Door 500 can mean ten things. Show the customer path AND the probe state — both, not just one."
            },
            {
              text: "Origin probes are healthy — Front Door can reach the AppGW again.",
              ok: false,
              why: "Green probes prove the edge-to-origin link — not that customers are being served. Finish the evidence before you call it."
            },
            {
              text: "HTTP 200 through Front Door, plus HEALTHY origin probes.",
              ok: true,
              why: "Both halves of the chain, verified. That's what you show at 01:15. Lock open.",
              output: `<span class="t-prompt">$</span> curl -s -o /dev/null -w "%{http_code}\\n" https://shop.contoso.com
<span class="t-ok">200</span>
<span class="t-prompt">$</span> curl -s https://shop.contoso.com | grep -c "add-to-cart"
<span class="t-ok">3</span>`
            }
          ]
        }
      ],
      hints: [
        "The outage hid between two TLS handshakes. Pick the test that crosses both.",
        "Don't close on half a chain — customers hit the front, Front Door hits the origin."
      ]
    }
  ],
  debrief: {
    happened: "shop.contoso.com runs Front Door → App Gateway with re-encryption: two TLS handshakes per request, two certificates. The customer-facing cert was rotated in November; the App Gateway's origin certificate expired at 23:59:59. Front Door failed the origin handshake, marked the origin unhealthy, and served plain 500s. The green padlock — the cert everyone watches — masked the cert nobody watched.",
    fix: "Rotate the origin certificate: import the renewed cert into Key Vault as a new version and refresh the App Gateway listener's certificate reference. Front Door's probes recover within a cycle. Prove both halves: a customer 200 through the edge and HEALTHY origin probes.",
    prevent: "Monitor every certificate in the chain, not just the public one: origin/backend certs are certs too, and expiry alerts must cover the whole vault. Treat Front Door's origin health as a first-class signal — an unhealthy origin with healthy backends points at the edge-to-origin link — but remember it tells you THAT, never WHY: keep a direct curl-to-origin check in the runbook. In the renewal checklist, list every TLS termination point in the chain, front and back.",
    links: [
      { label: "End-to-end TLS with Azure Front Door", url: "https://learn.microsoft.com/azure/frontdoor/concept-end-to-end-tls" },
      { label: "Key Vault certificates for Application Gateway", url: "https://learn.microsoft.com/azure/application-gateway/key-vault-certs" },
      { label: "Monitor and renew Key Vault certificates", url: "https://learn.microsoft.com/azure/key-vault/certificates/overview-renew-certificate" }
    ]
  }
});

/* ============================================================
   ROOM 2 — Rogue policy overwrites Private Endpoint DNS zone group
   ============================================================ */
GAME.rooms.push({
  id: "pepdns",
  num: 2,
  name: "Who Moved My DNS?",
  topic: "Governance · Azure Policy · Private Endpoint DNS · isolated VNet",
  difficulty: "Hard",
  par: 480,
  runHint: "Resolve from both sides, then ask which private DNS zone each VNet is linked to.",
  briefing: [
    "01:32. Payments can't reach prod-sql since Friday evening. Your jumpbox in the hub resolves the database fine — and connects.",
    "The connectivity team's central-DNS initiative went live Friday. The payments app lives on vnet-isolated — no peering to the hub, no routing intent.",
    "Marta messages: “It works from here. It doesn't work from there. So the truth is somewhere in between.” Find it, fix it, prove it."
  ],
  portal: {
    home: `Subscription: Contoso-Production (pay-as-you-go) · West Europe
All resources: 56 · <span class="t-bad">1 active alert: payments app — database connectivity, isolated VNet only (since 01:22)</span>

<span class="t-dim">-- Pick a resource on the left. Clues and dead ends both live in here.</span>`,
    alert: { title: "Payments app — database connectivity failures (isolated VNet only)", detail: "Connections to prod-sql are failing from vnet-isolated. Hub connectivity is unaffected.", time: "fired 01:22 · Application Insights" },
    resources: [
      {
        name: "prod-sql",
        kind: "SQL server",
        icon: "&#128451;&#65039;",
        group: "rg-data",
        menu: [
          { section: "General", items: [
            { name: "Overview", body: `Server                  prod-sql
State                   Online
FQDN                    prod-sql.database.windows.net
Public network access    <span class="t-ok">Disabled</span>
Minimal TLS              1.2

<span class="t-dim">-- Public network access was never enabled on the server. Whatever the apps are hitting tonight, it isn't the public front door by design.</span>` },
            { name: "Activity log", body: `(no operations in the last 24 hours)` },
            { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

<span class="t-dim">-- Nothing unusual here.</span>` },
            { name: "Tags", body: `env        prod\nworkload   payments\nowner      data-team\nregion     westeurope` },
          ]},
          { section: "Settings", items: [
            { name: "Networking", body: `Firewall rules:
  jumpbox   10.0.9.4 → 10.0.9.4   (created 8 months ago)

<span class="t-dim">-- One rule for the jumpbox, unchanged for months.</span>` },
            { name: "Private endpoint connections", body: `pep-prod-sql    state: Approved    requested by: data-team    created: 8 months ago` },
            { name: "Microsoft Entra admin", body: `sql-admins (group) — configured 8 months ago` },
          ]},
          { section: "Monitoring", items: [
            { name: "Alerts", body: `0 fired · 1 rule active (deadlocks)` },
            { name: "Logs", kql: "AzureDiagnostics | where Category == \"Errors\" | summarize Errors = count()", body: `<span class="t-dim">(0 rows returned)</span>

<span class="t-dim">-- The failing connections never reach the SQL engine. Whatever blocks them happens before SQL sees them.</span>` },
          ]},
        ]
      },
      {
        name: "pep-prod-sql",
        kind: "Private endpoint",
        icon: "&#128268;",
        group: "rg-data",
        menu: [
          { section: "General", items: [
            { name: "Overview", body: `Private endpoint     pep-prod-sql
Connection state     Approved
Private IP           10.0.2.10
Target               prod-sql (Microsoft.Sql/servers)
Custom DNS configs   prod-sql.privatelink.database.windows.net → 10.0.2.10

<span class="t-dim">-- The endpoint is healthy, approved, and still owns 10.0.2.10.</span>` },
            { name: "Activity log", body: `2026-12-04 17:44:10   privateDnsZoneGroups/write   policy-remediation   "replace zone config: rg-data → central"   Succeeded
(no operations since)

<span class="t-dim">-- One remediation write at 17:44, 24 minutes after the initiative was assigned.</span>` },
            { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   governance-pipeline (service principal)
  Reader        monitoring-agent` },
            { name: "Tags", body: `env        prod\nworkload   payments\nowner      data-team\nregion     westeurope` },
          ]},
          { section: "Settings", items: [
            { name: "DNS configuration", body: `Private DNS zone groups:
  default → privatelink.database.windows.net
            (central zone — rg-connectivity)      status: Succeeded
  Zone groups (1 of up to 5)

<span class="t-warn">Previous config (until Friday): privatelink.database.windows.net (rg-data) — replaced.</span>

<span class="t-dim">-- One zone group, one config: the PEP now maintains its record centrally only.</span>` },
            { name: "Private IP configuration", body: `nic/pep-prod-sql-ip: 10.0.2.10 (static) — subnet snet-data` },
          ]},
        ]
      },
      {
        name: "privatelink.database.windows.net (central)",
        kind: "Private DNS zone",
        icon: "&#127795;",
        group: "rg-connectivity",
        menu: [
          { section: "General", items: [
            { name: "Overview", body: `Private DNS zone    privatelink.database.windows.net
Scope               central — managed by the connectivity team
A record sets:       27
VNet links:           8

<span class="t-dim">-- Every VNet that resolves via the hub is linked here.</span>` },
            { name: "Activity log", body: `2026-12-04 17:44:12   privateDnsZones/A/write   policy-remediation   "prod-sql"   Succeeded
(no operations since)

<span class="t-dim">-- A record created here on Friday evening — at the same minute it vanished from rg-data.</span>` },
            { name: "Access control (IAM)", body: `Role assignments (3):
  Owner            contoso-admins (group)
  Network Contributor   connectivity-team (group)
  Contributor      governance-pipeline (service principal)` },
            { name: "Tags", body: `env        prod\nscope      central-dns\nowner      connectivity-team\nregion     westeurope` },
          ]},
          { section: "Settings", items: [
            { name: "VNet links", body: `vnet-hub              registration: Completed
vnet-spoke-payroll    registration: Completed
vnet-spoke-web        registration: Completed
… 8 links in total

<span class="t-dim">-- Eight links, all registration Completed.</span>` },
            { name: "Records", body: `A record sets (excerpt):
  prod-sql     → 10.0.2.10   (auto-maintained via zone group: pep-prod-sql)
  payroll-db   → 10.0.4.5
  reports-db   → 10.0.4.9

<span class="t-dim">-- The A record payments needs exists — central, current, and healthy.</span>` },
          ]},
        ]
      },
      {
        name: "privatelink.database.windows.net (rg-data)",
        kind: "Private DNS zone",
        icon: "&#127795;",
        group: "rg-data",
        menu: [
          { section: "General", items: [
            { name: "Overview", body: `Private DNS zone    privatelink.database.windows.net
Scope               team-managed (rg-data) — the zone the isolated VNet resolves through
A record sets:       13
VNet links:           1

<span class="t-dim">-- Still linked, still healthy — this zone never went anywhere.</span>` },
            { name: "Activity log", body: `2026-12-04 17:44:12   privateDnsZones/A/delete   policy-remediation   "prod-sql"   Succeeded
(no operations since)

<span class="t-dim">-- The delete at 17:44:12 was performed by policy-remediation, not by a user.</span>` },
            { name: "Access control (IAM)", body: `Role assignments (2):
  Owner          contoso-admins (group)
  Contributor   data-team (group)

<span class="t-dim">-- Nothing unusual here.</span>` },
            { name: "Tags", body: `env        prod\nworkload   data\nowner      data-team\nregion     westeurope` },
          ]},
          { section: "Settings", items: [
            { name: "VNet links", body: `vnet-isolated   registration: Completed   auto-registration: disabled

<span class="t-dim">-- The isolated VNet's only private resolution path — unchanged for months.</span>` },
            { name: "Records", body: `A record sets (excerpt):
  bi-db         → 10.0.2.11
  analytics-db  → 10.0.2.12

<span class="t-dim">-- 13 record sets. The Activity log shows one A-record delete on Friday at 17:44:12.</span>` },
          ]},
        ]
      },
      {
        name: "vnet-isolated",
        kind: "Virtual network",
        icon: "&#128376;&#65039;",
        group: "rg-data",
        menu: [
          { section: "General", items: [
            { name: "Overview", body: `VNet                 vnet-isolated (10.9.0.0/16) — no peering to the hub, no routing intent
Subnets              snet-app (10.9.1.0/24)
DNS servers          (default — Azure-provided DNS)
Private zone links   privatelink.database.windows.net (rg-data)

<span class="t-dim">-- Not connected to the connectivity hub. It resolves through its own linked zone, and nothing else.</span>` },
            { name: "Activity log", body: `(no operations in months)

<span class="t-dim">-- Whatever changed on Friday, it didn't change here.</span>` },
            { name: "Access control (IAM)", body: `Role assignments (2):
  Owner          contoso-admins (group)
  Contributor   legacy-apps (group)` },
            { name: "Tags", body: `env        prod\nworkload   payments\nowner      legacy-apps\nregion     westeurope` },
          ]},
          { section: "Settings", items: [
            { name: "DNS servers", body: `(default — Azure-provided DNS)

-- Default configuration, unchanged for months.` },
            { name: "VNet links", body: `privatelink.database.windows.net (rg-data)   — the only private zone linked to this VNet` },
            { name: "Subnets", body: `snet-app    10.9.1.0/24   NSG: nsg-app-legacy` },
          ]},
        ]
      },
      {
        name: "nsg-app-legacy",
        kind: "Network security group",
        icon: "&#128737;&#65039;",
        group: "rg-data",
        menu: [
          { section: "General", items: [
            { name: "Overview", body: `Network security group   nsg-app-legacy
Subnet                   snet-app (vnet-isolated)
Custom rules             2 (1 inbound · 1 outbound)

<span class="t-dim">-- Last edited nine months ago — long before Friday.</span>` },
            { name: "Activity log", body: `2026-03-14 10:02:33   networkSecurityGroups/write   legacy-apps   "add AllowAppMonitor"   Succeeded
(no operations since)

<span class="t-dim">-- Nothing changed here on Friday.</span>` },
            { name: "Access control (IAM)", body: `Role assignments (2):
  Owner          contoso-admins (group)
  Contributor   legacy-apps (group)

<span class="t-dim">-- Nothing unusual here.</span>` },
            { name: "Tags", body: `env        prod\nworkload   payments\nowner      legacy-apps\nregion     westeurope` },
          ]},
          { section: "Settings", items: [
            { name: "Inbound security rules", body: `Priority   Name               Port    Source           Action
150        AllowAppMonitor    8080    10.9.1.0/24      Allow
65000      AllowVnetInBound  Any     VirtualNetwork   Allow
65001      AllowAzureLoadBalancerInBound  Any  AzureLoadBalancer  Allow

<span class="t-dim">-- Inbound: allow rules only, no custom deny.</span>` },
            { name: "Outbound security rules", body: `Priority   Name               Port    Destination      Action
120        AllowSql1433       1433    Any              Allow
65000      AllowVnetOutBound  Any     VirtualNetwork   Allow

<span class="t-dim">-- Outbound 1433 is allowed. No custom deny.</span>` },
          ]},
        ]
      },
      {
        name: "init-enforce-approved-dns-zones",
        kind: "Policy initiative",
        icon: "&#9878;&#65039;",
        menu: [
          { section: "General", items: [
            { name: "Overview", body: `Initiative    Enforce approved DNS zones
Definition   "PEP zone groups must target central zones (rg-connectivity)"
Effect        <span class="t-warn">modify — replaces non-compliant zone group configs</span>
Assigned      2026-12-04 17:20 · subscription Contoso-Production
Compliance    <span class="t-ok">27/27 compliant</span> (3 remediations completed Friday)

<span class="t-dim">-- The policy did exactly what it said it would. Nothing failed.</span>` },
            { name: "Access control (IAM)", body: `Role assignments (2):
  Owner          contoso-admins (group)
  Contributor   governance-pipeline (service principal)

<span class="t-dim">-- The governance pipeline has rights to remediate.</span>` },
            { name: "Tags", body: `env        prod\nscope      governance\nowner      governance-team\nregion     westeurope` },
          ]},
          { section: "Settings", items: [
            { name: "Compliance", body: `Non-compliant: 0 — all remediations Succeeded` },
            { name: "Remediation history", body: `2026-12-04 17:44:10   modify PEP zone group (pep-prod-sql): rg-data → central     <span class="t-bad">Succeeded</span>
2026-12-04 17:41:02   modify PEP zone group (pep-cache): rg-data → central        <span class="t-bad">Succeeded</span>
2026-12-04 17:41:04   modify PEP zone group (pep-reports): rg-data → central     <span class="t-bad">Succeeded</span>

<span class="t-dim">-- Three remediations, three different PEPs, all within four minutes. All Succeeded.</span>` },
          ]},
        ]
      },
      {
        name: "Cloud Shell",
        kind: "Terminal",
        icon: "&#9000;",
        menu: [
          { section: "Sessions", items: [
            { name: "app-vm01 (vnet-isolated, via Bastion)", body: `<span class="t-prompt">app-vm01&gt;</span> nslookup prod-sql.database.windows.net
Server:  UnKnown (168.63.129.16)

Name:    prod-sql.database.windows.net
<span class="t-bad">Address:  20.105.213.115</span>

<span class="t-dim">-- A public IP, for a server whose public network access is Disabled.</span>` },
            { name: "jumpbox (vnet-hub)", body: `<span class="t-prompt">jumpbox&gt;</span> nslookup prod-sql.database.windows.net
Server:  UnKnown (168.63.129.16)

Name:    prod-sql.database.windows.net
<span class="t-ok">Address:  10.0.2.10</span>   (CNAME → prod-sql.privatelink.database.windows.net)

<span class="t-prompt">jumpbox&gt;</span> Test-NetConnection prod-sql.database.windows.net -Port 1433
RemoteAddress: 10.0.2.10   TcpTestSucceeded: <span class="t-ok">True</span>

<span class="t-dim">-- Both queries went to 168.63.129.16.</span>` },
          ]},
        ]
      },
    ]
  },
  locks: [
    {
      id: "investigate",
      kind: "choice",
      label: "Lock 1 · Investigate",
      title: "Find the cause",
      prompt: "From the hub it resolves and connects; from the isolated payments VNet it doesn't. What happened?",
      options: [
        {
          text: "The SQL server's public network access was re-enabled over the weekend.",
          ok: false,
          why: "Public network access has been Disabled the whole time — and it wouldn't explain two different answers for two different VNets."
        },
        {
          text: "The policy's remediation replaced the PEP's zone group — the record moved to the central zone.",
          ok: true,
          why: "Right. The remediation was meant to ADD the central zone to the PEP's zone group; instead its modify effect REPLACED the existing config. The A record moved to the central zone, and the team zone the isolated VNet resolves through lost it. The VNet itself was never touched — it still has its DNS; it just lost the record."
        },
        {
          text: "Azure DNS had a regional resolution outage over the weekend, now resolved.",
          ok: false,
          why: "There was no outage — and the hub path resolves and connects fine, right now, through the same Azure DNS."
        },
        {
          text: "The private endpoint was recreated on Friday without its DNS zone group.",
          ok: false,
          why: "The PEP was never recreated — its DNS configuration shows a healthy zone group, pointing at the central zone. Nothing is missing from the PEP; something moved underneath it."
        }
      ],
      hints: [
        "One console is in vnet-isolated, the other in the hub. Run the same query in both.",
        "The PEP and the central zone both look healthy. Where did the record live on Thursday — and where does it live now?"
      ]
    },
    {
      id: "change",
      kind: "steps",
      label: "Lock 2 · Change",
      title: "Fix it",
      intro: "Restore payments without recreating what the policy broke. You know where the record went — bring it back where the isolated VNet can see it.",
      stages: [
        {
          prompt: "First move?",
          options: [
            {
              text: "Restart the private endpoint — it may simply be wedged.",
              ok: false,
              why: "A restart changes nothing about resolution, and drops the endpoint for a minute. Damage."
            },
            {
              text: "Check the SQL server's firewall rules for the app subnet again.",
              ok: false,
              why: "The hub path connects — the server and its firewall were never the problem. Wrong layer."
            },
            {
              text: "Compare resolution from both sides, and which zone each VNet is linked to.",
              ok: true,
              why: "Before touching anything: app VM → public answer through its own zone link; hub → 10.0.2.10 through the central zone. One database, two zone-link lists, two truths.",
              output: `<span class="t-prompt">app-vm01&gt;</span> nslookup prod-sql.database.windows.net   <span class="t-dim">(via 168.63.129.16)</span>
Name:    prod-sql.database.windows.net   →   <span class="t-bad">20.105.213.115</span>

<span class="t-prompt">jumpbox&gt;</span> nslookup prod-sql.database.windows.net      <span class="t-dim">(via 168.63.129.16)</span>
Name:    prod-sql.database.windows.net   →   <span class="t-ok">10.0.2.10</span>

<span class="t-dim">-- Same DNS server. Different zone links. Now ask where the record lives.</span>`
            }
          ]
        },
        {
          prompt: "The central zone has the record; the team zone doesn't. Why does vnet-isolated still fail?",
          options: [
            {
              text: "Azure DNS ignores private zones for VNets without hub peering.",
              ok: false,
              why: "Zone links are all Azure DNS needs — peering and routing intent have nothing to do with name resolution. The mechanism is fine; the link list is the difference."
            },
            {
              text: "The team zone's records need re-registration after Friday.",
              ok: false,
              why: "The zone's link and registration state are Completed and healthy. What's missing isn't registration — it's the record itself."
            },
            {
              text: "The only zone vnet-isolated resolves through no longer has the record.",
              ok: true,
              why: "Right. The record didn't vanish — it moved, when the zone group was overwritten. The isolated VNet resolves through the team zone and nothing else; Friday's remediation emptied the only shelf it can reach.",
              output: `<span class="t-prompt">$</span> az network private-dns record-set a show -g rg-data \\
    -z privatelink.database.windows.net -n prod-sql
<span class="t-bad">ResourceNotFound:</span> The record set 'prod-sql' was not found.

<span class="t-prompt">$</span> az network private-dns record-set a show -g rg-connectivity \\
    -z privatelink.database.windows.net -n prod-sql
{ "aRecords": [ { "ipAddress": <span class="t-ok">"10.0.2.10"</span> } ] }`
            }
          ]
        },
        {
          prompt: "Restore resolution for vnet-isolated — in a way that still holds if the PEP's IP changes:",
          options: [
            {
              text: "Re-create the A record by hand in the team zone and move on.",
              ok: false,
              why: "A hand-made record works tonight and rots silently — the moment the PEP's IP changes, it lies. The zone group is the thing that maintains the record; make it do its job."
            },
            {
              text: "Delete and recreate the PEP so both zones get records.",
              ok: false,
              why: "Twenty minutes of churn, a new private IP, stale references everywhere — to recreate something a zone-group config can restore in seconds. Damage."
            },
            {
              text: "Add the team zone back to the PEP's zone group, alongside the central one.",
              ok: true,
              why: "One PEP can maintain its record in both zones: a zone group per zone. Add the team zone back as a second config — the record is auto-recreated in the team zone, stays current forever, and the central link survives too.",
              output: `<span class="t-prompt">$</span> az network private-endpoint dns-zone-group create -g rg-data \\
    --endpoint-name pep-prod-sql -n legacy \\
    --private-dns-zone "/subscriptions/…/resourceGroups/rg-data/providers/Microsoft.Network/privateDnsZones/privatelink.database.windows.net" \\
    --zone-name privatelink.database.windows.net
{
  "privateDnsZoneConfigs": [
    { "recordSets": [ { "fqdn": "prod-sql.privatelink.database.windows.net", "ipAddresses": [ <span class="t-ok">"10.0.2.10"</span> ] } ] }
  ]
}

<span class="t-dim">-- zone group 'default' → central zone (kept)  ·  zone group 'legacy' → team zone (restored)</span>

<span class="t-prompt">app-vm01&gt;</span> nslookup prod-sql.database.windows.net
Name:    prod-sql.database.windows.net
<span class="t-ok">Address:  10.0.2.10</span>   (CNAME → prod-sql.privatelink.database.windows.net)`
            }
          ]
        },
        {
          prompt: "Payments is resolving again. What stops the next PEP from losing its team-zone record?",
          options: [
            {
              text: "Exempt pep-prod-sql from the central-DNS initiative permanently.",
              ok: false,
              why: "The central link is good — you want to keep it. The bug is in the definition's effect, and an exemption only hides drift while the overwrite keeps happening to the next PEP."
            },
            {
              text: "Nothing — it worked as designed; the next sweep will be fine too.",
              ok: false,
              why: "It worked as written, not as designed — the design was to add the central zone, not to replace what existed. Those are one parameter apart."
            },
            {
              text: "Fix the definition to append, and test it in a non-prod subscription.",
              ok: true,
              why: "The modify effect replaced the zone group; a corrected definition — one that adds the central config alongside existing ones — keeps both zones. Re-run the remediation in a test subscription first, where overwriting a lab PEP costs nothing.",
              output: `Policy definition updated: effect changed from replace → append
(adds the central zone config, keeps existing team-zone configs).

Remediation re-run in sub-contoso-nonprod:
  4 PEPs remediated → both records present, nothing overwritten.

Alert created: Microsoft.Network/privateEndpoints/privateDnsZoneGroups/* → platform on-call.`
            }
          ]
        }
      ],
      hints: [
        "Both VNets use the same Azure DNS. The difference is which zones are linked to each.",
        "The record didn't disappear — it moved. Which zone can the isolated VNet see?",
        "A zone group maintains the record in its zone. One PEP can have more than one zone group.",
        "Read the initiative's effect line again, then re-read the definition line above it."
      ]
    },
    {
      id: "test",
      kind: "steps",
      label: "Lock 3 · Test",
      title: "Prove it",
      intro: "Marta wants proof from the failing side — not another demo from the hub.",
      stages: [
        {
          prompt: "How do you prove it?",
          options: [
            {
              text: "Show the central zone's A record in the portal, again.",
              ok: false,
              why: "It was there all through the incident — for everyone except the VNet that can't reach that zone."
            },
            {
              text: "Confirm the PEP still shows Approved in the portal.",
              ok: false,
              why: "Approved all weekend. Resource status never proved a data path — especially not from the side that was broken."
            },
            {
              text: "Resolve and connect from the app subnet, via its own zone link.",
              ok: true,
              why: "The exact path that broke: ask from the isolated VNet, get the private answer, open the connection.",
              output: `<span class="t-prompt">app-vm01&gt;</span> nslookup prod-sql.database.windows.net
Server:  UnKnown (168.63.129.16)
Name:    prod-sql.database.windows.net
<span class="t-ok">Address:  10.0.2.10</span>   (CNAME → prod-sql.privatelink.database.windows.net)

<span class="t-prompt">app-vm01&gt;</span> Test-NetConnection prod-sql.database.windows.net -Port 1433
RemoteAddress: 10.0.2.10   TcpTestSucceeded: <span class="t-ok">True</span>`
            }
          ]
        },
        {
          prompt: "Which result closes the incident?",
          options: [
            {
              text: "The hub path still resolves and connects too.",
              ok: false,
              why: "It never broke. That's the control, not the proof."
            },
            {
              text: "It resolves publicly, but the SQL firewall blocks it.",
              ok: false,
              why: "Then you fixed nothing — you'd be describing the outage, not the recovery."
            },
            {
              text: "From the app subnet it resolves to 10.0.2.10, and 1433 connects.",
              ok: true,
              why: "Proven on the exact path that was broken: team-zone answer, private path, open connection. Lock open."
            }
          ]
        }
      ],
      hints: [
        "Cloud Shell has a session inside vnet-isolated — start there, not at the jumpbox.",
        "Resolution is half the proof. The other half is a TCP connection on 1433."
      ]
    }
  ],
  debrief: {
    happened: "The central-DNS policy was meant to add the central zone to every PEP's DNS zone group. Instead, its modify effect replaced the existing config: pep-prod-sql's team-zone link was overwritten by the central one, and the auto-maintained A record moved with it. vnet-isolated — no peering, no routing intent, resolving through its own linked team zone — kept its DNS untouched but lost the only record it ever resolved through. The hub, linked to the central zone, kept working: a silent split-brain.",
    fix: "Bring the record back where the isolated VNet can see it: add the team zone to the PEP as a second zone-group config, so the A record is auto-maintained in both zones. Verify from the failing side — resolve from the app subnet and connect on 1433 — not from the hub.",
    prevent: "A policy with a modify/replace effect must be tested against existing configurations — 'add' and 'overwrite' are one parameter apart. Fix the definition to append the central config, re-run remediation in a test subscription first, inventory isolated VNets and their zones before enforcing, and alert on PEP DNS-zone-group changes. The record was never lost — it moved to where half the estate couldn't see it.",
    links: [
      { label: "Private Endpoint DNS — central DNS managed zones", url: "https://learn.microsoft.com/azure/private-link/private-endpoint-dns#central-dns-managed-zones" },
      { label: "Private DNS zone groups", url: "https://learn.microsoft.com/azure/private-link/private-endpoint-dns#private-dns-zone-groups" },
      { label: "Remediate non-compliant resources with Azure Policy", url: "https://learn.microsoft.com/azure/governance/policy/how-to/remediate-resources" }
    ]
  }
});

GAME.rooms.push({
  id: "azfw",
  num: 3,
  name: "The Hairpin",
  topic: "Networking · Azure Firewall · asymmetric routing & hairpin flows",
  difficulty: "Hard",
  par: 480,
  runHint: "Two callers, one address, and a brand-new route between the spokes and the internet. Start with who owns 51.105.32.7.",
  briefing: [
    "02:10. Yesterday the network team finished the migration from the aging NVA to Azure Firewall Premium in the hub. Tonight, api.contoso.com is unreachable from the internet — and the payments API inside spoke-prod can't reach it either. Two symptoms, one cause.",
    "api.contoso.com has always answered on 51.105.32.7 — a public IP published straight from the API VM, long before anyone inspected anything. The migration runbook had eleven steps. Step 9 was “migrate public IPs”.",
    "Sanjay from network engineering: “The firewall is healthy. The rules all migrated. I checked twice.” Find it, fix it, prove it — without bypassing the firewall security spent six months approving."
  ],
  portal: {
    home: `Subscription: Contoso-Production · West Europe
All resources: 88 · <span class="t-bad">1 active alert: api.contoso.com availability (internet + spoke-prod, since 02:02)</span>

<span class="t-dim">-- Pick a resource on the left. Clues and dead ends both live in here.</span>`,
    alert: { title: "Availability — api.contoso.com unreachable", detail: "Internet clients and spoke-prod cannot reach the payments API. The firewall reports no configuration errors.", time: "fired 02:02 · Service health" },
    resources: [
      {
        name: "fw-hub",
        kind: "Azure Firewall",
        icon: "&#128293;",
        group: "rg-hub",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Azure Firewall    fw-hub (Premium)
State            Running
VNet/subnet      vnet-hub / AzureFirewallSubnet
Management       vnet-hub-mgmt

<span class="t-dim">-- The firewall itself is healthy. It has been healthy all night. Healthy firewalls still drop things.</span>` },
              { name: "Activity log", body: `2026-12-07 18:41   azureFirewalls/write   net-eng   "NVA → Azure Firewall: final cutover"
2026-12-07 18:44   azureFirewalls/write   net-eng   "rule collection migration complete"
(no operations since)

<span class="t-dim">-- Every write in this log is a write to the firewall itself. Yesterday's writes to other resources live in their own activity logs.</span>` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   networking
owner      net-eng
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "IP configurations", body: `ipconfig1    private 10.0.0.4    public: pip-fw-a (20.72.19.10)
ipconfig2    private 10.0.0.5    public: <span class="t-bad">(none)</span>

<span class="t-warn">-- ipconfig2 has a private address and no public one.</span>` },
              { name: "DNAT rules", body: `Rule collection rc-shop-dnat (Dnat, priority 100):
  shop    TCP    20.72.19.10:443   →   10.2.1.10:443

<span class="t-bad">-- One DNAT rule migrated: the storefront. No rule mentions 51.105.32.7 — or the API at all.</span>` },
              { name: "Network rules", body: `rc-allow-hub-spoke (Allow):   10.0.0.0/8 → 10.2.0.0/16 — any protocol` },
              { name: "Application rules", body: `rc-egress (Allow):   10.0.0.0/8 → windowsupdate.microsoft.com, telemetry.contoso.internal — http/https

<span class="t-dim">-- A tight allowlist for updates and telemetry. Nothing permits spokes → arbitrary internet — by design.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Alerts", body: `0 fired alerts · 1 rule active (health probe failures)` },
              { name: "Logs", kql: "AzureFirewallRule | where Action == \"Deny\" | summarize Denies = count() by Source, Destination", body: `Deny hits, last hour: <span class="t-bad">4,318</span> — top flows:

10.2.1.20 → 51.84.x.x:ephemeral TCP   2,341   "no rule matched"
10.1.4.7  → 51.105.32.7:443     TCP   1,977   "no rule matched"

<span class="t-dim">-- Both rows share one action. Every address in these two rows appears on another blade in this room.</span>` }
            ]
          }
        ]
      },
      {
        name: "pip-api",
        kind: "Public IP",
        icon: "&#128236;",
        group: "rg-hub",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Public IP       51.105.32.7 (Standard, static)
DNS name        api-contoso → api.contoso.com
Associated to   vm-api-nic / ipconfig1 (vm-api)
Idle timeout    4 minutes

<span class="t-dim">-- Attached, static, resolving. The IP itself is completely fine. Its neighborhood changed around it.</span>` },
              { name: "Activity log", body: `2026-03-02   publicIPAddresses/write   platform-deploy   "created, associated to vm-api-nic"
(no operations since — including yesterday's migration window)

<span class="t-bad">-- No operations here during yesterday's migration window. Other resources in rg-hub show writes from 18:41-18:47.</span>` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   payments-api
owner      app-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Configuration", body: `SKU             Standard (static)
Allocation      Static
DNS name        api-contoso
Associated to   vm-api-nic / ipconfig1` }
            ]
          }
        ]
      },
      {
        name: "contoso.com",
        kind: "DNS zone",
        icon: "&#127795;",
        group: "rg-dns",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `DNS zone contoso.com · 38 record sets` },
              { name: "Activity log", body: `(no operations in the last 24 hours)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   dns
owner      net-eng
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "A records", body: `api      51.105.32.7
shop     20.72.19.10
www      20.72.19.10

<span class="t-dim">-- Two published services, two different addresses. Yesterday one of these publishers moved behind the firewall — and one didn't move at all.</span>` }
            ]
          }
        ]
      },
      {
        name: "rt-spoke-web",
        kind: "Route table",
        icon: "&#128710;&#65039;",
        group: "rg-web",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Route table rt-spoke-web · associated subnets: snet-web (1)` },
              { name: "Activity log", body: `2026-12-07 18:47   routeTables/write   net-eng   "snet-web: NVA → AZFW cutover (apply spoke egress UDR)"

<span class="t-dim">-- Written at 18:47, three minutes after "migration complete." The API stopped answering the internet around then.</span>` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   networking
owner      net-eng
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Routes", body: `0.0.0.0/0    VirtualAppliance    10.0.0.4 (fw-hub)

<span class="t-ok">-- One route, one next hop. It applies to everything leaving snet-web.</span>` }
            ]
          }
        ]
      },
      {
        name: "rt-spoke-prod",
        kind: "Route table",
        icon: "&#128710;&#65039;",
        group: "rg-prod",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Route table rt-spoke-prod · associated subnets: snet-prod (1)` },
              { name: "Activity log", body: `2026-12-07 18:47   routeTables/write   net-eng   "snet-prod: NVA → AZFW cutover (apply spoke egress UDR)"

<span class="t-dim">-- Same minute, same pattern as spoke-web. The route tables are consistent estate-wide.</span>` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   networking
owner      net-eng
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Routes", body: `0.0.0.0/0    VirtualAppliance    10.0.0.4 (fw-hub)

<span class="t-dim">-- One route, one next hop, written the same minute as spoke-web's.</span>` }
            ]
          }
        ]
      },
      {
        name: "vm-api",
        kind: "Virtual machine",
        icon: "&#128421;&#65039;",
        group: "rg-web",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `VM        vm-api
State     <span class="t-ok">Running</span> (up 41 days)
NSG       nsg-api: allow 443 inbound (any source) — no deny rules
Sockets   <span class="t-bad">2,341 connections in SYN_RECEIVED (half-open)</span>

<span class="t-dim">-- Same minute, same subnet: thousands of handshakes arriving, none completing.</span>` },
              { name: "Activity log", body: `(no operations in the last 24 hours)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   payments-api
owner      app-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Networking", body: `NIC        vm-api-nic (10.2.1.20)
Subnet     snet-web (spoke-web) — route table: rt-spoke-web
Public IP  pip-api (51.105.32.7) — attached to ipconfig1

<span class="t-dim">-- The only workload VM in the estate with a public IP on its own NIC.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Alerts", body: `0 fired alerts` },
              { name: "Logs", kql: "WireData | where LocalIP == \"10.2.1.20\" | summarize Flows = count() by Direction, FlowType", body: `App health: healthy (14 days)
Inbound SYN rate: 2,3xx/min — <span class="t-ok">arriving</span>
Completed handshakes: <span class="t-bad">0 (since yesterday evening)</span>

<span class="t-dim">-- The app is healthy. The VM is healthy. Everything after the NIC is not.</span>` }
            ]
          }
        ]
      },
      {
        name: "nsg-api",
        kind: "Network security group",
        icon: "&#128737;&#65039;",
        group: "rg-web",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Network security group   nsg-api
Associated to   vm-api-nic (vm-api)
Inbound rules   1 custom · Outbound rules   0 custom

<span class="t-dim">-- Last rule change: 2026-06-02. No writes during yesterday's migration window.</span>` },
              { name: "Activity log", body: `(no operations in the last 24 hours)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   payments-api
owner      app-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Inbound security rules", body: `Priority   Name       Port   Protocol   Source   Destination   Action
300        allow-443  443    TCP        Any      Any           Allow

<span class="t-dim">-- One custom rule, no deny rules.</span>` },
              { name: "Outbound security rules", body: `Priority   Name                  Port   Protocol   Source   Destination   Action
65000      AllowVnetOutBound     Any    Any        Any      VirtualNetwork  Allow
65001      AllowInternetOutBound Any    Any        Any      Internet        Allow

<span class="t-dim">-- Default rules only, nothing customized.</span>` }
            ]
          }
        ]
      },
      {
        name: "Network Watcher",
        kind: "Traffic analytics",
        icon: "&#128269;",
        group: "NetworkWatcherRG",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Network Watcher — westeurope · region monitoring enabled` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   networking
owner      net-eng
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Traffic analytics", kql: "AzureNetworkAnalytics_CL | where DestIP_s == \"51.105.32.7\" or SrcIP_s == \"51.105.32.7\" | summarize count() by FlowType_s", body: `Flows to 51.105.32.7 (last hour):
  inbound   internet clients → vm-api     2,341 SYNs <span class="t-ok">(delivered)</span>
  outbound  vm-api → internet clients     <span class="t-bad">0 completed</span> — 100% enter next hop 10.0.0.4 (fw-hub) and end there

Flows from 10.1.4.7 (spoke-prod) → 51.105.32.7:
  1,977 attempts — all delivered to next hop 10.0.0.4 (fw-hub), none continued

<span class="t-dim">-- Each row ends at the address in its next-hop column.</span>` }
            ]
          }
        ]
      },
      {
        name: "Cloud Shell",
        kind: "Terminal",
        icon: "&#9000;",
        menu: [
          {
            section: "Sessions",
            items: [
              { name: "prod-vm01 (spoke-prod)", body: `<span class="t-prompt">prod-vm01&gt;</span> curl -m 5 https://api.contoso.com/health
<span class="t-bad">curl: (28) Connection timed out after 5000 ms</span>

<span class="t-dim">-- snet-prod's 0/0 route hands this straight to fw-hub — and fw-hub has nothing that matches it. Check its deny logs.</span>` },
              { name: "vm-api (spoke-web)", body: `<span class="t-prompt">vm-api&gt;</span> sudo tcpdump -i eth0 -c 4 "tcp[tcpflags] &amp; (tcp-syn|tcp-ack) != 0"
14:22:01  SYN       51.84.7.203.51442 → 51.105.32.7.443     <span class="t-ok">in</span>
14:22:01  SYN-ACK   51.105.32.7.443 → 51.84.7.203.51442     <span class="t-bad">out — via 10.0.0.4 (fw-hub), never seen again</span>

<span class="t-dim">-- Two packets captured, one in and one out. Only the outbound line names a next hop.</span>` }
            ]
          }
        ]
      }
    ]
  },
  locks: [
    {
      id: "investigate",
      kind: "choice",
      label: "Lock 1 · Investigate",
      title: "Find the cause",
      prompt: "api.contoso.com is unreachable from the internet and from inside spoke-prod. The API VM is healthy and even receives the SYNs. What is the cause?",
      options: [
        {
          text: "Inbound still hits the VM's own public IP directly; its replies ride the new 0/0 route to fw-hub, which drops them.",
          ok: true,
          why: "Right. The migration moved the route tables but not the VM's public IP: SYNs enter beside the firewall, SYN-ACKs leave through it. fw-hub has no session and no rule for half a conversation it was never part of — so it drops it, by the thousand. Spoke-prod's traffic dies on the way in: no DNAT, no matching rule."
        },
        {
          text: "The api public IP was orphaned during the cutover: its DNS name now answers to an address nobody owns anymore.",
          ok: false,
          why: "Tempting — but open the pip-api blade: it's associated to vm-api's NIC, and the VM shows 2,341 half-open sockets. The address answers; the handshakes die."
        },
        {
          text: "The API VM's NSG quietly blocks all traffic that arrives from the firewall's private IP address range in the hub.",
          ok: false,
          why: "The NSG allows 443 from any source, and the SYNs demonstrably reach the VM. Nothing at the NIC refuses anything — the refusals happen downstream."
        },
        {
          text: "spoke-prod's route table still sends every packet to the decommissioned NVA instead of the new firewall.",
          ok: false,
          why: "Check rt-spoke-prod: 0/0 → 10.0.0.4, written during yesterday's cutover. Both route tables point at fw-hub — that's exactly what makes the drops possible."
        }
      ],
      hints: [
        "Two callers fail at the same choke point — and the VM even sees the SYNs. Follow its answers, not its visitors.",
        "fw-hub's deny logs name the traffic it 'doesn't know'. Why would a healthy firewall not know a flow the internet started?"
      ]
    },
    {
      id: "change",
      kind: "steps",
      label: "Lock 2 · Change",
      title: "Fix it",
      intro: "Republish api.contoso.com through Azure Firewall. api.contoso.com resolves to 51.105.32.7 (pip-api — today attached to the API VM's NIC); the API VM is 10.2.1.20 in spoke-web, whose 0/0 route already points at fw-hub. DNS TTLs are 5 minutes.",
      stages: [
        {
          prompt: "First move?",
          options: [
            {
              text: "Move pip-api off the VM's NIC onto fw-hub as a new IP configuration.",
              ok: true,
              why: "The half of step 9 nobody knew it had. The address keeps its identity and changes hands: fw-hub now answers 51.105.32.7, DNS and clients learn nothing new — and the VM no longer publishes itself beside the firewall it sits behind.",
              output: `<span class="t-prompt">$</span> az network nic ip-config update -g rg-web --nic-name vm-api-nic \\
    -n ipconfig1 --set publicIPAddress=null      (dissociate pip-api)
<span class="t-prompt">$</span> az network firewall ip-config create -g rg-hub --azure-firewall fw-hub \\
    -n ipconfig2 --public-ip-address pip-api
{
  "name": "ipconfig2",
  "privateIpAddress": "10.0.0.5",
  "publicIpAddress": "pip-api  (51.105.32.7)"
}`
            },
            {
              text: "Remove the 0/0 route from snet-web so the VM's replies go straight out its own NIC again.",
              ok: false,
              why: "It would restore the handshake — by unpublishing the API from the inspection path you just spent six months building. Every reply would bypass the firewall. Damage."
            },
            {
              text: "Update api.contoso.com's DNS record to point at pip-fw-a (20.72.19.10) instead.",
              ok: false,
              why: "You'd point customers at a firewall with no rule for the API, and pay a TTL wait for the privilege. The IP isn't the problem — its ownership is."
            },
            {
              text: "Restart the API VM to clear the half-open connection backlog.",
              ok: false,
              why: "The app isn't stuck; its answers are being dropped one hop away. A restart resets counters, not routes."
            }
          ]
        },
        {
          prompt: "fw-hub owns 51.105.32.7 now. Internet SYNs arrive at the firewall — then what?",
          options: [
            {
              text: "Add a DNAT rule on fw-hub: 51.105.32.7:443 → 10.2.1.20:443.",
              ok: true,
              why: "Now the address means something at the firewall: inbound 443 translates to the API VM — inspected, logged, exactly what security signed off on.",
              output: `<span class="t-prompt">$</span> az network firewall nat-rule create -g rg-hub --azure-firewall fw-hub \\
    --collection-name rc-api-dnat --name api --protocols TCP \\
    --destination-addresses 51.105.32.7 --destination-ports 443 \\
    --translated-address 10.2.1.20 --translated-port 443 --action Dnat --priority 120
'Succeeded'`
            },
            {
              text: "Add a network rule allowing 443 inbound to spoke-web instead of a NAT rule.",
              ok: false,
              why: "A network rule can't translate the destination — 51.105.32.7 is the firewall's own address now, so the packets simply stop there."
            },
            {
              text: "Widen the API VM's NSG to make sure nothing at the VM is blocking.",
              ok: false,
              why: "The NSG already allows 443 from any source, and SYNs arrived all night. Widening it changes nothing except the last line of defense."
            },
            {
              text: "Nothing else — the firewall owns the IP, so traffic will reach the API from now on.",
              ok: false,
              why: "Owning the address isn't forwarding to the service. Without a translation rule, 51.105.32.7 now ends at the firewall — where SYNs die one hop later than before."
            }
          ]
        },
        {
          prompt: "Internet customers can reach the API through the firewall. What about the payments app in spoke-prod — its traffic to 51.105.32.7 rides the default route into fw-hub too?",
          options: [
            {
              text: "It already works — the DNAT rule matches the spoke's traffic, and the 0/0 route sends both hairpin legs through fw-hub.",
              ok: true,
              why: "One rule, two callers: spoke traffic to the firewall's own address DNATs on the way in, the VM's reply follows the 0/0 route back through the firewall, and the session un-translates on the way out. Symmetric at last — and logged end to end.",
              output: `<span class="t-prompt">prod-vm01&gt;</span> curl -m 5 https://api.contoso.com/health
<span class="t-ok">HTTP/2 200</span>  — 10.1.4.7 → fw-hub → DNAT → 10.2.1.20 → reply via fw-hub → 10.1.4.7

<span class="t-prompt">$</span> (fw-hub logs)   DNAT  10.1.4.7 → 51.105.32.7:443 → 10.2.1.20:443   hits: 1,102 and climbing`
            },
            {
              text: "Add a network rule allowing spoke-prod → spoke-web on 443 as well, just to be safe.",
              ok: false,
              why: "The DNAT rule already permits the translated flow — extra rules only widen the hole. Restraint is also a change."
            },
            {
              text: "It can't work through a firewall — tell the developers to hardcode the private IP 10.2.1.20 in the app's config instead.",
              ok: false,
              why: "This exact hairpin is supported and now symmetric, so hardcoding private IPs buys the next incident for nothing. One rule already covers both callers."
            },
            {
              text: "Move the payments app into spoke-web so the traffic never leaves a VNet.",
              ok: false,
              why: "Re-architecting workloads to dodge a route table is not tonight's fix — and the firewall still wouldn't know 51.105.32.7."
            }
          ]
        },
        {
          prompt: "The migration is done for real this time. What closes it out?",
          options: [
            {
              text: "Verify both callers, confirm the deny logs are quiet, and finish step 9: an inventory of every public IP in the landing zone.",
              ok: true,
              why: "Prove both paths, then close the gap that hid the cause: 'migrate public IPs' meant nothing without a list of what to migrate. Every public IP — the firewall's and the VMs' — gets a line and a sign-off.",
              output: `<span class="t-prompt">$</span> curl -m 5 https://api.contoso.com/health   (internet)
<span class="t-ok">HTTP/2 200</span>
<span class="t-prompt">prod-vm01&gt;</span> curl -m 5 https://api.contoso.com/health
<span class="t-ok">HTTP/2 200</span>
<span class="t-prompt">$</span> (fw-hub logs, last 10 min)   DNAT 51.105.32.7:443 → 10.2.1.20:443   hits: 617
                              Deny  10.2.1.20 → internet:ephemeral      hits: <span class="t-ok">0</span>
Runbook updated: step 9 now lists every public IP in the landing zone —
NIC-attached ones included — with its firewall IP configuration and DNAT rule,
plus a post-cutover check of the deny logs from every spoke.`
            },
            {
              text: "Power off the old NVA and hand its management subnet over to the new firewall as the final decommission step.",
              ok: false,
              why: "Retiring the NVA is fine eventually — but handing over subnets is an unreviewed change, and the incident isn't proven yet. One thing at a time."
            },
            {
              text: "Nothing further — the cause is obvious now, and the firewall owning the address speaks for itself.",
              ok: false,
              why: "Obvious after diagnosis is not verified after repair. Inventory, verify, write it down."
            },
            {
              text: "Snapshot the API VM first so there's a quick rollback path if the fix starts misbehaving later.",
              ok: false,
              why: "The fix touched network plumbing, not the VM — a snapshot proves nothing and restores nothing about routes or rules."
            }
          ]
        }
      ],
      hints: [
        "DNS gives you the address; check who owns it — the blade will surprise you — and then ask who owns the VM's replies.",
        "Owning an address is not the same as forwarding to a service. The storefront's path through this firewall already shows what a published service needs.",
        "Re-read the rule created two steps ago: which fields does it actually restrict?",
        "Prove both callers, watch the deny logs go quiet — then ask why a runbook step can be 'done' with an address left behind."
      ]
    },
    {
      id: "test",
      kind: "steps",
      label: "Lock 3 · Test",
      title: "Prove it",
      intro: "Sanjay wants proof that both callers — internet and spoke-prod — reach the API through the firewall.",
      stages: [
        {
          prompt: "Pick your test:",
          options: [
            {
              text: "curl from both callers, and check the DNAT and deny logs on fw-hub.",
              ok: true,
              why: "Both call paths, plus the firewall's own accounting — proof the traffic rides through it, not around it, and that the drops have stopped.",
              output: `<span class="t-prompt">$</span> curl -m 5 https://api.contoso.com/health            <span class="t-ok">200</span>  (internet)
<span class="t-prompt">prod-vm01&gt;</span> curl -m 5 https://api.contoso.com/health      <span class="t-ok">200</span>  (spoke-prod)

<span class="t-prompt">$</span> (fw-hub logs, last 10 min)
     DNAT  51.105.32.7:443 → 10.2.1.20:443    hits: 617
     Deny  10.2.1.20 → internet :ephemeral    hits: <span class="t-ok">0</span>
     Deny  10.1.4.7  → 51.105.32.7 :443       hits: <span class="t-ok">0</span>`
            },
            {
              text: "Show that fw-hub's health state is green in the portal.",
              ok: false,
              why: "The firewall was green all night — including while it dropped 4,000 flows an hour. Healthy never proved a path."
            },
            {
              text: "RDP into the API VM and run curl against localhost.",
              ok: false,
              why: "The VM can always reach itself. That tests the app, not the route."
            },
            {
              text: "nslookup api.contoso.com from both callers to confirm resolution.",
              ok: false,
              why: "Resolution never changed — 51.105.32.7 all night. DNS was the one thing that always worked."
            }
          ]
        },
        {
          prompt: "Which result closes the incident?",
          options: [
            {
              text: "Both callers get 200, DNAT logs show 51.105.32.7:443 from both sources, and the reply denies have stopped.",
              ok: true,
              why: "Both callers, one firewall, one rule path, logged — and the drops that named the cause are gone. Lock open."
            },
            {
              text: "The internet curl returns 200; spoke-prod's curl still times out on its side of the hub.",
              ok: false,
              why: "That's half an escape — the spoke hairpin isn't riding the rule. Never close on half the evidence."
            },
            {
              text: "Both curls return 200, but the firewall logs show no traffic at all for 51.105.32.7 tonight.",
              ok: false,
              why: "Then traffic is bypassing the firewall — a silent security finding, not a success."
            },
            {
              text: "The API VM shows zero half-open sockets, but nobody has retested from an outside caller yet.",
              ok: false,
              why: "Clean counters describe the absence of a symptom, not the presence of a working path. Retest from both callers."
            }
          ]
        }
      ],
      hints: [
        "A green health tile ran all night while the incident grew. Pick a test that would have caught it.",
        "Half the callers working is half an escape."
      ]
    }
  ],
  debrief: {
    happened: "The NVA-to-Azure-Firewall migration moved the rules and the spoke route tables, but never inventoried public IPs attached to VMs: vm-api kept publishing itself on pip-api while its subnet's new default route sent all egress — including its replies — to fw-hub. Inbound SYNs still arrived directly at the VM via its public IP, but every SYN-ACK was routed to a firewall that had no session and no rule for them: asymmetric by construction, dropped by the thousand. Spoke-prod's traffic to the same address died on the way in — no DNAT, no matching rule.",
    fix: "Publish through the firewall, not beside it: move pip-api onto fw-hub as an IP configuration and add its DNAT rule. The existing 0/0 route then makes every leg — internet inbound, spoke hairpin, VM replies — traverse the firewall symmetrically. Keeping the same public IP means DNS and clients need no changes.",
    prevent: "A firewall migration inventories addresses, not just rules: every public IP in the landing zone — the firewall's and the VMs' — needs a decision: move it to the firewall, or document why it stays. Watch the deny logs right after cutover, not eight hours later, and test from every traffic source. An address that still receives traffic but can no longer answer is invisible until a customer tries to use it.",
    links: [
      { label: "Tutorial: DNAT with Azure Firewall", url: "https://learn.microsoft.com/azure/firewall/tutorial-firewall-dnat" },
      { label: "Azure Firewall features (multiple public IPs)", url: "https://learn.microsoft.com/azure/firewall/features" },
      { label: "Hub-spoke topology & asymmetric routing guidance", url: "https://learn.microsoft.com/azure/architecture/reference-architectures/hybrid/hub-spoke" }
    ]
  }
});
