(function() {
    "use strict";

    const INF = Infinity;
    const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;"
    } [c]));
    const n1 = (x) => Math.round(x * 10) / 10;
    const range = (a, b) => Array.from({
        length: Math.max(0, b - a)
    }, (_, i) => a + i);
    const show = (v) => (v === true ? "T" : v === false ? "F" : v === null || v === undefined ? "" : String(v));

    function rich(text) {
        return esc(text)
            .replace(/∞/g, '<span class="dp-g dp-g-inf" role="img" aria-label="infinity"></span>')
            .replace(/→/g, '<span class="dp-g dp-g-arrow" role="img" aria-label="to"></span>');
    }

    // ------------------------------------------------------------------ primitives

    // A filled arrowhead whose tip is at (x, y), pointing along (ux, uy).
    function head(x, y, ux, uy, size, cls) {
        const bx = x - ux * size,
            by = y - uy * size;
        const px = -uy * size * 0.5,
            py = ux * size * 0.5;
        return `<path class="${cls}" d="M${n1(x)} ${n1(y)}L${n1(bx + px)} ${n1(by + py)}L${n1(bx - px)} ${n1(by - py)}Z"/>`;
    }

    // A straight arrow from (x1, y1) to (x2, y2); the line stops under the head.
    function arrow(x1, y1, x2, y2, cls, size = 8) {
        const dx = x2 - x1,
            dy = y2 - y1;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len,
            uy = dy / len;
        return `<g class="arrow ${cls}"><line x1="${n1(x1)}" y1="${n1(y1)}" x2="${n1(x2 - ux * size * 0.7)}" y2="${n1(y2 - uy * size * 0.7)}"/>${head(x2, y2, ux, uy, size, "tip")}</g>`;
    }

    // Infinity, drawn: Plex Mono's web subset has no glyph for it.
    function infinity(cx, cy, w, cls) {
        const h = w * 0.42,
            a = w / 2;
        const d = `M${n1(cx)} ${n1(cy)}C${n1(cx + a * 0.36)} ${n1(cy - h)} ${n1(cx + a)} ${n1(cy - h)} ${n1(cx + a)} ${n1(cy)}` +
            `C${n1(cx + a)} ${n1(cy + h)} ${n1(cx + a * 0.36)} ${n1(cy + h)} ${n1(cx)} ${n1(cy)}` +
            `C${n1(cx - a * 0.36)} ${n1(cy - h)} ${n1(cx - a)} ${n1(cy - h)} ${n1(cx - a)} ${n1(cy)}` +
            `C${n1(cx - a)} ${n1(cy + h)} ${n1(cx - a * 0.36)} ${n1(cy + h)} ${n1(cx)} ${n1(cy)}Z`;
        return `<path class="inf ${cls || ""}" d="${d}"/>`;
    }

    const text = (x, y, value, cls, extra) => `<text class="${cls}" x="${n1(x)}" y="${n1(y)}"${extra || ""}>${esc(value)}</text>`;




    const LEGEND_CHAR = 7.25;
    const legendEntries = (view) => [{
            label: `${view.calls} calls`,
            cls: "total"
        }]
        .concat(view.legend.map((e) => ({
            label: e.text,
            cls: `${e.tint}${e.count ? "" : " zero"}`,
            dot: e.tint
        })));
    const entryWidth = (e) => (e.dot ? 17 : 0) + e.label.length * LEGEND_CHAR;

    function closeUp(nodes) {
        const kids = nodes.map(() => []);
        nodes.forEach((nd, k) => {
            if (nd.parent !== null) kids[nd.parent].push(k);
        });
        const placed = nodes.map(() => ({}));
        let slots = 0;
        nodes.forEach((nd, k) => {
            if (!kids[k].length) placed[k].x = slots++;
        });
        for (let k = nodes.length - 1; k >= 0; k--) {
            if (kids[k].length) placed[k].x = kids[k].reduce((sum, c) => sum + placed[c].x, 0) / kids[k].length;
        }
        return {
            nodes: placed,
            slots
        };
    }

    function layoutTree(run, avail, ghosts) {
        const s = run.scene;
        const roomy = Math.max(36, Math.min(52, Math.floor(860 / Math.max(1, s.slots))));
        const fits = avail >= Math.max(460, 60 + s.slots * roomy);
        const padX = fits ? 30 : 8;
        // The memo tree keeps the places of the full tree; without the room for that, its leaves close up.
        const placed = fits || !s.memo ? s : closeUp(s.nodes);
        const slotW = fits ? roomy : Math.max(25, Math.min(roomy, Math.floor((avail - padX * 2) / Math.max(1, placed.slots))));
        const r = Math.max(fits ? 14 : 10.5, Math.min(18, Math.round(slotW * (fits ? 0.36 : 0.42))));
        const levelH = s.n >= 7 ? 48 : 56;
        const top = r + 14;
        const inner = padX * 2 + placed.slots * slotW;

        const slots = [];
        run.frames.forEach((f) => legendEntries(f.view).forEach((e, k) => {
            slots[k] = Math.max(slots[k] || 0, entryWidth(e));
        }));
        const gapW = 16;
        const legendWidth = slots.reduce((a, b) => a + b, 0) + gapW * (slots.length - 1);
        const width = Math.max(fits ? 460 : avail, inner);
        const wrap = legendWidth > width - 30;
        const split = wrap ? Math.ceil(slots.length / 2) : slots.length;
        let rows = wrap ? [range(0, split), range(split, slots.length)] : [range(0, slots.length)];
        if (!fits) {
            rows = [
                []
            ];
            let used = 0;
            slots.forEach((w, k) => {
                if (used && used + gapW + w > avail - 12) {
                    rows.push([]);
                    used = 0;
                }
                used += (used ? gapW : 0) + w;
                rows[rows.length - 1].push(k);
            });
        }
        const offset = (width - inner) / 2;
        const pos = s.nodes.map((nd, k) => ({
            x: offset + padX + (placed.nodes[k].x + 0.5) * slotW,
            y: top + nd.depth * levelH
        }));
        let height = top + s.maxDepth * levelH + r + 20;
        let book = null;
        if (s.memo) {
            const gap = fits ? 8 : 4,
                count = s.n + 1,
                labelW = fits ? 104 : 0;
            const cw = fits ? 46 : Math.min(46, Math.floor((Math.min(avail, width) - 16 - gap * (count - 1)) / count));
            const total = labelW + count * cw + (count - 1) * gap;
            const x0 = Math.max(padX + labelW, (width - total) / 2 + labelW);
            book = {
                x0,
                y: height + (fits ? 2 : 22),
                cw,
                gap,
                count,
                above: !fits
            };
            book.h = Math.max(cw, 42);
            height = book.y + book.h + 14;
        }
        const legend = {
            rows,
            slots,
            gapW,
            y: height + 4
        };
        height = legend.y + rows.length * 22 + 10;
        return {
            kind: "tree",
            width: Math.round(width),
            height: Math.round(height),
            r,
            pos,
            book,
            legend,
            compact: !fits,
            ghosts: Boolean(ghosts)
        };
    }

    function drawTree(run, geo, frame) {
        const s = run.scene;
        const v = frame.view;
        const r = geo.r;
        const out = [];
        const book = geo.book;
        const bookX = (k) => book.x0 + k * (book.cw + book.gap);

        if (geo.ghosts) {
            const drawn = new Set(v.nodes.map((nv) => nv.id));
            s.nodes.filter((nd) => !drawn.has(nd.id)).forEach((nd) => {
                const p = geo.pos[nd.id];
                if (nd.parent !== null) {
                    const a = geo.pos[nd.parent];
                    const len = Math.hypot(p.x - a.x, p.y - a.y) || 1;
                    const ux = (p.x - a.x) / len,
                        uy = (p.y - a.y) / len;
                    out.push(`<line class="ghost-edge" x1="${n1(a.x + ux * r)}" y1="${n1(a.y + uy * r)}" x2="${n1(p.x - ux * r)}" y2="${n1(p.y - uy * r)}"/>`);
                }
                out.push(`<circle class="ghost" cx="${n1(p.x)}" cy="${n1(p.y)}" r="${r}"/>`);
            });
        }

        v.nodes.forEach((nv) => {
            const nd = s.nodes[nv.id];
            if (nd.parent === null) return;
            const a = geo.pos[nd.parent],
                b = geo.pos[nv.id];
            const dx = b.x - a.x,
                dy = b.y - a.y,
                len = Math.hypot(dx, dy) || 1;
            const ux = dx / len,
                uy = dy / len;
            const cls = ["edge", nv.state === "active" ? "open" : "back", nv.read ? "read" : "", nv.fresh ? "fresh" : ""].filter(Boolean).join(" ");
            out.push(`<line class="${cls}" x1="${n1(a.x + ux * r)}" y1="${n1(a.y + uy * r)}" x2="${n1(b.x - ux * (r + 2))}" y2="${n1(b.y - uy * (r + 2))}"/>`);
        });


        if (book && v.link) {
            const p = geo.pos[v.link.node];
            const x = bookX(v.link.arg) + book.cw / 2;
            out.push(`<g class="book-link fresh">${arrow(x, book.y - 4, p.x, p.y + r + 6, "link", 8)}</g>`);
        }

        v.nodes.forEach((nv) => {
            const p = geo.pos[nv.id];
            const cls = ["node", nv.read ? "read" : `t${nv.arg}`, nv.state, nv.current ? "current" : "", nv.ask ? "ask" : "", nv.fresh ? "fresh" : ""].filter(Boolean).join(" ");
            const parts = [];
            if (nv.current || nv.ask) parts.push(`<circle class="ring" r="${r + 5}"/>`);
            parts.push(`<circle class="disc" r="${r}"/>`);
            parts.push(`<text class="arg" y="1" style="font-size:${Math.max(12, Math.round(r * 0.95))}px">${nv.arg}</text>`);
            if (nv.value !== null || nv.ask) {
                const label = nv.ask ? "?" : String(nv.value);
                const w = 9 + 7 * label.length;
                const bx = geo.compact ? -w / 2 : Math.round(r * 0.5),
                    by = geo.compact ? r + 1 : Math.round(r * 0.42);
                parts.push(`<g class="badge${nv.freshValue ? " fresh hot" : ""}"><rect x="${bx}" y="${by}" width="${w}" height="16"/><text x="${n1(bx + w / 2)}" y="${by + 8.5}">${esc(label)}</text></g>`);
            }
            out.push(`<g class="${cls}" transform="translate(${n1(p.x)} ${n1(p.y)})">${parts.join("")}</g>`);
        });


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
            if (book.above) out.push(text(book.x0, y - 7, "NOTEBOOK: ways(k)", "strip-label start"));
            else {
                out.push(text(book.x0 - 14, y + book.cw / 2 - 2, "NOTEBOOK", "strip-label end"));
                out.push(text(book.x0 - 14, y + book.cw / 2 + 14, "ways(k)", "strip-index end"));
            }
            for (let k = 0; k < book.count; k++) {
                const x = bookX(k);
                const value = v.notebook[k];
                const cls = ["cell", value === null ? "empty" : "filled", v.wrote.includes(k) ? "current fresh" : "", v.readArg === k ? "readhit" : ""].filter(Boolean).join(" ");
                out.push(`<g class="${cls}"><rect x="${x}" y="${y}" width="${book.cw}" height="${book.h}"/>` +
                    text(x + book.cw / 2, y + 11, k, "idx") +
                    (value === null ? "" : text(x + book.cw / 2, y + book.h * (geo.compact ? 0.76 : 0.62), value, "val", ` style="font-size:19px"`)) + "</g>");
            }
        }
        return out.join("");
    }



    const arcHeight = (d) => Math.min(92, 22 + 14 * d);

    function layoutRow(run, avail) {
        const s = run.scene;
        const maxCount = Math.max(...s.strips.filter((st) => st.type !== "chips").map((st) => st.count));
        const swept = run.frames.some((f) => f.view.sweep || (f.view.sweeps || []).length);
        let cell = s.cell || 60;
        let gap = s.gap === undefined ? 12 : s.gap;
        let padX = 18;
        const fits = avail >= padX * 2 + 118 + maxCount * (cell + gap) - gap + (swept ? 150 : 46);
        if (!fits) {
            padX = 10;
            const pitch = Math.max(24, Math.min(cell + gap, Math.floor((avail - padX * 2) / maxCount)));
            gap = Math.max(3, Math.min(gap, Math.round(pitch * 0.16)));
            cell = pitch - gap;
        }
        const cellH = Math.max(cell, 44);
        const pitch = cell + gap;
        const labelW = fits ? 118 : 0;
        const x0 = padX + labelW;
        const need = {};
        s.strips.forEach((st) => {
            need[st.id] = {
                arcMax: 0,
                labels: false,
                tags: Boolean(st.sub),
                sweep: false,
                marks: false,
                drops: false
            };
        });
        run.frames.forEach((f) => {
            const v = f.view;
            (v.arcs || []).forEach((a) => {
                need[a.strip].arcMax = Math.max(need[a.strip].arcMax, Math.abs(a.to - a.from));
                if (a.label && a.label.length * 7.3 + 4 <= pitch + 6) need[a.strip].labels = true;
            });
            Object.keys(v.strips || {}).forEach((id) => {
                if (Object.keys(v.strips[id].tags || {}).length) need[id].tags = true;
            });
            if (v.sweep) need[v.sweep.strip].sweep = true;
            (v.sweeps || []).forEach((sw) => {
                need[sw.strip].sweep = true;
            });
            (v.marks || []).forEach((m) => {
                need[m.strip].marks = true;
            });
            (v.drops || []).forEach((d) => {
                need[d.to].drops = true;
            });
        });
        let y = 12;
        const strips = {};
        s.strips.forEach((st, k) => {
            const nd = need[st.id];
            const g = {
                id: st.id
            };
            if (k > 0) y += nd.drops ? 50 : 22;
            if (!fits) {
                g.labelY = y + 8;
                y += 20;
            }
            const arcSpace = nd.arcMax ? arcHeight(nd.arcMax) + (nd.labels ? 22 : 10) : 0;
            if (st.arc === "above") y += arcSpace;
            g.h = st.type === "cells" ? cellH : st.type === "items" ? (st.look === "house" ? 60 : 46) : 38;
            g.w = st.type === "chips" ? (fits ? 46 : Math.min(46, Math.floor((avail - padX * 2) / st.count) - 8)) : cell;
            g.top = y;
            y += g.h;
            if (nd.tags) {
                g.tagY = y + 17;
                y += 26;
            }
            if (st.arc === "below") y += arcSpace;
            if (nd.sweep) {
                g.sweepY = y + 12;
                y += fits ? 24 : 42;
            }
            if (nd.marks) {
                g.markY = y + 4;
                y += 36;
            }
            strips[st.id] = g;
        });
        const sweepRoom = fits ? (s.strips.some((st) => need[st.id].sweep) ? 150 : 46) : 0;
        const width = x0 + maxCount * pitch - gap + padX + sweepRoom;
        return {
            kind: "row",
            width: Math.round(width),
            height: Math.round(y + 12),
            compact: !fits,
            cell,
            cellH,
            pitch,
            x0,
            padX,
            strips,
            cx: (i) => x0 + i * pitch + cell / 2
        };
    }

    // At natural size the cell sets the text; in a squeezed row the longest number still has to fit.
    const valueSize = (geo, usual, label) => (geo.compact ? Math.round(Math.max(12, Math.min(22, usual * 1.3, (geo.cell - 2) / (label.length * 0.61)))) : Math.round(usual));

    function rowCell(geo, st, g, i, value, tone, fresh) {
        const x = geo.x0 + i * geo.pitch,
            y = g.top,
            w = geo.cell,
            h = g.h;
        const boolean = st.bool;
        // The cell a question is about: it shows a question mark instead of whatever it holds.
        if (tone === "ask") value = "?";
        const cls = ["cell", tone || (value === null ? "empty" : "filled"), boolean && typeof value === "boolean" ? (value ? "is-true" : "is-false") : "", fresh ? "fresh" : ""].filter(Boolean).join(" ");
        const parts = [`<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`];
        if (st.index) parts.push(text(x + w / 2, y + 11.5, i, "idx"));
        if (value === INF) parts.push(infinity(x + w / 2, y + h * (geo.compact ? 0.66 : 0.6), Math.max(16, w * 0.42), ""));
        else if (value !== null && value !== undefined) parts.push(text(x + w / 2, y + h * (geo.compact ? 0.74 : 0.62), show(value), "val", ` style="font-size:${valueSize(geo, w * 0.38, show(value))}px"`));
        return `<g class="${cls}">${parts.join("")}</g>`;
    }

    function rowItem(geo, st, g, i, value, tone) {
        const x = geo.x0 + i * geo.pitch,
            y = g.top,
            w = geo.cell,
            h = g.h;
        if (tone === "hidden") return "";
        const cls = ["item", st.look || "input", tone || ""].filter(Boolean).join(" ");
        const shape = st.look === "house" ?
            `<path d="M${x} ${y + 18}L${x + w / 2} ${y}L${x + w} ${y + 18}L${x + w} ${y + h}L${x} ${y + h}Z"/>` :
            `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`;
        return `<g class="${cls}">${shape}${text(x + w / 2, y + (st.look === "house" ? h * 0.68 : h * 0.56), show(value), "val", ` style="font-size:${valueSize(geo, w * 0.32, show(value))}px"`)}</g>`;
    }

    function rowChip(geo, g, k, value, tone) {
        const x = geo.x0 + k * (g.w + 8),
            y = g.top;
        return `<g class="chip ${tone || ""}"><rect x="${x}" y="${y}" width="${g.w}" height="${g.h}"/>${text(x + g.w / 2, y + g.h * 0.56, value, "val", ' style="font-size:17px"')}</g>`;
    }

    // Keep a centred label of width w inside the drawing; at natural size nothing moves.
    const inside = (geo, x, w) => (geo.compact ? Math.max(w / 2 + 3, Math.min(geo.width - w / 2 - 3, x)) : x);

    function drawRow(run, geo, frame) {
        const s = run.scene;
        const v = frame.view;
        const out = [];
        const cx = geo.cx;

        s.strips.forEach((st) => {
            const g = geo.strips[st.id];
            if (geo.compact) {
                out.push(text(geo.padX, g.labelY + 4, st.label.replace("\n", " ") + (st.index ? `, by ${st.index}` : ""), "strip-label"));
                return;
            }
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
                    const tag = (sv.tags[i] || [])[0] || (st.sub && st.sub[i] ? {
                        text: st.sub[i],
                        tone: "sub"
                    } : null);
                    if (!tag) continue;
                    const w = tag.text.length * 7 + 12;
                    const at = inside(geo, cx(i), w);
                    const box = tag.tone === "warn" ? `<rect x="${n1(at - w / 2)}" y="${g.tagY - 12}" width="${w}" height="18"/>` : "";
                    out.push(`<g class="tag ${tag.tone}${tag.tone === "sub" ? "" : " fresh"}">${box}${text(at, g.tagY + 1, tag.text, "")}</g>`);
                }
            }
        });


        (v.drops || []).forEach((d) => {
            const a = geo.strips[d.from],
                b = geo.strips[d.to];
            const x = cx(d.at);
            const y1 = a.top + a.h + 5,
                y2 = b.top - 4;
            out.push(`<g class="drop ${d.tone} fresh">${arrow(x, y1, x, y2, d.tone, 9)}${d.label ? text(inside(geo, x + 8 + (geo.compact ? d.label.length * 3.7 : 0), d.label.length * 7.4), (y1 + y2) / 2 + 4, d.label, geo.compact ? "arc-label halo" : "arc-label", "") : ""}</g>`);
        });



        const arcs = v.arcs || [];
        const landing = {};
        arcs.forEach((a, k) => {
            (landing[`${a.strip}:${a.to}`] = landing[`${a.strip}:${a.to}`] || []).push(k);
        });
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
            const ux0 = xe - mx,
                uy0 = yb - cy,
                len = Math.hypot(ux0, uy0) || 1;
            const ux = ux0 / len,
                uy = uy0 / len;
            const tip = 9;
            const ex = xe - ux * tip * 0.7,
                ey = yb - uy * tip * 0.7;


            const forward = a.from < a.to;
            const label = a.label && (!geo.compact || a.label.length * 7.3 + 4 <= geo.pitch + 6) ? text(xs + (forward ? 5 : -5), up ? yb - 9 : yb + 19, a.label, `arc-label halo ${forward ? "start" : "end"}`) : "";
            out.push(`<g class="arc ${a.tone} fresh"><path d="M${n1(xs)} ${n1(yb)}Q${n1(mx)} ${n1(cy)} ${n1(ex)} ${n1(ey)}"/>${head(xe, yb, ux, uy, tip, "tip")}${label}</g>`);
        });


        [].concat(v.sweep ? [v.sweep] : [], v.sweeps || []).forEach((sw) => {
            const g = geo.strips[sw.strip];
            const x1 = cx(sw.from),
                x2 = cx(sw.to),
                y = g.sweepY;
            const label = geo.compact ? text(inside(geo, (x1 + x2) / 2, sw.label.length * 7.3), y + 19, sw.label, "sweep-label") :
                text(Math.max(x1, x2) + 14, y + 4, sw.label, "sweep-label start");
            out.push(`<g class="sweep">${arrow(x1, y, x2, y, "sweep", 9)}${label}</g>`);
        });


        (v.marks || []).forEach((m) => {
            const g = geo.strips[m.strip];
            const x = cx(m.at),
                y = g.markY;
            out.push(`<g class="mark">${head(x, y, 0, -1, 11, "tip")}${text(inside(geo, x, m.text.length * 8.6), y + 24, m.text, "mark-label")}</g>`);
        });
        return out.join("");
    }



    function layoutTable(run, avail) {
        const s = run.scene;
        let cell = 52;
        let gx = s.labelled ? 50 : 30;
        let gy = s.labelled ? 30 : 24;
        let headW = s.headWidth || (s.labelled ? 62 : 30);
        const headH = s.labelled ? 46 : 26;
        let padX = 14;
        const padTop = 10;
        let padRight = s.labelled ? 52 : 18;
        const fits = avail >= padX + headW + s.cols * (cell + gx) - gx + padRight;
        if (!fits) {
            padX = 6;
            padRight = 8;
            headW = s.headWidth ? 66 : s.labelled ? 44 : 22;
            const pitch = Math.max(33, Math.min(cell + gx, (avail - padX - headW - padRight) / s.cols));
            gx = Math.max(7, Math.min(gx, Math.round(pitch * 0.2)));
            cell = Math.min(52, Math.floor(pitch - gx));
            gx = Math.floor(pitch) - cell;
            gy = Math.max(12, Math.min(gy, gx + 4));
        }
        const x = (c) => padX + headW + c * (cell + gx);
        const y = (r) => padTop + headH + r * (cell + gy);
        return {
            kind: "table",
            cell,
            gx,
            gy,
            headW,
            headH,
            padX,
            padTop,
            compact: !fits,
            flags: cell >= 44,
            labels: fits || gx >= 40,
            tip: Math.min(9, Math.max(6, gx - 4)),
            x,
            y,
            width: Math.round(x(s.cols - 1) + cell + padRight),
            height: Math.round(y(s.rows - 1) + cell + 14)
        };
    }

    function tableArrow(geo, a, cls) {
        const [r0, c0] = a.from, [r1, c1] = a.to;
        const w = geo.cell;
        const fx = geo.x(c0),
            fy = geo.y(r0),
            tx = geo.x(c1),
            ty = geo.y(r1);
        const pad = geo.compact ? 1 : 4;
        const up = r0 > r1;
        let x1, y1, x2, y2, lx, ly, anchor = "middle";
        if (c0 === c1) {
            x1 = x2 = tx + w / 2;
            y1 = up ? fy - pad : fy + w + pad;
            y2 = up ? ty + w + pad : ty - pad;
            lx = x1 + 7;
            ly = (y1 + y2) / 2 + 4;
            anchor = "start";
        } else if (r0 === r1) {
            y1 = y2 = ty + w / 2;
            x1 = fx + w + pad;
            x2 = tx - pad;
            lx = (x1 + x2) / 2;
            ly = y1 - 8;
        } else {
            const near = geo.compact ? 0 : 3;
            x1 = fx + w + near;
            y1 = up ? fy - near : fy + w + near;
            x2 = tx - near;
            y2 = up ? ty + w + near : ty - near;
            lx = (x1 + x2) / 2;
            ly = (y1 + y2) / 2 + 4;
        }
        const label = a.label && geo.labels ? text(lx, ly, a.label, `arc-label halo${anchor === "start" ? " start" : ""}`) : "";
        return `<g class="tarrow ${cls} fresh">${arrow(x1, y1, x2, y2, cls, geo.tip)}${label}</g>`;
    }

    function drawTable(run, geo, frame) {
        const s = run.scene;
        const v = frame.view;
        const w = geo.cell;
        const out = [];
        const blocked = (r, c) => (s.blocks || []).some(([a, b]) => a === r && b === c);
        const unused = new Set((s.unused || []).map(([r, c]) => `${r},${c}`));

        out.push('<defs><pattern id="dp-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="hatch" x1="0" y1="0" x2="0" y2="7"/></pattern></defs>');


        const heading = (h, x, y) => {
            if (h.empty && geo.compact) return text(x, y + 3, "none", "head-empty");
            if (h.empty) return text(x, y - 5, h.text, "head-empty") + text(x, y + 8, h.sub, "head-empty");
            if (h.note) return text(x, y - 2, h.text, "head-item") + text(x, y + 13, h.note, "head-sub");
            if (s.labelled) return text(x, y - 2, h.text, "head-char") + text(x, y + 13, h.sub, "head-sub");
            return text(x, y + 4, h.text, "head-sub");
        };
        s.colHead.forEach((h, c) => out.push(heading(h, geo.x(c) + w / 2, geo.padTop + geo.headH / 2 - 2)));
        s.rowHead.forEach((h, r) => out.push(heading(h, geo.padX + geo.headW / 2 - 4, geo.y(r) + w / 2)));
        if (s.corner) out.push(text(geo.padX + geo.headW / 2 - 4, geo.padTop + geo.headH / 2 + 2, s.corner, "head-sub"));
        if (s.labelled && s.rowWord && !geo.compact) {
            out.push(text(geo.padX + geo.headW / 2 - 4, geo.padTop + 12, s.rowWord, "head-word"));
            out.push(text(geo.padX + geo.headW / 2 - 4, geo.padTop + 28, `vs ${s.colWord}`, "head-word"));
        }

        for (let r = 0; r < s.rows; r++) {
            for (let c = 0; c < s.cols; c++) {
                if (unused.has(`${r},${c}`)) continue;
                const x = geo.x(c),
                    y = geo.y(r);
                const asked = v.tones[`${r},${c}`] === "ask";
                const value = asked ? "?" : v.grid[r][c];
                const tone = v.tones[`${r},${c}`] || (value === null ? "empty" : "filled");
                const isBlock = blocked(r, c);
                const cls = ["cell", tone, isBlock ? "block" : "", !geo.flags && v.flags[`${r},${c}`] ? "flagged" : "", tone === "current" ? "fresh" : ""].filter(Boolean).join(" ");
                const parts = [`<rect x="${x}" y="${y}" width="${w}" height="${w}"/>`];
                if (isBlock) parts.push(`<rect class="hatch-fill" x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${w - 2}"/>`);
                if (s.costs) parts.push(text(x + (geo.compact ? 3 : 5), y + (geo.compact ? 11 : 13), s.costs[r][c], "cost"));
                const size = geo.compact ? Math.round(Math.max(12, Math.min(21, w * 0.42, (w - 3) / (String(value).length * 0.61)))) : 21;
                const low = geo.compact && s.costs ? 0.84 : 0.6;
                if (value !== null) parts.push(text(x + w / 2, y + w * (v.flags[`${r},${c}`] && geo.flags ? 0.52 : low), value, `val${isBlock ? " halo" : ""}`, ` style="font-size:${size}px"`));
                if (v.flags[`${r},${c}`] && geo.flags) parts.push(text(x + w / 2, y + w - 7, v.flags[`${r},${c}`], "flag"));
                out.push(`<g class="${cls}">${parts.join("")}</g>`);
            }
        }
        const arrows = (v.arrows || []).slice().sort((p, q) => (p.tone === "win") - (q.tone === "win"));
        arrows.forEach((a) => out.push(tableArrow(geo, a, a.tone)));
        return out.join("");
    }



    // width: the room the drawing may take. Without it, or when it fits, the drawing has its natural size.
    function layout(run, options = {}) {
        const avail = options.width || INF;
        if (run.scene.kind === "tree") return layoutTree(run, avail, options.ghosts);
        if (run.scene.kind === "row") return layoutRow(run, avail);
        return layoutTable(run, avail);
    }

    function render(svg, run, geo, frame) {
        const body = run.scene.kind === "tree" ? drawTree(run, geo, frame) : run.scene.kind === "row" ? drawRow(run, geo, frame) : drawTable(run, geo, frame);
        svg.setAttribute("viewBox", `0 0 ${geo.width} ${geo.height}`);
        svg.setAttribute("width", Math.round(geo.width * (geo.zoom || 1)));
        svg.setAttribute("height", Math.round(geo.height * (geo.zoom || 1)));
        svg.style.minWidth = geo.compact ? `${geo.width}px` : "";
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

    window.DPDraw = {
        layout,
        render,
        panel,
        rich
    };
})();