/* Rooms 1–3: AppGW certificate expiry, Private Endpoint DNS policy, Azure Firewall hairpin */

/* ============================================================
   ROOM 1 — AFD → AppGW: the origin certificate expired (plain 500s)
   ============================================================ */
GAME.rooms.push({
  id: "appgw",
  num: 1,
  name: "The Midnight Certificate",
  topic: "Azure Front Door · Application Gateway · TLS",
  difficulty: "Medium",
  par: 360,
  runHint: "Start with what a customer sees, then work backwards: the x-azure-ref header tells you who answered. Front Door's origin config and origin health view tell you what sits behind it — and what it dials.",
  briefing: [
    "00:47, Tuesday night. Users report shop.contoso.com returning a plain 500. The alert storm started eight minutes ago.",
    "The app team says the app is healthy — every dashboard green. Nobody has deployed since Friday.",
    "Marta messages: “Healthy apps don't serve 500s to every customer. Something is refusing to serve and it isn't telling us why. Find it, fix it without making things worse, and prove it before the 01:15 status update.”",
    "Open the three locks: find the cause, apply the fix, prove it works. Wrong moves cost you."
  ],
  portal: {
    home: `Subscription: Contoso-Production (pay-as-you-go) · West Europe
All resources: 23 · <span class="t-bad">1 service health event: shop.contoso.com availability (active, since 00:39)</span>

<span class="t-dim">-- Pick a resource on the left to investigate. Clues and dead ends both live in here.</span>`,
    alert: { title: "Availability — shop.contoso.com is failing (HTTP 500)", detail: "Front Door is serving 500s to all customers. Backend and origin health under investigation.", time: "fired 00:39 · Service health" },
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

<span class="t-dim">-- Re-encrypt: HTTPS all the way to the App Gateway — a second TLS handshake, a second certificate.</span>` },
              { name: "Origin health", body: `origin                    appgw-shop
state                     <span class="t-bad">UNHEALTHY</span>
probe success rate (5m)   <span class="t-bad">0%</span>
last probe                10 seconds ago
error detail              — (none shown)

<span class="t-dim">-- Front Door reports THAT the origin is unreachable — never WHY. The why is your job.</span>` },
              { name: "WAF policy", body: `Mode                   Prevention
OWASP 3.2 ruleset      Enabled (all rule groups)
Blocked requests (1h)  <span class="t-ok">0</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Alerts", body: `1 fired alert (active):
  og-shop origin health — Degraded    fired 00:39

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

<span class="t-dim">-- The app and the gateway's backends are perfectly healthy. The failure is in front of them — and behind the customer.</span>` },
              { name: "Listeners", body: `Listener           https-443 (HTTPS)
Protocol           HTTPS, port 443
Certificate        origin-shop-contoso-net
Secret URI         https://kv-contoso-night.vault.azure.net/certificates/origin-shop-contoso-net
Version pinned?    No — resolves to the newest version

<span class="t-dim">-- The certificate the gateway presents to Front Door comes from Key Vault.</span>` },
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

<span class="t-dim">-- One certificate was renewed on schedule last month. Only one.</span>` },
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
              { name: "origin host", body: `<span class="t-prompt">$</span> curl -v https://origin-shop.contoso.net
* Connected to origin-shop.contoso.net (20.72.19.201) port 443
* TLSv1.3 (IN), TLS alert, certificate expired (55):
<span class="t-bad">* SSL certificate problem: certificate has expired</span>
<span class="t-bad">curl: (60) SSL peer certificate or SSH remote key is not OK</span>

<span class="t-bad">-- THERE it is. The certificate the App Gateway presents to Front Door expired at 23:59:59 last night.</span>` }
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
          why: "The Front Door config hasn't changed in weeks — and the probe logs point at TLS to the origin, not at routing."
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
        "TLS to the site is fine — but TLS to the ORIGIN is a different handshake with a different certificate. Curl the origin yourself and check what it serves."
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
          prompt: "Before you touch anything, what confirms the diagnosis from the edge's side?",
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
          prompt: "The probe says “certificate expired” — but which certificate, and where does it live?",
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
          prompt: "The CA issued a fresh origin certificate. How do you get it served?",
          options: [
            {
              text: "Import it as a new Key Vault version, then refresh the listener's reference.",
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
  topic: "Governance · Azure Policy · Private Endpoint DNS",
  difficulty: "Medium",
  par: 420,
  runHint: "Start where the failure is observed: the Cloud Shell session shows what the app VM resolves. Then ask the private endpoint what it knows — its DNS configuration tab matters tonight. The Policy initiative's remediation history is your time machine: what ran Friday evening?",
  briefing: [
    "01:32. The payments team can't reach the production SQL database. Except they can — sort of. Connections time out or fail handshakes, and one microservice swears the database “moved”.",
    "prod-sql sits behind a Private Endpoint in the data VNet. The endpoint hasn't been touched in weeks. But Friday evening, the governance team rolled a new policy initiative across the subscription: “Enforce approved DNS zones”.",
    "Your colleague Dev notes: “The endpoint is still there, the database is still there. Something in between changed.” Find it, fix it, prove it."
  ],
  portal: {
    home: `Subscription: Contoso-Production (pay-as-you-go) · West Europe
All resources: 41 · <span class="t-bad">1 active alert: payments app — database connectivity (since 01:22)</span>

<span class="t-dim">-- Pick a resource on the left. Clues and dead ends both live in here.</span>`,
    alert: { title: "Payments app — database connectivity failures", detail: "Connections to prod-sql are timing out or failing from the payments app tier.", time: "fired 01:22 · Application Insights" },
    resources: [
      {
        name: "prod-sql",
        kind: "SQL server",
        icon: "&#128451;&#65039;",
        group: "rg-data",
        menu: [
          {
            section: "General",
            items: [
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

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   payments
owner      data-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Networking", body: `Firewall rules:
  jumpbox   10.0.9.4 → 10.0.9.4   (created 8 months ago)

<span class="t-dim">-- One rule for the jumpbox, unchanged for months. Not the story tonight.</span>` },
              { name: "Private endpoint connections", body: `pep-prod-sql    state: Approved    requested by: data-team    created: 8 months ago` },
              { name: "Microsoft Entra admin", body: `sql-admins (group) — configured 8 months ago` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Alerts", body: `0 fired · 1 rule active (deadlocks)` },
              { name: "Logs", body: `<span class="t-dim">(0 rows returned)</span>

<span class="t-dim">-- The failing connections never reach the SQL engine. Whatever blocks them happens before SQL sees them.</span>`, kql: "AzureDiagnostics | where Category == \"Errors\" | summarize Errors = count()" }
            ]
          },
        ]
      },
      {
        name: "pep-prod-sql",
        kind: "Private endpoint",
        icon: "&#128268;",
        group: "rg-data",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Private endpoint     pep-prod-sql
Connection state     Approved
Private IP           10.0.2.10
Target               prod-sql (Microsoft.Sql/servers)
Custom DNS configs   prod-sql.privatelink.database.windows.net → 10.0.2.10

<span class="t-dim">-- The endpoint is healthy, approved, and still owns 10.0.2.10. Created months ago, unchanged.</span>` },
              { name: "Activity log", body: `2026-12-04 17:41:02   privateEndpoints/privateDnsZoneGroups/delete   policy-remediation   Succeeded
2026-12-04 17:41:04   privateEndpoints/privateDnsZoneGroups/delete   policy-remediation   Succeeded
(no operations since)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   payments
owner      data-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "DNS configuration", body: `Private DNS zone groups:
<span class="t-bad">  (none)</span>

<span class="t-dim">-- The zone group is what creates and maintains this endpoint's A record in the private DNS zone. This list should not be empty.</span>` },
              { name: "Private IP configuration", body: `nic/pep-prod-sql-ip: 10.0.2.10 (static) — subnet snet-data` }
            ]
          },
        ]
      },
      {
        name: "privatelink.database.windows.net",
        kind: "Private DNS zone",
        icon: "&#127795;",
        group: "rg-data",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Private DNS zone    privatelink.database.windows.net
A record sets:      14
VNet links:         2` },
              { name: "Activity log", body: `2026-12-04 17:41:03   privateDnsZones/A/delete   policy-remediation   "prod-sql"   Succeeded
(no operations since)

<span class="t-dim">-- An A record was deleted from this zone on Friday evening.</span>` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   data
owner      data-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Records", body: `A record sets:
  bi-db        → 10.0.2.11
  reports-db   → 10.0.2.9
  cache-pep    → 10.0.3.7
  analytics-db → 10.0.2.12

<span class="t-dim">-- Scan the list. One database that payments uses isn't on it.</span>` },
              { name: "Virtual network links", body: `vnet-apps   registration: Completed   auto-registration: enabled
vnet-mgmt   registration: Completed   auto-registration: disabled

<span class="t-dim">-- The zone is still linked to the app VNet. The zone itself didn't go anywhere.</span>` }
            ]
          },
        ]
      },
      {
        name: "init-enforce-approved-dns-zones",
        kind: "Policy initiative",
        icon: "&#9878;&#65039;",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Initiative    Enforce approved DNS zones
Definition    "Only approved private DNS zones may be linked to VNets; endpoint zone groups are non-compliant"
Assigned      2026-12-04 17:20 · subscription Contoso-Production
Compliance    <span class="t-bad">1 non-compliant</span> of 27 resources

<span class="t-warn">-- Deployed Friday evening, and it had opinions.</span>` },
              { name: "Access control (IAM)", body: `Role assignments (2):
  Owner          contoso-admins (group)
  Contributor   governance-pipeline (service principal)

<span class="t-dim">-- The governance pipeline has rights to remediate.</span>` },
              { name: "Tags", body: `env        prod
workload   governance
owner      governance-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Compliance", body: `Non-compliant (1):
  Microsoft.Network/privateEndpoints/privateDnsZoneGroups — pep-prod-sql` },
              { name: "Remediation history", body: `2026-12-04 17:41:02   delete privateEndpoints/privateDnsZoneGroups (pep-prod-sql)    <span class="t-bad">Succeeded</span>
2026-12-04 17:41:04   delete privateEndpoints/privateDnsZoneGroups (pep-cache)         <span class="t-bad">Succeeded</span>
2026-12-04 17:41:05   delete privateEndpoints/privateDnsZoneGroups (pep-reports)      <span class="t-bad">Succeeded</span>

<span class="t-warn">-- Friday evening's remediation found the PEP's DNS zone group non-compliant — and deleted it.</span>` }
            ]
          },
        ]
      },
      {
        name: "vnet-apps",
        kind: "Virtual network",
        icon: "&#128376;&#65039;",
        group: "rg-data",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `VNet          vnet-apps (10.0.0.0/16)
Subnets       snet-app (10.0.1.0/24), snet-mgmt (10.0.9.0/24)
DNS servers   (default — Azure provided)

<span class="t-dim">-- Nothing changed here tonight.</span>` },
              { name: "Activity log", body: `(no operations in the last 24 hours)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   payments
owner      data-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Subnets", body: `snet-app    10.0.1.0/24   NSG: nsg-app    (delegation: none)
snet-mgmt   10.0.9.0/24   NSG: nsg-mgmt   (delegation: none)` },
              { name: "DNS servers", body: `(default — Azure-provided DNS)` }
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
              { name: "app-vm01 (via Bastion)", body: `<span class="t-prompt">app-vm01&gt;</span> nslookup prod-sql.database.windows.net
Server:  UnKnown (168.63.129.16)

Name:    prod-sql.database.windows.net
<span class="t-bad">Address:  20.105.213.115</span>

<span class="t-bad">-- 20.x is the PUBLIC SQL endpoint. The app VNet should be getting 10.0.2.10 via the private endpoint.</span>` }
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
      prompt: "Payments started failing after Friday evening's governance rollout. What happened?",
      options: [
        {
          text: "Someone deleted the private endpoint and recreated it without DNS.",
          ok: false,
          why: "The endpoint shows Approved with its IP, created months ago. Nobody recreated it."
        },
        {
          text: "The governance policy's remediation deleted the private endpoint's DNS zone group.",
          ok: true,
          why: "Right. Friday's “Enforce approved DNS zones” remediation treated the PEP's DNS zone group as non-compliant and deleted it. With the zone group gone, the A record in privatelink.database.windows.net disappeared — and without that override, prod-sql.database.windows.net falls back to its public DNS answer."
        },
        {
          text: "Azure DNS had an outage over the weekend affecting some regions.",
          ok: false,
          why: "There was no Azure-wide DNS incident, and everything else in the VNet resolves fine."
        },
        {
          text: "The SQL server's public network access was re-enabled.",
          ok: false,
          why: "Worth checking someday — but it wouldn't change what the name resolves to from inside the VNet. The lookup itself is the clue."
        }
      ],
      hints: [
        "Compare what the private endpoint knows (10.0.2.10) with what the app is told (20.105.213.115). What sits between them?",
        "The activity log names the exact operation that ran Friday evening. What does a privateDnsZoneGroups/delete do to the A record?"
      ]
    },
    {
      id: "change",
      kind: "steps",
      label: "Lock 2 · Change",
      title: "Fix it",
      intro: "Restore private resolution for prod-sql. The subscription policy keeps re-remediating whatever doesn't match its definition — keep that in mind.",
      stages: [
        {
          prompt: "First move?",
          options: [
            {
              text: "Recreate the A record manually in privatelink.database.windows.net and hope.",
              ok: false,
              why: "The zone group is the thing that creates and maintains that record. A hand-made A record is unmanaged — and the next remediation cycle can undo it again. Fix the cause first."
            },
            {
              text: "Exempt the private endpoints (or fix the policy) before rebuilding anything.",
              ok: true,
              why: "Right order of operations. If you rebuild the zone group while the policy still considers it non-compliant, Friday's remediation becomes Tuesday's outage.",
              output: `<span class="t-prompt">$</span> az policy exemption create --name exempt-pep-dns-zones \\
    --policy-assignment "/subscriptions/…/providers/Microsoft.Authorization/policyAssignments/enforce-approved-dns-zones" \\
    --scope "/subscriptions/…/resourceGroups/rg-data" …
Exemption created. Remediation will skip private endpoint resources in rg-data.`
            },
            {
              text: "Delete the privatelink.database.windows.net zone and start fresh.",
              ok: false,
              why: "That zone serves every database private endpoint in the subscription. You'd break more than payments. Damage."
            }
          ]
        },
        {
          prompt: "The policy is exempted. Now restore resolution:",
          options: [
            {
              text: "Recreate the DNS zone group on the private endpoint, pointing at the private DNS zone.",
              ok: true,
              why: "The zone group re-registers the endpoint's A record in the zone — prod-sql → 10.0.2.10 — and keeps it maintained automatically, tracking the endpoint's IP without a human in the loop.",
              output: `<span class="t-prompt">$</span> az network private-endpoint dns-zone-group create -g rg-data \\
    --endpoint-name pep-prod-sql -n default --zone-name privatelink.database.windows.net \\
    --private-dns-zone "/subscriptions/…/resourceGroups/rg-data/providers/Microsoft.Network/privateDnsZones/privatelink.database.windows.net"
{
  "privateDnsZoneConfigs": [
    { "recordSets": [ { "fqdn": "prod-sql.privatelink.database.windows.net", "ipAddresses": [ "10.0.2.10" ] } ] }
  ]
}`
            },
            {
              text: "Add a static A record in a public DNS zone pointing prod-sql at the private IP.",
              ok: false,
              why: "Publishing private IPs in public DNS is both broken and a security smell. Never do this. Damage."
            },
            {
              text: "Delete and recreate the private endpoint from scratch, DNS included.",
              ok: false,
              why: "Twenty minutes of churn, a new IP, and stale references everywhere — to rebuild something the zone group re-created in seconds."
            }
          ]
        },
        {
          prompt: "The A record is back in the private zone — but the app VM still resolves the public IP. Why, and what do you do?",
          options: [
            {
              text: "Restart the SQL server — maybe its DNS cache is stale.",
              ok: false,
              why: "The database was never confused — your apps' DNS caches are. The server can't help you."
            },
            {
              text: "Wait for DNS propagation to complete across the internet.",
              ok: false,
              why: "There's nothing to propagate — the public record never changed. The private answer changed, and only cached clients on your side are behind."
            },
            {
              text: "Check the VNet's link to the private zone, then flush DNS on the clients.",
              ok: true,
              why: "Both conditions matter: the zone must be linked to the VNet, and clients must actually re-ask. Stale caches happily keep serving the public IP until the old TTL expires.",
              output: `<span class="t-prompt">$</span> az network private-dns link list -g rg-data -z privatelink.database.windows.net --query "[].virtualNetwork.id"
[ "/subscriptions/…/virtualNetworks/vnet-apps" ]   <span class="t-ok">— zone is linked</span>

<span class="t-prompt">app-vm01&gt;</span> ipconfig /flushdns
<span class="t-prompt">app-vm01&gt;</span> nslookup prod-sql.database.windows.net
prod-sql.database.windows.net  →  CNAME prod-sql.privatelink.database.windows.net  →  <span class="t-ok">10.0.2.10</span>`
            }
          ]
        },
        {
          prompt: "Payments resolves privately again. The CAB asks how you prevent a repeat. What's the honest answer?",
          options: [
            {
              text: "Trust the governance team not to deploy policies like that again.",
              ok: false,
              why: "Governance will deploy policies again — that's their job. The gap was process: destructive remediation on DNS resources without validation. Say that out loud, then fix the process."
            },
            {
              text: "Fix the policy definition, and alert on private DNS deletions.",
              ok: true,
              why: "The policy can be made compliant with the architecture it governs — and until then, deletions of private DNS resources should alert within minutes, not be discovered by the payments team.",
              output: `<span class="t-prompt">$</span> az monitor activity-log alert create --name pep-dns-delete-alert \\
    --condition "operationName=Microsoft.Network/privateEndpoints/privateDnsZoneGroups/delete" …
Alert 'pep-dns-delete-alert' created — targets: platform on-call.
Governance ticket filed: policy definition updated to exempt PEP zone groups;
remediation re-run in a test subscription first.`
            },
            {
              text: "Hardcode 10.0.2.10 into every app's connection string so DNS stops mattering.",
              ok: false,
              why: "That trades one fragility for a worse one — IPs change, old IPs get reused, and you'd never notice DNS breaking again until it really matters. Damage."
            }
          ]
        }
      ],
      hints: [
        "If the policy re-runs tonight, it deletes whatever you rebuild. Fix the cause before the symptom.",
        "The zone group is what creates and maintains the PEP's A record. Rebuild the managed thing — not a hand-made record.",
        "New record, old answers: DNS caches on the client don't expire just because you fixed the zone.",
        "Deletions of private DNS resources should page someone within minutes. What provides that?"
      ]
    },
    {
      id: "test",
      kind: "steps",
      label: "Lock 3 · Test",
      title: "Prove it",
      intro: "Prove to Dev — and the change board — that payments reach the database privately.",
      stages: [
        {
          prompt: "Pick your proof:",
          options: [
            {
              text: "The private endpoint shows a healthy Approved state in the portal.",
              ok: false,
              why: "It was Approved all weekend — while traffic went to the public endpoint. Resource status is not a data path."
            },
            {
              text: "From inside the VNet: resolve the name, then connect on port 1433.",
              ok: true,
              why: "Resolve to the private IP, then connect on 1433. That's the full data path, verified from the client's side.",
              output: `<span class="t-prompt">app-vm01&gt;</span> nslookup prod-sql.database.windows.net
Address:  <span class="t-ok">10.0.2.10</span>

<span class="t-prompt">app-vm01&gt;</span> Test-NetConnection prod-sql.database.windows.net -Port 1433
RemoteAddress       : 10.0.2.10
TcpTestSucceeded    : <span class="t-ok">True</span>`
            },
            {
              text: "Show the SQL server's firewall rules allow the app subnet.",
              ok: false,
              why: "With a private endpoint, the public firewall rules aren't even in the path — and it still doesn't prove where the name resolves."
            }
          ]
        },
        {
          prompt: "Which result closes the incident?",
          options: [
            {
              text: "It resolves to 10.0.2.10 and connects on 1433 from the app subnet.",
              ok: true,
              why: "Private answer, private path, open connection. Payments is back on the private endpoint. Lock open."
            },
            {
              text: "The connection string now hardcodes 10.0.2.10, so DNS stops mattering.",
              ok: false,
              why: "Hardcoding IPs is how you earn next quarter's outage. The hostname must resolve correctly on its own."
            },
            {
              text: "The name resolves to 10.0.2.10 but port 1433 is refused from the app subnet.",
              ok: false,
              why: "Half a proof. That would point at an NSG between the subnets — not tonight's incident, but worth a follow-up before you celebrate."
            }
          ]
        }
      ],
      hints: [
        "Status fields lied all weekend. Prove the data path: resolve the name, then connect on 1433.",
        "Resolution is half the proof. What proves the packets?"
      ]
    }
  ],
  debrief: {
    happened: "A governance policy deployed Friday evening — “Enforce approved DNS zones” — flagged private endpoint DNS zone groups as non-compliant, and its remediation task deleted them. Deleting the zone group removed the A record for prod-sql from privatelink.database.windows.net, so apps resolving prod-sql.database.windows.net fell back to SQL's public endpoint. The private endpoint itself was untouched and healthy the whole time.",
    fix: "Exempt (or fix) the policy first so remediation doesn't undo your work, then recreate the DNS zone group on the private endpoint so the A record is re-registered and maintained automatically. Confirm the VNet link to the private zone, then flush DNS caches or restart apps so clients re-resolve.",
    prevent: "Private DNS zone groups are the managed way to maintain PEP records — never hand-maintain A records. Test policy initiatives (especially with destructive remediation) in a non-production subscription first, and prefer audit mode until the compliance picture is proven. Alert on deletions of private DNS resources so governance drift pages an engineer instead of surprising the payments team.",
    links: [
      { label: "Private Endpoint DNS integration", url: "https://learn.microsoft.com/azure/private-link/private-endpoint-dns" },
      { label: "Private DNS zone groups", url: "https://learn.microsoft.com/azure/private-link/private-endpoint-dns#private-dns-zone-groups" },
      { label: "Remediate non-compliant resources with Azure Policy", url: "https://learn.microsoft.com/azure/governance/policy/how-to/remediate-resources" }
    ]
  }
});

/* ============================================================
   ROOM 3 — Azure Firewall migration missed a public IP (hairpin)
   ============================================================ */
GAME.rooms.push({
  id: "azfw",
  num: 3,
  name: "The Hairpin",
  topic: "Networking · Azure Firewall · DNAT & asymmetric routing",
  difficulty: "Hard",
  par: 480,
  runHint: "Two questions unlock this: what does api.contoso.com resolve to, and who owns that IP? The firewall's IP configurations, its NAT rules, and the spoke route tables are the heart of it.",
  briefing: [
    "02:10. Yesterday the network team finished the migration from the aging NVA to Azure Firewall Premium in the hub. Tonight, api.contoso.com is unreachable from the internet — and the payments API inside spoke-prod can't reach it either. Two symptoms, one cause.",
    "api.contoso.com was published through the NVA: a public IP with a DNAT rule to the API VM (10.2.1.20) in spoke-web. The migration runbook had eleven steps. Step 9 was “migrate public IPs”.",
    "Sanjay from network engineering: “The firewall is healthy. The rules all migrated. I checked twice.” Something didn't make the trip. Find it, fix it, prove it — without disabling the firewall security spent six months approving."
  ],
  portal: {
    home: `Subscription: Contoso-Production · West Europe
All resources: 88 · <span class="t-bad">1 active alert: api.contoso.com availability (internet + spoke-prod, since 02:02)</span>

<span class="t-dim">-- Pick a resource on the left. Clues and dead ends both live in here.</span>`,
    alert: { title: "Availability — api.contoso.com unreachable", detail: "Internet clients and spoke-prod cannot reach the payments API through the new firewall.", time: "fired 02:02 · Service health" },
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

<span class="t-dim">-- The firewall itself is healthy. It has been healthy all night.</span>` },
              { name: "Activity log", body: `2026-12-07 18:41   azureFirewalls/write   net-eng   "NVA → Azure Firewall: final cutover"
2026-12-07 18:44   azureFirewalls/write   net-eng   "rule collection migration complete"
(no operations since)

<span class="t-dim">-- Yesterday's migration finished at 18:44. The rules "all migrated." Did everything else?</span>` },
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

<span class="t-warn">-- ipconfig2 has no public IP. The migration runbook's step 9 never happened.</span>` },
              { name: "DNAT rules", body: `Rule collection rc-shop-dnat (Dnat, priority 100):
  shop    TCP    20.72.19.10:443   →   10.2.1.10:443

<span class="t-bad">-- Only the storefront DNAT rule migrated. The api.contoso.com rule never made the trip.</span>` },
              { name: "Network rules", body: `rc-allow-hub-spoke (Allow):   10.0.0.0/8 → 10.2.0.0/16 — any protocol` },
              { name: "Application rules", body: `(none configured)` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Alerts", body: `0 fired alerts · 1 rule active (health probe failures)` },
              { name: "Logs", body: `Deny hits, last hour: <span class="t-ok">0</span>

<span class="t-dim">-- The new firewall isn't blocking anything. It simply isn't where this traffic is going.</span>`, kql: "AzureFirewallNetworkRule | where Action == \"Deny\" | summarize Denies = count()" }
            ]
          },
        ]
      },
      {
        name: "pip-api-legacy",
        kind: "Public IP",
        icon: "&#128236;",
        group: "rg-hub",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Public IP       51.105.32.7 (Standard, static)
DNS name        api-contoso → api.contoso.com
Associated to   <span class="t-bad">— (nothing)</span>
Idle timeout    4 minutes

<span class="t-bad">-- api.contoso.com points at this address — attached to nothing since the NVA was removed.</span>` },
              { name: "Activity log", body: `2026-12-07 18:50   publicIPAddresses/write   net-eng   "dissociated from nva-01 (decommissioned)"
(no operations since)

<span class="t-dim">-- Dissociated yesterday evening — and never re-homed.</span>` },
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
              { name: "Configuration", body: `SKU            Standard (static)
Allocation     Static
DNS name       api-contoso
Associated to  — (nothing)` }
            ]
          },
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

<span class="t-dim">-- api.contoso.com answers 51.105.32.7 — an IP nobody owns.</span>` }
            ]
          },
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
              { name: "Activity log", body: `(no operations in the last 24 hours)` },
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

<span class="t-ok">-- spoke-prod's default route is correct.</span>` }
            ]
          },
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
              { name: "Activity log", body: `Last write: 2026-03-02
(no operations in 9 months — including yesterday's migration window)

<span class="t-dim">-- This route table was never touched by the migration.</span>` },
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
              { name: "Routes", body: `0.0.0.0/0    VirtualAppliance    <span class="t-bad">10.0.1.9</span>

<span class="t-bad">-- spoke-web still points at 10.0.1.9… the decommissioned NVA.</span>` }
            ]
          },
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
              { name: "Traffic analytics", body: `SYNs to 51.105.32.7 from 20.72.19.10:   <span class="t-bad">1,204</span>
SYN-ACKs from 51.105.32.7:                <span class="t-bad">0</span>

<span class="t-dim">-- SYNs die against an address nobody answers.</span>`, kql: "AzureNetworkAnalytics_CL | where DestIP_s == \"51.105.32.7\" | summarize count() by FlowType_s" }
            ]
          },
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
NSG       nsg-api: allow 443 from hub — no deny rules

<span class="t-dim">-- The API VM never sees the traffic. This never reaches an NSG.</span>` },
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
              { name: "prod-vm01 (spoke-prod)", body: `<span class="t-prompt">prod-vm01&gt;</span> curl -m 5 https://api.contoso.com/health
<span class="t-bad">curl: (28) Connection timed out after 5000 ms</span>

<span class="t-dim">-- The spoke's default route sends the traffic to fw-hub, which SNATs it out pip-fw-a… toward 51.105.32.7, an address nobody answers. A hairpin into the void.</span>` }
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
      prompt: "api.contoso.com is unreachable from the internet and from inside spoke-prod. The API VM is healthy. What is the cause?",
      options: [
        {
          text: "The api public IP never made it to the firewall — its address is orphaned.",
          ok: true,
          why: "Right. Step 9 was skipped: pip-api-legacy is attached to nothing, and its DNAT rule never migrated to fw-hub. Every client — internet or spoke — is knocking on an empty address."
        },
        {
          text: "The API VM's NSG blocks the firewall's private IP address.",
          ok: false,
          why: "The API VM never sees the traffic — the SYNs die against an address nobody answers. This never reaches an NSG."
        },
        {
          text: "Azure Firewall Premium doesn't support DNAT on Premium tiers.",
          ok: false,
          why: "It does. The storefront DNAT rule on this very firewall works — customers are buying right now."
        },
        {
          text: "spoke-prod's route table still sends traffic to the old NVA.",
          ok: false,
          why: "A good instinct — that's the classic asymmetric-routing trap, and it does exist in this incident (check spoke-web, not spoke-prod). But spoke-prod's route points at fw-hub. The shared cause is the orphaned IP."
        }
      ],
      hints: [
        "Two clients from two directions fail identically. What do they share — the firewall, the API VM, or the address they dial?",
        "dig says api.contoso.com = 51.105.32.7. Which resource owns that IP right now? Check the firewall's IP configurations."
      ]
    },
    {
      id: "change",
      kind: "steps",
      label: "Lock 2 · Change",
      title: "Fix it",
      intro: "Republish api.contoso.com through Azure Firewall. DNS for api.contoso.com points at 51.105.32.7 (pip-api-legacy); the API VM is 10.2.1.20 in spoke-web. DNS TTLs are 5 minutes — keep the same IP if you can.",
      stages: [
        {
          prompt: "First move?",
          options: [
            {
              text: "Update api.contoso.com's DNS record to point at pip-fw-a.",
              ok: false,
              why: "You'd move the target to an IP with no DNAT rule for the API. Customers would reach the firewall and bounce off a rule that doesn't exist — plus wait out the TTL. Damage."
            },
            {
              text: "Associate pip-api-legacy with Azure Firewall as an IP configuration.",
              ok: true,
              why: "Keep the address, move the ownership. Now fw-hub answers on 51.105.32.7 — and since the IP never changed, DNS and clients need to learn nothing new.",
              output: `<span class="t-prompt">$</span> az network firewall ip-config create -g rg-hub --azure-firewall fw-hub \\
    -n ipconfig2 --public-ip-address pip-api-legacy
{
  "name": "ipconfig2",
  "privateIpAddress": "10.0.0.5",
  "publicIpAddress": "pip-api-legacy  (51.105.32.7)"
}`
            },
            {
              text: "Attach pip-api-legacy straight to the API VM's network interface.",
              ok: false,
              why: "That publishes the API around the firewall that security spent six months putting in front of it. Expect a short conversation with the CISO. Damage."
            }
          ]
        },
        {
          prompt: "The firewall owns the IP now. Traffic arrives on 51.105.32.7 — then what?",
          options: [
            {
              text: "Add a network rule allowing 443 inbound to spoke-web.",
              ok: false,
              why: "A network rule can't translate the destination — the packets are addressed to 51.105.32.7, which the firewall itself now owns. Without DNAT they go nowhere."
            },
            {
              text: "Add a DNAT rule on fw-hub: 51.105.32.7:443 → 10.2.1.20:443.",
              ok: true,
              why: "The missing half of step 9. Inbound 443 to the legacy IP now lands on the API VM through the firewall — inspected, logged, exactly what security signed off on.",
              output: `<span class="t-prompt">$</span> az network firewall nat-rule create -g rg-hub --azure-firewall fw-hub \\
    --collection-name rc-api-dnat --name api --protocols TCP \\
    --destination-addresses 51.105.32.7 --destination-ports 443 \\
    --translated-address 10.2.1.20 --translated-port 443 --action Dnat --priority 120
'Succeeded'`
            },
            {
              text: "Disable the WAF/inspection profile for api.contoso.com to simplify the path.",
              ok: false,
              why: "The inspection profile isn't blocking anything — there was no rule to inspect until now. You're dismantling security to fix plumbing. Damage."
            }
          ]
        },
        {
          prompt: "Internet customers reach the API again. But spoke-prod's app still times out — its traffic to 51.105.32.7 SNATs out the firewall and comes back. How do you make spoke-to-spoke-via-public-IP work?",
          options: [
            {
              text: "It can't work — tell the developers to call the private IP directly.",
              ok: false,
              why: "Wrong: it does work when both legs ride the same firewall (a supported hairpin through DNAT+SNAT). And hardcoding IPs buys a future incident. One spoke is still misrouted — check it."
            },
            {
              text: "Fix spoke-web's route table so both legs traverse fw-hub symmetrically.",
              ok: true,
              why: "The other skipped step. spoke-web's default route still pointed at the dead NVA (10.0.1.9), so the API's replies left spoke-web toward a ghost. Now both legs hairpin through fw-hub symmetrically.",
              output: `<span class="t-prompt">$</span> az network route-table route update -g rg-web --route-table rt-spoke-web \\
    -n default-udr --next-hop-type VirtualAppliance --next-hop-ip-address 10.0.0.4
spoke-web default route: 10.0.1.9 (decommissioned NVA) → <span class="t-ok">10.0.0.4 (fw-hub)</span>`
            },
            {
              text: "Remove spoke-web's route table entirely so replies go straight out.",
              ok: false,
              why: "Without a UDR, spoke-web replies out its own subnet route — asymmetric routing by design. The firewall would see one half of every conversation and drop it. Damage."
            }
          ]
        },
        {
          prompt: "The migration is done for real this time. What closes it out?",
          options: [
            {
              text: "Power off the old NVA and hand its subnet to the new firewall's management network.",
              ok: false,
              why: "Retiring the NVA is fine eventually — but handing over subnets is an unreviewed change, and the incident isn't proven yet. One thing at a time."
            },
            {
              text: "Verify the API end-to-end from both callers, then fix the runbook's step 9.",
              ok: true,
              why: "Prove both paths, then make step 9 impossible to skip again. An address inventory is part of the migration, not an appendix to it.",
              output: `<span class="t-prompt">$</span> curl -m 5 https://api.contoso.com/health   (internet)
<span class="t-ok">HTTP/2 200</span>
<span class="t-prompt">$</span> curl -m 5 https://api.contoso.com/health   (spoke-prod VM)
<span class="t-ok">HTTP/2 200</span>  — via fw-hub SNAT → DNAT → 10.2.1.20
Runbook updated: step 9 now lists every public IP, its firewall IP configuration,
and its DNAT rule — with a post-migration check per spoke route table.`
            },
            {
              text: "Nothing — the cause is obvious now that you've seen it.",
              ok: false,
              why: "Obvious after diagnosis is not verified after repair. Inventory, verify, write it down."
            }
          ]
        }
      ],
      hints: [
        "DNS gives you the address; check who owns it. The firewall's IP configurations list everything it answers on.",
        "Owning the IP isn't forwarding to the API. DNAT translates the destination to the VM.",
        "The internet path works but spoke-prod still fails: replies take a different route than requests. One spoke's route table still names the dead NVA.",
        "Prove both callers, then make the runbook cover addresses — not just rules."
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
              text: "Show that fw-hub's health state is green in the portal.",
              ok: false,
              why: "The firewall was green all night. Healthy middleboxes never proved a broken route."
            },
            {
              text: "RDP into the API VM and run curl against localhost.",
              ok: false,
              why: "The VM can always reach itself. That tests the API, not the path."
            },
            {
              text: "curl the API from both callers, and check the DNAT logs.",
              ok: true,
              why: "Both call paths, plus the translation logs — proof the traffic rides the firewall, not around it.",
              output: `<span class="t-prompt">$</span> curl -m 5 https://api.contoso.com/health            <span class="t-ok">200</span>  (internet)
<span class="t-prompt">prod-vm01&gt;</span> curl -m 5 https://api.contoso.com/health      <span class="t-ok">200</span>  (spoke-prod)

<span class="t-prompt">$</span> (fw-hub logs)  DNAT 51.105.32.7:443 → 10.2.1.20:443   hits: 2,314
                SNAT 10.1.4.7 → 20.72.19.10:443               hits: 1,102`
            }
          ]
        },
        {
          prompt: "Which result closes the incident?",
          options: [
            {
              text: "Both callers get 200, and the DNAT translation shows in the firewall logs.",
              ok: true,
              why: "Both callers, one firewall, one rule path, logged. Lock open."
            },
            {
              text: "The internet curl returns 200; spoke-prod's curl still times out.",
              ok: false,
              why: "That's half an escape — it's the asymmetric spoke route again. Never close on half the evidence."
            },
            {
              text: "Both curls return 200, but the firewall logs show no traffic for 51.105.32.7.",
              ok: false,
              why: "Then traffic is bypassing the firewall — a silent security finding, not a success."
            }
          ]
        }
      ],
      hints: [
        "The firewall was healthy all night. Test both callers — and check the logs to prove the traffic rides through it.",
        "Half the callers working is half an escape."
      ]
    }
  ],
  debrief: {
    happened: "The NVA-to-Azure-Firewall migration moved the rules but not all of the addresses: the public IP that published api.contoso.com (pip-api-legacy) was never associated with the new firewall, and its DNAT rule never migrated. DNS pointed at an IP nobody owned. A second gap left spoke-web's default route aimed at the decommissioned NVA, so spoke-to-spoke traffic via the public IP hairpinned through the firewall one way and died on the way back.",
    fix: "Associate the legacy public IP with Azure Firewall as an additional IP configuration, migrate its DNAT rule, and make sure every spoke's default route points at the firewall so both legs of hairpinned flows (spoke-to-spoke via the firewall's public DNAT) traverse it symmetrically. Keeping the original public IP means DNS and clients need no changes.",
    prevent: "Firewall migrations need an address inventory, not just a rule export: public IPs, IP configurations, DNAT rules and route tables are one system. Test from every traffic source (internet and each spoke), and make “verify spoke UDRs” a numbered runbook step. An IP with no owner is an outage with a date on it.",
    links: [
      { label: "Tutorial: DNAT with Azure Firewall", url: "https://learn.microsoft.com/azure/firewall/tutorial-firewall-dnat" },
      { label: "Azure Firewall features (multiple public IPs)", url: "https://learn.microsoft.com/azure/firewall/features" },
      { label: "Hub-spoke topology & asymmetric routing guidance", url: "https://learn.microsoft.com/azure/architecture/reference-architectures/hybrid/hub-spoke" }
    ]
  }
});
