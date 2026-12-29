import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";
import next from "next";
import { checkDesk } from "./desk-e2e.mjs";

const deployed = process.env.KATHA_E2E_URL;
if (deployed && new URL(deployed).protocol !== "https:") throw Error("Use an HTTPS deployment");
const live = !!deployed || process.argv.includes("--live");
if (!live) process.env.SARVAM_API_KEY = "";
// Always isolate test clubs from shared deployment data.
process.env.UPSTASH_REDIS_REST_URL = "";
process.env.UPSTASH_REDIS_REST_TOKEN = "";
process.env.KV_REST_API_TOKEN = "";
process.env.KV_REST_API_URL = "";
let server, app, url;
if (deployed) {
  url = new URL(deployed).origin;
} else {
  app = next({dev:false,hostname:"127.0.0.1"});
  await app.prepare();
  server = createServer(app.getRequestHandler());
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  url = "http://127.0.0.1:" + server.address().port;
}
let browser;
try {
  const health = await (await fetch(url + "/api/health")).json();
  console.log("Server",url,"Redis",health.redis,"Catalog",health.catalogSize);
  assert.equal(health.sarvamConfigured, live);
  assert.equal(health.catalogSize,236);
  browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || "chrome", headless: true});
  const page = await browser.newPage({reducedMotion:"reduce",viewport: {width: 1440, height: 950}});
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(15000);
  await page.route("**/*", route => route.request().url().startsWith(url + "/") ?
    route.continue() : route.abort());
  const text = value => page.getByText(value, {exact:true}).first();
  const button = name => page.getByRole("button", { name }).first();
  const ask = async value => {
    const input = page.getByLabel("Challenge the hosts", {exact:true});
    await input.fill(value);
    const response = page.waitForResponse(r => r.url().endsWith("/api/barge-in"), {timeout:60000});
    await input.press("Enter");
    const res = await response;
    assert.equal(res.status(), 200);
    return res.json();
  };
  const audit = async () => {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.allSettled(document.getAnimations().filter(a =>
        a.effect?.getComputedTiming().endTime < 3000).map(a => a.finished));
    });
    await page.addScriptTag({path:createRequire(import.meta.url).resolve("axe-core/axe.min.js")});
    const issues = await page.evaluate(async () => (await window.axe.run()).violations
      .filter(v => ["serious","critical"].includes(v.impact))
      .map(v => [v.id, v.nodes.length, Array.from(new Set(v.nodes.map(n => n.failureSummary)))]));
    console.log("Serious or critical accessibility issues", JSON.stringify(issues));
    if (issues.length) errors.push(JSON.stringify(issues));
  };
  await Promise.all([page.waitForResponse(r => r.url().includes("/api/library/browse")), page.goto(url)]);
  if (!live || deployed) await audit();
  await page.locator("nav").getByText("Studio",{exact:true}).click();
  await button("Close guided tour").click();
  if (!await page.getByLabel("Challenge the hosts", {exact:true}).count()) {
    await page.locator("nav").getByText("Studio",{exact:true}).click();
  }
  console.log("Opened Studio");
  if (!live) {
    for (const value of ["purple zebras","I chose purple wallpaper because the kitchen window faces the garden and the light is lovely."]) {
      const result = await ask(value);
      assert.equal(result.prismScores,null);
      assert.equal(result.routingDirective,null);
      assert.ok(!result.citation);
    }
    await text("Ungraded").waitFor();
  }
  const result = await ask("A weaker king could use a peace treaty to buy time and build capacity against a rival.");
  console.log(result.responseMode, result.citation?.section, result.telemetry.map(t=>t.product+" "+t.status));
  assert.ok(result.citation?.quote.includes("Sandhi"));
  if (live) {
    assert.ok(result.prismScores && result.audioBase64);
    const playback = await page.evaluate(async ({audioBase64,audioMimeType}) => {
      const audio = new Audio("data:" + audioMimeType + ";base64," + audioBase64);
      await audio.play();
      audio.pause();
      return audio.duration;
    }, {audioBase64:result.audioBase64,audioMimeType:result.audioMimeType});
    assert.ok(playback>0);
    console.log("Reply duration", playback);
  } else assert.equal(result.prismScores,null);
  await text("Show in source").click();
  assert.equal(await page.locator("mark").innerText(),result.citation.quote);
  await button("Explain It Back").click();
  await page.getByLabel("Your explanation").fill("A weaker king can buy time to rebuild strength through a treaty.");
  await button("Check explanation").click();
  await button("Try again").waitFor({timeout:25000});
  assert.equal(await page.getByText("AI feedback",{exact:false}).count()>0,live);
  await button("Try again").click();
  assert.equal(await page.getByLabel("Your explanation").inputValue(),"");
  console.log("Source, recall and retry passed");
  if (live) {
    await checkDesk({page,browser,url,live,audit,clubs:deployed && health.redis==="ready"});
    const fixture = await browser.newPage();
    await fixture.setContent("<h1>A garden experiment</h1><p>Sunflowers need sunlight. Plant them in a sunny part of the garden.</p>");
    const buffer = await fixture.pdf();
    await fixture.close();
    const pending = page.waitForResponse(r => r.url().endsWith("/api/ingest"), {timeout:65000});
    await page.locator("input[type=file]").first().setInputFiles({name:"garden.pdf",mimeType:"application/pdf",buffer});
    const response = await pending;
    assert.equal(response.status(),200);
    const parsed = await response.json();
    assert.match(parsed.preset.excerptMarkdown,/Sunflowers/i);
    assert.match(parsed.preset.excerptMarkdown,/Page 1/);
    await text("Read source · Uploaded excerpt").click();
    await page.getByRole("region",{name:"Source passage"}).filter({hasText:/Sunflowers/i}).waitFor();
    console.log("Live upload",parsed.script.generatedBy);
  }
  if (!live) {
    await page.getByLabel("New chapter note").fill("Treaty note");
    await page.getByLabel("New chapter note").press("Enter");
    await text("Treaty note").waitFor();
    await page.locator("button").filter({hasText:"(Advocate)"}).nth(1).click();
    await text("Turn 3 / 6").waitFor();
    await audit();
    const download = page.waitForEvent("download");
    await page.getByTitle("Export study notes as Markdown").click();
    const noteFile = await download;
    assert.match(noteFile.suggestedFilename(), /marginalia.md/);
    const upload = page.locator('input[type=file]').first();
    await upload.setInputFiles({ name:"dummy.pdf", mimeType:"application/pdf", buffer:Buffer.from("invalid") });
    await page.getByText(/OCR unavailable/).first().waitFor();
    await upload.setInputFiles({ name:"garden.txt", mimeType:"text/plain", buffer:Buffer.from("Roses grow well in bright sunlight. Garden soil should drain easily.") });
    await page.getByText(/Roses grow well/).last().waitFor();
    assert.equal(await text("Treaty note").count(),0);
    assert.equal(await page.getByLabel("Challenge the hosts", {exact:true}).count(),1);
    assert.equal(await text("Show in source").count(),0);
    assert.equal(await text("Ungraded").count(),0);
    await page.getByLabel("New chapter note").fill("Garden note");
    await page.getByLabel("New chapter note").press("Enter");
    await text("Garden note").waitFor();
    await page.reload();
    await button(/Arthashastra.*Turn 3/).click();
    await text("Turn 3 / 6").waitFor();
    await text("Treaty note").waitFor();
    assert.equal(await text("Garden note").count(),0);
    await page.getByText(/Review on/).first().waitFor();
    console.log("Upload, notes and history passed");
    await checkDesk({page,browser,url,live,audit});
    for(const width of [320,390,768,1024,1440]) {
      await page.setViewportSize({width,height:870});
      const size = await page.evaluate(()=>document.documentElement.scrollWidth);
      console.log("Viewport",width,"page",size);
      assert.ok(size<=width+1);
    }
    page.once("dialog",d=>d.accept());
    await button("Clear reading history").click();
    await button("Resume saving").waitFor();
    await page.reload();
    await text("Studio").waitFor();
    assert.equal(await text("Continue reading").count(),0);

    // Supply two chapters without relying on third-party library availability.
    await page.route("**/api/library/browse?*", route => route.fulfill({json:{
      totalBooks:1, shelves:[{ category:"Trending & Popular Now",total:1,books:[{
        id:"local-garden", title:"Garden lessons", author:"Test reader", region:"global",
        category:"Trending & Popular Now", source:"upload", language:"en", accessType:"full_text",
        description:"A test garden", subtags:[], keyterms:["sunlight"], chapters:[
          {id:"a",title:"Light",content:"Sunflowers need sunlight for healthy growth."},
          {id:"b",title:"Water",content:"Roots absorb water from the soil to sustain growth."}
        ]
      }]}]
    }}));
    await page.reload();
    await button(/Garden lessons/).click();
    await page.getByLabel("New chapter note").fill("Light note");
    await page.getByLabel("New chapter note").press("Enter");
    await text("Light note").waitFor();
    await page.getByLabel("Select book chapter").selectOption("1");
    await page.locator("button").filter({hasText:/Roots absorb water/}).first().waitFor();
    assert.equal(await text("Light note").count(),0);
    assert.equal(await page.getByLabel("Select book chapter").count(),1);
    await page.getByLabel("Select book chapter").selectOption("0");
    await text("Light note").waitFor();
    console.log("Chapter scoping passed");

    // Exercise pause/resume with a short silent WAV, independent of browser voices.
    const wav = Buffer.alloc(44 + 16000 * 4);
    wav.write("RIFF"); wav.writeUInt32LE(wav.length-8,4); wav.write("WAVEfmt ",8);
    wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
    wav.writeUInt32LE(8000,24); wav.writeUInt32LE(16000,28); wav.writeUInt16LE(2,32);
    wav.writeUInt16LE(16,34); wav.write("data",36); wav.writeUInt32LE(wav.length-44,40);
    await page.route("**/api/tts",route=>route.fulfill({json:{audioBase64:wav.toString("base64"),mimeType:"audio/wav",speakerId:"fixture"}}));
    await button("Play debate").click();
    await button("Pause debate").click();
    await button("Play debate").click();
    await button("Pause debate").waitFor();
    await button("Play debate").waitFor();
    console.log("Playback controls passed");
  }
  assert.deepEqual(errors,[]);
  console.log("PASS",live?"live":"preview");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
  await app?.close();
}
