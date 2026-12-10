#!/usr/bin/env node
/* Structural validator for Cloud Escape room content.
   Usage: node /tmp/validate-rooms.js <repo> */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const repo = process.argv[2] || "/Users/uitterdijk/Documents/Repos/escaperoom";
const files = ["js/rooms.js", "js/rooms-1.js", "js/rooms-2.js", "js/aws-rooms-1.js", "js/aws-rooms-2.js"];

const ctx = vm.createContext({ console });
for (const f of files) {
  const p = path.join(repo, f);
  if (!fs.existsSync(p)) { console.log(`SKIP (missing): ${f}`); continue; }
  try {
    vm.runInContext(fs.readFileSync(p, "utf8"), ctx, { filename: f });
  } catch (e) {
    console.log(`SYNTAX/LOAD ERROR in ${f}: ${e.message}`); process.exit(1);
  }
}
const GAME = vm.runInContext("GAME", ctx);

let errors = 0;
const err = (roomId, msg) => { console.log(`  ✗ ${roomId}: ${msg}`); errors++; };

function checkRooms(list, prov) {
  if (!list.length) { console.log(`✗ ${prov}: no rooms loaded`); errors++; return; }
  for (const r of list) {
    const id = `${prov}:${r.id}`;
    const needs = ["id","num","name","topic","difficulty","par","runHint","briefing","portal","locks","debrief"];
    for (const k of needs) if (r[k] == null) err(id, `missing field ${k}`);
    if (!Array.isArray(r.briefing) || r.briefing.length < 3) err(id, "briefing needs 3+ entries");
    if (typeof r.runHint !== "string" || !r.runHint) err(id, "runHint empty");
    const p = r.portal || {};
    for (const k of ["home","alert","resources"]) if (p[k] == null) err(id, `portal missing ${k}`);
    if (p.alert) for (const k of ["title","detail","time"]) if (!p.alert[k]) err(id, `portal.alert missing ${k}`);
    if (p.home && /root cause|the (problem|cause) is/i.test(p.home)) err(id, "portal.home pre-solves the mystery");
    const kinds = [];
    (p.resources || []).forEach((res, i) => {
      for (const k of ["name","kind","icon","menu"]) if (res[k] == null) err(id, `resource ${i} (${res.name||"?"}) missing ${k}`);
      kinds.push(res.kind);
      if (res.menu) res.menu.forEach((sec, si) => {
        if (!sec.section || !Array.isArray(sec.items) || !sec.items.length) err(id, `resource ${res.name} menu[${si}] malformed`);
        (sec.items||[]).forEach((it, ii) => {
          if (!it.name || it.body == null) err(id, `${res.name} menu ${sec.section}[${ii}] missing name/body`);
          if (it.kql && typeof it.kql !== "string") err(id, `${res.name} ${it.name} kql not a string`);
        });
      });
    });
    if (p.resources && p.resources.length) {
      if (!p.resources.some(x => x.kind === "Terminal")) console.log(`  note: ${id} has no CloudShell terminal resource`);
    }
    if (r.locks?.length !== 3) err(id, `expected 3 locks, got ${r.locks?.length}`);
    r.locks?.forEach((lock, li) => {
      if (lock.kind === "choice") {
        if (lock.options?.length < 3) err(id, `lock ${li} (choice) needs 3-4 options`);
        const oks = (lock.options||[]).filter(o => o.ok).length;
        if (oks !== 1) err(id, `lock ${li} (choice) has ${oks} ok:true options (need 1)`);
        if (!Array.isArray(lock.hints) || lock.hints.length !== 2) err(id, `lock ${li} (choice) needs 2 hints`);
      } else if (lock.kind === "steps") {
        if (!lock.stages?.length) err(id, `lock ${li} (steps) has no stages`);
        if (!Array.isArray(lock.hints) || lock.hints.length !== lock.stages?.length) err(id, `lock ${li} (steps) hints (${lock.hints?.length}) != stages (${lock.stages?.length})`);
        lock.stages?.forEach((st, si) => {
          if (!st.prompt) err(id, `lock ${li} stage ${si} missing prompt`);
          if (st.options?.length < 3) err(id, `lock ${li} stage ${si} needs 3 options`);
          const oks = (st.options||[]).filter(o => o.ok).length;
          if (oks !== 1) err(id, `lock ${li} stage ${si} has ${oks} ok:true options (need 1)`);
        });
      } else err(id, `lock ${li} unknown kind ${lock.kind}`);
      (lock.kind === "choice" ? lock.options : lock.stages?.flatMap(s => s.options) || [])
        .forEach(o => { if (o.text == null || o.why == null) err(id, `lock ${li} option missing text/why`); });
    });
    const db = r.debrief || {};
    for (const k of ["happened","fix","prevent"]) if (!db[k]) err(id, `debrief missing ${k}`);
    if (!Array.isArray(db.links) || db.links.length < 3) err(id, "debrief needs 3 links");
    db.links?.forEach(l => {
      if (!/^https:\/\/(docs\.aws\.amazon\.com|learn\.microsoft\.com|docs\.microsoft\.com|aws\.amazon\.com|aka\.ms)/.test(l.url||"")) err(id, `debrief link not a docs URL: ${l.url}`);
      if (!l.label) err(id, "debrief link missing label");
    });
    console.log(`  ${prov} room ${r.num} "${r.name}" — ${kinds.length} resources, ok${errors ? "" : ""}`);
  }
}

console.log("Azure rooms:");
checkRooms(GAME.rooms, "azure");
console.log("AWS rooms:");
checkRooms(GAME.awsRooms, "aws");
console.log(errors ? `\n${errors} problem(s) found` : "\nAll rooms valid ✓");
process.exit(errors ? 1 : 0);
