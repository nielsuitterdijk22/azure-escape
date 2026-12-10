/* Rooms 1–3 (AWS): CloudFront/ALB origin certificate expiry, VPC endpoint private DNS drift, Network Firewall asymmetric hairpin */

/* ============================================================
   ROOM 1 — CloudFront → ALB: the origin certificate expired (blank 502s)
   ============================================================ */
GAME.awsRooms.push({
  id: "aws-cloudfront",
  num: 1,
  name: "The Silent 502",
  topic: "CloudFront · ALB · ACM",
  difficulty: "Medium",
  par: 360,
  runHint: "A 502 from the edge means the edge couldn't complete its own call to the origin. Work backwards from who answered.",
  briefing: [
    "00:52. shop.contoso.com has served a blank page to every customer since 00:05. The app dashboards are all green. Nobody has deployed since Friday.",
    "The storefront runs CloudFront → an ALB → the fleet, HTTPS on every leg. Customers get a green padlock and a 502 that says nothing at all.",
    "Marta messages: “A green padlock and an empty 502. Someone in that chain is being refused and nothing is telling us why. Find it, fix it without weakening anything, and prove it before the 01:30 status update.”",
    "Open the three locks: find the cause, apply the fix, prove it works. Wrong moves cost you."
  ],
  portal: {
    home: `AWS account: 412345678901 · Contoso Cloud — AWS side · us-east-1
Resources: 41 · <span class="t-bad">1 active alarm: shop.contoso.com — CloudFront 502ErrorRate (critical, since 00:05)</span>

<span class="t-dim">-- Pick a resource on the left. Clues and dead ends both live in here.</span>`,
    alert: { title: "shop.contoso.com — 502 Bad Gateway to all viewers", detail: "CloudFront d-shop is returning 502s with empty bodies. ALB and fleet report healthy.", time: "fired 00:05 · CloudWatch alarm (502ErrorRate)" },
    resources: [
      {
        name: "d-shop",
        kind: "CloudFront distribution",
        icon: "&#127760;",
        group: "shop-prod",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Distribution          d-shop (E3K7X8F2Q9M4B7 · d3k7x8f2q9m4b7.cloudfront.net)
Alternate domain      shop.contoso.com
State                 <span class="t-ok">Deployed</span>
Last modified         2026-11-19 — three weeks ago
Viewer certificate    shop-contoso-com (ACM, us-east-1) — not after <span class="t-ok">2027-11-30</span>
Origins               1 — alb-shop (custom)
WAF                   webacl-shop (Prevention)

<span class="t-dim">-- The padlock customers see is fine. Whatever serves the 502 sits behind this.</span>` },
              { name: "CloudTrail events", body: `2026-11-19 14:02   UpdateDistribution   platform-deploy   "cache policy touch-up"
(no events in the last 24 hours)

<span class="t-dim">-- Nobody has touched this distribution in three weeks — including tonight.</span>` },
              { name: "Tags", body: `env        prod
workload   storefront
owner      platform-team
region     us-east-1` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Alternate domains", body: `Alternate domain name    shop.contoso.com (custom certificate)
Certificate              shop-contoso-com (ACM, us-east-1)
  Type                    <span class="t-ok">Amazon issued</span>
  Not after               2027-11-30
  Renewal                 <span class="t-ok">auto-renewed 2026-11-30 · renewal eligibility ELIGIBLE</span>` },
              { name: "Origins", body: `Origin name             alb-shop
Origin type             Custom
Origin domain           origin-shop.contoso.net
Protocol                <span class="t-warn">HTTPS only</span> · port 443
Origin SSL protocols    TLSv1.2, TLSv1.3
Connection timeout      10 seconds

<span class="t-dim">-- Protocol and port apply to the edge-to-origin leg, not the customer leg. CloudFront dials this hostname itself and expects a valid certificate in return.</span>` },
              { name: "Behaviors", body: `Default behavior   → alb-shop · forward all
Cache policy       CachingOptimized (static assets)
Error caching      502 minimum TTL 10 seconds

<span class="t-dim">-- CloudFront caches 5xx errors for ten seconds at a time. These 502s are being manufactured fresh, not replayed from cache.</span>` },
              { name: "AWS WAF (webacl-shop)", body: `WebACL             webacl-shop (associated with this distribution)
Mode               Prevention (block)
Blocked requests   <span class="t-ok">0</span> (last 24 hours)

<span class="t-dim">-- The WAF has blocked nothing all weekend. Whatever it would block, it never got the chance to see.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Alarms", body: `1 alarm in ALARM state:
  d-shop-502-error-rate   502ErrorRate >= 50%   fired 00:05

<span class="t-dim">-- A green dashboard everywhere else — and one red light here.</span>` },
              { name: "Logs", kql: "fields @timestamp, status_code, quantity | filter status_code = 502 | stats sum(quantity) as requests by bin(5m)", body: `status_code   requests (last hour)
502           14,203   <span class="t-bad">— 100% of origin-bound traffic since 00:05</span>
200               41   <span class="t-dim">(cached static assets — served from the edge without touching the origin)</span>

<span class="t-dim">-- Every error is generated by the edge itself. The origin has not completed a single request tonight.</span>` }
            ]
          }
        ]
      },
      {
        name: "alb-shop",
        kind: "ALB",
        icon: "&#9878;&#65039;",
        group: "shop-prod",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Load balancer     alb-shop (Application Load Balancer)
State             <span class="t-ok">Active</span>
Scheme            internet-facing
VPC               vpc-shop · subnets in 2 AZs
Listeners         1 — HTTPS : 443
Created           2026-08-14` },
              { name: "CloudTrail events", body: `(no events in the last 24 hours)
Last change: 2026-08-14 — CreateListener (platform-team)

<span class="t-dim">-- The listener and its certificate reference have been untouched since the load balancer was built.</span>` },
              { name: "Tags", body: `env        prod
workload   storefront
owner      platform-team
region     us-east-1` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Listeners", body: `Listener          HTTPS : 443 (default)
Certificate      origin-shop-contoso-net
                 arn:aws:acm:us-east-1:412345678901:certificate/31d4a8ef-6bfa-4f0e-9c2d-8a7b1c4e5d90
                 Source: ACM — <span class="t-warn">imported</span>
SSL policy        ELBSecurityPolicy-TLS13-1.2-2021-06
Default action    forward → tg-shop

<span class="t-dim">-- The listener holds a reference — the certificate's ARN. The certificate's dates live in ACM, not here.</span>` },
              { name: "Target groups", body: `Target group     tg-shop (instance type)
Targets          <span class="t-ok">4 of 4 healthy</span> — i-0f81a3c9, i-07b2e1d4, i-0c93f2a8, i-02d4b7e1
Health checks    HTTP : /healthz · every 30s · healthy 2 · unhealthy 3

<span class="t-dim">-- Health checks run load-balancer-to-target, straight to the fleet. They never cross the listener's TLS front — which is why they stay green while customers starve.</span>` },
              { name: "Security groups", body: `sg-alb-shop   inbound 443 from the CloudFront managed prefix list — no changes in months` },
              { name: "Access logs", body: `Access logs (S3 — alb-shop-logs) · requests served by the ALB:

23:00–23:59      3,412 requests — healthy mix, 200s
00:00–00:59          <span class="t-bad">0 requests</span>
01:00–now            <span class="t-bad">0 requests</span>

<span class="t-dim">-- The load balancer has served nothing since midnight. Not a 500, not a 503 — nothing. Whatever is dying, dies before HTTP exists.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Alarms", body: `0 alarms firing · 2 rules active (5xx rate, unhealthy hosts)

<span class="t-dim">-- The 5xx rule cannot fire: there are no requests to fail. Zero traffic is the quietest kind of broken.</span>` }
            ]
          }
        ]
      },
      {
        name: "acm (us-east-1)",
        kind: "ACM certificate",
        icon: "&#128273;",
        group: "shop-prod",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Certificate (domain)          Type                   Status      Renewal
shop-contoso-com             <span class="t-ok">Amazon issued</span>         Issued      <span class="t-ok">auto-renewed 2026-11-30 · eligible · next 2027</span>
origin-shop-contoso-net       <span class="t-warn">Imported</span>              <span class="t-bad">Expired</span>   <span class="t-bad">not eligible for managed renewal — imported certificates are never auto-renewed by ACM</span>

<span class="t-dim">-- Two certificates in this account. One renews itself in its sleep. The other has to be carried in by hand every year — and this year, nobody came.</span>` },
              { name: "Tags", body: `env        prod
workload   storefront
owner      platform-team
region     us-east-1` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "origin-shop-contoso-net", body: `Domain name        origin-shop.contoso.net
Type               <span class="t-warn">IMPORTED</span>  (imported 2025-12-08)
Not before         2025-12-08
Not after          <span class="t-bad">2026-12-08 23:59:59 — expired</span>
In use by          alb-shop — listener HTTPS : 443
                   arn:aws:elasticloadbalancing:us-east-1:412345678901:loadbalancer/app/alb-shop/9d3b8f1a2c4e5d67

<span class="t-dim">-- ACM renews only what ACM issues. This one waited a year for a re-import that never came, and expired at 23:59:59 — five minutes before the alarm.</span>` },
              { name: "shop-contoso-com", body: `Domain name        shop.contoso.com
Type               <span class="t-ok">Amazon issued</span> (DNS validation)
Not after          2027-11-30
Renewal            <span class="t-ok">auto-renewal on — renewed 2026-11-30</span>
In use by          CloudFront d-shop (shop.contoso.com)

<span class="t-dim">-- The certificate the whole world can see, doing exactly what it should.</span>` }
            ]
          }
        ]
      },
      {
        name: "asg-shop",
        kind: "Auto Scaling group",
        icon: "&#128230;",
        group: "shop-prod",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Auto Scaling group    asg-shop
Desired / running     4 / 4 · <span class="t-ok">all healthy</span>
Launch template       lt-shop (2026-11 version)
Last scaling event    none in 30 days

<span class="t-dim">-- The fleet is up, idle and bored. Whatever broke tonight, it broke in front of them.</span>` },
              { name: "CloudTrail events", body: `(no events in the last 24 hours)` },
              { name: "Tags", body: `env        prod
workload   storefront
owner      platform-team
region     us-east-1` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Instances", body: `i-0f81a3c9d5e6b7f01   InService   healthy   t3.large   us-east-1a
i-07b2e1d4c8a3f9b52   InService   healthy   t3.large   us-east-1b
i-0c93f2a8e7d1b4c63   InService   healthy   t3.large   us-east-1a
i-02d4b7e1f6a9c2d84   InService   healthy   t3.large   us-east-1b` },
              { name: "Health checks", body: `EC2 + ELB checks · no replacements triggered tonight` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Alarms", body: `0 alarms firing · CPU 12% — the fleet's quietest night in a week.` }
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
              { name: "customer view", body: `<span class="t-prompt">$</span> curl -v https://shop.contoso.com
* Connected to shop.contoso.com (13.32.118.204) port 443
<span class="t-ok">* SSL connection using TLSv1.3 — certificate OK: CN=shop.contoso.com, expires Nov 2027</span>
&gt; GET / HTTP/2
<span class="t-bad">&lt; HTTP/2 502</span>
&lt; x-amz-cf-pop: IAD89-P1
&lt; x-amz-cf-id: kR0w7mQz3xLbVn9TfYh6Uj1mN2bC4dE5gH7iJ8kL9
&lt; content-length: 0
&lt; (blank body — no HTML from the app, no hint of why)

<span class="t-dim">-- CloudFront answered (x-amz-cf-id) — not the app. By itself, a blank 502 tells you almost nothing except who served it.</span>` },
              { name: "origin check", body: `<span class="t-prompt">$</span> curl -v https://origin-shop.contoso.net
* Connected to origin-shop.contoso.net (54.208.77.19) port 443
* TLSv1.3 (IN), TLS alert, certificate expired (55):
<span class="t-bad">* SSL certificate problem: certificate has expired</span>
<span class="t-bad">curl: (60) SSL peer certificate or SSH remote key is not OK</span>

<span class="t-dim">-- The origin presents its own certificate during the handshake, and its own certificate ran out of year five minutes before the alarm. CloudFront fails this same handshake — and answers the customer with a 502.</span>` },
              { name: "dns check", body: `<span class="t-prompt">$</span> dig +short shop.contoso.com
13.32.118.204
<span class="t-prompt">$</span> dig +short origin-shop.contoso.net
54.208.77.19

<span class="t-dim">-- Both hostnames resolve to routable addresses. DNS is fine — it's the handshake that isn't.</span>` }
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
      prompt: "Every customer gets a blank 502 with a green padlock. Every app dashboard is green. What is the cause?",
      options: [
        {
          text: "The storefront fleet crashed — the app tier is returning errors to the ALB.",
          ok: false,
          why: "The ALB's targets are 4/4 healthy with 200s, and the ALB's access logs show zero requests since midnight — the fleet never saw a single customer tonight. This 502 never came from the app."
        },
        {
          text: "A CloudFront configuration or cache change broke the path to the origin.",
          ok: false,
          why: "The distribution's last modification was three weeks ago, and CloudFront only caches 5xx errors for ten seconds. These 502s are freshly generated, one per request — nothing here changed."
        },
        {
          text: "The AWS WAF on the distribution is blocking customer or origin traffic.",
          ok: false,
          why: "webacl-shop shows zero blocked requests all weekend — and CloudFront's connection to the origin dies during the TLS handshake, before any HTTP exists for a WAF to inspect."
        },
        {
          text: "The ALB listener's certificate — imported into ACM, never renewed — expired at 23:59:59, so CloudFront's origin handshake fails.",
          ok: true,
          why: "Right. Re-encryption means two TLS handshakes per request: customer↔CloudFront (fine — that's the green padlock, auto-renewed to 2027) and CloudFront↔ALB (expired at 23:59:59). The listener cert was imported into ACM a year ago, and ACM never auto-renews imported certificates. CloudFront fails the handshake and serves 502s; the ALB logs show nothing because TLS dies before HTTP exists."
        }
      ],
      hints: [
        "A 502 served by the edge means the edge couldn't get an answer from its origin. What sits between CloudFront and the fleet — and does that leg have its own TLS handshake?",
        "The edge dials the origin hostname itself, over HTTPS. The terminal has a second session — run it."
      ]
    },
    {
      id: "change",
      kind: "steps",
      label: "Lock 2 · Change",
      title: "Fix it",
      intro: "The CA issued a renewed origin certificate an hour ago. Serve it tonight — without weakening the encryption anywhere.",
      stages: [
        {
          prompt: "Before you touch anything, which view shows the edge's own verdict on the origin?",
          options: [
            {
              text: "The app fleet's deployment and scaling history — roll back whatever shipped tonight.",
              ok: false,
              why: "Nothing shipped, no scaling events, and the fleet never saw a request. You'd be rolling back the wrong layer of the stack."
            },
            {
              text: "CloudFront's monitoring — the 502ErrorRate metric on the distribution.",
              ok: true,
              why: "502ErrorRate is 100% — the edge's own verdict, and the alarm's source. It tells you THAT the origin connection fails, never WHY; the why came from your own curl to the origin. Watch this metric: it's your recovery signal once the cert is rotated.",
              output: `<span class="t-prompt">$</span> (portal) d-shop → Monitoring:
  502ErrorRate (5 min):   <span class="t-bad">100%</span>   alarm: ALARM since 00:05
  Requests:               high — customers are still arriving, still getting nothing

<span class="t-dim">-- the edge reports THAT, not WHY. The WHY was a curl away.</span>`
            },
            {
              text: "The viewer certificate page on CloudFront — i.e. what the padlock shows.",
              ok: false,
              why: "That certificate is valid to November 2027 and auto-renewed on schedule. It has been green all night, right through the outage — the green herring that misled everyone."
            }
          ]
        },
        {
          prompt: "The CA issued a fresh origin certificate. Where does it go tonight?",
          options: [
            {
              text: "Re-import it into ACM under the same certificate ARN, as a new version — the ALB listener references the ARN and serves the new version automatically.",
              ok: true,
              why: "Right. The listener holds an ARN, not a file: re-import under that same ARN and the ALB starts presenting the new version — no listener change, no dropped connections, no CloudFront change. The 502s drain as the edge's connections succeed again.",
              output: `<span class="t-prompt">$</span> aws acm import-certificate \
    --certificate-arn arn:aws:acm:us-east-1:412345678901:certificate/31d4a8ef-6bfa-4f0e-9c2d-8a7b1c4e5d90 \
    --certificate file://origin-shop-contoso-net.pem \
    --private-key file://origin-shop-contoso-net.key \
    --certificate-chain file://chain.pem
{
    "CertificateArn": "arn:aws:acm:us-east-1:412345678901:certificate/31d4a8ef-6bfa-4f0e-9c2d-8a7b1c4e5d90",
    "Status": "ISSUED"
}

<span class="t-dim">-- Same ARN, new version, not-after 2027-12-08. The listener never knew anything happened.</span>
<span class="t-dim">(minutes later, CloudFront) 502ErrorRate: 100% → 38% → 9% → 0</span>`
            },
            {
              text: "Switch the CloudFront origin protocol to HTTP temporarily so the site comes back tonight.",
              ok: false,
              why: "You'd route production storefront traffic edge-to-origin in plaintext to dodge a certificate you are holding in your other hand. Security will veto it in four seconds — and the real fix is one import away. Damage."
            },
            {
              text: "Point the ALB listener at the shop.contoso.com certificate instead — it's valid to 2027.",
              ok: false,
              why: "That certificate is issued for shop.contoso.com, not origin-shop.contoso.net. CloudFront connects to the origin hostname and expects a matching name — the handshake fails again, this time with a different error. Damage."
            }
          ]
        }
      ],
      hints: [
        "The x-amz-cf-id header means the edge answered — the app never spoke. CloudFront has a metric for its own failures against this origin: find it.",
        "The listener holds a certificate ARN, and the ACM console lists that ARN's dates. A new version under the same ARN beats surgery on the listener."
      ]
    },
    {
      id: "test",
      kind: "steps",
      label: "Lock 3 · Test",
      title: "Prove it",
      intro: "Marta wants proof before the 01:30 status update. Prove the whole chain — properly.",
      stages: [
        {
          prompt: "First, prove the leg that broke is fixed. How?",
          options: [
            {
              text: "Check the padlock in a browser — the viewer certificate is valid.",
              ok: false,
              why: "It was valid all through the outage. It cannot be the proof of recovery; it's the thing that hid the outage."
            },
            {
              text: "From CloudShell, curl the origin hostname directly and read the handshake.",
              ok: true,
              why: "The exact leg that broke: edge→origin TLS. A fresh certificate, a completed handshake, an HTTP answer — in that order.",
              output: `<span class="t-prompt">$</span> curl -v https://origin-shop.contoso.net 2>&1 | grep -E "subject|expire|SSL connection|HTTP/"
<span class="t-ok">*  subject: CN=origin-shop.contoso.net   start date: Dec 9 2026   expire date: Dec 8 2027</span>
<span class="t-ok">* SSL connection using TLSv1.3</span>
<span class="t-ok">&lt; HTTP/1.1 200 OK</span>

<span class="t-dim">-- fresh dates, completed handshake, an answer. The broken leg walks again.</span>`
            },
            {
              text: "Open the ACM console and confirm the certificate says ISSUED.",
              ok: false,
              why: "Portal status is a claim, not a data path. The failure was on the wire — prove it on the wire."
            }
          ]
        },
        {
          prompt: "Now the customer leg. What proves it?",
          options: [
            {
              text: "The fleet's health checks are passing again.",
              ok: false,
              why: "They passed all night, straight through the outage. Half a proof proves nothing."
            },
            {
              text: "Ask the app team whether their dashboards look normal again.",
              ok: false,
              why: "Their dashboards were green all night — that's what took everyone an hour to notice."
            },
            {
              text: "curl the public URL end to end: HTTP 200 from the edge, with a CloudFront request id and real HTML.",
              ok: true,
              why: "The full chain, edge to origin: one customer, two handshakes, one answer with a body in it.",
              output: `<span class="t-prompt">$</span> curl -s -o /dev/null -w "%{http_code}" https://shop.contoso.com
<span class="t-ok">200</span>
<span class="t-prompt">$</span> curl -sI https://shop.contoso.com | grep -E "HTTP|x-amz-cf"
<span class="t-ok">HTTP/2 200</span>
x-amz-cf-id: mS2bY8nJ1kL4pQ6rT9wV3xZ5aC7dE1fG
<span class="t-prompt">$</span> curl -s https://shop.contoso.com | grep -c "add-to-cart"
<span class="t-ok">3</span>`
            }
          ]
        },
        {
          prompt: "Which signal closes the incident for good?",
          options: [
            {
              text: "The site loads for you — that's all the proof anyone needs.",
              ok: false,
              why: "One sample from one vantage point is how this incident hid for an hour. Close on the evidence the alarm came from."
            },
            {
              text: "The WAF shows zero blocked requests.",
              ok: false,
              why: "It showed zero at 00:05 and it shows zero now. Zero blocks proved nothing during the outage and proves nothing after it."
            },
            {
              text: "CloudFront's 502ErrorRate is back to 0 and stays there while requests keep arriving.",
              ok: true,
              why: "The edge's own verdict — the same metric that fired the alarm — is flat at zero with live traffic on it. That's what you show at 01:30. Lock open.",
              output: `<span class="t-prompt">$</span> (portal) d-shop → Monitoring, last 15 min:
  502ErrorRate    <span class="t-ok">0.00</span>    alarm: OK
  Requests        9,412/min   <span class="t-dim">— customers are shopping again, not just probing</span>`
            }
          ]
        }
      ],
      hints: [
        "The outage hid between two TLS handshakes. Pick the test that crosses the broken one first.",
        "Warm half-evidence — healthy backends, green dashboards — was true all through the outage. Pick the test that was false during it.",
        "Close on the same metric that fired the alarm — with traffic on it."
      ]
    }
  ],
  debrief: {
    happened: "shop.contoso.com runs CloudFront → ALB with re-encryption: two TLS handshakes per request, two certificates. The viewer certificate is ACM-issued and auto-renewed to 2027 — the green padlock everyone watches. The ALB listener's certificate was imported into ACM a year ago, and ACM never auto-renews imported certificates. It expired at 23:59:59; CloudFront failed the origin handshake and served blank 502s to every customer. The fleet stayed 4/4 healthy all night — the requests simply never arrived as HTTP.",
    fix: "Re-import the renewed certificate into ACM under the same certificate ARN, as a new version. The ALB listener references the ARN, so it starts presenting the new version with no listener changes and no dropped connections. Then prove all three links: a direct curl to the origin (fresh dates, completed handshake), an end-to-end curl through the edge (200 with an x-amz-cf-id and a real body), and 502ErrorRate back to zero with traffic on it.",
    prevent: "Track expiry for every certificate in the chain, imported ones first: ACM auto-renews only what ACM issues, so imported certificates need their own pipeline — a scheduled describe-certificate check with an alarm at T-30 days, or the CA's own renewal notices wired to the on-call. List every TLS termination point in the renewal runbook, front and back. And keep a direct curl-to-origin check beside the edge's metrics: 502ErrorRate tells you THAT the origin is unreachable; only the curl tells you WHY.",
    links: [
      { label: "CloudFront 502 errors — origin SSL/TLS failures", url: "https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HTTP502Errors.html" },
      { label: "ACM managed renewal (and why imported certs are excluded)", url: "https://docs.aws.amazon.com/acm/latest/userguide/managed-renewal.html" },
      { label: "ALB listeners and certificates", url: "https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-listeners.html" }
    ]
  }
});

/* ============================================================
   ROOM 2 — Terraform drift switched off the VPC endpoint's private DNS
   ============================================================ */
GAME.awsRooms.push({
  id: "aws-vpce-dns",
  num: 2,
  name: "Who Moved My DNS?",
  topic: "VPC endpoints · Route 53 Resolver · Terraform drift · isolated VPC",
  difficulty: "Hard",
  par: 480,
  runHint: "Same hostname, two answers. Ask which DNS view each VPC is getting.",
  briefing: [
    "01:32. The payments app on vpc-isolated can't reach prod-db — every connection to the RDS instance times out. Your jumpbox in vpc-hub resolves the same database name fine, and connects.",
    "vpc-isolated is 10.30.0.0/16 — no internet gateway, no NAT, interface endpoints only. That's not an accident; compliance signed off on it.",
    "Friday 18:03, the central-dns Terraform stack ran apply. Its plan summary said, in full: “central DNS will own records now.”",
    "Marta messages: “It works from here and dies from there. Stop looking for one broken thing and start looking for one different thing. Find it, fix it, prove it.”"
  ],
  portal: {
    home: `AWS account: 412345678901 · Contoso Cloud — AWS side · us-east-1
Resources: 63 · <span class="t-bad">1 active alarm: payments — RDS connect timeouts, vpc-isolated only (since 01:22)</span>

<span class="t-dim">-- Pick a resource on the left. Clues and dead ends both live in here.</span>`,
    alert: { title: "payments — RDS connection timeouts (vpc-isolated)", detail: "TCP timeouts on 5432 to prod-db.abc123.us-east-1.rds.amazonaws.com from payments tasks. Hub VPC unaffected.", time: "fired 01:22 · CloudWatch alarm" },
    resources: [
      {
        name: "prod-db",
        kind: "RDS instance",
        icon: "&#128451;&#65039;",
        group: "shared-db",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `DB instance          prod-db (db.r6g.xlarge)
Engine               PostgreSQL 15.4 · multi-AZ
Status               <span class="t-ok">Available</span>
Endpoint             prod-db.abc123.us-east-1.rds.amazonaws.com : 5432
Publicly accessible  <span class="t-ok">No</span>

<span class="t-dim">-- If the database were having a bad night, the hub would time out too. It doesn't.</span>` },
              { name: "Recent events", body: `No maintenance, no failover, no restarts — the instance has been Available all weekend.` },
              { name: "Tags", body: `env        prod
workload   payments
owner      data-team
region     us-east-1` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Connectivity & security", body: `VPC / subnets        vpc-shared-db (10.20.0.0/16) — db-subnet-group, 3 AZs
Public access        <span class="t-ok">No</span>
Security group       sg-rds-db — inbound 5432 from sg-0rds-endpoint, sg-jumpbox

<span class="t-dim">-- The instance sits in the shared-DB VPC. Payments is supposed to arrive through an interface endpoint, not through routing — and nothing here changed tonight anyway.</span>` },
              { name: "Configuration", body: `PostgreSQL 15.4 · db.r6g.xlarge · multi-AZ · storage autoscaling — nothing changed since October.` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Metrics", body: `DatabaseConnections          41 (flat for 12 hours)
Connection sources (by client address):
  10.0.2.x — vpce-rds-hub ENIs          all 41
  10.30.x  — <span class="t-bad">none, all weekend</span>

<span class="t-dim">-- Every connection tonight walked in through the hub's endpoint. The isolated VPC's endpoint has delivered exactly nothing.</span>` },
              { name: "Logs", kql: "fields @timestamp, @message | filter @message like /connection authorized/ | sort @timestamp desc | limit 20", body: `2026-12-09 01:28:11  connection authorized: user=payments_app db=payments from 10.0.2.10
2026-12-09 01:28:09  connection authorized: user=payments_read db=reports from 10.0.2.11
2026-12-09 01:28:07  connection authorized: user=payments_app db=payments from 10.0.2.10
… (last 20 lines — every one from 10.0.2.x)

<span class="t-dim">-- The database is authenticating hub traffic all night. Not one line from 10.30.x: those connections never became connections.</span>` }
            ]
          }
        ]
      },
      {
        name: "vpce-rds-isolated",
        kind: "VPC endpoint",
        icon: "&#128268;",
        group: "vpc-isolated",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `VPC endpoint      vpce-rds-isolated (Interface)
Service           com.amazonaws.us-east-1.rds
State             <span class="t-ok">Available</span>
VPC               vpc-isolated (10.30.0.0/16)
ENIs              3 — 10.30.1.10, 10.30.2.10, 10.30.3.10 (one per AZ)
Policy            Full access

<span class="t-dim">-- The endpoint is healthy, attached, and available. Available has never meant reachable.</span>` },
              { name: "CloudTrail events", body: `Fri 18:03:41   ModifyVpcEndpoint   vpce-rds-isolated
               requestParameters: PrivateDnsEnabled: true → <span class="t-bad">false</span>
               userIdentity: arn:aws:sts::412345678901:assumed-role/terraform-central-dns/central-dns-apply
(no other events since creation in March)

<span class="t-dim">-- One write, Friday evening, by the central-dns role. CloudTrail kept the receipt.</span>` },
              { name: "Tags", body: `env        prod
workload   payments
owner      data-team
region     us-east-1` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Details", body: `Service name              com.amazonaws.us-east-1.rds
PrivateDnsEnabled         <span class="t-bad">false</span>   (set Fri 18:03)
Endpoint DNS names        vpce-rds-isolated-0a1b2c3d.rds.us-east-1.vpce.amazonaws.com → 10.30.1.10, 10.30.2.10, 10.30.3.10
Private DNS (service)     <span class="t-bad">none — the *.rds.amazonaws.com private answer is NOT published to this VPC while this is false</span>

<span class="t-dim">-- The endpoint itself works — its own names resolve fine. The flag that publishes the service's private DNS to the VPC is what got switched off.</span>` },
              { name: "Subnets & ENIs", body: `subnet-isolated-app-a   10.30.1.10   <span class="t-ok">healthy</span>   sg-0rds-endpoint (5432 from sg-payments)
subnet-isolated-app-b   10.30.2.10   <span class="t-ok">healthy</span>   sg-0rds-endpoint
subnet-isolated-app-c   10.30.3.10   <span class="t-ok">healthy</span>   sg-0rds-endpoint

<span class="t-dim">-- Security groups on the endpoint pass everything payments sends. The packets never get that far.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Flow logs", kql: "fields @timestamp, @srcAddr, @dstAddr, @message | filter @dstPort = 5432 | stats count() as flows by action, bin(1h)", body: `VPC flow logs (subnet-isolated-app-a/b, last hour):
  5432 outbound   ACCEPT   <span class="t-bad">0</span>
  5432 outbound   REJECT   <span class="t-bad">0</span>

<span class="t-dim">-- Zero accepts, zero rejects. A security rule would show up as REJECTs. No route shows up as nothing at all.</span>` },
              { name: "Alarms", body: `0 alarms firing. ENI health: 3/3 healthy all weekend — even while nothing flowed.` }
            ]
          }
        ]
      },
      {
        name: "vpce-rds-hub",
        kind: "VPC endpoint",
        icon: "&#128268;",
        group: "vpc-hub",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `VPC endpoint      vpce-rds-hub (Interface)
Service           com.amazonaws.us-east-1.rds
State             <span class="t-ok">Available</span>
VPC               vpc-hub (10.0.0.0/16)
ENIs              3 — 10.0.2.10, 10.0.2.11, 10.0.2.12

<span class="t-dim">-- Same service, same region, same kind of endpoint. The hub's — and it works.</span>` },
              { name: "CloudTrail events", body: `(no events since creation — this endpoint is not managed by the central-dns stack)

<span class="t-dim">-- Friday's apply had nothing to say about this one. That's why the hub works.</span>` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Details", body: `Service name              com.amazonaws.us-east-1.rds
PrivateDnsEnabled         <span class="t-ok">true</span>   (set at creation, never changed)
Private DNS (service)     attached to vpc-hub via this endpoint

<span class="t-dim">-- One flag, two settings, two outcomes. This is what Friday was supposed to leave alone.</span>` }
            ]
          }
        ]
      },
      {
        name: "rtb-isolated-app",
        kind: "Route table",
        icon: "&#128710;&#65039;",
        group: "vpc-isolated",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Route table rtb-isolated-app (rtb-0a1b2c3d4e5f6a7b1)
Associated with:  subnet-isolated-app-a, subnet-isolated-app-b` },
              { name: "CloudTrail events", body: `(no events since March)` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Routes", body: `Destination                                   Target
10.30.0.0/16                                  local
pl-6ba5410f (com.amazonaws.us-east-1.rds)      vpce-rds-isolated
pl-0f9a86d3 (com.amazonaws.us-east-1.ssm)      vpce-ssm-isolated

<span class="t-bad">-- No 0.0.0.0/0. No NAT gateway. Nothing leaves this VPC but local and the endpoint prefixes — by design, signed off by compliance.</span>

<span class="t-dim">-- The routes to the RDS service's prefix still point at the endpoint. The packets never arrive: they're being dialed to an address this table has no opinion about.</span>` }
            ]
          }
        ]
      },
      {
        name: "vpc-isolated",
        kind: "VPC",
        icon: "&#127968;",
        group: "network",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `VPC            vpc-isolated (10.30.0.0/16)
Internet gateway    none attached
NAT gateways       none
Subnets            3 — all private, all endpoint-backed
Compliance         isolated-cards-2026 (interface endpoints only)

<span class="t-dim">-- This VPC was built to be unreachable from the internet, and it's very good at it. Reachability exists only through interface endpoints.</span>` },
              { name: "CloudTrail events", body: `(no operations in months)

<span class="t-dim">-- Whatever changed Friday, it didn't change here.</span>` },
              { name: "Tags", body: `env        prod
workload   payments
owner      data-team
region     us-east-1` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "DNS configuration", body: `DNS resolution    enabled
DNS hostnames     enabled
Resolver          AmazonProvidedDNS (Route 53 Resolver)

<span class="t-dim">-- Resolution is on and healthy. The VPC asks exactly the right question; it's the answer that changed.</span>` },
              { name: "Subnets", body: `subnet-isolated-app-a   10.30.1.0/24   private
subnet-isolated-app-b   10.30.2.0/24   private
subnet-isolated-app-c   10.30.3.0/24   private` }
            ]
          }
        ]
      },
      {
        name: "contoso.com",
        kind: "Route 53 hosted zone",
        icon: "&#127795;",
        group: "dns",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Hosted zone contoso.com (Z0935EXAMPLE91) · 38 record sets · no changes since October` },
              { name: "Records", body: `api      A       3.33.128.44
shop     CNAME   d3k7x8f2q9m4b7.cloudfront.net
…

<span class="t-dim">-- No RDS names live here, and none should: AWS service DNS names are answered by Route 53 Resolver, not by your zone.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Resolver query logs", kql: "fields @timestamp, query_name, answers, srcids | filter query_name like /prod-db/ | sort @timestamp desc | limit 20", body: `Queries for prod-db.abc123.us-east-1.rds.amazonaws.com (last hour):

from vpc-hub ENIs          answer: 10.0.2.10, 10.0.2.11, 10.0.2.12      <span class="t-ok">endpoint ENI IPs (private)</span>
from vpc-isolated ENIs     answer: <span class="t-bad">10.20.4.15</span>                            <span class="t-warn">the instance's own address in vpc-shared-db</span>

<span class="t-dim">-- Same Resolver, same hostname, two VPCs, two different answers. Resolver answers from the service's private DNS where an endpoint publishes one — and falls back to the public answer where none does.</span>` }
            ]
          }
        ]
      },
      {
        name: "terraform-central-dns",
        kind: "IAM role",
        icon: "&#128100;",
        group: "terraform",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Role              terraform-central-dns
Trusted entity    GitHub Actions OIDC (repo: contoso/central-dns)
State             s3://tf-state-prod/central-dns.tfstate
Last activity     Fri 18:03 (apply #412)` },
              { name: "Permissions", body: `ec2:CreateVpcEndpoint, ec2:ModifyVpcEndpoint, ec2:DescribeVpcEndpoints
route53:CreateHostedZone, route53:ChangeResourceRecordSets
Scope: the whole account — the stack "manages endpoint DNS estate-wide"

<span class="t-dim">-- Broad on purpose. Broad is how "manage records" becomes "unpublish a VPC's private DNS".</span>` },
              { name: "Recent activity (CloudTrail)", body: `Fri 18:03:41   ec2:ModifyVpcEndpoint   vpce-rds-isolated              PrivateDnsEnabled: true → false
Fri 18:03:41   ec2:ModifyVpcEndpoint   vpce-secretsmanager-isolated   PrivateDnsEnabled: true → false
Fri 18:03:42   ec2:ModifyVpcEndpoint   vpce-s3-isolated               (gateway endpoint — no private DNS, no change)

<span class="t-dim">-- The stack flipped every endpoint it adopted. Two of them had private DNS, and both went dark in the same second — payments noticed one of them.</span>` }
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
              { name: "bastion-hub (vpc-hub)", body: `<span class="t-prompt">[bastion-hub ~]$</span> dig +short prod-db.abc123.us-east-1.rds.amazonaws.com
10.0.2.10
10.0.2.11
10.0.2.12

<span class="t-prompt">[bastion-hub ~]$</span> nc -zv prod-db.abc123.us-east-1.rds.amazonaws.com 5432
Connection to prod-db.abc123.us-east-1.rds.amazonaws.com 5432 port [tcp/postgresql] succeeded!

<span class="t-dim">-- The hub gets endpoint ENI addresses and connects. Private DNS is on here.</span>` },
              { name: "payments-1 (vpc-isolated, via SSM)", body: `<span class="t-prompt">[ssm:payments-1 ~]$</span> dig +short prod-db.abc123.us-east-1.rds.amazonaws.com
10.20.4.15

<span class="t-prompt">[ssm:payments-1 ~]$</span> nc -zv -w 3 prod-db.abc123.us-east-1.rds.amazonaws.com 5432
nc: connect to 10.20.4.15 port 5432 (tcp) timed out: Operation now in progress

<span class="t-dim">-- Same question, different room, different answer: 10.20.4.15 is the instance's own address inside vpc-shared-db. This VPC has no route to 10.20.0.0/16 and never will.</span>` },
              { name: "endpoint compare", body: `<span class="t-prompt">$</span> aws ec2 describe-vpc-endpoints \
    --vpc-endpoint-ids vpce-rds-isolated vpce-rds-hub \
    --query "VpcEndpoints[].{Id:VpcEndpointId,Service:ServiceName,Vpc:VpcId,PrivateDns:PrivateDnsEnabled}"
[
  { "Id": "vpce-rds-isolated", "Service": "com.amazonaws.us-east-1.rds", "Vpc": "vpc-isolated", "PrivateDns": <span class="t-bad">false</span> },
  { "Id": "vpce-rds-hub",      "Service": "com.amazonaws.us-east-1.rds", "Vpc": "vpc-hub",      "PrivateDns": <span class="t-ok">true</span> }
]

<span class="t-dim">-- Two endpoints, one service, one boolean — set differently on Friday at 18:03.</span>` }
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
      prompt: "The hub jumpbox resolves the database name and connects; the payments tasks in vpc-isolated time out on the same name. What happened?",
      options: [
        {
          text: "The RDS security group started blocking the payments subnet.",
          ok: false,
          why: "Both VPCs reach the database through the same endpoint security group, and the flow logs show zero REJECTs — not one. The packets aren't being refused; they're being sent to an address this VPC has no route to."
        },
        {
          text: "The RDS instance is degraded — restarting or failing over.",
          ok: false,
          why: "It's been Available all weekend with a flat 41 connections — every one from the hub, all night long. Dead databases don't take connections."
        },
        {
          text: "Friday's central-DNS apply switched private DNS off on the isolated VPC's endpoint — the hostname now resolves to the instance's own address, which vpc-isolated has no route to.",
          ok: true,
          why: "Right. private_dns_enabled = false unpublishes the *.rds.amazonaws.com private answer for vpc-isolated, so Resolver falls back to the public Route 53 answer: 10.20.4.15, the instance's own address inside vpc-shared-db. vpc-isolated has no route to that CIDR — and can't, by compliance design. The hub's endpoint kept its private DNS (the stack doesn't manage it), so the hub still gets 10.0.2.x. Same hostname, two answers: the record moved, the packets followed."
        },
        {
          text: "The payments app has a stale connection string pointing at the wrong endpoint.",
          ok: false,
          why: "The app resolves exactly the name it's supposed to — and that name gives two different answers on two sides of the network. The string didn't change; what it resolves to did."
        }
      ],
      hints: [
        "The terminal has one session in the hub and one inside vpc-isolated. Run the same query in both — same name, different answers.",
        "One endpoint says true, one says false, and a CloudTrail event from Friday tells you who set the false. Read all three."
      ]
    },
    {
      id: "change",
      kind: "steps",
      label: "Lock 2 · Change",
      title: "Fix it",
      intro: "Restore the private answer for vpc-isolated — without recreating anything, without breaking compliance, and without undoing the fix on next Friday's apply.",
      stages: [
        {
          prompt: "Which single change restores the private answer?",
          options: [
            {
              text: "aws ec2 modify-vpc-endpoint --vpc-endpoint-id vpce-rds-isolated --private-dns-enabled",
              ok: true,
              why: "One flag, one call. The endpoint re-publishes its private DNS to vpc-isolated, and Route 53 Resolver starts answering *.rds.amazonaws.com with the endpoint ENI IPs again. Nothing is recreated, nothing else moves.",
              output: `<span class="t-prompt">$</span> aws ec2 modify-vpc-endpoint \
    --vpc-endpoint-id vpce-rds-isolated \
    --private-dns-enabled
{
    "Return": true
}

<span class="t-dim">-- seconds later: Resolver re-attaches the service's private DNS to vpc-isolated</span>`
            },
            {
              text: "Create a Route 53 private hosted zone for rds.amazonaws.com yourself and add the records by hand.",
              ok: false,
              why: "The private DNS for AWS service names is endpoint-owned: the endpoint maintains the records as its ENIs change. Hand-made records work tonight and rot silently — and you'd be fighting the endpoint for its own name. Fix the flag, not the zone."
            },
            {
              text: "Add a NAT gateway to vpc-isolated so it can reach the address it's resolving.",
              ok: false,
              why: "You'd spend money to break compliance: this VPC is interface-endpoints-only by signed-off design, and the address it's resolving is a private IP in another VPC — a NAT gateway routes you to the internet, not to vpc-shared-db. Damage."
            }
          ]
        },
        {
          prompt: "The flag is back on. What proves the record is endpoint-owned again — and keeps Friday from repeating?",
          options: [
            {
              text: "Confirm the record reappeared on its own, then fix the drift in Terraform so the next apply doesn't flip it back.",
              ok: true,
              why: "The rds.amazonaws.com answer came back without you writing a single record — that's the endpoint doing its job. But the stack's config still says private_dns_enabled = false; the next apply flips it again. Correct the config (or import the endpoint), and plan until it shows no changes.",
              output: `<span class="t-prompt">[ssm:payments-1 ~]$</span> dig +short prod-db.abc123.us-east-1.rds.amazonaws.com
10.30.1.10
10.30.2.10
10.30.3.10

<span class="t-prompt">$</span> cd central-dns && vim endpoints.tf
<span class="t-dim"># endpoints managed by this stack must carry private_dns_enabled = true</span>
<span class="t-prompt">$</span> terraform plan
No changes. Your infrastructure matches the configuration.`
            },
            {
              text: "Hand-write the A records in a hosted zone you control, in case the flag flips off again.",
              ok: false,
              why: "You'd be papering over the next incident in advance. The endpoint owns these records; the fix for the flipping is to stop the flip, not to duplicate the DNS."
            },
            {
              text: "Nothing further — the endpoint is fixed; close the ticket and get back to the queue.",
              ok: false,
              why: "The stack still believes private DNS is off, and it applies every Friday. Without drift correction you're on a seven-day timer for the same outage."
            }
          ]
        }
      ],
      hints: [
        "One boolean separates the two VPCs. The console shows it on both endpoints; the CLI prints it side by side in the third session.",
        "The record came back on its own the moment you flipped the flag — that's what endpoint-owned means. Now ask what the stack believes."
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
          prompt: "What proves resolution is fixed, from the side that broke?",
          options: [
            {
              text: "dig from the bastion in vpc-hub — it should still return 10.0.2.x.",
              ok: false,
              why: "The hub never broke. That's the control, not the proof."
            },
            {
              text: "The console shows the endpoint as Available.",
              ok: false,
              why: "It showed Available all weekend — including while every payment connection died. Resource status never proved a data path."
            },
            {
              text: "dig from a payments host in vpc-isolated — the answer must be endpoint ENI addresses in 10.30.x.",
              ok: true,
              why: "Ask from the VPC that was broken, get the private answer it was missing all weekend.",
              output: `<span class="t-prompt">[ssm:payments-1 ~]$</span> dig +short prod-db.abc123.us-east-1.rds.amazonaws.com
10.30.1.10
10.30.2.10
10.30.3.10

<span class="t-dim">-- endpoint ENI IPs, in this VPC's own subnets. The private answer is back.</span>`
            }
          ]
        },
        {
          prompt: "Resolution is back. What proves the connection?",
          options: [
            {
              text: "Reboot the payments tasks so they re-resolve, then trust the console.",
              ok: false,
              why: "The addresses weren't stale, they were wrong — every attempt re-resolves anyway. Restarts are not tests."
            },
            {
              text: "The app's error-rate alarm has stopped firing.",
              ok: false,
              why: "A stopped alarm describes the absence of noise, not the presence of a working path. Prove the path, then let the alarm follow."
            },
            {
              text: "nc -zv on 5432 from the isolated subnet, then the app's own health check.",
              ok: true,
              why: "Name to address, address to socket, socket to application: the whole path that was broken, walked end to end.",
              output: `<span class="t-prompt">[ssm:payments-1 ~]$</span> nc -zv prod-db.abc123.us-east-1.rds.amazonaws.com 5432
Connection to prod-db.abc123.us-east-1.rds.amazonaws.com 5432 port [tcp/postgresql] succeeded!

<span class="t-prompt">[ssm:payments-1 ~]$</span> curl -s -o /dev/null -w "%{http_code}" http://localhost:8080/health
<span class="t-ok">200</span>`
            }
          ]
        },
        {
          prompt: "Which result closes the incident?",
          options: [
            {
              text: "Payments health returns 200, observed from the hub's monitoring vantage.",
              ok: false,
              why: "The hub was fine all night — it's the wrong vantage. Prove it from the isolated subnet, where it broke."
            },
            {
              text: "The database's connection count is climbing again.",
              ok: false,
              why: "Aggregate counts include the hub's connections, which never stopped. Averages hid this incident all weekend; don't close on one."
            },
            {
              text: "From vpc-isolated: dig returns the endpoint ENIs, 5432 connects, the payments health check returns 200 — and the hub's behavior is unchanged.",
              ok: true,
              why: "The full path from the failing side, plus the control that never broke. That's what you show at standup. Lock open.",
              output: `<span class="t-dim">(vpc-isolated, payments-1)</span>
dig prod-db…  → 10.30.1.10, 10.30.2.10, 10.30.3.10   <span class="t-ok">endpoint ENIs</span>
nc -zv … 5432 → succeeded
GET /health   → <span class="t-ok">200</span>
<span class="t-dim">(vpc-hub, bastion)</span>   dig prod-db… → 10.0.2.10…   nc 5432 → succeeded   <span class="t-dim">unchanged all night</span>`
            }
          ]
        }
      ],
      hints: [
        "CloudShell has a session inside vpc-isolated — start there, not at the bastion.",
        "Resolution is half the proof. The other half is a TCP connection on 5432 from the same host.",
        "Close on the failing side's evidence, with the hub as the control — not the other way round."
      ]
    }
  ],
  debrief: {
    happened: "Friday 18:03 the central-dns Terraform stack adopted vpc-isolated's RDS interface endpoint and set private_dns_enabled = false — the plan's whole comment was “central DNS will own records now”. But AWS service DNS names aren't records the stack owns: with private DNS off, the endpoint stopped publishing the private *.rds.amazonaws.com answer to vpc-isolated, and Resolver fell back to the public Route 53 answer — the instance's own address inside vpc-shared-db. vpc-isolated has no route to that CIDR (and can't, by compliance design), so every payment connection became a TCP timeout with zero ACCEPTs and zero REJECTs. The hub's endpoint isn't managed by the stack, kept its private DNS, and kept working: a silent split-brain.",
    fix: "One flag back on: aws ec2 modify-vpc-endpoint --vpc-endpoint-id vpce-rds-isolated --private-dns-enabled. The endpoint re-publishes its private DNS, Resolver answers the hostname with the endpoint ENIs again, and no records get written by hand. Then fix the drift: correct the central-dns config (or import the endpoint) and plan to zero — otherwise the next apply flips it back on a seven-day timer. Prove it from the failing side: dig returns 10.30.x, 5432 connects, the payments health check returns 200, and the hub is unchanged.",
    prevent: "Private DNS on an interface endpoint is part of a VPC's connectivity contract — treat flipping it as a breaking change and test from the VPC that depends on it. Gate infrastructure applies on plan reviews that diff every attribute, not just creates and destroys; scope the stack's role to the resources it truly owns; and watch Route 53 Resolver query logs for isolated VPCs — a public answer where a private one belongs is this incident's fingerprint, visible hours before anyone pages.",
    links: [
      { label: "Private DNS for interface endpoints", url: "https://docs.aws.amazon.com/vpc/latest/privatelink/private-dns.html" },
      { label: "Interface endpoints (AWS PrivateLink)", url: "https://docs.aws.amazon.com/vpc/latest/privatelink/interface-endpoints.html" },
      { label: "Route 53 Resolver query logging", url: "https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resolver-query-logs.html" }
    ]
  }
});

/* ============================================================
   ROOM 3 — Inspection rollout: asymmetric hairpin at AWS Network Firewall
   ============================================================ */
GAME.awsRooms.push({
  id: "aws-hairpin",
  num: 3,
  name: "The Hairpin",
  topic: "VPC routing · AWS Network Firewall · asymmetric flow",
  difficulty: "Hard",
  par: 480,
  runHint: "Follow one packet in and the reply out. Do they take the same door?",
  briefing: [
    "00:21. At 23:47 the inspection rollout repointed vpc-prod's default routes at the new AWS Network Firewall, fw-central. At 00:02 the first customer tickets arrived: api.contoso.com times out.",
    "vm-edge, the public API host, kept its Elastic IP. From inside the VPC the API answers fine — every internal dashboard green. From the internet: nothing, since 23:47.",
    "Sanjay from network engineering: “The firewall is READY and the rules all migrated. I checked twice.”",
    "Marta messages: “Something answers from inside and sulks from outside. Follow one packet in and its reply out — do they take the same door? Find it, fix it without bypassing the inspection, and prove both doors.”"
  ],
  portal: {
    home: `AWS account: 412345678901 · Contoso Cloud — AWS side · us-east-1
Resources: 37 · <span class="t-bad">1 active alarm: api.contoso.com — external availability (since 00:02)</span>

<span class="t-dim">-- Pick a resource on the left. Clues and dead ends both live in here.</span>`,
    alert: { title: "api.contoso.com — timeouts from internet clients", detail: "External checks fail TCP 443 to 3.33.128.44. Internal checks (inside the VPC) pass.", time: "fired 00:02 · CloudWatch Synthetics canary" },
    resources: [
      {
        name: "fw-central",
        kind: "Network Firewall",
        icon: "&#128293;",
        group: "inspection",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Firewall          fw-central
State             <span class="t-ok">READY</span>
Endpoint          vpce-09f2c7e8d1a4b3c65 (2 AZs)
Policy            fw-policy-prod
Created           2026-11-30 · deployed tonight 23:41

<span class="t-dim">-- The firewall has been healthy all night. Healthy firewalls still drop things — that's the job.</span>` },
              { name: "CloudTrail events", body: `23:41   CreateFirewall            net-eng   fw-central
23:43   AssociateFirewallPolicy   net-eng   fw-policy-prod
(no writes since 23:43)

<span class="t-dim">-- Every write tonight is a write to the firewall itself. The 23:47 writes live somewhere else — in the route tables' own history.</span>` },
              { name: "Tags", body: `env        prod
workload   inspection
owner      net-eng
region     us-east-1` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Stateful rule groups", body: `fw-egress-domains (alert/pass)   allow http/https to the approved domain list
fw-drop-default  (drop)           drop ip any any -> any any (msg:"blocked by default")

<span class="t-dim">-- Suricata stateful rules: the engine tracks every TCP conversation it sees start. Packets belonging to no conversation get dropped — by design, not by accident.</span>` },
              { name: "Firewall logging", body: `Log group /aws/network-firewall/fw-central — stateful engine, last hour:

DROP  10.0.1.10:443 → 3.98.112.204:51442   TCP   <span class="t-bad">SYN-ACK with no matching flow (asymmetric)</span>   ×2,341
DROP  10.0.1.10:443 → 52.94.236.7:51290    TCP   <span class="t-bad">SYN-ACK with no matching flow (asymmetric)</span>   ×1,688

<span class="t-dim">-- The engine names its confusion: answers to conversations it never heard begin. Every dropped packet is a reply, never an opening.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Throughput", kql: "fields @timestamp, @message, event.alert.action | filter @message like /asymmetric/ | stats count() as drops by bin(5m)", body: `Firewall throughput, last 30 minutes:
  packets received from workload subnets   4,029/s   <span class="t-bad">— all SYN-ACK, one direction</span>
  flows established (public subnet)       <span class="t-bad">0</span>
  flows established (private subnets)     912/s     <span class="t-ok">complete conversations</span>

<span class="t-dim">-- One door, one direction, no conversations from the public subnet. A stateful engine doesn't serve flows that arrive half-finished.</span>` }
            ]
          }
        ]
      },
      {
        name: "rtb-pub",
        kind: "Route table",
        icon: "&#128710;&#65039;",
        group: "vpc-prod",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Route table rtb-pub (rtb-0c91d2e3f4a5b6c78)
Associated with:  subnet-pub-a (10.0.1.0/24), subnet-pub-b (10.0.2.0/24)` },
              { name: "CloudTrail events", body: `23:47:12   CreateRoute   net-eng   rtb-0c91d2e3f4a5b6c78
           "inspection rollout phase 1 — repoint 0.0.0.0/0"
           0.0.0.0/0: igw-0e9f2a3b4c5d6e7f1 → vpce-09f2c7e8d1a4b3c65

<span class="t-dim">-- The smoking gun, timestamped. Before 23:47 this default route pointed at the internet gateway.</span>` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Routes", body: `Destination      Target
10.0.0.0/16      local
0.0.0.0/0        <span class="t-bad">vpce-09f2c7e8d1a4b3c65 (Network Firewall endpoint ENI)</span>   <span class="t-warn">— changed 23:47</span>

<span class="t-dim">-- The public subnet's own route table now sends its egress to the firewall: every packet it transmits, replies included. Inbound from the internet doesn't take this table — it enters through the internet gateway beside it.</span>` }
            ]
          }
        ]
      },
      {
        name: "rtb-inspection",
        kind: "Route table",
        icon: "&#128710;&#65039;",
        group: "vpc-prod",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Route table rtb-inspection (rtb-0d82e3f4a5b6c789)
Associated with:  subnet-fw-a (10.0.99.0/24) — the firewall endpoint's subnet` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Routes", body: `Destination      Target
10.0.0.0/16      local
0.0.0.0/0        igw-0e9f2a3b4c5d6e7f1 (internet gateway)

<span class="t-dim">-- The firewall subnet's egress goes to the internet gateway. Traffic that enters the firewall must leave it — the firewall has a back door by design.</span>` }
            ]
          }
        ]
      },
      {
        name: "vm-edge",
        kind: "EC2 instance",
        icon: "&#128421;&#65039;",
        group: "vpc-prod",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Instance          vm-edge (i-0e7c92a4f61b8d3aa)
State             <span class="t-ok">running</span> (up 41 days)
Instance type     c6i.xlarge
Subnet            subnet-pub-a (10.0.1.0/24) — route table rtb-pub
Public IP         Elastic IP 3.33.128.44 (attached, unchanged)
Security group    sg-vm-edge — 443 from 0.0.0.0/0, no deny rules

<span class="t-dim">-- The EIP never moved. The app is up. The VM being fine is why nobody noticed for two hours.</span>` },
              { name: "CloudTrail events", body: `(no events in the last 24 hours)` },
              { name: "Tags", body: `env        prod
workload   payments-api
owner      app-team
region     us-east-1` }
            ]
          },
          {
            section: "Settings",
            items: [
              { name: "Networking", body: `ENI               eth0 — 10.0.1.10 (eni-0c91a2b3c4d5e6f78)
Subnet            subnet-pub-a — auto-assign public IP: no (uses the EIP)
NACL              nacl-pub-a: allow all inbound, allow all outbound — unchanged since 2024

<span class="t-dim">-- Nothing at the instance's edge refuses anything. The refusals happen a hop away, and they're logged by name.</span>` }
            ]
          },
          {
            section: "Monitoring",
            items: [
              { name: "Metrics", body: `Inbound SYN rate from internet        2,341/min — <span class="t-ok">arriving</span>
Half-open connections (no ACK)       <span class="t-bad">all of them, since 00:02</span>
Connections from inside the VPC      all complete — 200s

<span class="t-dim">-- The instance receives visitors from two doors. Only one of them gets answers.</span>` }
            ]
          }
        ]
      },
      {
        name: "eip-edge",
        kind: "Elastic IP",
        icon: "&#128236;",
        group: "vpc-prod",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `Elastic IP          3.33.128.44 (eipalloc-0f31d8a9c2b4e6f17)
Allocation          static — allocated 2026-02
Associated with      eni-0c91a2b3c4d5e6f78 / i-0e7c92a4f61b8d3aa (vm-edge)

<span class="t-dim">-- Attached to the same instance it has served since February. The address didn't move; the map under it did.</span>` },
              { name: "CloudTrail events", body: `(no events on this allocation tonight — including the inspection window)

<span class="t-dim">-- Not one API call touched this address. Whatever 23:47 changed, it wasn't the address.</span>` },
              { name: "Tags", body: `env        prod
workload   payments-api
owner      app-team
region     us-east-1` }
            ]
          }
        ]
      },
      {
        name: "vpc-prod",
        kind: "VPC",
        icon: "&#127968;",
        group: "network",
        menu: [
          {
            section: "General",
            items: [
              { name: "Overview", body: `VPC                    vpc-prod (10.0.0.0/16)
Internet gateway       igw-0e9f2a3b4c5d6e7f1 — attached, healthy
Subnets:
  subnet-pub-a    10.0.1.0/24    public    — rtb-pub          <span class="t-warn">0/0 → firewall endpoint (changed 23:47)</span>
  subnet-pub-b    10.0.2.0/24    public    — rtb-pub          <span class="t-warn">0/0 → firewall endpoint (changed 23:47)</span>
  subnet-priv-a   10.0.11.0/24   private   — rtb-priv-a        0/0 → firewall endpoint
  subnet-priv-b   10.0.12.0/24   private   — rtb-priv-b        0/0 → firewall endpoint
  subnet-fw-a     10.0.99.0/24   firewall  — rtb-inspection    0/0 → igw-0e9f

<span class="t-dim">-- An internet gateway, still attached, still healthy — and two subnets whose whole point is being public, now routed like they aren't.</span>` },
              { name: "CloudTrail events", body: `(no writes to the VPC itself tonight)` }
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
              { name: "external vantage", body: `<span class="t-prompt">$</span> curl -m 5 -v https://api.contoso.com/health
* Host api.contoso.com:443 was resolved.
*   Trying 3.33.128.44:443...
<span class="t-bad">curl: (28) Failed to connect to api.contoso.com port 443 after 5001 ms: Timeout was reached</span>

<span class="t-dim">-- The TCP handshake never completes: the SYN arrives at the host, the SYN-ACK never makes it back. From out here it looks like the server is down. It isn't.</span>` },
              { name: "internal vantage (subnet-priv-a)", body: `<span class="t-prompt">[ssm:vm-internal ~]$</span> curl -m 5 -s -o /dev/null -w "%{http_code}" https://api.contoso.com/health
<span class="t-ok">200</span>

<span class="t-dim">-- From the private subnet both legs ride the firewall route: through it, answered, back through it. Symmetric, inspected, green — which is exactly why the dashboards lied.</span>` },
              { name: "on the host (vm-edge, via SSM)", body: `<span class="t-prompt">[ssm:vm-edge ~]$</span> sudo tcpdump -i eth0 -c 4 -q 'tcp[tcpflags] & (tcp-syn|tcp-ack) != 0'
listening on eth0, link-type EN10MB
00:41:02  SYN       3.98.112.204.51442 → 10.0.1.10.443    <span class="t-ok">in</span>
00:41:02  SYN-ACK   10.0.1.10.443 → 3.98.112.204.51442    <span class="t-bad">out</span>
00:41:03  SYN       52.94.236.7.51290 → 10.0.1.10.443     <span class="t-ok">in</span>
00:41:03  SYN-ACK   10.0.1.10.443 → 52.94.236.7.51290     <span class="t-bad">out</span>

<span class="t-prompt">[ssm:vm-edge ~]$</span> ip route get 52.94.236.7
52.94.236.7 via 10.0.1.1 dev eth0
<span class="t-dim">-- 10.0.1.1 is the subnet router; the subnet's route table sends 0/0 → firewall endpoint, not igw-0e9f</span>

<span class="t-dim">-- The SYNs arrive. The SYN-ACKs leave. They don't leave the way the SYNs came in — and the subnet's route table decides which door the replies take.</span>` }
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
      prompt: "api.contoso.com answers from inside the VPC but times out from the internet. vm-edge is healthy and even receives the SYNs. What is the cause?",
      options: [
        {
          text: "The public subnet's default route was repointed at the firewall at 23:47, but inbound still enters via the internet gateway — replies die at the stateful engine as unknown half-flows.",
          ok: true,
          why: "Right. The SYNs take the old door (internet → IGW → instance); the SYN-ACKs take the new route (subnet → firewall endpoint). fw-central never saw the SYNs, so its stateful engine drops every reply as a flow it doesn't know — asymmetric by construction. Internal callers enter and leave through the firewall, symmetric and green, which is why the dashboards said fine."
        },
        {
          text: "The public subnet's NACL is blocking return traffic to internet clients.",
          ok: false,
          why: "nacl-pub-a allows all inbound and outbound and hasn't been touched since 2024 — and internal callers work through the same NACL. The drops aren't at the subnet edge; they're logged, by name, at the firewall."
        },
        {
          text: "The Elastic IP was moved during the rollout and now belongs to nobody.",
          ok: false,
          why: "eipalloc-0f31 is still associated with vm-edge's ENI, and tcpdump on the host shows internet SYNs arriving on eth0 all night. The address answers; the handshake doesn't."
        },
        {
          text: "The API process crashed and vm-edge only looks healthy.",
          ok: false,
          why: "It serves internal callers 200s all night and replies to every SYN it receives. The app is the healthiest thing in this room — that's exactly the problem."
        }
      ],
      hints: [
        "Two callers, one address, one new route since 23:47. The host's tcpdump shows the SYNs arrive — follow the replies instead.",
        "The firewall's own logs name the packets it drops. What kind of packet is a SYN-ACK with no matching flow?"
      ]
    },
    {
      id: "change",
      kind: "steps",
      label: "Lock 2 · Change",
      title: "Fix it",
      intro: "Fix the routing without bypassing the inspection security approved. The design routes private subnets through fw-central; the public entry point is the exception.",
      stages: [
        {
          prompt: "What makes the flow symmetric again?",
          options: [
            {
              text: "Restore the public subnet's 0.0.0.0/0 route to the internet gateway; leave the private subnets on the firewall endpoint.",
              ok: true,
              why: "A host that receives traffic directly from an internet gateway must answer directly back through it. Private subnets keep their inspected egress; the public entry point keeps its direct one. Every flow is symmetric at the door it entered — and the inspection stays exactly where security put it.",
              output: `<span class="t-prompt">$</span> aws ec2 replace-route --route-table-id rtb-0c91d2e3f4a5b6c78 \\
    --destination-cidr-block 0.0.0.0/0 --gateway-id igw-0e9f2a3b4c5d6e7f1
{
    "Return": true
}

<span class="t-dim">-- subnet-pub-a/b: 0/0 → igw-0e9f (direct egress for the public entry point)</span>
<span class="t-dim">-- subnet-priv-a/b: 0/0 → firewall endpoint (unchanged — inspection stays)</span>`
            },
            {
              text: "Switch the firewall to stateless — disable the stateful engine or add a pass-any rule group — so it stops dropping the SYN-ACKs.",
              ok: false,
              why: "You'd fix the symptom by turning the inspection into expensive copper. A stateless firewall doesn't track conversations — that's not inspection, it's a wire with a bill. Damage."
            },
            {
              text: "Move the Elastic IP onto the firewall so all traffic enters through inspection.",
              ok: false,
              why: "That's a redesign with new endpoints and new failure modes, not a route fix — EIP juggling at 00:40 buys you a second incident. The route table is the problem; the route table is the fix."
            }
          ]
        },
        {
          prompt: "How do you apply the change correctly?",
          options: [
            {
              text: "Edit the specific route tables per subnet class — public back to the IGW, private kept on the firewall — then confirm each table's default route.",
              ok: true,
              why: "Route tables are per-subnet on purpose: public tables get the IGW default route back, private tables keep the endpoint. Confirm every table afterward, and add a line to the rollout runbook: public entry points keep direct IGW egress.",
              output: `<span class="t-prompt">$</span> aws ec2 describe-route-tables \\
    --filters "Name=route-table-id,Values=rtb-0c91d2e3f4a5b6c78 rtb-0e73a4b5c6d7e8f90 rtb-0f84b5c6d7e8f9a01 rtb-0d82e3f4a5b6c789"

rtb-pub          0.0.0.0/0 → igw-0e9f          <span class="t-ok">restored — direct egress</span>
rtb-priv-a       0.0.0.0/0 → vpce-0fw-central  <span class="t-ok">unchanged — inspection intact</span>
rtb-priv-b       0.0.0.0/0 → vpce-0fw-central  <span class="t-ok">unchanged — inspection intact</span>
rtb-inspection   0.0.0.0/0 → igw-0e9f          <span class="t-ok">unchanged — firewall egress intact</span>`
            },
            {
              text: "Edit the VPC main route table so every subnet inherits the fix at once.",
              ok: false,
              why: "The main table is the default for anything without an explicit association — blindly repointing it can drag new subnets, or the firewall's own subnet, onto the wrong door. Route by intent, per table, not by inheritance."
            },
            {
              text: "Repoint rtb-inspection's 0/0 at the firewall endpoint too, for consistency.",
              ok: false,
              why: "That's the firewall's own egress path — pointing it at itself is a loop with extra steps. Leave rtb-inspection alone."
            }
          ]
        }
      ],
      hints: [
        "The SYNs arrive through the internet gateway; check what the replies' next hop is now. Symmetry means: the door a packet enters by is the door its answer leaves through.",
        "Fix per table, then read all four default routes back. Two doors, two rules, four confirmations."
      ]
    },
    {
      id: "test",
      kind: "steps",
      label: "Lock 3 · Test",
      title: "Prove it",
      intro: "Sanjay wants his rollout proven — and Marta wants evidence the fix didn't quietly uninspect anything.",
      stages: [
        {
          prompt: "First proof: what do the firewall's logs say now?",
          options: [
            {
              text: "fw-central's state is READY in the console.",
              ok: false,
              why: "READY all night — including while it dropped four thousand half-flows an hour. State never proved a path."
            },
            {
              text: "The stateful engine now sees complete flows — SYN and SYN-ACK together — for the subnets it inspects, and the asymmetric drops have stopped.",
              ok: true,
              why: "The engine that named the failure now confirms the recovery: private-subnet conversations arrive whole, and the SYN-ACK-with-no-matching-flow drops are gone.",
              output: `<span class="t-dim">(fw-central, last 10 minutes)</span>
  inspected flows (subnet-priv-a/b):  SYN + SYN-ACK + ACK — complete sessions   1,912
  DROP  10.0.1.10:443 → internet   TCP SYN-ACK no matching flow              <span class="t-ok">0</span>`
            },
            {
              text: "The drop counter is zero — nothing is being dropped anymore.",
              ok: false,
              why: "Zero drops with zero inspected flows would mean the routes moved somewhere you didn't intend. Absence of drops isn't proof of inspection — read the flows, not just the counters."
            }
          ]
        },
        {
          prompt: "Now the customer path. What proves it?",
          options: [
            {
              text: "The internal check from subnet-priv-a still returns 200.",
              ok: false,
              why: "It returned 200 all night, straight through the outage. Control, not proof."
            },
            {
              text: "tcpdump on vm-edge shows SYNs still arriving — same as before.",
              ok: false,
              why: "SYNs arrived all through the outage too. What was missing was the other half of the conversation."
            },
            {
              text: "curl from the internet vantage to the EIP: TCP connects, TLS completes, HTTP 200 with the API's real body.",
              ok: true,
              why: "The exact path that broke — outside in, handshake first — walked end to end.",
              output: `<span class="t-prompt">$</span> curl -m 5 -sv https://api.contoso.com/health -o /dev/null 2>&1 | grep -E "Connected|SSL connection|HTTP/"
* Connected to api.contoso.com (3.33.128.44) port 443
<span class="t-ok">* SSL connection using TLSv1.3 / X25519</span>
<span class="t-ok">&lt; HTTP/2 200</span>`
            }
          ]
        },
        {
          prompt: "What confirms nothing else regressed?",
          options: [
            {
              text: "Nothing — customers are green, close it.",
              ok: false,
              why: "The rollout's promise was inspection. Green customers with uninspected private egress would be a silent security finding, not a closed incident."
            },
            {
              text: "The private subnets' traffic now goes direct to the IGW too, like the public one.",
              ok: false,
              why: "Then the rollout did a U-turn: private egress is supposed to be inspected. That isn't 'nothing regressed' — that's the security regression you were told to avoid."
            },
            {
              text: "Private subnets still traverse fw-central with logged flows, the public host answers the internet directly, and both paths return 200.",
              ok: true,
              why: "The original intent, verified end to end: inspected where designed, direct where required, green on both doors. Lock open.",
              output: `<span class="t-prompt">$</span> curl -m 5 -s -o /dev/null -w "%{http_code}" https://api.contoso.com/health
<span class="t-ok">200</span>   <span class="t-dim">(from the internet, via the EIP)</span>
<span class="t-prompt">[ssm:vm-internal ~]$</span> curl -m 5 -s -o /dev/null -w "%{http_code}" https://api.contoso.com/health
<span class="t-ok">200</span>   <span class="t-dim">(from subnet-priv-a, via fw-central)</span>

<span class="t-prompt">$</span> (fw-central logs, last 10 min)
  private-subnet flows inspected    1,912   <span class="t-ok">complete sessions</span>
  asymmetric drops                     0    <span class="t-ok">gone</span>`
            }
          ]
        }
      ],
      hints: [
        "Start with the logs that named the cause — the engine that dropped the SYN-ACKs is the one that should now see whole conversations.",
        "The path that broke came from outside. Prove it from outside, not from the subnet that worked all night.",
        "End by proving what the rollout promised: private egress still inspected, public egress direct — both doors, both greens."
      ]
    }
  ],
  debrief: {
    happened: "The 23:47 inspection rollout repointed every workload subnet's default route at fw-central — including the public subnets where vm-edge publishes the API on its own Elastic IP. Inbound traffic from the internet still enters the old way (IGW → instance), but vm-edge's replies followed the new route to the firewall endpoint. The stateful engine had never seen the SYNs, so it dropped every SYN-ACK as an unknown half-flow — asymmetric by construction, dropped by the thousand. Internal callers enter and leave through the firewall, symmetric and green, which is exactly why nobody noticed for two hours.",
    fix: "Route per door, not per habit: the public subnet's default route goes back to the internet gateway — a host that receives traffic directly from an IGW must answer directly through it — while the private subnets keep their inspected default route through fw-central. Apply per route table and read all four default routes back, then prove both directions: an internet curl through the EIP returning 200, firewall logs showing complete inspected flows for the private subnets, and the asymmetric drops gone.",
    prevent: "Repointing 0.0.0.0/0 is a per-subnet design decision, not a batch edit: before an inspection rollout, inventory every subnet hosting internet-facing workloads with Elastic IPs, and leave their egress on the IGW. After any route change, test from every traffic source — outside first, inside second — and alert on the firewall's own signature for this failure: SYN-ACK drops with no matching flow are asymmetric routing announcing itself in the logs.",
    links: [
      { label: "Route tables and AWS Network Firewall inspection", url: "https://docs.aws.amazon.com/network-firewall/latest/developerguide/routing.html" },
      { label: "VPC route tables", url: "https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Route_Tables.html" },
      { label: "AWS Network Firewall logging", url: "https://docs.aws.amazon.com/network-firewall/latest/developerguide/firewall-log-destinations.html" }
    ]
  }
});
