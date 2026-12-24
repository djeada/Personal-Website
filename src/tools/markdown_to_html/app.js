(function(root) {
    const escapeHtml = text => text.replace(/[&<>"]/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;"
    } [c]));
    const safeUrl = url => /^\s*(javascript|vbscript|data):/i.test(url.replace(/[\u0000-\u0020]/g, "")) ? "" : url;

    function inline(text) {
        const kept = [];
        const keep = html => `\u0000${kept.push(html) - 1}\u0000`;
        let out = text.replace(/\u0000/g, "")
            .replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (m, ticks, code) => keep(`<code>${escapeHtml(code.trim())}</code>`))
            .replace(/\\([\\`*_{}[\]()#+\-.!~|>])/g, (m, c) => keep(escapeHtml(c)));
        out = escapeHtml(out);
        const target = "\\(\\s*([^\\s()]*(?:\\([^\\s()]*\\)[^\\s()]*)*)(?:\\s+&quot;(.*?)&quot;)?\\s*\\)";
        const title = value => value ? ` title="${value}"` : "";
        out = out
            .replace(new RegExp(`!\\[([^\\]]*)\\]${target}`, "g"), (m, alt, url, t) => keep(`<img src="${safeUrl(url)}" alt="${alt}"${title(t)}>`))
            .replace(new RegExp(`\\[([^\\]]+)\\]${target}`, "g"), (m, label, url, t) => `${keep(`<a href="${safeUrl(url)}"${title(t)}>`)}${label}${keep("</a>")}`)
            .replace(/&lt;(https?:\/\/[^\s&]+(?:&amp;[^\s&]+)*)&gt;/g, (m, url) => keep(`<a href="${url}">${url}</a>`))
            .replace(/\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/g, "<strong><em>$1</em></strong>")
            .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, "<strong>$1</strong>")
            .replace(/(^|[^\w])__(?=\S)([\s\S]*?\S)__(?!\w)/g, "$1<strong>$2</strong>")
            .replace(/\*(?=[^\s*])([\s\S]*?[^\s*])\*/g, "<em>$1</em>")
            .replace(/(^|[^\w])_(?=[^\s_])([\s\S]*?[^\s_]|[^\s_])_(?!\w)/g, "$1<em>$2</em>")
            .replace(/\*([^\s*])\*/g, "<em>$1</em>")
            .replace(/~~(?=\S)([\s\S]*?\S)~~/g, "<del>$1</del>")
            .replace(/(?: {2,}|\\)\n/g, "<br>\n");
        while (/\u0000\d+\u0000/.test(out)) out = out.replace(/\u0000(\d+)\u0000/g, (m, i) => kept[i]);
        return out;
    }

    const ITEM = /^( *)([-*+]|\d{1,9}[.)])(?: +|$)(.*)$/;
    const RULE = /^ {0,3}([-*_])(?: *\1){2,} *$/;
    const FENCE = /^ {0,3}(`{3,}|~{3,}) *([\w+#.-]*)/;
    const HEADING = /^ {0,3}(#{1,6})(?: +(.*?))?(?: +#+)? *$/;
    const DIVIDER = /^ *\|? *:?-+:? *(?:\| *:?-+:? *)*\|? *$/;
    const cells = line => line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map(c => c.trim());
    const indentOf = line => line.match(/^ */)[0].length;

    function blocks(lines, tight) {
        const out = [];
        let i = 0;
        const isTable = at => lines[at].includes("|") && at + 1 < lines.length && lines[at + 1].includes("-") && DIVIDER.test(lines[at + 1]) && cells(lines[at]).length === cells(lines[at + 1]).length;
        const startsBlock = at => HEADING.test(lines[at]) || FENCE.test(lines[at]) || RULE.test(lines[at]) || /^ {0,3}>/.test(lines[at]) || ITEM.test(lines[at]) || isTable(at);
        while (i < lines.length) {
            const line = lines[i];
            let m;
            if (!line.trim()) {
                i++;
            } else if ((m = line.match(FENCE))) {
                const code = [];
                const close = new RegExp(`^ {0,3}${m[1][0]}{${m[1].length},} *$`);
                for (i++; i < lines.length && !close.test(lines[i]); i++) code.push(lines[i]);
                i++;
                out.push(`<pre><code${m[2] ? ` class="language-${escapeHtml(m[2])}"` : ""}>${escapeHtml(code.join("\n"))}\n</code></pre>`);
            } else if ((m = line.match(HEADING))) {
                out.push(`<h${m[1].length}>${inline(m[2] || "")}</h${m[1].length}>`);
                i++;
            } else if (RULE.test(line)) {
                out.push("<hr>");
                i++;
            } else if (/^ {0,3}>/.test(line)) {
                const quote = [];
                for (; i < lines.length && lines[i].trim() && (/^ {0,3}>/.test(lines[i]) || !startsBlock(i)); i++) quote.push(lines[i].replace(/^ {0,3}> ?/, ""));
                out.push(`<blockquote>\n${blocks(quote)}\n</blockquote>`);
            } else if ((m = line.match(ITEM))) {
                const base = m[1].length;
                const ordered = /\d/.test(m[2]);
                const items = [];
                let loose = false;
                while (i < lines.length) {
                    const item = lines[i].match(ITEM);
                    if (!item || item[1].length > base + 1 || item[1].length < base || /\d/.test(item[2]) !== ordered || RULE.test(lines[i])) break;
                    const content = [item[3]];
                    const width = base + item[2].length + 1;
                    for (i++; i < lines.length; i++) {
                        if (!lines[i].trim()) {
                            let next = i + 1;
                            while (next < lines.length && !lines[next].trim()) next++;
                            if (next >= lines.length || (indentOf(lines[next]) < base + 2 && !ITEM.test(lines[next]))) break;
                            if (indentOf(lines[next]) < base + 2) {
                                loose = loose || indentOf(lines[next]) === base;
                                i = next;
                                break;
                            }
                            content.push("");
                            loose = true;
                            continue;
                        }
                        if (indentOf(lines[i]) >= base + 2) content.push(lines[i].slice(Math.min(width, indentOf(lines[i]))));
                        else if (startsBlock(i)) break;
                        else content.push(lines[i].trim());
                    }
                    items.push(content);
                }
                const tag = ordered ? "ol" : "ul";
                const first = ordered && parseInt(m[2], 10) !== 1 ? ` start="${parseInt(m[2], 10)}"` : "";
                out.push(`<${tag}${first}>\n${items.map(c => `<li>${blocks(c, !loose)}</li>`).join("\n")}\n</${tag}>`);
            } else if (isTable(i)) {
                const align = cells(lines[i + 1]).map(c => /^:-+:$/.test(c) ? "center" : /-:$/.test(c) ? "right" : /^:/.test(c) ? "left" : "");
                const row = (line, tag) => {
                    const values = cells(line);
                    return `<tr>${align.map((a, k) => `<${tag}${a ? ` style="text-align: ${a}"` : ""}>${inline((values[k] || "").replace(/\\\|/g, "|"))}</${tag}>`).join("")}</tr>`;
                };
                const head = row(line, "th");
                const body = [];
                for (i += 2; i < lines.length && lines[i].trim() && lines[i].includes("|"); i++) body.push(row(lines[i], "td"));
                out.push(`<table>\n<thead>\n${head}\n</thead>${body.length ? `\n<tbody>\n${body.join("\n")}\n</tbody>` : ""}\n</table>`);
            } else {
                const text = [line.trimStart()];
                for (i++; i < lines.length && lines[i].trim() && !startsBlock(i); i++) text.push(lines[i].trimStart());
                const html = inline(text.join("\n").replace(/\s+$/, ""));
                out.push(tight ? html : `<p>${html}</p>`);
            }
        }
        return out.join("\n");
    }

    const markdownToHtml = markdown => blocks(markdown.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n"));

    if (typeof module === "object" && module.exports) {
        module.exports = markdownToHtml;
        return;
    }

    root.addEventListener("DOMContentLoaded", () => {
        const input = document.getElementById("input-text");
        const output = document.getElementById("output-text");
        const preview = document.getElementById("preview");
        const copy = document.getElementById("copy");
        const update = () => {
            output.value = markdownToHtml(input.value);
            preview.innerHTML = output.value;
            copy.disabled = !output.value;
        };
        input.addEventListener("input", update);
        document.getElementById("convert").addEventListener("click", update);
        document.getElementById("clear").addEventListener("click", () => {
            input.value = "";
            update();
            input.focus();
        });
        copy.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(output.value);
                copy.textContent = "Copied";
            } catch {
                output.select();
                copy.textContent = "Press Ctrl+C";
            }
            setTimeout(() => copy.textContent = "Copy HTML", 1500);
        });
        // The first click into the untouched example selects it, so pasting replaces it.
        let offered = false;
        input.addEventListener("click", () => {
            if (offered || input.value !== input.defaultValue) return;
            offered = true;
            if (input.selectionStart === input.selectionEnd) input.select();
        });
        update();
    });
})(typeof window === "undefined" ? globalThis : window);