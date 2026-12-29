import assert from "node:assert/strict";

export async function checkDesk({page,browser,url,live,audit,clubs}) {
  const dialog = page.getByRole("dialog");
  const click = name=>dialog.getByRole("button",{name,exact:true}).click();
  const open = name=>page.getByRole("button",{name}).first().click();
  const close = async()=>{
    await page.keyboard.press("Escape");
    await dialog.waitFor({state:"hidden"});
  };
  if (!live) {
    await open("Make memory card");
    await dialog.getByLabel("Card question").fill("Why choose a treaty?");
    await dialog.getByLabel("Concept").fill("Strategy");
    await click("Save card");
    await dialog.getByLabel("Weekly reading goal").selectOption("6");
    await click("Start daily recall");
    await dialog.getByLabel("Recall from memory").fill("Time to recover");
    await click("Reveal answer");
    await dialog.getByText("Treaty note",{exact:true}).waitFor();
    await click("Remembered · 1d");
    await dialog.getByText(/1 day streak · 1 of 6/).waitFor();
    await audit();
    await close();

    await open("Practice Boss Challenge");
    for(let i=0;i<3;i++) {
      await dialog.getByText(new RegExp("Round "+(i+1)+" of 3")).waitFor();
      if (i===1) await dialog.getByText(/Guided practice/).waitFor();
      await dialog.getByLabel("Round answer").fill("A truce can help a weaker ruler recover.");
      await click("Check answer");
      await dialog.getByText(/Self-check/).waitFor();
      await click(i===0?"Needs practice":"I recalled it");
    }
    await dialog.getByText("Challenge complete").waitFor();
    await close();
    console.log("Cards, goal and adaptive Boss Fight passed");
  }
  await open("Cross-book debate");
  await dialog.getByLabel("Host A source").selectOption("arthashastra");
  await dialog.getByLabel("Host B source").selectOption("atomic-habits");
  await dialog.getByLabel("Debate question").fill("What is the role of preparation in achieving long-term change?");
  const response = page.waitForResponse(r=>r.url().endsWith("/api/compare"),{timeout:40000});
  await click("Start cross-book debate");
  const result = await (await response).json();
  assert.equal(result.live,live);
  await dialog.locator("article").first().waitFor();
  assert.equal(await dialog.locator("article").count(),live?4:2);
  for (const [i,turn] of result.turns.entries()) {
    const block=dialog.locator("article").nth(i);
    await block.getByText("Show in source",{exact:true}).click();
    assert.equal(await block.locator("mark").textContent(),turn.citation.quote);
  }
  await click("Link both readings");
  await click("Knowledge graph");
  await dialog.getByText(/2 books · 2 cards/).waitFor();
  await dialog.getByText(/Atomic Habits/).first().waitFor();
  await close();
  console.log("Comparison and graph passed",live?"live":"preview");
  if (live && !clubs) return;

  await open("Reading clubs");
  await dialog.getByLabel("Club display name").fill("Mira");
  await click("Create club");
  await dialog.getByText("Copy invitation").waitFor();
  const code = await dialog.getByLabel("Invitation code").inputValue();
  const second = await browser.newPage({reducedMotion:"reduce", viewport:{width:390,height:840}});
  try {
    await second.route("**/*",route=>route.request().url().startsWith(url+"/")?route.continue():route.abort());
    await Promise.all([second.waitForResponse(r=>r.url().includes("/api/library/browse")),second.goto(url)]);
    await second.getByRole("button",{name:"Reading clubs"}).click();
    await second.getByLabel("Club display name").fill("Ravi");
    await second.getByLabel("Invitation code").fill(code);
    await second.getByRole("button",{name:"Join club"}).click();
    await second.getByLabel("Message as Ravi").fill("I think a treaty creates time.");
    await second.getByRole("button",{name:"Post to club"}).click();
    await second.getByText("I think a treaty creates time.",{exact:true}).waitFor();
    await page.bringToFront();
    await dialog.getByText("I think a treaty creates time.",{exact:true}).waitFor();
    await click("Share completion");
    await dialog.getByText(/finished the guide/).waitFor();
    await click("Leave club");
    await close();
    console.log("Club join, post, synchronization and completion passed");
  } finally {await second.close();}
}
