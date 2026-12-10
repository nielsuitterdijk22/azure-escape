/* Rooms 4–6 (AWS): stale SG CIDR after instance refresh, EC2 vCPU quota exhaustion, restrictive ECR endpoint policy.
   NOTE: room 5 uses kind "Service quota" for the Service Quotas blade (already mapped in app.js AWS home tiles). */

/* ============================================================
   ROOM 4 — Instance refresh moved subnets; DB/ cache SGs still trust the old CIDR
   ============================================================ */
GAME.awsRooms.push({
  id: "aws-sg-cidr",
  num: 4,
  name: "Seven Minutes After",
  topic: "RDS security groups · instance refresh · outbound identities",
  difficulty: "Medium",
  par: 360,
  runHint: "The site loads but the database calls die. What changed at 00:58 — and where do the packets come FROM now?",
  briefing: [
    "00:58. Platform ops started an instance refresh on the payments fleet to roll the new AMI. At 01:05, checkout died.",
    "The site loads, the fleet shows six healthy targets, and every database call times out. No deploys tonight, no config changes, no failovers.",
    "Marta messages: “Seven minutes between the refresh and the outage — that's not a coincidence, that's a chain. Find what the refresh moved, fix it without opening the database to the world, and prove checkout works before the 01:40 status update.”",
    "Three locks: find the cause, apply the fix, prove it."
  ],
  portal: {
    home: `Account: Contoso-Prod (412345678901) · us-east-1 · Contoso Cloud — AWS side
All resources: 28 · <span class="t-bad">1 active alarm: payments — checkout database timeouts (since 01:05)</span>

<span class="t-dim">-- Pick a resource on the left to investigate. Clues and dead ends both live in here.</span>`,
    alert: { title: "Payments — checkout failing (database timeouts)", detail: "Requests reach the app fleet but every call to prod-db and prod-cache times out. App instances healthy, ALB targets 6/6.", time: "fired 01:05 · CloudWatch" },
    resources: [
      {
        name: "prod-db",
        kind: "RDS instance",
        icon: "&#128451;&#65039;",
        group: "prod-data",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `RDS instance     prod-db (PostgreSQL 15.4, db.r6g.xlarge)
Status            <span class="t-ok">Available</span> — up 214 days, no failover, no maintenance pending
Endpoint          prod-db.ck2pqrstuvwx.us-east-1.rds.amazonaws.com
Multi-AZ          no (single instance)

<span class="t-dim">-- Available all night. Whatever is broken, the engine isn't.</span>` },
              { name: "Recent events", body: `(no events in the last 24 hours)

<span class="t-dim">-- RDS logs restarts, failovers and parameter-group changes here. Tonight it logged nothing — because nothing happened to it.</span>` },
              { name: "Tags", body: `env        prod
workload   payments
owner      data-team
region     us-east-1` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Connectivity & security", body: `Public access       No
VPC / subnets       vpc-0prod7a1b2c3d4e01 (private subnets, 10.20.4.0/24)
Security groups     <span class="t-warn">sg-db</span> (sg-0db9876543210fed2) — active

Inbound rules for sg-db:
  Type        Port   Source            Description
  PostgreSQL  5432   <span class="t-bad">10.20.1.0/24</span>    "app-subnet-legacy"  (added 14 months ago)

<span class="t-dim">-- One inbound rule. It expects the app to live in 10.20.1.0/24. Check where the app actually lives tonight.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Metrics", body: `DatabaseConnections   steady ~180 until 01:04 → <span class="t-bad">0 by 01:06, flat since</span>
CPUUtilization        2% (idle — nobody is talking to it)

<span class="t-dim">-- The database didn't refuse anybody. The connections simply stopped arriving, mid-minute, all at once.</span>` },
              { name: "PostgreSQL log", kql: "fields @timestamp, @message | filter @message like /connection/ | sort @timestamp desc | limit 20", body: `2026-12-10 01:04:58 UTC  LOG:  connection authorized: user=payments_app db=payments host=10.20.1.44
2026-12-10 01:04:59 UTC  LOG:  connection authorized: user=payments_app db=payments host=10.20.1.51
<span class="t-bad">(no further entries)</span>

<span class="t-dim">-- No "password authentication failed", no FATAL, no errors. The log just goes quiet. Packets that never arrive leave no log line to read.</span>` },
              { name: "Alarms", body: `1 alarm in ALARM state:
  prod-db DatabaseConnections == 0    fired 01:06
<span class="t-dim">(0 deadlocks, 0 storage alerts, 0 CPU alarms)</span>` }
            ]
          }
        ]
      },
      {
        name: "prod-cache",
        kind: "ElastiCache cluster",
        icon: "&#9889;",
        group: "prod-data",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `ElastiCache cluster   prod-cache (Redis 7.0, cache.r6g.large, 1 shard)
Status                 <span class="t-ok">Available</span>
Endpoint               prod-cache.abcxyz.ng.0001.use1.cache.amazonaws.com:6379

<span class="t-dim">-- Available, single node, no events tonight.</span>` },
              { name: "Tags", body: `env        prod
workload   payments
owner      data-team
region     us-east-1` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Security groups", body: `Security group     <span class="t-warn">sg-cache</span> (sg-0ca1122334455fed3)

Inbound rules:
  Type     Port   Source            Description
  Custom   6379   <span class="t-bad">10.20.1.0/24</span>    "app-subnet-legacy"  (added 14 months ago)

<span class="t-dim">-- The same source CIDR as the database, added the same week, for the same reason. Databases aren't the only things that trust addresses.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Metrics", body: `CurrConnections   ~900 until 01:04 → <span class="t-bad">0 since 01:05</span>
CPUUtilization    1%

<span class="t-dim">-- Same cliff, same minute, as prod-db.</span>` }
            ]
          }
        ]
      },
      {
        name: "asg-payments",
        kind: "Auto Scaling group",
        icon: "&#128421;&#65039;",
        group: "prod-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Auto Scaling group   asg-payments
Desired / healthy    6 / <span class="t-ok">6</span>
Launch template      payments-lt (version 7)
Instance refresh     <span class="t-ok">Completed 01:04</span> (began 00:58, min healthy 5)
Health checks        EC2 + ELB — all passing

<span class="t-dim">-- By every check the ASG runs, tonight's refresh was a success. Its green tiles measure instances, not reachability.</span>` },
              { name: "Activity history", body: `00:58:02  Instance refresh started (rolling 6 instances)
01:01:11  Launched new EC2 instance i-0a1b2c3d4e5f60001 in subnet-0a1b2c3d4e5f60a01  <span class="t-ok">Successful</span>
01:01:14  Launched new EC2 instance i-0a1b2c3d4e5f60002 in subnet-0a1b2c3d4e5f60b02  <span class="t-ok">Successful</span>
01:03:48  Terminated old EC2 instance i-0c1d2e3f4a5b51001 (subnet-0c9d2e3f4a5b61021)
01:04:55  Instance refresh completed — <span class="t-ok">6/6 healthy</span>

<span class="t-dim">-- Refresh began 00:58, finished 01:04. Checkout died at 01:05. The ASG did its job perfectly — the question is what its instances moved into.</span>` },
              { name: "Instances", body: `Instance                Subnet                    IP
i-0a1b2c3d4e5f60001     subnet-0a1b2c3d4e5f60a01   <span class="t-bad">10.40.1.62</span>   healthy
i-0a1b2c3d4e5f60002     subnet-0a1b2c3d4e5f60b02   <span class="t-bad">10.40.2.14</span>   healthy
i-0a1b2c3d4e5f60003     subnet-0a1b2c3d4e5f60a01   <span class="t-bad">10.40.1.85</span>   healthy
… 6 total, all in 10.40.x

<span class="t-dim">-- Every instance now lives in 10.40.x. Compare that with the one CIDR on the database's inbound rules.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Alarms", body: `0 alarms — group healthy, scaling steady at desired 6` }
            ]
          }
        ]
      },
      {
        name: "payments-lt",
        kind: "Launch template",
        icon: "&#128230;",
        group: "prod-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Launch template   payments-lt (lt-0lt123456789payme)
Latest version    7 (default)
AMI               ami-0payments202612 (patched: Dec kernel + CVE rollup)
Security groups   <span class="t-ok">sg-app-payments (sg-0ab1234567890cde1) — unchanged across all versions</span>` },
              { name: "Version history", body: `Version   Created          Changed by        Change
v6        2026-09-02       platform-deploy    AMI + patch level
<span class="t-warn">v7        12-09 00:41      platform-deploy    "capacity rebalancing: move app tier to
                                                              new subnets" (…60a01, …60b02)</span>

<span class="t-dim">-- v7 changed the AMI AND the subnets. The ASG's 00:58 refresh was the fleet's first rollout of v7.</span>` },
              { name: "Tags", body: `env        prod
workload   payments
owner      platform-team
region     us-east-1` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Network settings (v7)", body: `Subnets              subnet-0a1b2c3d4e5f60a01 (10.40.1.0/24), subnet-0a1b2c3d4e5f60b02 (10.40.2.0/24)
VPC                  vpc-0prod7a1b2c3d4e01
Security group       sg-app-payments — same SG as v6
Auto-assign public IP   no

<span class="t-dim">-- v6 placed instances in subnet-0c9d2e3f4a5b61021 (10.20.1.0/24). v7 moved them. Only the placement changed — the app's own security group came along unchanged.</span>` }
            ]
          }
        ]
      },
      {
        name: "alb-payments",
        kind: "ALB",
        icon: "&#127760;",
        group: "prod-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Application Load Balancer   alb-payments
State                       <span class="t-ok">Active</span>
DNS name                    payments-internal-7a1b2c3d4e.us-east-1.elb.amazonaws.com
Listeners                   443 (HTTPS) → tg-payments-http

<span class="t-dim">-- The front door is fine. Customers reach the app; the site loads.</span>` },
              { name: "Tags", body: `env        prod
workload   payments
owner      platform-team
region     us-east-1` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Target group health", body: `tg-payments-http   <span class="t-ok">6 of 6 healthy</span>   (checks /healthz every 30s)

<span class="t-dim">-- Healthy all night, including now. The health check pings the app; it doesn't ask the app to touch the database.</span>` },
              { name: "Access logs", body: `Last 10 minutes:
  GET /                <span class="t-ok">200</span>  ×3,412   (static — fine)
  GET /api/cart        <span class="t-ok">200</span>  ×1,980   (cache-served)
  POST /api/checkout   <span class="t-bad">504</span>  ×847     (gateway timeout — the app gives up on the database after 3s)

<span class="t-dim">-- Inbound works. The failures start after the request is already inside the app: its calls onward time out.</span>` }
            ]
          }
        ]
      },
      {
        name: "vpc-prod (flow logs)",
        kind: "VPC",
        icon: "&#128269;",
        group: "prod-networking",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `VPC    vpc-0prod7a1b2c3d4e01
CIDRs  10.20.0.0/16 (primary)
       <span class="t-warn">10.40.0.0/18 (secondary association — added last month for the capacity migration)</span>
Flow logs   all subnets → CloudWatch Logs group /vpc/prod/flowlogs (ACCEPT + REJECT, default format)` },
              { name: "Tags", body: `env        prod
workload   networking
owner      platform-team
region     us-east-1` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "REJECT entries", kql: "fields @timestamp, @message | filter @message like /REJECT/ and @message like /10\\.40\\./ | sort @timestamp desc | limit 20", body: `RDS primary ENI (eni-0f3a9b2c1d4e5f6a7), last 10 minutes:
2 412345678901 eni-0f3a9b2c1d4e5f6a7 10.40.1.62 10.20.4.15 51644 5432 6 1 60 1796918700 1796918760 <span class="t-bad">REJECT</span> OK
2 412345678901 eni-0f3a9b2c1d4e5f6a7 10.40.1.85 10.20.4.15 51648 5432 6 1 60 1796918701 1796918761 <span class="t-bad">REJECT</span> OK
2 412345678901 eni-0f3a9b2c1d4e5f6a7 10.40.2.14 10.20.4.15 51892 5432 6 1 60 1796918702 1796918762 <span class="t-bad">REJECT</span> OK

ElastiCache ENI (eni-0ca5e5e5a5e5e5e01), same window:
2 412345678901 eni-0ca5e5e5a5e5e5e01 10.40.1.62 10.20.4.27 51280 6379 6 1 44 1796918700 1796918760 <span class="t-bad">REJECT</span> OK

<span class="t-dim">-- Every SYN from 10.40.x to 5432 and 6379, refused. Not dropped by the OS — refused by a security group. REJECTs never carry a payload: the packets never reached the engine.</span>` },
              { name: "ACCEPT entries (before 01:04)", body: `Same ENI, 01:00 window:
2 412345678901 eni-0f3a9b2c1d4e5f6a7 10.20.1.44 10.20.4.15 44312 5432 6 4 240 1796918400 1796918460 <span class="t-ok">ACCEPT</span> OK
2 412345678901 eni-0f3a9b2c1d4e5f6a7 10.20.1.51 10.20.4.15 44316 5432 6 2 120 1796918401 1796918461 <span class="t-ok">ACCEPT</span> OK

<span class="t-dim">-- The pattern that worked all year: sources in 10.20.1.0/24, ACCEPT. The sources changed at 01:05; the rule didn't.</span>` }
            ]
          }
        ]
      },
      {
        name: "CloudShell",
        kind: "Terminal",
        icon: "&#9000;",
        menu: [
          {
            section: "Sessions",
            items: [
              { name: "fleet inventory", body: `<span class="t-prompt">$</span> aws ec2 describe-instances --filters "Name=tag:aws:autoscaling:groupName,Values=asg-payments" \\
    --query "Reservations[].Instances[].{id:InstanceId,ip:PrivateIpAddress,subnet:SubnetId}" --output table
----------------------------------------------------------
|                     DescribeInstances                   |
+--------------------------+-------------+-----------------+
|           id             |     ip      |     subnet      |
+--------------------------+-------------+-----------------+
| i-0a1b2c3d4e5f60001      | 10.40.1.62  | ...60a01        |
| i-0a1b2c3d4e5f60002      | 10.40.2.14  | ...60b02        |
| i-0a1b2c3d4e5f60003      | 10.40.1.85  | ...60a01        |
| i-0a1b2c3d4e5f60004      | 10.40.2.33  | ...60b02        |
| i-0a1b2c3d4e5f60005      | 10.40.1.97  | ...60a01        |
| i-0a1b2c3d4e5f60006      | 10.40.2.48  | ...60b02        |
+--------------------------+-------------+-----------------+

<span class="t-dim">-- Six instances, every one of them in 10.40.x. None in 10.20.1.0/24 anymore.</span>` },
              { name: "from a new instance (SSM)", body: `<span class="t-prompt">i-0a1b2c3d4e5f60001&gt;</span> psql -h prod-db.ck2pqrstuvwx.us-east-1.rds.amazonaws.com \\
    -U payments_app -d payments -c "SELECT 1"
psql: error: connection to server at "prod-db.ck2pqrstuvwx.us-east-1.rds.amazonaws.com" (10.20.4.15), port 5432 failed: <span class="t-bad">Operation timed out</span>
Is the server running on that host and accepting TCP connections?

<span class="t-prompt">i-0a1b2c3d4e5f60001&gt;</span> redis-cli -h prod-cache.abcxyz.ng.0001.use1.cache.amazonaws.com ping
<span class="t-bad">(no reply — connection timed out)</span>

<span class="t-dim">-- Timeouts, not refusals. An auth problem answers in milliseconds with an error; a security group REJECT answers never. The app speaks from 10.40.1.62 — a database can only trust what its rules name.</span>` },
              { name: "app logs (CloudWatch)", body: `<span class="t-prompt">$</span> aws logs tail /payments/api --since 40m | grep -m 3 "db connect"
2026-12-10T01:05:07.412Z  payments-api  db connect failed after 3000ms: connection to server at "prod-db...": <span class="t-bad">Operation timed out</span>
2026-12-10T01:05:10.388Z  payments-api  db connect failed after 3000ms: connection to server at "prod-db...": <span class="t-bad">Operation timed out</span>
2026-12-10T01:05:13.401Z  payments-api  db connect failed after 3000ms: connection to server at "prod-db...": <span class="t-bad">Operation timed out</span>

<span class="t-dim">-- Same message, every attempt, since 01:05. No auth error, no TLS error, no refused — just silence from 10.20.4.15.</span>` }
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
      prompt: "The site loads, targets are healthy, and every database call times out — starting seven minutes after an instance refresh. What is the cause?",
      options: [
        {
          text: "The refresh moved the instances into new subnets; the database and cache security groups still allow inbound from the old subnet CIDR.",
          ok: true,
          why: "Right. The new instances egress from 10.40.x, but sg-db and sg-cache only allow 5432/6379 from 10.20.1.0/24 — the CIDR the fleet just left. Flow logs show every SYN from 10.40.x REJECTed on the database ENI; the engine never saw a packet to refuse. CIDR rules rot the moment placement changes; identities don't."
        },
        {
          text: "prod-db went down or restarted during the refresh — the database is unavailable.",
          ok: false,
          why: "Status Available, 214 days of uptime, zero events, CPU at 2%. A database outage fills its logs with errors — tonight the log goes quiet at 01:04:59, which is what no-packets-arriving looks like."
        },
        {
          text: "A credential rotation at 00:58 — the app is failing authentication against the database.",
          ok: false,
          why: "Rotated credentials fail loudly and instantly: 'password authentication failed' in the postgres log, an auth error in the app log. Tonight there are no auth errors anywhere — only timeouts, which means the packets never reach the database to be refused."
        },
        {
          text: "The ALB is routing checkout traffic at dead targets after the refresh.",
          ok: false,
          why: "The target group is 6/6 healthy and requests reach the app — static pages return 200 right through the outage. The front door and the fleet are fine; the failures start after the request is already inside the app."
        }
      ],
      hints: [
        "Inbound works — so ask what the launch template's v7 changed besides the AMI, then ask where the app's packets come FROM now.",
        "Flow logs record a verdict on every packet. Find the REJECTs on the RDS ENI and read the source addresses against the one CIDR on the database's inbound rule."
      ]
    },
    {
      id: "change",
      kind: "steps",
      label: "Lock 2 · Change",
      title: "Fix it",
      intro: "Checkout is bleeding. The fix has to survive the next fleet move — address-based trust rots, identity-based trust doesn't.",
      stages: [
        {
          prompt: "sg-db allows 5432 from 10.20.1.0/24. What replaces it?",
          options: [
            {
              text: "A security-group reference rule: allow 5432 from sg-app-payments, the instances' own SG — so subnet placement can change freely.",
              ok: true,
              why: "Security groups can reference each other. The instances carry sg-app-payments wherever they live, so the database trusts the badge instead of the postcode — the next subnet migration becomes a non-event instead of an outage.",
              output: `<span class="t-prompt">$</span> aws ec2 authorize-security-group-ingress --group-id sg-0db9876543210fed2 \\
    --protocol tcp --port 5432 --source-group sg-0ab1234567890cde1
{
    "Return": true,
    "SecurityGroupRuleId": "sgr-0a1b2c3d4e5f70001"
}

<span class="t-prompt">$</span> aws ec2 revoke-security-group-ingress --group-id sg-0db9876543210fed2 \\
    --protocol tcp --port 5432 --cidr 10.20.1.0/24
{
    "Return": true
}

<span class="t-ok">-- authorize first, revoke second: no moment with no allow rule</span>`
            },
            {
              text: "Add a second CIDR rule for 10.40.0.0/18 — the new app subnets, port 5432.",
              ok: false,
              why: "It would work tonight — and rot exactly the same way. This security group already went stale once when the fleet moved; hard-wiring the next CIDR just schedules tonight's incident for the next migration. Right instinct, wrong durability. Damage."
            },
            {
              text: "Temporarily allow 5432 from 0.0.0.0/0 and tighten it after the incident.",
              ok: false,
              why: "That is an open database on a payments path — even briefly. prod-db is private-only by design; 'temporary' 0.0.0.0/0 on a data store is how incidents become breaches. (And rolling the refresh back to reach 10.20.1.0/24 again would be the same mistake in reverse: it un-patches the fleet to dodge a one-line rule change.) Damage."
            }
          ]
        },
        {
          prompt: "Now the cache — sg-cache allows 6379 from 10.20.1.0/24, and it serves live sessions. How do you swap the rule without dropping anyone?",
          options: [
            {
              text: "Authorize the sg-app-payments reference for 6379 first, confirm traffic flows, then revoke the stale CIDR — and sweep both SGs for any other address-based leftovers.",
              ok: true,
              why: "Rules are additive: while both exist, both paths work, so authorize-then-revoke means no window where the app has no route in. Then audit both SGs — the DB and the cache trusted the same CIDR for the same reason, and any other rule added that week rots on the same schedule.",
              output: `<span class="t-prompt">$</span> aws ec2 authorize-security-group-ingress --group-id sg-0ca1122334455fed3 \\
    --protocol tcp --port 6379 --source-group sg-0ab1234567890cde1
{ "Return": true, "SecurityGroupRuleId": "sgr-0a1b2c3d4e5f70002" }

<span class="t-prompt">$</span> aws ec2 revoke-security-group-ingress --group-id sg-0ca1122334455fed3 \\
    --protocol tcp --port 6379 --cidr 10.20.1.0/24
{ "Return": true }

<span class="t-ok">-- 6379 reconnected from 10.40.1.62 within seconds; zero dropped sessions</span>
<span class="t-prompt">$</span> (audit) sg-db, sg-cache, sg-alb: no other CIDR-based rules referencing 10.20.1.0/24`
            },
            {
              text: "Revoke the stale CIDR rule first, then authorize the SG-reference — clean list first, then add the new path.",
              ok: false,
              why: "Between the revoke and the authorize there is nothing allowing 6379 from the new instances — you'd recreate the outage by hand, in the name of tidiness. The order IS the fix. Damage."
            },
            {
              text: "Delete sg-cache and recreate it with the right rules, then reattach it to prod-cache.",
              ok: false,
              why: "You can't swap the only security group off a live ElastiCache cluster without a rebuild — minutes of hard cache misses on a payments path, to avoid running two commands in the right order. Damage."
            }
          ]
        }
      ],
      hints: [
        "CIDR rules rot because subnets move; security-group references don't. What do the instances carry that survives a move?",
        "Two operations, one order: which has to happen first so there is never a moment with no allow rule on the port?"
      ]
    },
    {
      id: "test",
      kind: "steps",
      label: "Lock 3 · Test",
      title: "Prove it",
      intro: "Marta wants proof before the 01:40 status page — the exact path that broke, not a nearby green tile.",
      stages: [
        {
          prompt: "Pick your proof:",
          options: [
            {
              text: "From a new instance: psql to prod-db and redis-cli to prod-cache — the exact calls that were REJECTed.",
              ok: true,
              why: "The failing half of the path, from the new source addresses, on both ports. Flow logs should flip from REJECT to ACCEPT on the same tuples — that's the packet-level receipt.",
              output: `<span class="t-prompt">i-0a1b2c3d4e5f60001&gt;</span> psql -h prod-db.ck2pqrstuvwx.us-east-1.rds.amazonaws.com -U payments_app -d payments -c "SELECT 1"
 ?column?
----------
        1
(1 row)

<span class="t-prompt">i-0a1b2c3d4e5f60001&gt;</span> redis-cli -h prod-cache.abcxyz.ng.0001.use1.cache.amazonaws.com ping
<span class="t-ok">PONG</span>

<span class="t-prompt">$</span> (flow logs, last 2 min)  10.40.1.62 → 10.20.4.15:5432   <span class="t-ok">ACCEPT</span>   ×12
                           10.40.1.62 → 10.20.4.27:6379   <span class="t-ok">ACCEPT</span>   ×9`
            },
            {
              text: "The ALB target group shows 6/6 healthy.",
              ok: false,
              why: "It showed 6/6 healthy at 01:05, one minute into the outage. The fleet was never the broken half — this tile cannot distinguish tonight from the outage."
            },
            {
              text: "RDS shows Status: Available and no alarms other than the old one.",
              ok: false,
              why: "It was Available all night, right through the outage. Status proves the engine; the engine was fine while every connection died. Pick a test that crosses the path that broke."
            }
          ]
        },
        {
          prompt: "Which result closes the incident?",
          options: [
            {
              text: "ACCEPT flow-log entries from 10.40.x on the DB ENI, a live psql round-trip, an end-to-end checkout 200 — and the stale CIDR rule gone from the rule list.",
              ok: true,
              why: "Four receipts: the packet verdict, the data path, the customer path, and the rot removed so it can't grow back. That's what you show at 01:40. Lock open.",
              output: `<span class="t-prompt">$</span> curl -s -o /dev/null -w "%{http_code}\\n" https://payments.internal.contoso.example/api/checkout -d "amount=1999"
<span class="t-ok">200</span>

<span class="t-prompt">$</span> aws ec2 describe-security-group-rules \\
    --filters Name=group-id,Values=sg-0db9876543210fed2 \\
    --query "SecurityGroupRules[].{port:FromPort,sg:ReferencedGroupInfo.GroupId,cidr:CidrIpv4}"
[ { "port": 5432, "sg": "sg-0ab1234567890cde1", "cidr": null } ]

<span class="t-ok">-- one rule, referenced by group; 10.20.1.0/24 exists nowhere in the database's trust list anymore</span>`
            },
            {
              text: "A single checkout request returns 200.",
              ok: false,
              why: "One 200 proves the customer path but not the rest: it doesn't show the packets taking the new rule, and it doesn't show the stale CIDR is gone rather than merely outnumbered. Half the receipts is half an escape."
            },
            {
              text: "The ASG shows 6/6 healthy and the instance refresh marked Completed.",
              ok: false,
              why: "Both were true at 01:04, one minute before checkout died. The ASG's tiles measure fleet health, never reachability — trusting them twice is how the outage hid the first time."
            }
          ]
        }
      ],
      hints: [
        "Warm tiles were green all through the outage. Test the exact tuple the flow logs were REJECTing.",
        "A connection is half the proof. The other halves: the customer path, and the old rule gone from the rule list."
      ]
    }
  ],
  debrief: {
    happened: "An EC2 Auto Scaling instance refresh rolled the payments fleet onto launch template v7, which moved instances into new subnets (10.40.x) as part of the capacity migration. The RDS instance and the ElastiCache cluster had security-group inbound rules allowing 5432/6379 from 10.20.1.0/24 — the old app subnet CIDR. Every SYN from the new instances was REJECTed at the database ENI. The site loaded, targets were healthy, and the databases went quiet: connections didn't fail, they simply stopped arriving.",
    fix: "Replace address-based trust with identity-based trust: authorize an SG-reference rule (allow 5432/6379 from sg-app-payments) first, then revoke the stale CIDR rule — that order means zero dropped connections. Repeat for the cache SG and audit every rule that references the old CIDR. Prove with the failing tuple: ACCEPT entries from 10.40.x in the flow logs, a live psql/redis round-trip from a new instance, and an end-to-end checkout.",
    prevent: "Never allow-list app subnets by CIDR when the app's placement can change — reference the instances' security group instead, so subnet migrations and capacity rebalancing become non-events. Keep VPC flow logs on with REJECT records: a security-group refusal is invisible in every application and database log. Alert on security-group drift, and add 'check inbound rules on data stores' to every subnet-migration runbook — the rule list is the one place tonight's outage had left a written trail for fourteen months.",
    links: [
      { label: "Security groups (Amazon VPC developer guide)", url: "https://docs.aws.amazon.com/vpc/latest/userguide/vpc-security-groups.html" },
      { label: "VPC flow logs", url: "https://docs.aws.amazon.com/vpc/latest/userguide/flow-logs.html" },
      { label: "Instance refresh (EC2 Auto Scaling user guide)", url: "https://docs.aws.amazon.com/autoscaling/ec2/userguide/asg-instance-refresh.html" }
    ]
  }
});

/* ============================================================
   ROOM 5 — EKS scale-out blocked by EC2 On-Demand vCPU quota (L-1216C47A)
   ============================================================ */
GAME.awsRooms.push({
  id: "aws-vcpu-quota",
  num: 5,
  name: "Quota Quandary",
  topic: "EKS · Karpenter · EC2 Service Quotas",
  difficulty: "Medium",
  par: 360,
  runHint: "The cluster wants more nodes. Who is refusing to give them — the cluster, or the account?",
  briefing: [
    "02:10. Flash-sale night — the banner went out at 02:00 and the surge arrived on schedule. prod-eks is supposed to grow from six nodes to about twenty via Karpenter. It is pinned at six. Two hundred pods sit Pending.",
    "The nodes that exist are healthy, the API answers, images pull fine. New nodes simply refuse to come into existence.",
    "Marta messages: “The cluster keeps asking and something keeps saying no. Find out who's saying no — the cluster or the account — and get capacity back before the sale peaks at 03:00.”"
  ],
  portal: {
    home: `Account: Contoso-Prod (412345678901) · us-east-1 · Contoso Cloud — AWS side
All resources: 34 · <span class="t-bad">1 active alarm: prod-eks — 214 pods Pending (since 02:06)</span>

<span class="t-dim">-- Pick a resource on the left to investigate. Clues and dead ends both live in here.</span>`,
    alert: { title: "prod-eks — pods Pending above threshold (214)", detail: "Karpenter attempting to add capacity; node launches failing. Cluster API healthy, existing nodes healthy.", time: "fired 02:06 · CloudWatch" },
    resources: [
      {
        name: "prod-eks",
        kind: "EKS cluster",
        icon: "&#9784;",
        group: "prod-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `EKS cluster    prod-eks (Kubernetes 1.30) · us-east-1
Status         <span class="t-ok">Active</span> · API endpoint responding
Nodes          6 (40 vCPUs across mixed m5 sizes)
Pods           <span class="t-bad">214 Pending</span> / 96 Running
Karpenter      v1.0 — NodePool payments-on-demand

<span class="t-dim">-- The six nodes are fine. There just aren't enough of them, and more won't come.</span>` },
              { name: "Events", body: `Warning  FailedScheduling  payments-processor-6f9c7d-abcde
<span class="t-bad">0/6 nodes are available: 6 Insufficient cpu. preemption: 0/6 nodes available.</span>

<span class="t-dim">-- The scheduler's complaint is a symptom: no room. The interesting question is why the room never arrives — check what Karpenter writes down.</span>` },
              { name: "Tags", body: `env        prod
workload   payments
owner      platform-team
region     us-east-1` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Karpenter NodePool", body: `NodePool          payments-on-demand
Instance types    m5 family (m5.large up)
Capacity type     <span class="t-warn">On-Demand — finance mandate: no Spot for payments workloads</span>
Limits            20 nodes / 80 vCPUs (never reached)
Disruption        consolidation enabled

<span class="t-dim">-- The NodePool would happily launch twenty nodes. Its limits aren't the ceiling that's biting tonight.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Karpenter controller logs", kql: "fields @timestamp, @message | filter @message like /VcpuLimitExceeded/ | sort @timestamp desc | limit 20", body: `02:06:41  ERROR  Could not launch node, launching instance: <span class="t-bad">VcpuLimitExceeded: You have exceeded your maximum vCPU limit for the 'Running On-Demand Standard (A, C, D, H, I, M, R, T, Z) instances' quota (64). To request a quota increase, visit https://console.aws.amazon.com/servicequotas/home?region=us-east-1#!/services/ec2/quotas/L-1216C47A</span>
02:07:26  ERROR  Could not launch node, launching instance: <span class="t-bad">VcpuLimitExceeded</span> … quota (64)
02:08:12  ERROR  Could not launch node, launching instance: <span class="t-bad">VcpuLimitExceeded</span> … quota (64)

<span class="t-dim">-- Same refusal every ~45 seconds since 02:06. Karpenter is the only component that actually talks to EC2 — it wrote down exactly what EC2 said, including the quota's name and code.</span>` },
              { name: "Alarms", body: `1 alarm in ALARM state:
  prod-eks pending pods > 200    fired 02:06
<span class="t-dim">(cluster add-ons healthy, API server latency normal)</span>` }
            ]
          }
        ]
      },
      {
        name: "Service Quotas — Amazon EC2",
        kind: "Service quota",
        icon: "&#128202;",
        menu: [
          {
            section: "General",
            items: [
              { name: "Quotas (us-east-1)", body: `AWS service: Amazon EC2 · Account 412345678901 · Region us-east-1

Quota                                                        Code          Applied    Utilization
<span class="t-bad">Running On-Demand Standard (A, C, D, H, I, M, R, T, Z)      L-1216C47A    64 vCPU     64 (100%)</span>
Running On-Demand G and VT instances                          L-DB27BBB5    8 vCPU      0
EC2-VPC Elastic IPs                                           L-0263ABAB    40          4
Total public IPv4 addresses                                   L-0263D871    10          3

<span class="t-dim">-- One number at 100%, and it is a ceiling, not a metric. The quota counts every On-Demand Standard-family vCPU in the account in this region — not just EKS.</span>` },
              { name: "Utilization history", body: `L-1216C47A, last 24h:   58 → 62 (02:00, sale opens) → <span class="t-bad">64 (02:04, ceiling reached)</span> → flat at 64

<span class="t-dim">-- The account bumped its head at 02:04, two minutes after the sale opened — before the pods even started Pending.</span>` },
              { name: "Quota request history", body: `(no requests — none open, none in the account's history)

<span class="t-dim">-- Nobody looks at Service Quotas at 2am. Which is a shame, because it is the one page in this portal that answers tonight's question outright.</span>` }
            ]
          }
        ]
      },
      {
        name: "dev-eks",
        kind: "EKS cluster",
        icon: "&#9784;",
        group: "dev-platform",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `EKS cluster    dev-eks (Kubernetes 1.29) · us-east-1
Status         Active
Nodes          6 × m5.xlarge = <span class="t-warn">24 vCPUs — same account, same quota</span>
Workloads      12 running pods · cluster CPU <span class="t-warn">6%</span>
Last deploy    19 days ago

<span class="t-dim">-- Dev shares the account's 64-vCPU ceiling with prod. Tonight it is holding 24 of them at 6% CPU.</span>` },
              { name: "Scheduled workloads", body: `nightly-batch    cron 04:00 UTC   suspended since November
load-runner     manual only      last run 23 days ago

<span class="t-dim">-- Nothing in dev runs before 04:00. Nothing in dev is doing anything now, either — it is just... present.</span>` },
              { name: "Tags", body: `env        dev
workload   platform-scratch
owner      dev-platform
region     us-east-1` }
            ]
          }
        ]
      },
      {
        name: "vpc-prod",
        kind: "VPC",
        icon: "&#127757;",
        group: "prod-networking",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `VPC    vpc-0prod7a1b2c3d4e01 · 10.40.0.0/18
Private subnets for EKS workloads · VPC endpoints only (no NAT, by design)

<span class="t-dim">-- Whatever refuses the nodes, it isn't the plumbing — check the shelf space itself.</span>` },
              { name: "Tags", body: `env        prod
workload   networking
owner      platform-team
region     us-east-1` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Subnets", body: `Subnet                    CIDR            Free IPs
subnet-0a1b2c3d4e5f60a01   10.40.1.0/24    <span class="t-ok">249</span>
subnet-0a1b2c3d4e5f60b02   10.40.2.0/24    <span class="t-ok">247</span>

<span class="t-dim">-- Plenty of addresses in both subnets. If nodes were being refused for IP space, the error would say so. It doesn't — it says something about vCPUs.</span>` }
            ]
          }
        ]
      },
      {
        name: "contoso/payments (ECR)",
        kind: "ECR repository",
        icon: "&#128051;",
        group: "prod-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Repository    contoso/payments · private
Images        47 tags · last push 3 days ago
Pulls         <span class="t-ok">steady all night — every pull from the six existing nodes succeeds</span>

<span class="t-dim">-- Nodes that exist are perfectly fine: they pull, they run, they answer. Only creating NEW nodes fails — which is not a registry problem in any universe.</span>` },
              { name: "Tags", body: `env        prod
workload   payments
owner      platform-team
region     us-east-1` }
            ]
          }
        ]
      },
      {
        name: "CloudShell",
        kind: "Terminal",
        icon: "&#9000;",
        menu: [
          {
            section: "Sessions",
            items: [
              { name: "nodeclaims", body: `<span class="t-prompt">$</span> kubectl get nodeclaims
NAME           STATUS
payments-7xqpk <span class="t-bad">FailedLaunching</span>
payments-bd3wf <span class="t-bad">FailedLaunching</span>

<span class="t-prompt">$</span> kubectl logs -n kube-system deploy/karpenter --tail=1
ERROR Could not launch node, launching instance: <span class="t-bad">VcpuLimitExceeded: You have exceeded your maximum vCPU limit for the 'Running On-Demand Standard (A, C, D, H, I, M, R, T, Z) instances' quota (64)</span>

<span class="t-dim">-- The nodeclaims exist but can't become EC2 instances. The cluster did its part; EC2 said no, in writing, with the quota's code attached.</span>` },
              { name: "quota check", body: `<span class="t-prompt">$</span> aws service-quotas get-service-quota --service-code ec2 --quota-code L-1216C47A \\
    --query "{quota: QuotaName, code: QuotaCode, value: Value}"
{
    "quota": "Running On-Demand Standard (A, C, D, H, I, M, R, T, Z) instances",
    "code": "L-1216C47A",
    "value": <span class="t-bad">64</span>
}

<span class="t-dim">-- The account ceiling: 64 On-Demand Standard vCPUs in us-east-1. The error and the quota page agree with each other.</span>` },
              { name: "reproduction", body: `<span class="t-prompt">$</span> aws ec2 run-instances --image-id ami-0payments202612 --instance-type m5.xlarge \\
    --count 1 --subnet subnet-0a1b2c3d4e5f60a01 --dry-run
<span class="t-bad">An error occurred (VcpuLimitExceeded) when calling the RunInstances operation:</span>
<span class="t-bad">You have exceeded your maximum vCPU limit for the 'Running On-Demand Standard (A, C, D, H, I, M, R, T, Z) instances' quota (64).</span>
<span class="t-bad">To request a quota increase, visit https://console.aws.amazon.com/servicequotas/home?region=us-east-1#!/services/ec2/quotas/L-1216C47A</span>

<span class="t-dim">-- Nothing to do with Kubernetes — a plain run-instances call hits the same wall. m5.xlarge asks for 4 vCPUs; the account has 0 to give.</span>` }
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
      prompt: "The cluster wants twenty nodes and stays at six. Every launch is refused. What is refusing them?",
      options: [
        {
          text: "The account's EC2 On-Demand vCPU quota — 64 of 64 in us-east-1 — is exhausted, so Karpenter's node launches die at the EC2 layer.",
          ok: true,
          why: "Right. VcpuLimitExceeded names the quota and its code: L-1216C47A, Running On-Demand Standard instances, 64/64 — shared across everything in the account in this region. prod-eks holds 40, dev-eks 24. Kubernetes reports pods Pending; the real refusal happens one layer below Kubernetes, at the account. Nobody checks Service Quotas at 2am."
        },
        {
          text: "The EKS subnets have run out of free IP addresses, so new node ENIs can't attach.",
          ok: false,
          why: "Both subnets show 247+ free addresses, and the refusal never mentions subnets or IPs — it names a vCPU quota, by code, with a link. IP exhaustion is a different error with different words."
        },
        {
          text: "The node AMI or the cluster's configuration is broken — the nodes can't be built properly.",
          ok: false,
          why: "The nodes that exist are healthy and image pulls succeed — a broken AMI or misconfiguration breaks every node, including existing ones. Tonight only launches fail, and the failure text is an explicit quota verdict, not a provisioning error."
        },
        {
          text: "us-east-1 has run out of m5 capacity — AWS can't physically supply the instances.",
          ok: false,
          why: "Region capacity exhaustion reports InsufficientInstanceCapacity. The error here is VcpuLimitExceeded — your account's ceiling, not the region's shelf. The distinction matters: one you fix with a quota request, the other with patience."
        }
      ],
      hints: [
        "Karpenter is the only component that actually talked to EC2 tonight. Read what it wrote down — whose limit does the refusal say you exceeded?",
        "One blade in this portal shows a number at 100%. It isn't a metric — it's a ceiling."
      ]
    },
    {
      id: "change",
      kind: "steps",
      label: "Lock 2 · Change",
      title: "Fix it",
      intro: "Get nodes tonight and make the account survive the next flash sale. You hold quota-admin on the account; the runbook pre-approves reclaiming idle dev capacity during revenue events.",
      stages: [
        {
          prompt: "Before you change anything — where does the authoritative evidence for the root cause live?",
          options: [
            {
              text: "The Karpenter controller logs — the VcpuLimitExceeded events naming quota L-1216C47A and the 64-vCPU limit.",
              ok: true,
              why: "Karpenter is the component that called EC2 and recorded the answer: which quota, which code, which limit. Everything above it — Pending pods, FailedScheduling — is symptom. Everything below it — the Service Quotas page — is confirmation. The controller log is the chain of custody.",
              output: `<span class="t-prompt">$</span> aws logs tail /aws/eks/prod-eks/karpenter --since 1h | grep -m 1 VcpuLimitExceeded
ERROR Could not launch node, launching instance: <span class="t-bad">VcpuLimitExceeded: You have exceeded your maximum vCPU limit for the 'Running On-Demand Standard (A, C, D, H, I, M, R, T, Z) instances' quota (64)</span>

<span class="t-dim">-- quoted verbatim, every ~45 seconds, since 02:06</span>`
            },
            {
              text: "The EKS API server audit logs — the control plane must be rejecting the node registrations.",
              ok: false,
              why: "There are no nodes to register — the refusal happens at EC2, before Kubernetes is involved at all. The API server is healthy and has nothing to say about a launch that never happened."
            },
            {
              text: "The pods' FailedScheduling events — six nodes, insufficient cpu, that IS the refusal.",
              ok: false,
              why: "FailedScheduling tells you there's no room; it cannot tell you why the room never arrives. It's the top of the chain, not the middle. Follow the chain down one layer, to whoever tried to make a node."
            }
          ]
        },
        {
          prompt: "Two moves, right now — the flash-sale clock is running. What do you do?",
          options: [
            {
              text: "File the quota increase first (it takes time to land), then free headroom immediately by scaling dev-eks down — 24 vCPUs back tonight.",
              ok: true,
              why: "Two moves on two clocks. The increase is the durable fix but sits in a review queue — start it first so it's landing while you work. Meanwhile dev-eks holds 24 of 64 vCPUs doing 6% CPU at 2am: scaling it down gives Karpenter about six more m5.xlarge nodes tonight. Fix the ceiling and the floor in the same five minutes.",
              output: `<span class="t-prompt">$</span> aws service-quotas request-service-quota-increase --service-code ec2 \\
    --quota-code L-1216C47A --desired-value 128
{ "Status": "PENDING", "Id": "a1b2c3d4-0001" }

<span class="t-prompt">$</span> aws eks scale-nodegroup --cluster-name dev-eks --nodegroup-name dev-ng \\
    --scaling-config minSize=0,desiredSize=0,maxSize=6
<span class="t-ok">-- 24 vCPUs released; dev cluster idle until 04:00 anyway</span>

<span class="t-prompt">$</span> (Service Quotas console) L-1216C47A utilization: <span class="t-ok">40/64</span>   <span class="t-dim">-- headroom again</span>`
            },
            {
              text: "Flip the NodePool to Spot capacity — separate quota pool, cheaper, live in minutes.",
              ok: false,
              why: "Tempting twice over, and wrong twice over: finance mandates On-Demand for payments workloads — switching mid-incident is a policy fight you'd lose at 09:00 — and Spot brings interruptions into the one hour you can least afford them. A different quota bucket is not the same thing as more capacity. Damage."
            },
            {
              text: "Scale the node group manually in the console from 6 to 20 — cut Karpenter out of the loop.",
              ok: false,
              why: "The console's button calls the same EC2 API under the same account quota — you'd get the same VcpuLimitExceeded with nicer chrome, plus a second thing fighting Karpenter for the fleet. Damage."
            }
          ]
        }
      ],
      hints: [
        "Karpenter is the only component that saw EC2's answer. What did it write down, word for word?",
        "The durable fix takes time to land — start it first. What frees headroom in the next five minutes, and who is holding it at 6% CPU?"
      ]
    },
    {
      id: "test",
      kind: "steps",
      label: "Lock 3 · Test",
      title: "Prove it",
      intro: "Marta wants proof the surge has capacity — nodes that exist and pods that run, not paperwork in flight.",
      stages: [
        {
          prompt: "Pick your proof:",
          options: [
            {
              text: "Quota utilization back below the ceiling, Karpenter's log stops emitting VcpuLimitExceeded, and new m5.xlarge nodes join and go Ready.",
              ok: true,
              why: "Three receipts for three claims: the ceiling moved (or the floor cleared), the refusals stopped, and the capacity actually materialized as nodes the scheduler can use.",
              output: `<span class="t-prompt">$</span> (Service Quotas console) L-1216C47A   <span class="t-ok">56/64</span>   <span class="t-dim">-- was 64/64 at 02:04</span>

<span class="t-prompt">$</span> aws logs tail /aws/eks/prod-eks/karpenter --since 5m | grep -c VcpuLimitExceeded
<span class="t-ok">0</span>

<span class="t-prompt">$</span> kubectl get nodes
ip-10-40-1-71.ec2.internal    Ready    <span class="t-ok">2m</span>   m5.xlarge
ip-10-40-1-84.ec2.internal    Ready    <span class="t-ok">1m</span>   m5.xlarge`
            },
            {
              text: "The quota increase request shows PENDING in the request history — it's in the queue.",
              ok: false,
              why: "In the queue is not in the fleet. Tonight's capacity came from freeing headroom, not from the request — prove nodes, not paperwork."
            },
            {
              text: "kubectl get nodeclaims shows no new errors in the last few minutes.",
              ok: false,
              why: "Quiet isn't capacity — a controller that gave up also stops logging errors. Show nodes that joined, not silence that might mean shrugging."
            }
          ]
        },
        {
          prompt: "Which result closes the incident?",
          options: [
            {
              text: "New m5.xlarge nodes Ready, zero Pending pods across the cluster, and utilization below quota with the increase still in flight.",
              ok: true,
              why: "Capacity up, backlog scheduled, headroom proven — and honest about what's temporary (dev scaled down) versus durable (the increase still pending). Lock open.",
              output: `<span class="t-prompt">$</span> kubectl get nodes --no-headers | wc -l
<span class="t-ok">10</span>
<span class="t-prompt">$</span> kubectl get pods -A --field-selector status.phase=Pending | wc -l
<span class="t-ok">0</span>
<span class="t-prompt">$</span> (dashboard) checkout latency p99: 412ms → <span class="t-ok">96ms</span> · sale conversions <span class="t-ok">climbing</span>`
            },
            {
              text: "Still six nodes, but the Pending count is slowly falling.",
              ok: false,
              why: "That's organic drain on the old capacity — the pods still Pending need exactly the nodes the account refused. Half an escape."
            },
            {
              text: "The cluster shows Status: Active and the API server answers.",
              ok: false,
              why: "It was Active and answering at 02:06 while two hundred pods sat Pending. Control-plane health was never the question tonight."
            }
          ]
        }
      ],
      hints: [
        "Two things failed in sequence: EC2 wouldn't build nodes, so pods couldn't schedule. Watch both come back.",
        "A stopped bleed isn't a drained one. Zero Pending pods on top of new Ready nodes closes it."
      ]
    }
  ],
  debrief: {
    happened: "A flash sale pushed prod-eks to scale from 6 to ~20 nodes via Karpenter. Every node launch failed: the account's EC2 quota for Running On-Demand Standard instances (L-1216C47A) is 64 vCPUs in us-east-1, and the account was at 64/64 — 40 held by prod-eks and 24 by an idle dev cluster sharing the account. Karpenter logged VcpuLimitExceeded with the quota code; Kubernetes could only report pods Pending. The quota page is the buried blade nobody opens at 2am.",
    fix: "Two moves on two clocks: request the quota increase first (it takes time to land), then free immediate headroom by scaling down the idle dev cluster sharing the account — Karpenter's launches succeed as soon as utilization drops below the ceiling. Prove it with nodes Ready and zero Pending pods, not with the request status.",
    prevent: "Quota is per account, per region — and it counts everything you run, not just the cluster that ran out. Alert on quota utilization (e.g. above 85%), check it in pre-surge and deploy checklists, and give shared accounts a policy for what yields when the ceiling is hit. Keep the Service Quotas console in the runbook beside the metrics: quota exhaustion looks exactly like a broken cluster until you read the refusal message — and the refusal names its code.",
    links: [
      { label: "Amazon EC2 service quotas", url: "https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-resource-limits.html" },
      { label: "What is Service Quotas?", url: "https://docs.aws.amazon.com/servicequotas/latest/userguide/intro.html" },
      { label: "Requesting a quota increase", url: "https://docs.aws.amazon.com/servicequotas/latest/userguide/request-increase.html" }
    ]
  }
});

/* ============================================================
   ROOM 6 — ecr.dkr endpoint policy allow-lists only the old node role
   ============================================================ */
GAME.awsRooms.push({
  id: "aws-ecr-endpoint",
  num: 6,
  name: "No Room at the Registry",
  topic: "EKS · ECR · VPC endpoint policies",
  difficulty: "Hard",
  par: 420,
  runHint: "Old nodes pull fine, new nodes don't. The image, the repo, and the network are all fine — what changed is WHO is asking.",
  briefing: [
    "03:05. The new node group ng-b — m5.large in the private subnets, no NAT, all egress via VPC endpoints by design — joined prod-eks without a hitch. Every pod scheduled onto it sits in ImagePullBackOff.",
    "The old node group ng-a runs untouched. The images live in the private ECR repo contoso/payments. Nothing deployed tonight — security pushed an endpoint change at 02:20.",
    "Marta messages: “The old nodes pull fine and the new ones can't. Same image, same repo, same cluster. Something changed about WHO is asking. Find it, fix it without opening the registry to the world, and prove a cold pod comes up clean.”"
  ],
  portal: {
    home: `Account: Contoso-Prod (412345678901) · us-east-1 · Contoso Cloud — AWS side
All resources: 41 · <span class="t-bad">1 active alarm: prod-eks — ImagePullBackOff on ng-b pods (since 03:02)</span>

<span class="t-dim">-- Pick a resource on the left to investigate. Clues and dead ends both live in here.</span>`,
    alert: { title: "prod-eks — pods on ng-b in ImagePullBackOff", detail: "All pods scheduled to the new node group fail pulls from 412345678901.dkr.ecr.us-east-1.amazonaws.com. ng-a pods unaffected.", time: "fired 03:02 · CloudWatch" },
    resources: [
      {
        name: "prod-eks",
        kind: "EKS cluster",
        icon: "&#9784;",
        group: "prod-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `EKS cluster    prod-eks (Kubernetes 1.30) · us-east-1
Status         <span class="t-ok">Active</span> · API endpoint responding
Node groups    ng-a — 4 × m5.large, <span class="t-ok">pods Running</span>
               ng-b — 3 × m5.large, <span class="t-warn">nodes Ready, pods 0/1 ImagePullBackOff</span>

<span class="t-dim">-- ng-b's nodes joined and report Ready — the control plane and its path are fine. Ready is kubelet talking, not images pulling.</span>` },
              { name: "Node groups", body: `Node group   Created          IAM role           Subnets
ng-a         2026-03-02       eks-ng-a-role      private-1a, private-1b   (m5.large)
ng-b         12-10 02:14      <span class="t-warn">eks-ng-b-role</span>      private-1c, private-1d   (m5.large, no NAT — VPC endpoints only)

<span class="t-dim">-- ng-b shipped with a new node role — same permissions, different name. Everything about ng-b is new: subnets, role, and the identity it presents when it asks for images.</span>` },
              { name: "Tags", body: `env        prod
workload   payments
owner      platform-team
region     us-east-1` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Workloads", body: `payments-web-7d4c9-x2v4p    1/1   <span class="t-ok">Running</span>            ng-a   (image pulled 6 days ago)
payments-api-6f9c7d-abcde    0/1   <span class="t-bad">ImagePullBackOff</span>   ng-b   (pull failing since 03:02)
payments-api-6f9c7d-fghij    0/1   <span class="t-bad">ImagePullBackOff</span>   ng-b

<span class="t-dim">-- Same image, v2.14.1, both node groups. One pulls, one can't. The difference isn't the image.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Events", kql: "fields @timestamp, @message | filter @message like /Failed to pull image/ | sort @timestamp desc | limit 10", body: `Warning  Failed  payments-api-6f9c7d-abcde  kubelet:
<span class="t-bad">Failed to pull image "412345678901.dkr.ecr.us-east-1.amazonaws.com/contoso/payments:v2.14.1":
rpc error: code = Unknown desc = ... 403 ... denied:
Not authorized to perform: ecr:BatchGetImage</span>
Back-off pulling image  (repeating, with exponential delay)

<span class="t-dim">-- Not a timeout, not a DNS failure, not a missing manifest — a 403 with a named action. Something answered the request and said no.</span>` },
              { name: "Alarms", body: `1 alarm in ALARM state: ng-b ImagePullBackOff > 0    fired 03:02
<span class="t-dim">(node health fine, cluster add-ons fine)</span>` }
            ]
          }
        ]
      },
      {
        name: "contoso/payments (ECR)",
        kind: "ECR repository",
        icon: "&#128051;",
        group: "prod-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Repository      contoso/payments · private
Registry        412345678901.dkr.ecr.us-east-1.amazonaws.com
Image v2.14.1   <span class="t-ok">present — pushed 3 days ago, pulled successfully by ng-a tonight</span>
Tags            47 · scan on push: 0 criticals

<span class="t-dim">-- The image exists, in this region, in this repo — ng-a pulled it two hours ago. Whatever blocks ng-b isn't the catalog.</span>` },
              { name: "Repository policy", body: `{
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "AWS": "arn:aws:iam::412345678901:root" },
    "Action": [ "ecr:GetDownloadUrlForLayer", "ecr:BatchGetImage", "ecr:BatchCheckLayerAvailability" ]
  }]
}

<span class="t-dim">-- Open to the whole account. The repo policy isn't narrowing anyone — including ng-b's role.</span>` },
              { name: "Tags", body: `env        prod
workload   payments
owner      platform-team
region     us-east-1` }
            ]
          }
        ]
      },
      {
        name: "eks-ng-b-role",
        kind: "IAM role",
        icon: "&#128100;",
        group: "prod-payments",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `IAM role          eks-ng-b-role (instance profile for ng-b)
Trust policy       Principal: ec2.amazonaws.com (AWS service) — <span class="t-ok">standard EKS node trust</span>
Created            12-10 02:11 (with the node group)

<span class="t-dim">-- The role exists, the trust is right, the node group launched with it. Check the permissions before suspecting them.</span>` },
              { name: "Permissions", body: `Attached policies:
  AmazonEKSWorkerNodePolicy            <span class="t-ok">attached</span>
  AmazonEKS_CNI_Policy                 <span class="t-ok">attached</span>
  AmazonEC2ContainerRegistryReadOnly  <span class="t-ok">attached — ecr:GetAuthorizationToken, ecr:BatchGetImage, ecr:GetDownloadUrlForLayer…</span>

<span class="t-dim">-- Every permission a node needs to pull, granted, in the managed policy everyone uses. The role can ask. The question is who is allowed to answer.</span>` },
              { name: "Access Analyzer findings", body: `IAM Access Analyzer: 0 findings for this role
<span class="t-dim">-- No external access, nothing unusual. IAM is not where tonight's refusal lives.</span>` }
            ]
          }
        ]
      },
      {
        name: "vpce-ecr-dkr",
        kind: "VPC endpoint",
        icon: "&#128268;",
        group: "prod-networking",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Interface endpoint   vpce-ecr-dkr (vpce-0ecr9876543210fed)
Service name         com.amazonaws.us-east-1.ecr.dkr
ENIs                 2 — private-1c, private-1d (both of ng-b's subnets)
Security group       vpce-sg: allow 443 from sg-eks-node-a AND sg-eks-node-b  <span class="t-ok">— both node groups admitted</span>

<span class="t-dim">-- The endpoint spans ng-b's subnets and its SG admits both node groups. Connectivity is not the question.</span>` },
              { name: "Endpoint policy", body: `{
  "Statement": [
    {
      "Sid": "allow-ng-a-only",
      "Effect": "Allow",
      "Principal": { "AWS": "arn:aws:iam::412345678901:role/eks-ng-a-role" },
      "Action": "*",
      "Resource": "*"
    }
  ]
}

<span class="t-bad">-- One principal: eks-ng-a-role. The allow-list names the OLD node group's role and nobody else.</span>
<span class="t-dim">-- An endpoint policy is an extra gate in front of the service itself. IAM can be perfect, the repo policy open, the network fine — and this list still refuses everyone not on it. ng-b's role has never been on it.</span>` },
              { name: "Recent events", body: `12-10 02:20   ModifyVpcEndpoint   security-team   "attach least-privilege endpoint policy to ECR endpoints"
12-09 14:02   CreateVpcEndpoint   platform-team  (no policy — default Full Access)

<span class="t-dim">-- The endpoint was policy-free until 02:20. ng-b was created at 02:14, before the policy named anything. The first cold pulls hit the gate at 03:02.</span>` }
            ]
          }
        ]
      },
      {
        name: "vpce-ecr-api",
        kind: "VPC endpoint",
        icon: "&#128268;",
        group: "prod-networking",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Interface endpoint   vpce-ecr-api (vpce-0ecr1122334455fed)
Service name         com.amazonaws.us-east-1.ecr.api
ENIs                 2 — private-1c, private-1d
Endpoint policy      <span class="t-ok">Full Access — no policy document attached</span>

<span class="t-dim">-- GetAuthorizationToken rides this endpoint — and tokens mint fine for ng-b (CloudShell confirms). If the refusal happened here, ng-b couldn't even get a token. It can. The gate is the OTHER endpoint.</span>` }
            ]
          }
        ]
      },
      {
        name: "vpce-s3-ecr (gateway)",
        kind: "VPC endpoint",
        icon: "&#128268;",
        group: "prod-networking",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Gateway endpoint    vpce-s3-ecr
Service name        com.amazonaws.us-east-1.s3
Policy              Allow s3:GetObject on <span class="t-ok">arn:aws:s3:::prod-us-east-1-starport-layer-bucket/*</span> (ECR image layers)

<span class="t-dim">-- Layers stream through here — but only after the manifest is authorized. ng-b's pulls die before layers ever come into play.</span>` }
            ]
          }
        ]
      },
      {
        name: "CloudShell",
        kind: "Terminal",
        icon: "&#9000;",
        menu: [
          {
            section: "Sessions",
            items: [
              { name: "kubectl describe pod", body: `<span class="t-prompt">$</span> kubectl describe pod payments-api-6f9c7d-abcde | tail -6
  Warning  Failed   kubelet  Failed to pull image "412345678901.dkr.ecr.us-east-1.amazonaws.com/contoso/payments:v2.14.1":
  <span class="t-bad">rpc error: code = Unknown desc = failed to pull and unpack image "412345678901.dkr.ecr...</span>
  <span class="t-bad">...: 403 — denied: Not authorized to perform: ecr:BatchGetImage on resource</span>
  <span class="t-bad">arn:aws:ecr:us-east-1:412345678901:repository/contoso/payments</span>
  Normal   BackOff  kubelet  Back-off pulling image

<span class="t-dim">-- 403 with a named action, through the registry endpoint. Not a timeout, not ImageNotFound — an authorization verdict, for a role whose IAM grants exactly that action.</span>` },
              { name: "from an ng-b node (SSM)", body: `<span class="t-prompt">ip-10-40-2-11&gt;</span> aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin 412345678901.dkr.ecr.us-east-1.amazonaws.com
<span class="t-ok">Login Succeeded</span>    <span class="t-dim">-- token minted fine: the ecr.api endpoint and IAM are both working</span>

<span class="t-prompt">ip-10-40-2-11&gt;</span> docker pull 412345678901.dkr.ecr.us-east-1.amazonaws.com/contoso/payments:v2.14.1
Error response from daemon: pull access denied for 412345678901.dkr.../contoso/payments,
repository does not exist or may require "docker login":
<span class="t-bad">denied: Not authorized to perform: ecr:BatchGetImage</span>  <span class="t-bad">(HTTP 403)</span>

<span class="t-dim">-- Valid token, correct IAM, open repo policy — and the pull against ecr.dkr still gets 403. When everything the identity carries is right, look at the gate: it's the endpoint policy that doesn't know this role.</span>` },
              { name: "reachability: old vs new node", body: `<span class="t-prompt">ip-10-40-1-22&gt;</span>  <span class="t-dim">(ng-a node)</span>  curl -s -o /dev/null -w "%{http_code}\\n" https://vpce-0ecr9876543210fed-abc123.dkr.ecr.us-east-1.amazonaws.com/v2/
<span class="t-ok">401</span>   <span class="t-dim">-- "authenticate, please" — the registry's normal challenge. The gate knows this node.</span>

<span class="t-prompt">ip-10-40-2-11&gt;</span>  <span class="t-dim">(ng-b node)</span>  curl -s -o /dev/null -w "%{http_code}\\n" https://vpce-0ecr9876543210fed-abc123.dkr.ecr.us-east-1.amazonaws.com/v2/
<span class="t-bad">403</span>   <span class="t-dim">-- "no" — before any authentication happens at all</span>

<span class="t-dim">-- Both nodes REACH the endpoint — no timeouts, TLS completes. One gets the standard challenge; the other gets refused outright. Connectivity isn't the difference. WHO is asking is.</span>` }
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
      prompt: "Old nodes pull the same image fine; new nodes get 403s. The repo, the role, and the network all check out. What is the cause?",
      options: [
        {
          text: "The ecr.dkr endpoint policy allow-lists only ng-a's node role — ng-b's pulls are denied at the endpoint layer, before IAM or the repo policy get a say.",
          ok: true,
          why: "Right. An endpoint policy is a gate in front of the service itself: vpce-ecr-dkr names eks-ng-a-role and nobody else, so every pull through that endpoint from ng-b gets a 403 — with a valid token, correct IAM and an account-open repo policy. ng-b's nodes joined fine because the EKS API rides its own path; only registry traffic crosses this gate."
        },
        {
          text: "The new subnets can't reach ECR — the interface endpoints don't span private-1c/1d.",
          ok: false,
          why: "They span them: the endpoint's ENIs sit in ng-b's subnets and your curl from an ng-b node completes TLS. A 403 is an answer, not a timeout — the packets arrive and someone refuses them. Connectivity has receipts; it's fine."
        },
        {
          text: "The image doesn't exist in us-east-1 — ECR is rejecting an unknown manifest.",
          ok: false,
          why: "The repo shows v2.14.1 pushed three days ago, and ng-a pulled it tonight from the same region and repo. ECR returns clear errors for missing images — tonight's error is an authorization verdict, not a catalog miss."
        },
        {
          text: "eks-ng-b-role lacks ECR permissions — the node group was created without them.",
          ok: false,
          why: "The role carries AmazonEC2ContainerRegistryReadOnly — GetAuthorizationToken and BatchGetImage included — and Access Analyzer shows no findings. The token mints fine. When everything the identity holds is right, the refusal lives in whatever checks WHO you are instead of WHAT you can do."
        }
      ],
      hints: [
        "Nodes joined, kubelet talks, tokens mint — so the network and IAM work. The 403 comes from a layer with its own policy document. Which resource in this portal has a policy that isn't IAM and isn't the repo?",
        "Compare the two ECR endpoints' policy tabs. One restricts principals; the other doesn't. Read the JSON — which node role is missing from the list?"
      ]
    },
    {
      id: "change",
      kind: "steps",
      label: "Lock 2 · Change",
      title: "Fix it",
      intro: "Fix the right layer without opening the registry to the world — and without cutting ng-a's working pulls. ng-a keeps payments alive right now.",
      stages: [
        {
          prompt: "Where do you make the change?",
          options: [
            {
              text: "The endpoint policy on vpce-ecr-dkr — that is the layer doing the denying.",
              ok: true,
              why: "IAM is right, the repo policy is right, the SG is right. Only the endpoint policy refuses ng-b — fixing the others changes nothing, and fixing the one that's wrong ends the incident. The 403s even name the action the gate is refusing.",
              output: `<span class="t-prompt">$</span> aws ec2 describe-vpc-endpoints --vpc-endpoint-ids vpce-0ecr9876543210fed \\
    --query "VpcEndpoints[].PolicyDocument"
{
  "Statement": [ {
      "Sid": "allow-ng-a-only",
      "Principal": { "AWS": "arn:aws:iam::412345678901:role/eks-ng-a-role" },
      "Effect": "Allow", "Action": "*", "Resource": "*"
  } ]
}

<span class="t-dim">-- one principal, one statement. The gate knows one role; the fleet has two.</span>`
            },
            {
              text: "Widen the repository policy on contoso/payments to include eks-ng-b-role.",
              ok: false,
              why: "The repo policy already allows the whole account — ng-b fails with it in place. You'd edit a policy that isn't refusing anyone, on a production registry, to fix a different layer's gate. Damage: a change that touches prod and fixes nothing."
            },
            {
              text: "Add an inline ECR policy to eks-ng-b-role granting ecr:* explicitly.",
              ok: false,
              why: "The role already has the managed read-only policy and still gets 403s. The endpoint policy doesn't ask what IAM granted — it asks who you are. Stacking more permissions onto the wrong layer is noise, not a fix."
            }
          ]
        },
        {
          prompt: "The endpoint policy stays least-privilege. How do you scope the fix?",
          options: [
            {
              text: "Add eks-ng-b-role's ARN to the principals — and fold 'update endpoint policies' into the node-group runbook so the next group ships with its gate already knowing it.",
              ok: true,
              why: "The smallest change that ends the outage: the gate learns the second role and keeps its explicit allow-list posture. (An account-scoped condition, or dropping the redundant list entirely since IAM plus the repo policy already control access, are defensible variants — the bug was naming exactly one role, forever.) The runbook matters because this failure was invisible until the first cold pull: ng-b was created six minutes BEFORE the policy named anything.",
              output: `<span class="t-prompt">$</span> aws ec2 modify-vpc-endpoint --vpc-endpoint-id vpce-0ecr9876543210fed --policy-document '{
  "Statement": [
    { "Sid": "allow-ng-a", "Effect": "Allow",
      "Principal": { "AWS": "arn:aws:iam::412345678901:role/eks-ng-a-role" },
      "Action": "*", "Resource": "*" },
    { "Sid": "allow-ng-b", "Effect": "Allow",
      "Principal": { "AWS": "arn:aws:iam::412345678901:role/eks-ng-b-role" },
      "Action": "*", "Resource": "*" }
  ]
}'
{
    "Return": true
}

<span class="t-ok">-- ng-a untouched; ng-b now passes the gate on the next kubelet backoff retry</span>
Runbook: "new node group → update endpoint policies (ecr.dkr, ecr.api, s3) with the
node role ARN BEFORE the first pod schedules."`
            },
            {
              text: "Replace the policy with Principal \"*\" on all actions, no conditions — least effort, instant fix.",
              ok: false,
              why: "The endpoint policy is the last gate in front of the registry; you'd remove it and trust nothing. Security shipped the allow-list deliberately — widen it explicitly, or argue for a different design in daylight. A wildcard at 3am is a finding at 9am. Damage."
            },
            {
              text: "Delete the ecr.dkr endpoint so pulls fall back to the public internet path.",
              ok: false,
              why: "There is no NAT and no internet path in these subnets — that's the design. You'd cut ng-a's working pulls and leave ng-b with nothing at all. Taking the gate off its hinges is not the same as opening the door. Damage."
            }
          ]
        }
      ],
      hints: [
        "The 403 names an action and a resource — but the decision came from the one policy that isn't IAM and isn't the repo. Which tab lists principals?",
        "The endpoint policy is an allow-list. The new role needs to be on the list — without turning the list into a wildcard or removing the gate."
      ]
    },
    {
      id: "test",
      kind: "steps",
      label: "Lock 3 · Test",
      title: "Prove it",
      intro: "ng-b's kubelet is backing off and retrying on its own schedule — force the path and prove a cold pod pulls clean.",
      stages: [
        {
          prompt: "Pick your proof:",
          options: [
            {
              text: "Delete one stuck pod and watch its replacement schedule onto ng-b and pull successfully — the real path, cold.",
              ok: true,
              why: "Kubelet retries on exponential backoff, so recovery would eventually show up on its own — but deleting one pod forces the full path immediately: schedule, authorize, pull, start, with events you can read line by line.",
              output: `<span class="t-prompt">$</span> kubectl delete pod payments-api-6f9c7d-abcde
pod "payments-api-6f9c7d-abcde" deleted

<span class="t-prompt">$</span> kubectl get pod payments-api-6f9c7d-klmno -o wide
payments-api-6f9c7d-klmno   1/1   <span class="t-ok">Running</span>   ip-10-40-2-11.ec2.internal   40s

<span class="t-prompt">$</span> kubectl describe pod payments-api-6f9c7d-klmno | grep -A2 Pulled
  Normal  Pulled   kubelet   <span class="t-ok">Successfully pulled image "412345678901.dkr.ecr.us-east-1.amazonaws.com/contoso/payments:v2.14.1" in 3.1s</span>
  Normal  Started   kubelet   <span class="t-ok">Started container payments-api</span>`
            },
            {
              text: "Confirm the endpoint policy JSON now shows eks-ng-b-role as a principal.",
              ok: false,
              why: "Necessary, not sufficient. The policy was wrong all night while ng-a pulled fine — config renders the intent; a pull proves the outcome. Show the registry answering the new role, not the paper being correct."
            },
            {
              text: "Check that ng-a's pods are still Running.",
              ok: false,
              why: "They never stopped — that's the control group, and it was serving customers while ng-b failed. Continuity is worth confirming, but it proves nothing about the fix."
            }
          ]
        },
        {
          prompt: "Which result closes the incident?",
          options: [
            {
              text: "No ImagePullBackOff anywhere in the cluster, the replacement pod Running on ng-b, and its events show a successful pull through the private endpoint.",
              ok: true,
              why: "The exact failing path — new node, cold pull, private endpoint, new role — completing end to end, plus the fleet clean across both node groups. Lock open — and the shift is nearly over.",
              output: `<span class="t-prompt">$</span> kubectl get pods -A | grep -c ImagePullBackOff
<span class="t-ok">0</span>
<span class="t-prompt">$</span> kubectl get pods -n payments -o wide | grep ip-10-40-2
payments-api-6f9c7d-klmno   1/1   <span class="t-ok">Running</span>   ip-10-40-2-11
payments-web-7d4c9-q8r5s    1/1   <span class="t-ok">Running</span>   ip-10-40-2-12

<span class="t-prompt">$</span> kubectl get events -n payments --field-selector reason=Pulled | tail -1
Normal  Pulled  kubelet  <span class="t-ok">Successfully pulled image "…/contoso/payments:v2.14.1"</span>`
            },
            {
              text: "The stuck pod eventually restarts, but newer events show \"Back-off pulling image\" again.",
              ok: false,
              why: "Back-off messages still mean failure — a pod reporting fresh back-off after your change says the deny is still live. Keep digging; the gate hasn't moved."
            },
            {
              text: "From CloudShell, aws ecr batch-get-image returns the manifest for v2.14.1.",
              ok: false,
              why: "CloudShell's identity never crossed the endpoint policy and was never the failing path — it proves the repo holds the image, which the portal already told you. Test the path that broke, from the role that broke it."
            }
          ]
        }
      ],
      hints: [
        "Kubelet is already retrying on its own — but don't wait for backoff to prove your fix. Force the path.",
        "The failing path was: new node, cold pull, private endpoint, new role. The proof crosses all four, and reads back as events."
      ]
    }
  ],
  debrief: {
    happened: "A new EKS managed node group (ng-b) joined the cluster cleanly, but every pod scheduled onto it landed in ImagePullBackOff. The private subnets have no NAT — all egress rides VPC endpoints — and the security team had attached a least-privilege endpoint policy to the ecr.dkr interface endpoint naming only the OLD node group's IAM role. ng-b's nodes had perfect IAM (AmazonEC2ContainerRegistryReadOnly), a valid auth token from the unrestricted ecr.api endpoint, an account-open repo policy and working connectivity — and still got 403s, because the endpoint policy denies principals that aren't on its list no matter what IAM grants. The failure stayed invisible until the first cold pull.",
    fix: "Change the layer that refuses: add eks-ng-b-role to the ecr.dkr endpoint policy's principals (or scope the policy to the account with conditions — or drop the redundant allow-list, since IAM and the repo policy already control access). Keep ng-a untouched, never replace the gate with an unconditional wildcard, and force a cold pull to prove it.",
    prevent: "Endpoint policies are a separate authorization layer that neither IAM nor repo policies can override — keep them in the same change-management as the workloads they gate. Node-group runbooks must include updating endpoint policies with the new node role BEFORE the first pod schedules, because a node can join Ready and still be unable to pull a single image. And test the cold path: a change that stays green for six hours on warm caches can still break every fresh node. When a 403 arrives with valid tokens and correct IAM, the answer is almost always a policy on the path — find the gate that checks WHO, not WHAT.",
    links: [
      { label: "Amazon ECR interface VPC endpoints (endpoint policies)", url: "https://docs.aws.amazon.com/AmazonECR/latest/userguide/vpc-endpoints.html" },
      { label: "VPC endpoints (AWS PrivateLink)", url: "https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints.html" },
      { label: "EKS node IAM role", url: "https://docs.aws.amazon.com/eks/latest/userguide/node-iam-role.html" }
    ]
  }
});
