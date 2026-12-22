document.addEventListener("DOMContentLoaded", () => {
    "use strict";
    const algorithms = window.SortTraces,
        race = document.getElementById("race"),
        button = document.getElementById("race-start"),
        spread = (n, i) => Math.round(5 + 94 * i / Math.max(1, n - 1));
    const lanes = Object.entries(algorithms).map(([key, a]) => {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "lab-lane";
        el.innerHTML = "<b><i></i><span></span></b><canvas></canvas><small></small><small></small>";
        const name = el.querySelector("i");
        name.replaceWith(a.name.replace(" Sort", ""));
        race.append(el);
        const [count, writes] = el.querySelectorAll("small");
        return {
            key,
            a,
            el,
            place: el.querySelector("b span"),
            canvas: el.querySelector("canvas"),
            count,
            writes
        };
    });
    let raf = 0,
        cost = 0,
        running = false,
        lab = null;

    /* One unit of work is one comparison or one write, for every algorithm. */
    const work = (f) => f.cmp + f.moves;
    const longest = () => Math.max(...lanes.map((l) => l.total));

    function drawRace() {
        const colors = window.ArrayLab.palette();
        lanes.forEach((l) => {
            const frames = l.trace.frames;
            while (l.at < frames.length - 1 && work(frames[l.at + 1]) <= cost) l.at++;
            const f = frames[l.at];
            window.ArrayLab.drawBars(l.canvas, l.trace, f, null, 1, {
                small: true,
                colors
            });
            l.count.textContent = `${f.cmp} comparisons`;
            l.writes.textContent = `${f.moves} writes`;
            const place = 1 + lanes.filter((o) => o.total < l.total).length;
            l.place.textContent = cost >= l.total ? `${place}${["st", "nd", "rd"][place - 1] || "th"}` : "";
        });
    }

    function resetRace(values) {
        cancelAnimationFrame(raf);
        running = false;
        lanes.forEach((l) => {
            l.trace = l.a.trace(values);
            l.total = work(l.trace.frames.at(-1));
            l.at = 0;
        });
        cost = 0;
        button.textContent = "Start the race";
        drawRace();
    }

    button.addEventListener("click", () => {
        if (running) {
            running = false;
            cancelAnimationFrame(raf);
            button.textContent = "Continue";
            return;
        }
        if (cost >= longest()) {
            cost = 0;
            lanes.forEach((l) => {
                l.at = 0;
            });
        }
        running = true;
        button.textContent = "Pause";
        let last = performance.now();
        const pace = longest() / 12000;
        const tick = (now) => {
            cost = window.ArrayLab.reduced.matches ? longest() : cost + Math.min(100, now - last) * pace;
            last = now;
            drawRace();
            if (cost >= longest()) {
                running = false;
                button.textContent = "Race again";
            } else raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
    });

    lab = window.ArrayLab.create({
        canvas: "sorting-canvas",
        algorithms,
        first: "bubble",
        run: (a, values) => a.trace(values),
        data: (l) => resetRace(l.original),
        changed: () => {
            const key = document.getElementById("algorithm").value;
            lanes.forEach((l) => l.el.setAttribute("aria-pressed", String(l.key === key)));
        },
        theme: drawRace,
        presets: {
            nearly(n) {
                const v = Array.from({
                    length: n
                }, (_, i) => spread(n, i));
                for (let k = 0; k < Math.max(1, n / 10); k++) {
                    const i = Math.floor(Math.random() * (n - 1));
                    [v[i], v[i + 1]] = [v[i + 1], v[i]];
                }
                return v;
            },
            reverse: (n) => Array.from({
                length: n
            }, (_, i) => spread(n, n - 1 - i)),
            few: (n) => Array.from({
                length: n
            }, () => [20, 40, 60, 80][Math.floor(Math.random() * 4)])
        }
    });
    lanes.forEach((l) => l.el.addEventListener("click", () => {
        lab.choose(l.key);
        document.querySelector(".canvas-container").scrollIntoView({
            block: "nearest",
            behavior: window.ArrayLab.reduced.matches ? "auto" : "smooth"
        });
    }));
    new ResizeObserver(drawRace).observe(race);
});
