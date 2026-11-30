#!/usr/bin/env node
/**
 * Foreman OS — unattended standing-instruction check
 * ----------------------------------------------------
 * Runs on a GitHub Actions schedule, in YOUR OWN repo, using YOUR OWN
 * Cloudflare Worker as the only thing it talks to besides the Hugging Face
 * model files (downloaded once per run, from the public, free model hub —
 * no account, no API key, same model Foreman uses on-device in the browser).
 *
 * For each department that currently has standing instructions, this:
 *   1. Reads that department's standing instructions + a small snapshot of
 *      the business data (both pushed earlier by your Foreman tab via the
 *      "Sync standing instructions now" button).
 *   2. Asks the model to check the data against the instructions ONLY —
 *      not to invent anything, not to take any action, and to say plainly
 *      when nothing applies right now.
 *   3. Writes the result back to the same Worker, where your Foreman tab
 *      will pick it up next time it's open.
 *
 * It never writes to your business data directly — only to the small,
 * isolated Worker/KV store you deployed in Step 1 of the README. Nothing
 * here is shared with, or reachable by, anyone else's Foreman copy.
 */

const WORKER_URL = (process.env.FOREMAN_WORKER_URL || "").replace(/\/+$/, "");
const SECRET = process.env.FOREMAN_SECRET || "";
const MODEL_ID = "onnx-community/Qwen2.5-0.5B-Instruct";

function fail(msg) {
  console.error("[foreman-automation] " + msg);
  process.exit(1);
}

if (!WORKER_URL) fail("FOREMAN_WORKER_URL secret is not set on this repo.");
if (!SECRET) fail("FOREMAN_SECRET secret is not set on this repo.");

async function workerFetch(path, method, body) {
  const res = await fetch(WORKER_URL + path, {
    method,
    headers: Object.assign(
      { "X-Foreman-Secret": SECRET },
      body ? { "content-type": "application/json" } : {}
    ),
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    throw new Error(`${method} ${path} -> HTTP ${res.status}`);
  }
  return res.json();
}

function buildCheckPrompt(dept) {
  return [
    `You are ${dept.botName}, the ${dept.label} department assistant for this small business.`,
    `Nobody is asking you a question right now — this is a scheduled, unattended check-in.`,
    `Look at the business data below strictly in light of your standing instructions. Report ONLY what your standing instructions tell you to watch for.`,
    `If nothing in the data triggers any standing instruction right now, respond with exactly: Nothing to flag right now.`,
    `Do not invent any data not shown below. Do not claim to have taken any action — you only produce a note for the owner to review.`,
    ``,
    `BUSINESS DATA:`,
    dept.businessContext,
    ``,
    `YOUR STANDING INSTRUCTIONS:`,
    dept.instructions.map((i) => `- ${i}`).join("\n"),
    ``,
    `Respond in under 80 words.`,
  ].join("\n");
}

async function main() {
  console.log("[foreman-automation] Reading synced standing instructions...");
  const sync = await workerFetch("/sync", "GET");
  const deptIds = Object.keys(sync.departments || {});

  if (!deptIds.length) {
    console.log("[foreman-automation] Nothing synced yet (no standing instructions, or 'Sync now' hasn't been clicked). Nothing to do.");
    return;
  }

  console.log(`[foreman-automation] Loading the free on-device model (${MODEL_ID})... this can take a minute on first run.`);
  const { pipeline } = await import("@huggingface/transformers");
  const pipe = await pipeline("text-generation", MODEL_ID, { dtype: "q4" });

  const resultsPayload = { generatedAt: new Date().toISOString(), departments: {} };

  for (const deptId of deptIds) {
    const dept = sync.departments[deptId];
    if (!dept.instructions || !dept.instructions.length) continue;
    console.log(`[foreman-automation] Checking ${dept.label} (${dept.botName})...`);
    const prompt = buildCheckPrompt(dept);
    const out = await pipe([{ role: "user", content: prompt }], {
      max_new_tokens: 120,
      do_sample: true,
      temperature: 0.4,
    });
    const gen = out && out[0] && out[0].generated_text;
    let text = "";
    if (Array.isArray(gen)) {
      const last = gen[gen.length - 1];
      text = last && typeof last.content === "string" ? last.content.trim() : String(gen).trim();
    } else {
      text = String(gen || "").trim();
    }
    console.log(`[foreman-automation]   -> ${text.slice(0, 100)}${text.length > 100 ? "..." : ""}`);
    resultsPayload.departments[deptId] = [
      {
        id: `${deptId}-${Date.now().toString(36)}`,
        text,
        generatedAt: new Date().toISOString(),
      },
    ];
  }

  await workerFetch("/results", "PUT", resultsPayload);
  console.log("[foreman-automation] Done — results written back for your Foreman tab to pick up.");
}

main().catch((e) => fail(e && e.message ? e.message : String(e)));
