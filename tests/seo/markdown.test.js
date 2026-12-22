const test = require("node:test");
const assert = require("node:assert/strict");
const convert = require("../../src/tools/markdown_to_html/app.js");

const cases = {
    "# A\n\ntext": "<h1>A</h1>\n<p>text</p>",
    "#### four": "<h4>four</h4>",
    "**b** *i* _u_ ***both*** ~~d~~": "<p><strong>b</strong> <em>i</em> <em>u</em> <strong><em>both</em></strong> <del>d</del></p>",
    "snake_case_name 2 * 3 * 4": "<p>snake_case_name 2 * 3 * 4</p>",
    "1. a\n2. b\n   - c\n\nend": "<ol>\n<li>a</li>\n<li>b\n<ul>\n<li>c</li>\n</ul></li>\n</ol>\n<p>end</p>",
    "a  \nb\n\n---": "<p>a<br>\nb</p>\n<hr>",
    "> q": "<blockquote>\n<p>q</p>\n</blockquote>",
    "```js\na < b\n\n**x**\n```": '<pre><code class="language-js">a &lt; b\n\n**x**\n</code></pre>',
    "[w](https://x.org/A_(b) \"t\")": '<p><a href="https://x.org/A_(b)" title="t">w</a></p>',
    "| a | b |\n|---|--:|\n| 1 | 2 |": '<table>\n<thead>\n<tr><th>a</th><th style="text-align: right">b</th></tr>\n</thead>\n<tbody>\n<tr><td>1</td><td style="text-align: right">2</td></tr>\n</tbody>\n</table>',
    "": "",
};
for (const [markdown, html] of Object.entries(cases)) test(JSON.stringify(markdown), () => assert.equal(convert(markdown), html));

test("the preview cannot run scripts", () => {
    for (const attack of ["<img src=x onerror=alert(1)>", "[x](javascript:alert(1))", "[x](java\tscript:alert(1))", "![x](data:text/html,1)", '[x](https://a.b "\\" onclick=alert(1)")', "`<script>`"]) {
        const html = convert(attack);
        assert.doesNotMatch(html, /<script|<img src=x|(href|src)="\s*(java|data)/i, attack);
        assert.doesNotMatch(html, /<[^>]*"\s+on\w+=/i, attack);
    }
});

test("odd input always finishes", () => {
    const start = performance.now();
    for (const text of ["*".repeat(4000), "- ".repeat(2000), "> ".repeat(300) + "x", "[".repeat(4000), "|".repeat(3000) + "\n|-|", "-\n-\n\n-", "   - a\n - b\n- c", "1. a\n\n\n   b\n x"]) convert(text);
    assert.ok(performance.now() - start < 3000);
});
