/*
 * DP Lab, drawing.
 *
 * DPDraw.layout(run)               places a run's scene once: node positions, strip rows, grid cells
 * DPDraw.render(svg, run, geo, f)  draws frame f into the <svg id="dp-canvas">
 * DPDraw.panel(el, rows)           fills the data panel beside or under the drawing
 * DPDraw.rich(text)                escapes text and swaps "∞" and "→" for drawn glyphs
 *
 * The drawing is SVG so text stays crisp when filmed. Colours are CSS classes
 * that read the --g-* tokens (style.css), so a theme switch needs no redraw.
 * Elements that are new in a frame carry the class "fresh"; app.js fades them in.
 */
(function () {
    "use strict";

    const INF = Infinity;
    const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const n1 = (x) => Math.round(x * 10) / 10;
    const range = (a, b) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);
    const show = (v) => (v === true ? "T" : v === false ? "F" : v === null || v === undefined ? "" : String(v));

    function rich(text) {
        return esc(text)
            .replace(/∞/g, '<span class="dp-g dp-g-inf" role="img" aria-label="infinity"></span>')
            .replace(/→/g, '<span class="dp-g dp-g-arrow" role="img" aria-label="to"></span>');
    }

    // ------------------------------------------------------------------ primitives

    // A filled arrowhead whose tip is at (x, y), pointing along (ux, uy).
    function head(x, y, ux, uy, size, cls) {
        const bx = x - ux * size, by = y - uy * size;
        const px = -uy * size * 0.5, py = ux * size * 0.5;
        return `<path class="${cls}" d="M${n1(x)} ${n1(y)}L${n1(bx + px)} ${n1(by + py)}L${n1(bx - px)} ${n1(by - py)}Z"/>`;
    }

    // A straight arrow from (x1, y1) to (x2, y2); the line stops under the head.
    function arrow(x1, y1, x2, y2, cls, size = 8) {
        const dx = x2 - x1, dy = y2 - y1;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;
        return `<g class="arrow ${cls}"><line x1="${n1(x1)}" y1="${n1(y1)}" x2="${n1(x2 - ux * size * 0.7)}" y2="${n1(y2 - uy * size * 0.7)}"/>${head(x2, y2, ux, uy, size, "tip")}</g>`;
    }

    // Infinity, drawn: Plex Mono's web subset has no glyph for it.
    function infinity(cx, cy, w, cls) {
        const h = w * 0.42, a = w / 2;
        const d = `M${n1(cx)} ${n1(cy)}C${n1(cx + a * 0.36)} ${n1(cy - h)} ${n1(cx + a)} ${n1(cy - h)} ${n1(cx + a)} ${n1(cy)}`
            + `C${n1(cx + a)} ${n1(cy + h)} ${n1(cx + a * 0.36)} ${n1(cy + h)} ${n1(cx)} ${n1(cy)}`
            + `C${n1(cx - a * 0.36)} ${n1(cy - h)} ${n1(cx - a)} ${n1(cy - h)} ${n1(cx - a)} ${n1(cy)}`
            + `C${n1(cx - a)} ${n1(cy + h)} ${n1(cx - a * 0.36)} ${n1(cy + h)} ${n1(cx)} ${n1(cy)}Z`;
        return `<path class="inf ${cls || ""}" d="${d}"/>`;
    }

    const text = (x, y, value, cls, extra) => `<text class="${cls}" x="${n1(x)}" y="${n1(y)}"${extra || ""}>${esc(value)}</text>`;

    // ================================================================== Tree

    // Legend entries under the tree: the call count, then ways(k) ×count per tint.
    const LEGEND_CHAR = 7.25;
    const legendEntries = (view) => [{ label: `${view.calls} calls`, cls: "total" }]
        .concat(view.legend.map((e) => ({ label: e.text, cls: `${e.tint}${e.count ? "" : " zero"}`, dot: e.tint })));
    const entryWidth = (e) => (e.dot ? 17 : 0) + e.label.length * LEGEND_CHAR;

    function layoutTree(run) {
        const s = run.scene;
        const slotW = Math.max(36, Math.min(52, Math.floor(860 / Math.max(1, s.slots))));
        const r = Math.max(14, Math.min(18, Math.round(slotW * 0.36)));
        const levelH = s.n >= 7 ? 48 : 56;
        const padX = 30;
        const top = r + 14;
        const inner = padX * 2 + s.slots * slotW;
        // Every entry keeps the widest label it ever shows, so the legend does not jitter.
        const slots = [];
        run.frames.forEach((f) => legendEntries(f.view).forEach((e, k) => { slots[k] = Math.max(slots[k] || 0, entryWidth(e)); }));
        const gapW = 16;
        const legendWidth = slots.reduce((a, b) => a + b, 0) + gapW * (slots.length - 1);
        const width = Math.max(460, inner);
        const wrap = legendWidth > width - 30;
        const split = wrap ? Math.ceil(slots.length / 2) : slots.length;
        const rows = wrap ? [range(0, split), range(split, slots.length)] : [range(0, slots.length)];
        const offset = (width - inner) / 2;
        const pos = s.nodes.map((nd) => ({ x: offset + padX + (nd.x + 0.5) * slotW, y: top + nd.depth * levelH }));
        let height = top + s.maxDepth * levelH + r + 20;
        let book = null;
        if (s.memo) {
            const cw = 46, gap = 8, count = s.n + 1, labelW = 104;
            const total = labelW + count * cw + (count - 1) * gap;
            const x0 = Math.max(padX + labelW, (width - total) / 2 + labelW);
            book = { x0, y: height + 2, cw, gap, count };
            height = book.y + cw + 14;
        }
        const legend = { rows, slots, gapW, y: height + 4 };
        height = legend.y + rows.length * 22 + 10;
        return { kind: "tree", width: Math.round(width), height: Math.round(height), r, pos, book, legend };
    }

    function drawTree(run, geo, frame) {
        const s = run.scene;
        const v = frame.view;
        const r = geo.r;
        const out = [];
        const book = geo.book;
        const bookX = (k) => book.x0 + k * (book.cw + book.gap);

        // Edges, parent to child, trimmed to the circles.
        v.nodes.forEach((nv) => {
            const nd = s.nodes[nv.id];
            if (nd.parent === null) return;
            const a = geo.pos[nd.parent], b = geo.pos[nv.id];
            const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
            const ux = dx / len, uy = dy / len;
            const cls = ["edge", nv.state === "active" ? "open" : "back", nv.read ? "read" : "", nv.fresh ? "fresh" : ""].filter(Boolean).join(" ");
            out.push(`<line class="${cls}" x1="${n1(a.x + ux * r)}" y1="${n1(a.y + uy * r)}" x2="${n1(b.x - ux * (r + 2))}" y2="${n1(b.y - uy * (r + 2))}"/>`);
        });

        // A read leaf is fed by the notebook: a dashed line from its cell.
        if (book && v.link) {
            const p = geo.pos[v.link.node];
            const x = bookX(v.link.arg) + book.cw / 2;
            out.push(`<g class="book-link fresh">${arrow(x, book.y - 4, p.x, p.y + r + 6, "link", 8)}</g>`);
        }

        v.nodes.forEach((nv) => {
            const p = geo.pos[nv.id];
            const cls = ["node", nv.read ? "read" : `t${nv.arg}`, nv.state, nv.current ? "current" : "", nv.fresh ? "fresh" : ""].filter(Boolean).join(" ");
            const parts = [];
            if (nv.current) parts.push(`<circle class="ring" r="${r + 5}"/>`);
            parts.push(`<circle class="disc" r="${r}"/>`);
            parts.push(`<text class="arg" y="1" style="font-size:${Math.round(r * 0.95)}px">${nv.arg}</text>`);
            if (nv.value !== null) {
                const label = String(nv.value);
                const w = 9 + 7 * label.length;
                const bx = Math.round(r * 0.5), by = Math.round(r * 0.42);
                parts.push(`<g class="badge${nv.freshValue ? " fresh hot" : ""}"><rect x="${bx}" y="${by}" width="${w}" height="16"/><text x="${n1(bx + w / 2)}" y="${by + 8.5}">${esc(label)}</text></g>`);
            }
            out.push(`<g class="${cls}" transform="translate(${n1(p.x)} ${n1(p.y)})">${parts.join("")}</g>`);
        });

        // Legend: "25 calls", then ways(k) ×count per tint (and the reads with a memo).
        const entries = legendEntries(v);
        const lg = geo.legend;
        lg.rows.forEach((row, line) => {
            const rowWidth = row.reduce((sum, k) => sum + lg.slots[k], 0) + lg.gapW * (row.length - 1);
            let lx = (geo.width - rowWidth) / 2;
            const ly = lg.y + 11 + line * 22;
            row.forEach((k) => {
                const e = entries[k];
                const parts = [];
                if (e.dot) parts.push(`<circle class="dot${e.dot === "read" ? " read" : ""}" cx="${n1(lx + 6)}" cy="${ly}" r="5.5"/>`);
                parts.push(text(lx + (e.dot ? 17 : 0), ly + 4.5, e.label, "legend-text start"));
                out.push(`<g class="tree-key ${e.cls}">${parts.join("")}</g>`);
                lx += lg.slots[k] + lg.gapW;
            });
        });

        if (book) {
            const y = book.y;
            out.push(text(book.x0 - 14, y + book.cw / 2 - 2, "NOTEBOOK", "strip-label end"));
            out.push(text(book.x0 - 14, y + book.cw / 2 + 14, "ways(k)", "strip-index end"));
            for (let k = 0; k < book.count; k++) {
                const x = bookX(k);
                const value = v.notebook[k];
                const cls = ["cell", value === null ? "empty" : "filled", v.wrote.includes(k) ? "current fresh" : "", v.readArg === k ? "readhit" : ""].filter(Boolean).join(" ");
                out.push(`<g class="${cls}"><rect x="${x}" y="${y}" width="${book.cw}" height="${book.cw}"/>`
                    + text(x + book.cw / 2, y + 11, k, "idx")
                    + (value === null ? "" : text(x + book.cw / 2, y + book.cw * 0.62, value, "val", ` style="font-size:19px"`)) + "</g>");
            }
        }
        return out.join("");
    }

    // ================================================================== Row

    const arcHeight = (d) => Math.min(92, 22 + 14 * d);

    function layoutRow(run) {
        const s = run.scene;
        const cell = s.cell || 60;
        const gap = s.gap === undefined ? 12 : s.gap;
        const pitch = cell + gap;
        const labelW = 118;
        const padX = 18;
        const x0 = padX + labelW;
        const need = {};
        s.strips.forEach((st) => { need[st.id] = { arcMax: 0, labels: false, tags: Boolean(st.sub), sweep: false, marks: false, drops: false }; });
        run.frames.forEach((f) => {
            const v = f.view;
            (v.arcs || []).forEach((a) => {
                need[a.strip].arcMax = Math.max(need[a.strip].arcMax, Math.abs(a.to - a.from));
                if (a.label) need[a.strip].labels = true;
            });
            Object.keys(v.strips || {}).forEach((id) => { if (Object.keys(v.strips[id].tags || {}).length) need[id].tags = true; });
            if (v.sweep) need[v.sweep.strip].sweep = true;
            (v.sweeps || []).forEach((sw) => { need[sw.strip].sweep = true; });
            (v.marks || []).forEach((m) => { need[m.strip].marks = true; });
            (v.drops || []).forEach((d) => { need[d.to].drops = true; });
        });
        let y = 12;
        const strips = {};
        let maxCount = 0;
        s.strips.forEach((st, k) => {
            const nd = need[st.id];
            const g = { id: st.id };
            if (k > 0) y += nd.drops ? 50 : 22;
            const arcSpace = nd.arcMax ? arcHeight(nd.arcMax) + (nd.labels ? 22 : 10) : 0;
            if (st.arc === "above") y += arcSpace;
            g.h = st.type === "cells" ? cell : st.type === "items" ? (st.look === "house" ? 60 : 46) : 38;
            g.w = st.type === "chips" ? 46 : cell;
            g.top = y;
            y += g.h;
            if (nd.tags) {
                g.tagY = y + 17;
                y += 26;
            }
            if (st.arc === "below") y += arcSpace;
            if (nd.sweep) {
                g.sweepY = y + 12;
                y += 24;
            }
            if (nd.marks) {
                g.markY = y + 4;
                y += 36;
            }
            if (st.type !== "chips") maxCount = Math.max(maxCount, st.count);
            strips[st.id] = g;
        });
        const sweepRoom = s.strips.some((st) => need[st.id].sweep) ? 150 : 46;
        const width = x0 + maxCount * pitch - gap + padX + sweepRoom;
        return { kind: "row", width: Math.round(width), height: Math.round(y + 12), cell, pitch, x0, padX, strips, cx: (i) => x0 + i * pitch + cell / 2 };
    }

    function rowCell(geo, st, g, i, value, tone, fresh) {
        const x = geo.x0 + i * geo.pitch, y = g.top, w = geo.cell;
        const boolean = st.bool;
        const cls = ["cell", tone || (value === null ? "empty" : "filled"), boolean && value !== null ? (value ? "is-true" : "is-false") : "", fresh ? "fresh" : ""].filter(Boolean).join(" ");
        const parts = [`<rect x="${x}" y="${y}" width="${w}" height="${w}"/>`];
        if (st.index) parts.push(text(x + w / 2, y + 11.5, i, "idx"));
        if (value === INF) parts.push(infinity(x + w / 2, y + w * 0.6, w * 0.42, ""));
        else if (value !== null && value !== undefined) parts.push(text(x + w / 2, y + w * 0.62, show(value), "val", ` style="font-size:${Math.round(w * 0.38)}px"`));
        return `<g class="${cls}">${parts.join("")}</g>`;
    }

    function rowItem(geo, st, g, i, value, tone) {
        const x = geo.x0 + i * geo.pitch, y = g.top, w = geo.cell, h = g.h;
        const cls = ["item", st.look || "input", tone || ""].filter(Boolean).join(" ");
        const shape = st.look === "house"
            ? `<path d="M${x} ${y + 18}L${x + w / 2} ${y}L${x + w} ${y + 18}L${x + w} ${y + h}L${x} ${y + h}Z"/>`
            : `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`;
        return `<g class="${cls}">${shape}${text(x + w / 2, y + (st.look === "house" ? h * 0.68 : h * 0.56), show(value), "val", ` style="font-size:${Math.round(w * 0.32)}px"`)}</g>`;
    }

    function rowChip(geo, g, k, value, tone) {
        const x = geo.x0 + k * (g.w + 8), y = g.top;
        return `<g class="chip ${tone || ""}"><rect x="${x}" y="${y}" width="${g.w}" height="${g.h}"/>${text(x + g.w / 2, y + g.h * 0.56, value, "val", ' style="font-size:17px"')}</g>`;
    }

    function drawRow(run, geo, frame) {
        const s = run.scene;
        const v = frame.view;
        const out = [];
        const cx = geo.cx;

        s.strips.forEach((st) => {
            const g = geo.strips[st.id];
            const lines = st.label.toUpperCase().split("\n");
            const mid = g.top + g.h / 2 - (st.index ? 7 : 0);
            lines.forEach((line, k) => out.push(text(geo.padX, mid + (k - (lines.length - 1) / 2) * 14 + 4, line, "strip-label")));
            if (st.index) out.push(text(geo.padX, mid + ((lines.length - 1) / 2) * 14 + 21, `index: ${st.index}`, "strip-index"));
        });

        s.strips.forEach((st) => {
            const g = geo.strips[st.id];
            const sv = v.strips[st.id];
            if (!sv) return;
            if (st.type === "cells") {
                for (let i = 0; i < st.count; i++) out.push(rowCell(geo, st, g, i, sv.values[i], sv.tones[i], sv.tones[i] === "current"));
            } else if (st.type === "items") {
                for (let i = 0; i < st.count; i++) out.push(rowItem(geo, st, g, i, sv.values[i], sv.tones[i]));
            } else {
                sv.values.forEach((value, k) => out.push(rowChip(geo, g, k, value, sv.tones[k])));
            }
            if (g.tagY !== undefined) {
                for (let i = 0; i < st.count; i++) {
                    const tag = (sv.tags[i] || [])[0] || (st.sub && st.sub[i] ? { text: st.sub[i], tone: "sub" } : null);
                    if (!tag) continue;
                    const w = tag.text.length * 7 + 12;
                    const box = tag.tone === "warn" ? `<rect x="${n1(cx(i) - w / 2)}" y="${g.tagY - 12}" width="${w}" height="18"/>` : "";
                    out.push(`<g class="tag ${tag.tone}${tag.tone === "sub" ? "" : " fresh"}">${box}${text(cx(i), g.tagY + 1, tag.text, "")}</g>`);
                }
            }
        });

        // Drops: a straight arrow from an item (house, input number) into its cell.
        (v.drops || []).forEach((d) => {
            const a = geo.strips[d.from], b = geo.strips[d.to];
            const x = cx(d.at);
            const y1 = a.top + a.h + 5, y2 = b.top - 4;
            out.push(`<g class="drop ${d.tone} fresh">${arrow(x, y1, x, y2, d.tone, 9)}${d.label ? text(x + 8, (y1 + y2) / 2 + 4, d.label, "arc-label", "") : ""}</g>`);
        });

        // Arcs: curved arrows from the cells a value was read from. Arcs that land on the
        // same cell nest: the shortest lands leftmost, so they never cross.
        const arcs = v.arcs || [];
        const landing = {};
        arcs.forEach((a, k) => { (landing[`${a.strip}:${a.to}`] = landing[`${a.strip}:${a.to}`] || []).push(k); });
        const landX = {};
        Object.values(landing).forEach((list) => {
            list.sort((p, q) => Math.abs(arcs[p].to - arcs[p].from) - Math.abs(arcs[q].to - arcs[q].from));
            list.forEach((k, j) => {
                const a = arcs[k];
                const base = cx(a.to);
                landX[k] = list.length === 1 ? base - geo.cell * 0.14 : base - geo.cell * 0.3 + (j * geo.cell * 0.42) / (list.length - 1);
            });
        });
        const order = arcs.map((_, k) => k).sort((p, q) => (arcs[p].tone === "win") - (arcs[q].tone === "win"));
        order.forEach((k) => {
            const a = arcs[k];
            const st = s.strips.find((x) => x.id === a.strip);
            const g = geo.strips[a.strip];
            const up = st.arc !== "below";
            const yb = up ? g.top - 3 : g.top + g.h + 3;
            const xs = cx(a.from) + (a.from < a.to ? geo.cell * 0.22 : -geo.cell * 0.22);
            const xe = landX[k];
            const h = arcHeight(Math.abs(a.to - a.from));
            const mx = (xs + xe) / 2;
            const cy = up ? yb - 2 * h : yb + 2 * h;
            const ux0 = xe - mx, uy0 = yb - cy, len = Math.hypot(ux0, uy0) || 1;
            const ux = ux0 / len, uy = uy0 / len;
            const tip = 9;
            const ex = xe - ux * tip * 0.7, ey = yb - uy * tip * 0.7;
            // The label sits where the arc leaves its cell: arcs that land on one cell start
            // from different cells, so their labels never collide.
            const forward = a.from < a.to;
            const label = a.label ? text(xs + (forward ? 5 : -5), up ? yb - 9 : yb + 19, a.label, `arc-label halo ${forward ? "start" : "end"}`) : "";
            out.push(`<g class="arc ${a.tone} fresh"><path d="M${n1(xs)} ${n1(yb)}Q${n1(mx)} ${n1(cy)} ${n1(ex)} ${n1(ey)}"/>${head(xe, yb, ux, uy, tip, "tip")}${label}</g>`);
        });

        // The loop's sweep: which way s runs.
        [].concat(v.sweep ? [v.sweep] : [], v.sweeps || []).forEach((sw) => {
            const g = geo.strips[sw.strip];
            const x1 = cx(sw.from), x2 = cx(sw.to), y = g.sweepY;
            out.push(`<g class="sweep">${arrow(x1, y, x2, y, "sweep", 9)}${text(Math.max(x1, x2) + 14, y + 4, sw.label, "sweep-label start")}</g>`);
        });

        // Kadane's best-so-far marker.
        (v.marks || []).forEach((m) => {
            const g = geo.strips[m.strip];
            const x = cx(m.at), y = g.markY;
            out.push(`<g class="mark">${head(x, y, 0, -1, 11, "tip")}${text(x, y + 24, m.text, "mark-label")}</g>`);
        });
        return out.join("");
    }

    // ================================================================== Table

    function layoutTable(run) {
        const s = run.scene;
        const cell = 52;
        const gx = s.labelled ? 50 : 30;
        const gy = s.labelled ? 30 : 24;
        const headW = s.labelled ? 62 : 30;
        const headH = s.labelled ? 46 : 26;
        const padX = 14, padTop = 10;
        const padRight = s.labelled ? 52 : 18;
        const x = (c) => padX + headW + c * (cell + gx);
        const y = (r) => padTop + headH + r * (cell + gy);
        return {
            kind: "table", cell, gx, gy, headW, headH, padX, padTop, x, y,
            width: Math.round(x(s.cols - 1) + cell + padRight),
            height: Math.round(y(s.rows - 1) + cell + 14)
        };
    }

    function tableArrow(geo, a, cls) {
        const [r0, c0] = a.from, [r1, c1] = a.to;
        const w = geo.cell;
        const fx = geo.x(c0), fy = geo.y(r0), tx = geo.x(c1), ty = geo.y(r1);
        let x1, y1, x2, y2, lx, ly, anchor = "middle";
        if (c0 === c1) { // from above
            x1 = x2 = tx + w / 2;
            y1 = fy + w + 4;
            y2 = ty - 4;
            lx = x1 + 7;
            ly = (y1 + y2) / 2 + 4;
            anchor = "start";
        } else if (r0 === r1) { // from the left
            y1 = y2 = ty + w / 2;
            x1 = fx + w + 4;
            x2 = tx - 4;
            lx = (x1 + x2) / 2;
            ly = y1 - 8;
        } else { // diagonal
            x1 = fx + w + 3;
            y1 = fy + w + 3;
            x2 = tx - 3;
            y2 = ty - 3;
            lx = (x1 + x2) / 2;
            ly = (y1 + y2) / 2 + 4;
        }
        const label = a.label ? text(lx, ly, a.label, `arc-label halo${anchor === "start" ? " start" : ""}`) : "";
        return `<g class="tarrow ${cls} fresh">${arrow(x1, y1, x2, y2, cls, 9)}${label}</g>`;
    }

    function drawTable(run, geo, frame) {
        const s = run.scene;
        const v = frame.view;
        const w = geo.cell;
        const out = [];
        const blocked = (r, c) => (s.blocks || []).some(([a, b]) => a === r && b === c);

        out.push('<defs><pattern id="dp-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="hatch" x1="0" y1="0" x2="0" y2="7"/></pattern></defs>');

        // Headers: indices, or the strings' letters with row 0 / column 0 as the empty prefix.
        const heading = (h, x, y) => {
            if (h.empty) return text(x, y - 5, h.text, "head-empty") + text(x, y + 8, h.sub, "head-empty");
            if (s.labelled) return text(x, y - 2, h.text, "head-char") + text(x, y + 13, h.sub, "head-sub");
            return text(x, y + 4, h.text, "head-sub");
        };
        s.colHead.forEach((h, c) => out.push(heading(h, geo.x(c) + w / 2, geo.padTop + geo.headH / 2 - 2)));
        s.rowHead.forEach((h, r) => out.push(heading(h, geo.padX + geo.headW / 2 - 4, geo.y(r) + w / 2)));
        if (s.labelled) {
            out.push(text(geo.padX + geo.headW / 2 - 4, geo.padTop + 12, s.rowWord, "head-word"));
            out.push(text(geo.padX + geo.headW / 2 - 4, geo.padTop + 28, `vs ${s.colWord}`, "head-word"));
        }

        for (let r = 0; r < s.rows; r++) {
            for (let c = 0; c < s.cols; c++) {
                const x = geo.x(c), y = geo.y(r);
                const value = v.grid[r][c];
                const tone = v.tones[`${r},${c}`] || (value === null ? "empty" : "filled");
                const isBlock = blocked(r, c);
                const cls = ["cell", tone, isBlock ? "block" : "", tone === "current" ? "fresh" : ""].filter(Boolean).join(" ");
                const parts = [`<rect x="${x}" y="${y}" width="${w}" height="${w}"/>`];
                if (isBlock) parts.push(`<rect class="hatch-fill" x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${w - 2}"/>`);
                if (s.costs) parts.push(text(x + 5, y + 13, s.costs[r][c], "cost"));
                if (value !== null) parts.push(text(x + w / 2, y + w * (v.flags[`${r},${c}`] ? 0.52 : 0.6), value, `val${isBlock ? " halo" : ""}`, ' style="font-size:21px"'));
                if (v.flags[`${r},${c}`]) parts.push(text(x + w / 2, y + w - 7, v.flags[`${r},${c}`], "flag"));
                out.push(`<g class="${cls}">${parts.join("")}</g>`);
            }
        }
        const arrows = (v.arrows || []).slice().sort((p, q) => (p.tone === "win") - (q.tone === "win"));
        arrows.forEach((a) => out.push(tableArrow(geo, a, a.tone)));
        return out.join("");
    }

    // ================================================================== entry points

    function layout(run) {
        if (run.scene.kind === "tree") return layoutTree(run);
        if (run.scene.kind === "row") return layoutRow(run);
        return layoutTable(run);
    }

    function render(svg, run, geo, frame) {
        const body = run.scene.kind === "tree" ? drawTree(run, geo, frame) : run.scene.kind === "row" ? drawRow(run, geo, frame) : drawTable(run, geo, frame);
        svg.setAttribute("viewBox", `0 0 ${geo.width} ${geo.height}`);
        svg.setAttribute("width", geo.width);
        svg.setAttribute("height", geo.height);
        svg.innerHTML = body;
    }

    function panel(el, rows) {
        el.innerHTML = rows.map((row) => {
            let body;
            if (row.big !== undefined) {
                body = `<span class="dp-big">${rich(row.big)}</span>${row.text ? `<span class="dp-text">${rich(row.text)}</span>` : ""}`;
            } else if (row.chips && row.chips.length) {
                body = `<div class="dp-chips">${row.chips.map((chip) => `<span class="dp-chip ${chip.tone || ""}">${chip.swatch ? `<i class="dp-swatch ${chip.swatch}"></i>` : ""}${rich(chip.text)}</span>`).join("")}</div>`;
            } else if (row.text) {
                body = `<code class="dp-code">${rich(row.text)}</code>`;
            } else {
                body = `<span class="dp-empty">${rich(row.empty || "-")}</span>`;
            }
            const cls = ["dp-row", row.hidden ? "is-hidden" : "", row.muted ? "muted" : ""].filter(Boolean).join(" ");
            return `<div class="${cls}"><span class="dp-row-label">${esc(row.label)}</span><div class="dp-row-body">${body}</div><span class="dp-row-note">${row.note ? rich(row.note) : ""}</span></div>`;
        }).join("");
    }

    window.DPDraw = { layout, render, panel, rich };
})();
