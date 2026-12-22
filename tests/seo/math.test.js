const test = require("node:test");
const assert = require("node:assert/strict");

const load = import("../../scripts/render_math.mjs");
const page = body => `<html><head></head><body>${body}<script type="text/x-mathjax-config">x</script><script async="" id="MathJax-script" src="m.js"></script></body></html>`;

test("formulas are rendered and the loader is removed", async () => {
    const { renderPage } = await load;
    const html = renderPage(page("<p>Let $a &lt; b$ and</p><p>$$\\frac{1}{2}<br/>+ x$$</p>"));
    assert.equal(html.match(/class="katex"/g).length, 2);
    assert.equal(html.match(/class="katex-display"/g).length, 1);
    assert.match(html, /katex\.min\.css/);
    assert.doesNotMatch(html, /MathJax|x-mathjax/);
});

test("code, prices and shell variables stay as written", async () => {
    const { renderPage } = await load;
    for (const body of ["<pre>echo $A $B</pre>", "<code>$x$</code>", "<p>costs $20</p><p>or $30</p>"]) assert.ok(renderPage(page(body)).includes(body), body);
    assert.ok(renderPage(page("<p>\\$5</p>")).includes("<p>$5</p>"));
});

test("a formula KaTeX cannot read is reported", async () => {
    const { renderPage } = await load;
    assert.throws(() => renderPage(page("<p>$\\frac{1$</p>")));
});
