const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const answers = require("./worksheet-answers.js");

const DIR = path.join(__dirname, "../../src/tools/optics/worksheets");
const read = (name) => fs.readFileSync(path.join(DIR, name), "utf8");
const decode = (s) => s.replaceAll("&amp;", "&").replaceAll("&quot;", '"').replaceAll("&lt;", "<");

function setupsOf(html, tool) {
  const setups = {};
  for (const [, key, href] of html.matchAll(/data-setup="(\w)" href="([^"]+)"/g)) {
    const [address, query] = decode(href).split("?");
    assert.equal(address, `../../${tool}/`);
    if (setups[key]) assert.equal(setups[key].query, query, `setup ${key} differs between two links`);
    setups[key] = { query, values: Object.fromEntries(new URLSearchParams(query)) };
  }
  return setups;
}
const marked = (html, kind) => [...html.matchAll(new RegExp(`data-${kind}="([^"]+)"[^>]*>([^<]*)<`, "g"))].map(([, id, text]) => [id, text]);

test("there is a worksheet and an answer key for every tool with answers", () => {
  const files = Object.keys(answers).flatMap((tool) => [`${tool}.html`, `${tool}_answers.html`]);
  assert.deepEqual(fs.readdirSync(DIR).sort(), files.sort());
});

for (const [tool, compute] of Object.entries(answers)) {
  const sheet = read(`${tool}.html`), key = read(`${tool}_answers.html`);
  const setups = setupsOf(sheet, tool);
  const { given, answer } = compute(Object.fromEntries(Object.entries(setups).map(([k, s]) => [k, s.values])));

  test(`${tool}: the answer key equals the models' numbers`, () => {
    const found = marked(key, "answer");
    assert.ok(found.length >= 20);
    for (const [id, text] of found) assert.equal(text, answer[id], `${tool} ${id}`);
    assert.deepEqual([...new Set(found.map(([id]) => id))].sort(), Object.keys(answer).sort());
  });

  test(`${tool}: the settings printed on both pages are the ones the numbers were computed for`, () => {
    for (const html of [sheet, key]) for (const [id, text] of marked(html, "given")) assert.equal(text, given[id], `${tool} ${id}`);
    const used = new Set([...marked(sheet, "given"), ...marked(key, "given")].map(([id]) => id));
    assert.deepEqual([...used].sort(), Object.keys(given).sort());
  });

  test(`${tool}: the key uses the worksheet's setups, and the worksheet gives no answers away`, () => {
    assert.deepEqual(setupsOf(key, tool), setups);
    assert.equal(marked(sheet, "answer").length, 0);
    assert.ok(!sheet.includes("_answers"));
    assert.match(key, /<meta name="robots" content="noindex" \/>/);
    assert.doesNotMatch(sheet, /noindex/);
  });

  test(`${tool}: the key has every question and every table row of the worksheet`, () => {
    const rows = (html) => (html.match(/<tr>/g) || []).length;
    const questions = (html) => [...html.slice(html.indexOf('class="ws-questions"')).matchAll(/<li>\s*<p>(.*?)<\/p>/g)].map((m) => m[1]);
    assert.equal(rows(key), rows(sheet));
    assert.deepEqual(questions(key), questions(sheet));
    assert.equal((key.match(/class="ws-answer"/g) || []).length, questions(sheet).length);
  });
}

test("the hub gives each worksheet a time that follows the rule printed below the table", () => {
  const hub = fs.readFileSync(path.join(DIR, "../index.html"), "utf8");
  assert.match(hub, /one minute for each entry in the tables and four for each question/);
  const shown = Object.fromEntries([...hub.matchAll(/data-minutes="(\w+)">(\d+) min</g)].map(([, tool, minutes]) => [tool, Number(minutes)]));
  const expected = Object.fromEntries(Object.keys(answers).map((tool) => {
    const html = read(`${tool}.html`), count = (what) => html.split(what).length - 1;
    return [tool, 5 * Math.round((count("<td><input ") + 4 * count("<textarea ")) / 5)];
  }));
  assert.deepEqual(shown, expected);
});
