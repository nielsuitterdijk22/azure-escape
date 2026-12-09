/* Rooms 4–6: App Service SKU / SQL IP pinning, AKS quota-blocked autoscale, blocked MCR data endpoints */

/* ============================================================
   ROOM 4 — App Service SKU change broke SQL (new outbound IP)
   ============================================================ */
GAME.rooms.push({
  id: "skuip",
  num: 4,
  name: "Seven Minutes After",
  topic: "App Service · SQL firewall · outbound identities",
  difficulty: "Medium",
  par: 360,
  runHint: "Follow the exception in the app's log stream — it names exactly who was refused.",
  briefing: [
    "03:20. FinOps shipped a “rightsize everything” initiative yesterday at 14:02. Among the changes: the payments app's App Service plan was resized from Premium V3 to Standard. The app restarted fine. At 14:09, payments started failing every database call.",
    "The payments app talks to SQL on sql-payments. The error is consistent: login failures. The database itself changed — nothing. No updates, no failover, no password rotation.",
    "Priya from payments pages you: “The app is up, the database is up, and they can't see each other. Find what changed between 14:02 and 14:09 — and be careful, that app touches money.”"
  ],
  portal: {
    home: `Subscription: Contoso-Production · West Europe
All resources: 30 · <span class="t-bad">1 active alert: payments — database login failures (since 14:09 yesterday)</span>

<span class="t-dim">-- Pick a resource on the left. Clues and dead ends both live in here.</span>`,
    alert: { title: "Payments — database login failures (SqlException 40615)", detail: "SqlException 40615 from sql-payments in the app's log stream. Began 14:09.", time: "fired 14:09 yesterday · App log stream" },
    resources: [
      {
        name: "plan-payments",
        kind: "App Service plan",
        icon: "&#128200;",
        group: "rg-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `App Service plan    plan-payments
SKU                Standard S1 (2 instances)
Operating system   Linux
Change history     <span class="t-warn">2026-12-08 14:02:  Sku tier changed P1v3 → S1 (by finops-pipeline)</span>

<span class="t-dim">-- The tier change was the only write to this plan yesterday.</span>` },
              { name: "Activity log", body: `2026-12-08 14:02:41   Microsoft.Web/serverfarms/write   finops-pipeline   Sku tier changed P1v3 → S1` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   finops-pipeline (service principal)
  Reader        monitoring-agent` },
              { name: "Tags", body: `env        prod
workload   payments
owner      platform-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Apps", body: `app-payments (Linux) — running on this plan` },
              { name: "Configuration", body: `zone redundant: false · per-site scaling: off` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Alerts", body: `0 fired alerts · 1 rule active (CPU > 80%)` }
            ]
          },
        ]
      },
      {
        name: "app-payments",
        kind: "Web app",
        icon: "&#127760;",
        group: "rg-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Web app                       app-payments
State                         <span class="t-ok">Running</span>
Outbound IP addresses         20.61.221.4, 20.61.221.11, 20.61.221.18
Additional outbound addresses 20.61.224.9

<span class="t-dim">-- The addresses the app egresses from today — plus the set it may shift between.</span>` },
              { name: "Activity log", body: `(no operations in the last 24 hours)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   payments
owner      app-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "VNet integration", body: `Virtual network integration:   Not configured
Outbound traffic:              shared outbound addresses (see Overview)

<span class="t-dim">-- The app has never egressed from a subnet of its own.</span>` },
              { name: "Configuration", body: `HTTP 2.0 on · minimum TLS 1.2 · platform: Linux (nginx)` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Log stream", body: `[14:09:11] Unhandled exception: SqlException (0x80131904):
<span class="t-bad">Cannot open server 'sql-payments' requested by the login.
Client with IP address '20.61.221.4' is not allowed to access the server.</span>

<span class="t-dim">-- Same exception, same client IP, every call since 14:09.</span>` },
              { name: "Alerts", body: `1 fired alert (active): HTTP 5xx > 20/s    fired 14:09, still firing` }
            ]
          },
        ]
      },
      {
        name: "sql-payments",
        kind: "SQL server",
        icon: "&#128451;&#65039;",
        group: "rg-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Server     sql-payments
State      Online
Failover   none configured` },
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
              { name: "Firewall rules", body: `AllowPaymentsPlan    13.107.8.44 → 13.107.8.44

<span class="t-dim">-- One rule, one address. Unchanged since the plan was provisioned in June.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Alerts", body: `1 fired alert (active): failed connections > 100/min    fired 14:09` },
              { name: "Metrics", body: `Connections failed: 4,102/h · DTU: 3%

<span class="t-dim">-- DTU 3%: the server is nearly idle while 4,102 connections/h fail.</span>` }
            ]
          },
        ]
      },
      {
        name: "kv-payments",
        kind: "Key Vault",
        icon: "&#128273;",
        group: "rg-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Key Vault kv-payments (Premium) · RBAC · purge protection on` },
              { name: "Activity log", body: `(no operations in the last 24 hours)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   payments
owner      platform-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Networking", body: `IP allow-list:
  13.107.8.44

<span class="t-dim">-- IP-based network rule. Last modified: August.</span>` },
              { name: "Secrets", body: `9 secrets (names only — values are never displayed here)` }
            ]
          },
        ]
      },
      {
        name: "sqldb-payments",
        kind: "SQL database",
        icon: "&#128451;&#65039;",
        group: "rg-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Database    sqldb-payments (on sql-payments)
Status      <span class="t-ok">Online</span>

<span class="t-dim">-- It has been up through the whole incident.</span>` },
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
            section: "Monitoring",
            items: [
              { name: "Metrics", body: `DTU: 4% · 0 deadlocks · 0 blocked sessions` }
            ]
          },
        ]
      },
      {
        name: "st-invoices",
        kind: "Storage account",
        icon: "&#128193;",
        group: "rg-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Storage account    st-invoices
Kind               StorageV2 (blob)
Replication        LRS
Blob public access disabled

<span class="t-dim">-- Archived invoice PDFs. Last blob write: 2026-11-19.</span>` },
              { name: "Activity log", body: `(no operations in the last 24 hours)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   invoices
owner      finance-ops
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Configuration", body: `HTTPS required · minimum TLS 1.2 · soft delete enabled · no network rules configured` }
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
      prompt: "App up, database up, logins refused — starting seven minutes after the SKU change. What changed at 14:02?",
      options: [
        {
          text: "The app's outbound IPs changed with the SKU; SQL still trusts the old ones.",
          ok: true,
          why: "Right. Changing the plan's SKU can move the workload to a different scale unit — and with it, the app's outbound IP addresses. SQL still trusts the Premium V3-era address (13.107.8.44), so the new 20.61.x.x addresses are refused before authentication even starts."
        },
        {
          text: "The database login's password expired when the plan changed.",
          ok: false,
          why: "SQL logins don't expire with App Service SKUs. And the error names an IP, not a credential."
        },
        {
          text: "Standard tier doesn't support outbound SQL connections over 1433.",
          ok: false,
          why: "Of course it does. The tier isn't the issue — the addresses it egresses from are."
        },
        {
          text: "The app's VNet integration broke during the resize operation.",
          ok: false,
          why: "The app never had VNet integration — its traffic goes out shared outbound addresses, which is exactly why those addresses matter here."
        }
      ],
      hints: [
        "Read the SqlException carefully. SQL names the exact reason it refused the login — what does it say the problem is?",
        "The plan changed at 14:02 and calls failed at 14:09. What does an app carry that a database might have pinned? Compare the firewall rule with the app's outbound addresses."
      ]
    },
    {
      id: "change",
      kind: "steps",
      label: "Lock 2 · Change",
      title: "Fix it",
      intro: "Restore payments traffic tonight. The app's current outbound addresses are 20.61.221.4, 20.61.221.11, 20.61.221.18.",
      stages: [
        {
          prompt: "First move?",
          options: [
            {
              text: "Rotate the SQL admin password to reset the failed logins tonight.",
              ok: false,
              why: "The login works — the firewall refuses the client's IP before authentication even begins. You'd churn credentials on a payments database for nothing. Damage."
            },
            {
              text: "Confirm the full set the app can egress from — including the possible addresses.",
              ok: true,
              why: "Addresses in use today, plus the ones it may shift to. If you allow-list only the current three, the next scale operation walks into the same wall. Plan for the possible set — or better, stop depending on the addresses at all (that's the last stage).",
              output: `<span class="t-prompt">$</span> az webapp show -g rg-payments -n app-payments --query possibleOutboundIpAddresses -o tsv
20.61.221.4   20.61.221.11   20.61.221.18   20.61.224.9`
            },
            {
              text: "Scale the plan back to P1v3, close the incident, and let FinOps resubmit the resize next week.",
              ok: false,
              why: "It restores service tonight — but the IP pinning underneath is untouched. When the same resize lands next week, the app breaks the same way at a new address. You'd be scheduling tonight's incident for later. Damage."
            }
          ]
        },
        {
          prompt: "Update the SQL server's access. Which change do you make?",
          options: [
            {
              text: "Enable “Allow Azure services” on the SQL server.",
              ok: false,
              why: "That opens the server to the outbound addresses of every other Azure service in the region — every tenant's everything. On a payments database, that's a headline, not a fix. Damage."
            },
            {
              text: "Replace the old IP rule with rules covering the app's current and possible addresses.",
              ok: true,
              why: "Minimal, explicit, and scoped to the app. Tonight this is the right quick fix — the durable fix is the last stage of this lock, before the next SKU change does this again.",
              output: `<span class="t-prompt">$</span> az sql server firewall-rule create -g rg-payments -n sql-payments \\
    --name AllowPaymentsPlan-new --start-ip-address 20.61.221.4 --end-ip-address 20.61.221.4   (… ×4)
<span class="t-prompt">$</span> az sql server firewall-rule delete … --name AllowPaymentsPlan   (old 13.107.8.44 rule removed)`
            },
            {
              text: "Set the firewall rule to 0.0.0.0–255.255.255.255 during the incident to rule networking out.",
              ok: false,
              why: "“Temporarily” allowing the entire internet into a payments database is the incident. Damage."
            }
          ]
        },
        {
          prompt: "The SQL firewall now trusts the app's new addresses. What else might still trust the old 13.107.8.44?",
          options: [
            {
              text: "Nothing — SQL was the only dependency with a firewall rule.",
              ok: false,
              why: "It wasn't. The Key Vault holding the app's secrets has an IP-based network rule allow-listing the same Premium V3 address. Some secrets fail next — and you'd be paged within the hour for the same root cause."
            },
            {
              text: "Restart the app service until something in the logs changes.",
              ok: false,
              why: "Restarting doesn't change which addresses the app egresses from. You'd just watch the same log line fail faster."
            },
            {
              text: "Audit every IP allow-list the app touches — Key Vault included.",
              ok: true,
              why: "The SKU change changed the app's identity everywhere it presents an IP. One allow-list fixed is one symptom fixed; audit the rest tonight.",
              output: `<span class="t-prompt">$</span> az keyvault network-rule list --vault-name kv-payments
[ { "ipAddress": "13.107.8.44" } ]   <span class="t-warn">-- found one</span>
→ updated to the new outbound set (20.61.221.4, .11, .18, 20.61.224.9)`
            }
          ]
        },
        {
          prompt: "Payments is green again. What makes this the last time?",
          options: [
            {
              text: "Pin the plan's SKU forever and add a warning comment to it.",
              ok: false,
              why: "SKU pinning by fear isn't architecture. The app will be resized again someday — make the design survive it."
            },
            {
              text: "Move the app onto VNet integration with a service endpoint to SQL and Key Vault.",
              ok: true,
              why: "The durable fix: once the app talks to SQL and Key Vault over the VNet, its outbound IP list is nobody's business. SKU changes stop breaking trust relationships.",
              output: `<span class="t-prompt">$</span> az webapp vnet-integration add -g rg-payments -n app-payments \\
    --vnet vnet-payments --subnet snet-app
<span class="t-prompt">$</span> az sql server vnet-rule create -g rg-payments -n sql-payments \\
    --name snet-app --virtual-network-rule-id "/subscriptions/…/subnets/snet-app"
App egress for SQL/KeyVault now rides the subnet identity — not volatile shared IPs.`
            },
            {
              text: "Nothing — FinOps learned their lesson about resizing this plan.",
              ok: false,
              why: "They learned the app breaks when resized. They'll resize something else next quarter. Fix the pattern, not the person."
            }
          ]
        }
      ],
      hints: [
        "Apps that scale can appear from more than today's addresses — what does the app's Overview list besides the three?",
        "Before choosing, read what the “Allow Azure services” setting actually allows into the server — and from how many tenants.",
        "The SKU change moved the app; its identity changed everywhere it presents an IP. SQL wasn't the only one trusting the old badge.",
        "What would make this app's IP address irrelevant to every allow-list at once?"
      ]
    },
    {
      id: "test",
      kind: "steps",
      label: "Lock 3 · Test",
      title: "Prove it",
      intro: "Prove to Priya that payments can talk to its database before she gets on the 04:00 call.",
      stages: [
        {
          prompt: "Pick your proof:",
          options: [
            {
              text: "Confirm the app shows “Running” in the portal.",
              ok: false,
              why: "It was Running while every call failed. Running is a process state, not a data path."
            },
            {
              text: "Check last hour's failed-connection count in the SQL metrics blade.",
              ok: false,
              why: "Metrics lag and aggregate. You'd close on a downward trend instead of a verified fact."
            },
            {
              text: "Hit the app's health endpoint that performs a real database round-trip.",
              ok: true,
              why: "A real query through the real path. Running state never proved connectivity — a working round-trip does.",
              output: `<span class="t-prompt">$</span> curl -s https://app-payments.azurewebsites.net/api/healthz
{ "status": "healthy", "db": "SELECT 1 → OK  (sql-payments.database.windows.net)" }`
            }
          ]
        },
        {
          prompt: "Which result closes the incident?",
          options: [
            {
              text: "The health endpoint returns 200 but says “db: unknown”.",
              ok: false,
              why: "That's a liveness check that skips the database call — exactly the test that lied to you all evening. Make the health check honest."
            },
            {
              text: "The app logs show no new SqlExceptions in the last two minutes.",
              ok: false,
              why: "Absence of errors after zero traffic proves nothing. Send a real transaction."
            },
            {
              text: "A live DB round-trip on the health endpoint, and a test payment authorizes.",
              ok: true,
              why: "Query out, answer back, money moves. Lock open.",
              output: `<span class="t-prompt">$</span> curl -s https://app-payments.azurewebsites.net/api/healthz
{ "status": "healthy", "db": "SELECT 1 → OK" }
<span class="t-prompt">$</span> (payments test suite) authorize ¥19.99 test charge … <span class="t-ok">APPROVED</span>`
            }
          ]
        }
      ],
      hints: [
        "Running state lied all evening. Find a test that makes a real query cross the real path.",
        "No errors isn't a proof — a round trip is. A real transaction closes it."
      ]
    }
  ],
  debrief: {
    happened: "Resizing the App Service plan (Premium V3 → Standard) moved the workload to different scale infrastructure, changing the app's outbound IP addresses. SQL — and Key Vault — trusted the app by IP address, so the new addresses were refused. Everything was “up”; the trust relationship was stale.",
    fix: "Update every IP allow-list (SQL firewall, Key Vault network rules, partner endpoints) with the app's current and possible outbound addresses — then stop relying on them: regional VNet integration with a service endpoint or private endpoint to SQL and Key Vault makes access independent of the app's outbound IP set.",
    prevent: "Treat App Service outbound IPs as volatile: they change with SKU, tier and scale operations. Query possibleOutboundIpAddresses before allow-listing, automate allow-list updates in the pipeline, and alert on plan/SKU changes for apps with IP-pinned dependencies. The durable pattern is private connectivity — an app that authenticates by subnet doesn't care what it egresses from.",
    links: [
      { label: "Inbound and outbound IPs in App Service", url: "https://learn.microsoft.com/azure/app-service/overview-inbound-outbound-ips" },
      { label: "App Service VNet integration", url: "https://learn.microsoft.com/azure/app-service/overview-vnet-integration" },
      { label: "Azure SQL firewall rules", url: "https://learn.microsoft.com/azure/azure-sql/database/firewall-configure" }
    ]
  }
});

/* ============================================================
   ROOM 5 — AKS autoscale blocked by vCPU quota
   ============================================================ */
GAME.rooms.push({
  id: "aksquota",
  num: 5,
  name: "Quota Quandary",
  topic: "AKS · cluster autoscaler · subscription quota",
  difficulty: "Medium",
  par: 420,
  runHint: "Follow the refusal: the cluster's events name the operation that failed and the limit it quotes. Platform limits live at the subscription — read what it runs in-region.",
  briefing: [
    "04:05. The Monday-morning European surge arrived early. The autoscaler sees the demand, tries to add nodes, and fails. Pods sit Pending. The payments queue is 40,000 deep and growing.",
    "Your AKS user node pool runs Standard_D4s_v3 VMs in West Europe. The API server is fine, and the six existing nodes are healthy — there just aren't enough of them, and new ones won't come.",
    "Emma from SRE: “Everything I ask for gets refused. It's like the subscription has a bouncer.” Find what's refusing the nodes, fix it, and prove capacity returns."
  ],
  portal: {
    home: `Subscription: Contoso-Production · West Europe
All resources: 64 · <span class="t-bad">1 active alert: payments queue backlog (since 03:58)</span>

<span class="t-dim">-- Pick a resource on the left. Clues and dead ends both live in here.</span>`,
    alert: { title: "Payments queue backlog above threshold (40,000+)", detail: "Autoscaler is attempting to add nodes; pods are Pending across the payments namespace.", time: "fired 03:58 · Azure Monitor" },
    resources: [
      {
        name: "aks-payments",
        kind: "AKS cluster",
        icon: "&#9784;",
        group: "rg-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Cluster       aks-payments (1.29)
Location      West Europe
User pool     user — Standard_D4s_v3 · count 6 · autoscale 3–10
System pool   system — 3 nodes
Status        <span class="t-ok">Running</span>` },
              { name: "Activity log", body: `2026-11-30 21:04   managedClusters/write   platform-deploy   "node image update"
(no operations since — the cluster config didn't change tonight)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   payments
owner      platform-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Node pools", body: `system   3 nodes   Standard_D4s_v3   Ready
user      6 nodes   Standard_D4s_v3   Ready   <span class="t-dim">autoscale 3–10, current 6</span>` },
              { name: "Workloads", body: `payments-processor-6f9c7d-abcde   0/1   <span class="t-bad">Pending</span>   9m
payments-processor-6f9c7d-fghij   0/1   <span class="t-bad">Pending</span>   9m
payments-processor-6f9c7d-klmno   0/1   <span class="t-bad">Pending</span>   8m

  Warning  FailedScheduling   <span class="t-bad">0/6 nodes are available: 6 Insufficient cpu.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Insights", body: `ScaledUpGroup  Failed  nodepool user:
<span class="t-bad">creating VM of Standard_D4s_v3 in westeurope failed:
Operation could not be completed as it results in exceeding approved
StandardDSv3Family Cores quota. Additional vCPUs needed: 4.</span>

<span class="t-dim">-- Same failure every 90 seconds since 03:58.</span>`, kql: "KubeEvents | where TimeGenerated > ago(1h) | where Origin == \"cluster-autoscaler\" | project TimeGenerated, Message" },
              { name: "Alerts", body: `1 fired alert: pod backlog > threshold    fired 03:58` },
              { name: "Metrics", body: `node CPU: 92% average (user pool)` }
            ]
          },
        ]
      },
      {
        name: "Contoso-Production",
        kind: "Subscription",
        icon: "&#128202;",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Subscription    Contoso-Production (pay-as-you-go)
State           Enabled
Location        West Europe
Resources       64
Spend (MTD)     €48,211

<span class="t-dim">-- The subscription view. Billing, policy, and every platform limit in this region lives at this scope.</span>` },
              { name: "Activity log", body: `2026-12-08 02:14   costExports/write   finops-pipeline   "monthly cost export"
2026-12-08 02:14   tags/write          finops-pipeline   "sync cost-center tags"
(no compute or networking operations — tonight's refusals don't show here)

<span class="t-dim">-- Quiet tonight. Quota is a ceiling you can only read.</span>` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `cost-center   cc-214
env           prod
region        westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Usage + quotas", body: `Name                                          Current   Limit
Total Regional vCPUs in West Europe              142      200
Standard DSv3 Family vCPUs in West Europe         <span class="t-bad">64        64</span>
Standard DSv5 Family vCPUs in West Europe          12       40
Standard ESv3 Family vCPUs in West Europe           8       64
Standard FSv2 Family vCPUs in West Europe          16      128
Managed Disks: Total in West Europe                84      400
Public IP Addresses - Basic in West Europe           4       60

<span class="t-dim">-- Current usage against limit, per family, this region.</span>` },
              { name: "Increase request", body: `Quota increase requests: (none open)
Support plan: Standard — requests for standard sizes usually complete in minutes to hours.` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Alerts", body: `0 fired alerts · 1 rule active (spend anomaly)` }
            ]
          }
        ]
      },
      {
        name: "Contoso-Dev",
        kind: "Subscription",
        icon: "&#128202;",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Subscription    Contoso-Dev (dev/test offer)
State           Enabled
Location        West Europe
Resources       21
Spend (MTD)     €1,842` },
              { name: "Activity log", body: `2026-12-07 18:40   managedClusters/write   dev-deploy   "aks-dev pool resize"
(no operations tonight)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   dev-deploy (service principal)
  Reader        monitoring-agent` },
              { name: "Tags", body: `cost-center   cc-118
env           dev
region        westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Usage + quotas", body: `Name                                          Current   Limit
Total Regional vCPUs in West Europe               14      100
Standard DSv3 Family vCPUs in West Europe          8       32
Standard DSv5 Family vCPUs in West Europe          6       24

<span class="t-dim">-- Usage against limit, per family, for this subscription.</span>` }
            ]
          },
        ]
      },
      {
        name: "vm-loadgen-01",
        kind: "Virtual machine",
        icon: "&#128421;&#65039;",
        group: "rg-devtest",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `VM            vm-loadgen-01 (+ identical 02, 03)
SKU           Standard_D4s_v3    <span class="t-dim">(12 vCPUs across the three)</span>
State         <span class="t-warn">Running</span>
Tags          env: dev-test
Last console login   71 days ago

<span class="t-dim">-- Last quarter's load-test fleet. Last console login 71 days ago.</span>` },
              { name: "Activity log", body: `2026-09-28 11:04   virtualMachines/start   loadtest-runner   "quarterly load test"
(no operations for 71 days — but the VM is still running)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        <span class="t-warn">dev-test</span>
workload   load-testing
owner      qa-team
region     westeurope` }
            ]
          },
        ]
      },
      {
        name: "payments-queue",
        kind: "VM scale set",
        icon: "&#128230;",
        group: "rg-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Instances    4 × Standard_D2s_v3
State        <span class="t-ok">Running</span> — production queue workers

<span class="t-dim">-- Live production workloads. Freeing quota from here trades an outage for headroom.</span>` },
              { name: "Activity log", body: `(no operations in the last 24 hours)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   payments
owner      platform-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Instances", body: `4 instances running · 0 unhealthy` }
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
      prompt: "The autoscaler wants nodes, the API server is healthy, but every scale-up is refused. What is refusing them?",
      options: [
        {
          text: "The cluster autoscaler is misconfigured — its max node limit is too low.",
          ok: false,
          why: "maxCount is 10 and it's failing to reach 7. The autoscaler is doing the asking, not the refusing."
        },
        {
          text: "The pods' resource requests are unreasonably large for the nodes.",
          ok: false,
          why: "Requests could always be tuned — but the nodes themselves aren't being created. Even perfectly-sized pods would sit Pending with no new nodes arriving."
        },
        {
          text: "West Europe has a capacity shortage of D4s_v3 right now.",
          ok: false,
          why: "A capacity constraint is possible in general — but the refusal message names quota explicitly, and the usage table shows exactly where the family is full."
        },
        {
          text: "The pool's SKU family quota is exhausted — the platform refuses the VMs.",
          ok: true,
          why: "Right. The family quota is full. The autoscaler isn't broken; the VMs it requests can't be created. Kubernetes can schedule nothing the platform won't build — and part of the quota is held by three idle load-test VMs."
        }
      ],
      hints: [
        "One blade quotes a limit. Another blade in this portal shows what's already using it.",
        "Quota is per subscription, per region, per SKU family — and it counts everything you run, not just AKS. Compare the usage table with what else lives in West Europe."
      ]
    },
    {
      id: "change",
      kind: "steps",
      label: "Lock 2 · Change",
      title: "Fix it",
      intro: "Free capacity tonight, and make Monday survivable. You hold Contributor on the subscription; the runbook pre-approves reclaiming idle dev-test capacity.",
      stages: [
        {
          prompt: "First move?",
          options: [
            {
              text: "Raise the node pool's maxCount to give the autoscaler more room.",
              ok: false,
              why: "The autoscaler isn't short of ambition — each attempt dies against the same quota wall. A higher max changes nothing. Damage: a churned cluster for no gain."
            },
            {
              text: "Check which families have headroom — and who's consuming the full one.",
              ok: true,
              why: "Diagnose before touching. The family is full, you know who holds 12 of the 64, and the Dsv5 family has spare room as a fallback.",
              output: `<span class="t-prompt">$</span> az vm list-usage -l westeurope | grep -E "DSv3|DSv5"
StandardDSv3Family  <span class="t-bad">64/64</span>   ← pool's family, full
StandardDsv5Family  <span class="t-ok">12/40</span>   ← headroom exists

Top consumers of DSv3: AKS node pools 36 vCPUs (9 × D4s_v3), dev load-test VMs 12 vCPUs, payments VMSS 8 vCPUs, other 8 vCPUs.`
            },
            {
              text: "Switch the node pool to a different VM size immediately.",
              ok: false,
              why: "Draining and rebuilding the pool mid-incident is a 40-minute detour when 12 idle vCPUs are sitting right there. Keep it as plan B."
            }
          ]
        },
        {
          prompt: "Reclaim quota. What do you do with the idle load-test VMs?",
          options: [
            {
              text: "Deallocate the three idle dev-test D4s_v3 VMs — 12 vCPUs back.",
              ok: true,
              why: "Deallocated VMs release their vCPU quota — 12 back in the family, enough for three more nodes. The autoscaler can breathe again. (Deleting them frees it too; the load-test fleet can be re-created from the pipeline.)",
              output: `<span class="t-prompt">$</span> az vm deallocate -g rg-devtest -n vm-loadgen-01 … vm-loadgen-03
SUCCEEDED ×3

<span class="t-prompt">$</span> az vm list-usage -l westeurope | grep DSv3
StandardDSv3Family  <span class="t-ok">52/64</span>`
            },
            {
              text: "Deallocate the four production queue-worker instances — 8 vCPUs back.",
              ok: false,
              why: "You'd trade a live workload for headroom when the idle dev VMs do the same job for free. Damage."
            },
            {
              text: "Shrink the AKS system pool from 3 nodes to 1 to free 8 vCPUs.",
              ok: false,
              why: "Stealing from the system pool during the busiest hour of the week risks control-plane-adjacent workloads. Wrong direction: you need more nodes, not fewer. Damage."
            }
          ]
        },
        {
          prompt: "Capacity is back — the autoscaler immediately asks for nodes again. While the cluster catches up, what about next Monday?",
          options: [
            {
              text: "Request a quota increase for the family and region, permanently.",
              ok: true,
              why: "Auto-scaling is only as elastic as the quota above it. File the increase now; it typically completes in hours for standard sizes.",
              output: `<span class="t-prompt">$</span> (Portal → Contoso-Production → Usage + quotas → StandardDSv3Family)
Request submitted: 64 → 96 vCPUs.
Status: In review (standard sizes: minutes to hours).`
            },
            {
              text: "Nothing — the load-test VMs freed enough quota forever.",
              ok: false,
              why: "You bought one Monday. When traffic grows 20%, you're back here at 04:00 with nothing left to delete."
            },
            {
              text: "Pre-provision 10 extra nodes tonight and leave them running.",
              ok: false,
              why: "You'd hold the family quota hostage against the very quota you just freed, and pay for idle nodes to dodge a request form. Damage."
            }
          ]
        },
        {
          prompt: "The increase is approved and the pool scales. How do you keep this from paging you again?",
          options: [
            {
              text: "Alert on quota utilization (e.g. 85%) and check it before surges.",
              ok: true,
              why: "Quota exhaustion is a slow-motion incident with a metric. Make it visible before the bouncer works the door.",
              output: `<span class="t-prompt">$</span> az monitor metrics alert create --name quota-dsv3-85 \\
    --condition "… StandardDSv3Family utilization > 85%" --action platform-oncall
Alert 'quota-dsv3-85' created.
Runbook updated: "Pre-surge checklist — check family quotas (AKS + everything else in-region)."`
            },
            {
              text: "Turn the cluster autoscaler off outside business hours.",
              ok: false,
              why: "Off-hours autoscaling isn't the problem; a full family quota is. You'd just hide the symptom until Tuesday."
            },
            {
              text: "Ask product teams to schedule their surges in advance via email.",
              ok: false,
              why: "Traffic doesn't read email. Instrument the limit; don't schedule around it."
            }
          ]
        }
      ],
      hints: [
        "Quota is per family, per region. Check which family is full — and what else runs in it.",
        "Running VMs hold their quota even when idle. Compare what Stop does versus Deallocate.",
        "Deleting idle VMs buys one Monday. Who do you ask for permanent headroom?",
        "Quota exhaustion is a metric before it's an incident. Alert near the limit."
      ]
    },
    {
      id: "test",
      kind: "steps",
      label: "Lock 3 · Test",
      title: "Prove it",
      intro: "Emma wants proof the queue is draining — not a promise.",
      stages: [
        {
          prompt: "Pick your proof:",
          options: [
            {
              text: "Check the autoscaler's log for the absence of new errors.",
              ok: false,
              why: "Quiet logs can mean a quiet autoscaler too. Prove capacity by work moving, not by silence."
            },
            {
              text: "Confirm the quota increase shows “Approved” in the portal.",
              ok: false,
              why: "Approved quota is capacity you haven't used yet. Show nodes."
            },
            {
              text: "Watch new nodes join and pods schedule: kubectl get nodes / get pods.",
              ok: true,
              why: "The two things that failed, fixed: nodes created and pods scheduled.",
              output: `<span class="t-prompt">$</span> kubectl get nodes
aks-user-7    Ready   agent   3m
aks-user-8    Ready   agent   2m

<span class="t-prompt">$</span> kubectl get pods -n payments | grep -c Pending
<span class="t-ok">0</span>`
            }
          ]
        },
        {
          prompt: "Which result closes the incident?",
          options: [
            {
              text: "Two new nodes are Ready but pods remain Pending with “insufficient cpu”.",
              ok: false,
              why: "Then something else is pinning — check pod requests against node allocatable. In this incident that would have shown up in the scale-up events — but never close on “Ready” alone."
            },
            {
              text: "The queue depth stops rising for now.",
              ok: false,
              why: "A stopped bleed is not a draining wound. Confirm work is actually completing."
            },
            {
              text: "Nodes Ready, zero Pending pods, and the queue depth is falling.",
              ok: true,
              why: "Capacity up, backlog down. Lock open.",
              output: `<span class="t-prompt">$</span> kubectl get nodes | grep -c "Ready"   → <span class="t-ok">8</span>
<span class="t-prompt">$</span> kubectl get pods -A | grep -c Pending  → <span class="t-ok">0</span>
<span class="t-prompt">$</span> (dashboard) payments queue: 40,312 → <span class="t-ok">31,044</span> and falling`
            }
          ]
        }
      ],
      hints: [
        "Two things failed: nodes couldn't be created, pods couldn't schedule. Watch both come back.",
        "A stopped bleed isn't a drained one. The queue depth falling closes it."
      ]
    }
  ],
  debrief: {
    happened: "The cluster autoscaler tried to scale the user node pool, but VM creation was refused: the subscription's StandardDSv3Family vCPU quota in West Europe was exhausted (64/64), partly held by three idle load-test VMs. Kubernetes reported pods Pending while the real refusal happened at the platform quota layer.",
    fix: "Reclaim quota by deallocating or deleting idle VMs in the exhausted family, then request a durable quota increase for the family and region. The autoscaler resumes as soon as VM creation succeeds again.",
    prevent: "Quota is per subscription, per region, per SKU family — and it counts everything you run, not just AKS. Alert on utilization near the limit, check quota in your pre-surge and deploy checklists, and remember deallocated VMs release quota while running idle VMs hold it hostage. Consider node pools on SKU families with separate headroom where it makes sense.",
    links: [
      { label: "Azure quotas and quota increases", url: "https://learn.microsoft.com/azure/quotas/" },
      { label: "Quotas, VM sizes and regions for AKS", url: "https://learn.microsoft.com/azure/aks/quotas-skus-regions" },
      { label: "AKS scaling concepts (autoscaler)", url: "https://learn.microsoft.com/azure/aks/concepts-scale" }
    ]
  }
});

/* ============================================================
   ROOM 6 — New nodes fail: blocked MCR data endpoint
   ============================================================ */
GAME.rooms.push({
  id: "mcregress",
  num: 6,
  name: "No Room at the Registry",
  topic: "AKS · egress control · MCR data endpoints",
  difficulty: "Hard",
  par: 420,
  runHint: "The change shipped at 23:05 and stayed green for six hours — until the first cold node arrived. Ask what a brand-new node does that a warm one never does, and follow one of those calls end to end.",
  briefing: [
    "05:12. Almost home. The autoscaler just added two nodes for the morning rush — and both are stuck half-built. Kubelet can't pull its images. The six nodes that already ran are fine; only the new ones fail. The rush starts at 07:00.",
    "At 23:05 last night, security shipped an egress change for the AKS node subnet and tested it for six hours: dashboards, databases, DNS — all green. The change was reviewed, and it stays.",
    "Security's on-call: “We tested everything. It stays.” Find what a brand-new node can't reach, fix it, and prove a fresh node goes Ready — without opening the floodgates."
  ],
  portal: {
    home: `Subscription: Contoso-Production · West Europe (MC_rg-payments_westeurope visible)
All resources: 91 · <span class="t-bad">1 active alert: AKS node provisioning failures (since 04:46)</span>

<span class="t-dim">-- Pick a resource on the left. Clues and dead ends both live in here.</span>`,
    alert: { title: "AKS nodes NotReady — aks-user-9 / aks-user-10", detail: "Two newly provisioned nodes are failing image pulls. Morning rush starts at 07:00.", time: "fired 04:46 · Container insights" },
    resources: [
      {
        name: "aks-payments",
        kind: "AKS cluster",
        icon: "&#9784;",
        group: "rg-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Cluster         aks-payments (1.29)
Outbound type   <span class="t-warn">userDefinedRouting — all node egress rides the firewall</span>
System pool     2 nodes, Ready
User pool       6 nodes Ready · <span class="t-bad">2 nodes NotReady</span>

<span class="t-dim">-- Every pre-existing node is fine. Only the two brand-new nodes are stuck.</span>` },
              { name: "Activity log", body: `2026-12-08 23:05   managedClusters/agentPools/write   security-team   "associate userDefinedRouting egress route table"
2026-11-30 22:11   managedClusters/write   platform-deploy   "node image update for new nodes (nodeconfig 20261130)"

<span class="t-dim">-- The egress route table was attached at 23:05 last night. Everything existing kept running.</span>` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   payments
owner      platform-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Node pools", body: `NAME            STATUS      AGE
aks-sys-1..2    Ready       9d
aks-user-1..6   Ready       14d
aks-user-9      <span class="t-bad">NotReady</span>    26m
aks-user-10     <span class="t-bad">NotReady</span>    26m

<span class="t-dim">-- The six older nodes have been Ready for 14 days. The two new ones have never been Ready at all.</span>` },
              { name: "Workloads (kube-system)", body: `coredns-…          1/1   Running   (on aks-sys-1)
azure-ip-masq-…    1/1   Running   (on the old nodes)
… all system pods healthy

<span class="t-dim">-- Everything already running is fine. Only provisioning fails.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Events", body: `Warning  FailedPullImage:
<span class="t-bad">"Failed to pull image "mcr.microsoft.com/oss/kubernetes/pause:3.10":
Get "https://eastusdata.mcr.microsoft.com/oss/kubernetes/pause@sha256:…":
dial tcp 52.226.139.168:443: i/o timeout"</span>

<span class="t-dim">-- Retried for 26 minutes. Same host, same timeout, same port.</span>`, kql: "KubeEvents | where TimeGenerated > ago(1h) | where Namespace == \"default\" | project TimeGenerated, Message" },
              { name: "Alerts", body: `1 fired alert: nodes NotReady — aks-user-9/10    fired 04:46` }
            ]
          },
        ]
      },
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
VNet/subnet      vnet-hub / AzureFirewallSubnet` },
              { name: "Activity log", body: `2026-12-08 23:05   azureFirewalls/write   security-team   "egress allow-list for AKS node subnet"` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   networking
owner      security-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Application rules", body: `Rule collection aks-egress (Allow, priority 300):
  registry    https:443    targetFqdns: acr-contoso.azurecr.io, mcr.microsoft.com, *.blob.core.windows.net
  updates     https:443    targetFqdns: packages.microsoft.com, apt.kubernetes.io
  monitoring  https:443    targetFqdns: dc.services.visualstudio.com, *.monitor.azure.com

<span class="t-dim">-- Reviewed line by line, signed off, and tested at 23:30.</span>` },
              { name: "IP configurations", body: `ipconfig1    10.0.0.4 → pip-fw-a (20.72.19.10)
ipconfig2    10.0.0.5 → pip-api (51.105.32.7)` },
              { name: "Network rules", body: `(none matching AKS node subnet egress)` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Logs", body: `eastusdata.mcr.microsoft.com       214
westeurope2cdn.mscr.io           1,651
data.mcr.microsoft.com              88

<span class="t-dim">-- Deny counts by FQDN, last 24 hours.</span>`, kql: "AzureFirewallApplicationRule | where Action == \"Deny\" | summarize count() by Fqdn" }
            ]
          },
        ]
      },
      {
        name: "rt-aks-egress",
        kind: "Route table",
        icon: "&#128710;&#65039;",
        group: "rg-hub",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Route table rt-aks-egress · associated subnets: aks-node-subnet (1)` },
              { name: "Activity log", body: `2026-12-08 23:05   routeTables/write   security-team   "associate with aks-node-subnet"

<span class="t-dim">-- Last night, three minutes after the firewall change. The subnet has obeyed it ever since.</span>` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   networking
owner      security-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Routes", body: `0.0.0.0/0    VirtualAppliance    10.0.0.4

<span class="t-dim">-- One route, written at 23:05. Everything the nodes send beyond the VNet follows it.</span>` }
            ]
          }
        ]
      },
      {
        name: "nsg-aks-nodes",
        kind: "Network security group",
        icon: "&#128275;",
        group: "rg-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `NSG       nsg-aks-nodes
Subnet    aks-node-subnet (associated 9 months ago)

<span class="t-dim">-- The default AKS ruleset, generated at cluster creation. Nobody has touched it since.</span>` },
              { name: "Activity log", body: `(no operations in the last 30 days)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   payments
owner      platform-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Inbound security rules", body: `65000   AllowVnetInBound               VirtualNetwork → VirtualNetwork
65001   AllowAzureLoadBalancerInBound  AzureLoadBalancer → Any
65500   DenyAllInBound                 Any → Any` },
              { name: "Outbound security rules", body: `65000   AllowVnetOutBound      VirtualNetwork → VirtualNetwork
65001   AllowInternetOutBound   Internet → Any
65500   DenyAllOutBound         Any → Any

<span class="t-dim">-- Standard platform ruleset: VNet and internet outbound both allowed.</span>` }
            ]
          }
        ]
      },
      {
        name: "log-payments",
        kind: "Log Analytics workspace",
        icon: "&#128220;",
        group: "rg-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Workspace    log-payments (westeurope)
Retention    30 days
Ingestion    4.2 GB/day · 94 tables
SKU          Per GB (pay-as-you-go)

<span class="t-dim">-- Cluster events, kubelet logs, and the hub's firewall rules all land here.</span>` },
              { name: "Activity log", body: `(no operations in the last 24 hours)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   payments
owner      platform-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Tables", body: `AzureFirewallApplicationRule · AzureFirewallNetworkRule · KubeEvents · ContainerLog · AzureMetrics · … (94 total)` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Alerts", body: `1 rule active: node NotReady > 0    fired 04:46` }
            ]
          }
        ]
      },
      {
        name: "acr-contoso",
        kind: "Container registry",
        icon: "&#128051;",
        group: "rg-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Registry              acr-contoso (Premium, geo-replicated)
Health                <span class="t-ok">Operational</span>
Public network access  <span class="t-warn">Disabled — private endpoints only</span>
Geo-replication       West Europe (primary) · North Europe

<span class="t-dim">-- All 112 application images live here, pulled over private link since August's hardening.</span>` },
              { name: "Activity log", body: `(no operations in the last 24 hours)` },
              { name: "Access control (IAM)", body: `Role assignments (3):
  Owner          contoso-admins (group)
  Contributor   platform-deploy (service principal)
  Reader        monitoring-agent

-- Nothing unusual here.` },
              { name: "Tags", body: `env        prod
workload   payments
owner      platform-team
region     westeurope` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Repositories", body: `112 repositories · retention: 30 days · geo-replication: 2 regions` },
              { name: "Networking", body: `Public network access   <span class="t-warn">Disabled</span> (since August)
Private endpoints       pep-acr → 10.0.2.30 (vnet-hub)

<span class="t-dim">-- Private-only since August. Application images have always pulled fine.</span>` }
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
              { name: "session", body: `<span class="t-prompt">$</span> dig mcr.microsoft.com +short
20.42.65.83

<span class="t-dim">-- mcr.microsoft.com resolves. Note the failed pull was to a different hostname.</span>` }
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
      prompt: "Only the brand-new nodes fail, and they fail pulling a Microsoft image. What is the cause?",
      options: [
        {
          text: "MCR is rate-limiting the cluster's image pulls tonight.",
          ok: false,
          why: "MCR is an anonymous, anycast-backed registry serving most of Azure's fleet — and the firewall logs already show exactly what was denied. The answer is in front of you."
        },
        {
          text: "The new nodes joined with a corrupted kubelet configuration.",
          ok: false,
          why: "The kubelet works — it asks the registry and gets a network timeout reaching the data plane, not a local config error. The firewall log agrees."
        },
        {
          text: "The registry's private-link hardening finally bit: new nodes can't reach acr-contoso.",
          ok: false,
          why: "A believable suspect — but read the failing image's registry: mcr.microsoft.com, not acr-contoso. The private endpoint never appears in tonight's errors."
        },
        {
          text: "The firewall allows MCR's front door but not its data endpoints.",
          ok: true,
          why: "Right. mcr.microsoft.com is the front door that serves manifests, but the layers come from data endpoints like eastusdata.mcr.microsoft.com and the CDN behind *.cdn.mscr.io. The allow-list contains the front door only. Existing nodes run on cached layers; new nodes must download cold — and every layer request dies at the firewall."
        }
      ],
      hints: [
        "mcr.microsoft.com answered, but the pull still timed out on a different host. Where do image layers actually come from? Watch the denied FQDN in the firewall log.",
        "No allow rule matches eastusdata.mcr.microsoft.com. Diff the firewall's deny list against the application rules, line by line."
      ]
    },
    {
      id: "change",
      kind: "steps",
      label: "Lock 2 · Change",
      title: "Fix it",
      intro: "Security's egress boundary stays — you're allowed to make it correct. The two stuck nodes are still wedged mid-provisioning; sort them out before 07:00.",
      stages: [
        {
          prompt: "First move?",
          options: [
            {
              text: "Scale the node pool back down so no new nodes are needed.",
              ok: false,
              why: "You'd dodge the symptom by throwing away capacity five hours before the rush. Damage."
            },
            {
              text: "Pull the denied FQDNs from the firewall logs, and check AKS's egress list.",
              ok: true,
              why: "Egress failures leave receipts. The denied FQDNs are the shopping list — and AKS publishes the full required list, including a ready-made FQDN tag.",
              output: `<span class="t-prompt">$</span> (Log Analytics) AzureFirewallApplicationRule | where Action == "Deny" | summarize count() by Fqdn
eastusdata.mcr.microsoft.com   214     data.mcr.microsoft.com    88
*.cdn.mscr.io                1,651

<span class="t-dim">-- Plus AKS's published requirements: mcr.microsoft.com, *.data.mcr.microsoft.com,
-- *.cdn.mscr.io, acs-mirror.azurecr.io, and the platform's other endpoints.</span>`
            },
            {
              text: "Disable the firewall's default-deny for the node subnet temporarily.",
              ok: false,
              why: "Security spent the night building that boundary; you'd remove it five minutes after they left. There's a precise, correct fix — find it. Damage."
            }
          ]
        },
        {
          prompt: "You know what's blocked. What rule do you add?",
          options: [
            {
              text: "Re-add mcr.microsoft.com with http:80 as well, in case 443 needs a fallback.",
              ok: false,
              why: "The front door was never blocked — layer traffic never touches it. This changes nothing and adds unencrypted fallback for no reason."
            },
            {
              text: "Add the AzureKubernetesService FQDN tag — Microsoft's maintained endpoint list.",
              ok: true,
              why: "The platform-maintained tag is the right tool: it's a list security can audit, and Microsoft keeps it current so the next registry or CDN change doesn't page you. (Where tags don't fit, allow-list the published FQDNs explicitly: mcr.microsoft.com, *.data.mcr.microsoft.com, *.cdn.mscr.io, and friends.)",
              output: `<span class="t-prompt">$</span> az network firewall application-rule create -g rg-hub --azure-firewall fw-hub \\
    --collection-name rc-aks-platform -n aks-platform --protocols https=443 \\
    --source-addresses 10.3.0.0/24 --fqdn-tags AzureKubernetesService
'Succeeded' — tag resolves to: mcr.microsoft.com, *.data.mcr.microsoft.com,
eastusdata.mcr.microsoft.com, *.cdn.mscr.io, acs-mirror.azurecr.io, …
<span class="t-ok">(maintained by Microsoft — the list updates with the platform)</span>`
            },
            {
              text: "Add eastusdata.mcr.microsoft.com only — the other denied hosts are just retries.",
              ok: false,
              why: "The deny log shows the CDN host hit 1,651 times tonight — layer traffic never touches the host you just allowed — and every data endpoint not on tonight's list fails the same way. The next cold node wedges again. Damage."
            }
          ]
        },
        {
          prompt: "Egress works for future nodes. What about the two stuck ones?",
          options: [
            {
              text: "Reboot the two stuck nodes and wait for them to recover.",
              ok: false,
              why: "A reboot doesn't cleanly retry a failed provisioning path — the failed image pulls don't resurrect on restart. Replacement does."
            },
            {
              text: "Cordon the two nodes and limp along on the healthy ones.",
              ok: false,
              why: "Two NotReady nodes in a pool sized for the morning rush. You'd ration capacity instead of restoring it."
            },
            {
              text: "Delete the failed instances so the pool replaces them cleanly.",
              ok: true,
              why: "They're wedged mid-provisioning; replacement is the supported path. Their replacements pull images through the fixed egress and go Ready.",
              output: `<span class="t-prompt">$</span> az vmss delete-instances -g MC_rg-payments_westeurope \\
    --name aks-user-vmss --instance-ids 9 10
VMSS: deleting instances 9, 10 → node pool schedules replacements.
<span class="t-dim">-- (New VMs join the pool, pull images through fw-hub, kubelet reports Ready.)</span>`
            }
          ]
        },
        {
          prompt: "Nodes are provisioning again. What prevents the next egress surprise?",
          options: [
            {
              text: "Document the required endpoints in the team's wiki.",
              ok: false,
              why: "A wiki page doesn't reprovision nodes at 05:12. Encode the rules and test the cold-start path."
            },
            {
              text: "Pull all images onto every node weekly so egress never matters.",
              ok: false,
              why: "Pinning layers by hand fights the platform — new images arrive constantly, and the egress path must work for what hasn't been pulled yet."
            },
            {
              text: "Encode the rules as code, and test cold starts nightly.",
              ok: true,
              why: "The failure mode is “works until a cold start”. A nightly fresh-node test catches a too-narrow allow-list before rush hour does.",
              output: `Terraform updated:
  application_rule_collection "aks-platform" { fqdn_tag = "AzureKubernetesService" }
  network_rule_collection  "aks-service-tags" { AzureContainerRegistry, AzurePlatformDNS, … }

CI job 'egress-smoke' (nightly): scale node pool +1 → assert new node Ready
  and system images pulled through the firewall.`
            }
          ]
        }
      ],
      hints: [
        "Denied flows leave receipts. The firewall's deny logs give you the shopping list of FQDNs.",
        "Microsoft maintains a ready-made FQDN tag for AKS platform endpoints — use it instead of hand-listing hosts.",
        "A reboot doesn't re-run a failed provisioning path. What does a VMSS pool do when an instance is removed?",
        "“Works until a cold start” is testable. What nightly job would have caught tonight before the rush did?"
      ]
    },
    {
      id: "test",
      kind: "steps",
      label: "Lock 3 · Test",
      title: "Prove it",
      intro: "Two replacement nodes are provisioning. Prove new nodes go Ready through the firewall — before 07:00.",
      stages: [
        {
          prompt: "Pick your test:",
          options: [
            {
              text: "Confirm the existing nodes are still Ready in the portal.",
              ok: false,
              why: "The old nodes were never the problem — they run on cache. Warm evidence proves nothing about cold starts."
            },
            {
              text: "Check the firewall log for allow entries on mcr.microsoft.com.",
              ok: false,
              why: "That's the front door again — the calls that failed were to the data endpoints. Verify the whole path, not the rule that was always fine."
            },
            {
              text: "Force one more fresh node and watch it go Ready.",
              ok: true,
              why: "The test that actually failed is the test to run: a cold node, pulling images through the firewall, going Ready. That's the provisioning path, end to end.",
              output: `<span class="t-prompt">$</span> kubectl get nodes -w
aks-user-11   Ready   agent   90s

<span class="t-prompt">$</span> (node journal) kubelet:
<span class="t-ok">"Successfully pulled image mcr.microsoft.com/oss/kubernetes/pause:3.10"</span>
<span class="t-ok">"Successfully pulled image mcr.microsoft.com/azurekubernetes/…"</span>`
            }
          ]
        },
        {
          prompt: "Which result closes the incident — and the shift?",
          options: [
            {
              text: "The new node reports Ready but scheduled pods show ImagePullBackOff.",
              ok: false,
              why: "System images made it, but application images hit a different registry rule — keep going; egress isn't fully fixed. (acr-contoso rides its private endpoint, which never crosses the firewall — but this is exactly the trap to check in real life.)"
            },
            {
              text: "The scale-up is refused by quota all over again.",
              ok: false,
              why: "Wrong room — you escaped that one an hour ago. (Though real life loves compound failures: check the usage table if a scale-up is refused.)"
            },
            {
              text: "A fresh node pulls images through the firewall and goes Ready.",
              ok: true,
              why: "Cold start through the firewall, proven. Lock open — and the night shift is over.",
              output: `<span class="t-prompt">$</span> kubectl get nodes | tail -1
aks-user-11   Ready   agent   <span class="t-ok">4m</span>

<span class="t-prompt">$</span> kubectl get pods -n kube-system -o wide | grep aks-user-11
azure-ip-masq-agent-…   1/1   Running   <span class="t-ok">3m</span>
kube-proxy-…            1/1   Running   <span class="t-ok">3m</span>
coredns-autoscaler-…    1/1   Running   <span class="t-ok">2m</span>`
            }
          ]
        }
      ],
      hints: [
        "Tonight's only failing path was a brand-new node's first pull. Test the path that failed, not the ones that worked.",
        "Ready isn't enough. The pods that schedule on the new node prove the whole path."
      ]
    }
  ],
  debrief: {
    happened: "Egress from the AKS node subnet was moved behind Azure Firewall with an explicit allow-list. It allowed mcr.microsoft.com — MCR's front door — but not the data endpoints that actually serve image layers (*.mcr.microsoft.com / *.data.mcr.microsoft.com, e.g. eastusdata.mcr.microsoft.com) or the CDN (*.cdn.mscr.io). Existing nodes ran on cached layers, so everything looked healthy until two cold nodes provisioned and every layer pull timed out at the firewall.",
    fix: "Add the AzureKubernetesService FQDN tag (or the published FQDN list) to the application rule collection, replace the wedged nodes, and verify with a genuinely cold node: fresh node pulls images and reports Ready through the firewall.",
    prevent: "Egress allow-lists must match the full AKS egress requirements, including MCR's data-plane endpoints and CDN — use the AzureKubernetesService FQDN tag so Microsoft maintains the list. Make the failure mode testable: a scheduled job that provisions a fresh node catches a too-narrow allow-list before a rush does. And remember the “existing nodes are fine” trap — caches mask broken egress until the first cold start.",
    links: [
      { label: "Control egress traffic for AKS (required FQDNs & tags)", url: "https://learn.microsoft.com/azure/aks/limit-egress-traffic" },
      { label: "Azure Firewall FQDN tags", url: "https://learn.microsoft.com/azure/firewall/fqdn-tags" },
      { label: "Microsoft Container Registry (aka.ms/mcr)", url: "https://aka.ms/mcr" }
    ]
  }
});
