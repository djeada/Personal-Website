(function(root, factory) {
    const m = factory();
    if (typeof module === "object" && module.exports) module.exports = m;
    else root.OpticsLab = m;
})(typeof self !== "undefined" ? self : this, function() {
    "use strict";



    const easeInOut = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);


    function pingPong(lo, hi, from, seconds, t) {
        if (!(hi > lo)) return lo;
        const u = ((from - lo) / (hi - lo) + t / seconds) % 2;
        return lo + (hi - lo) * (u <= 1 ? u : 2 - u);
    }


    function parseSet(text) {
        return String(text || "").split(",").map((part) => part.trim()).filter(Boolean).map((part) => {
            const eq = part.indexOf("=");
            if (eq < 1) throw new Error("guide: expected id=value, got \"" + part + "\"");
            return [part.slice(0, eq).trim(), part.slice(eq + 1).trim()];
        });
    }


    function parseSweep(text) {
        if (!text) return null;
        const [id, from, to, seconds] = String(text).split(":").map((s) => s.trim());
        const sweep = {
            id,
            from: Number(from),
            to: Number(to),
            seconds: seconds ? Number(seconds) : 5
        };
        if (!id || ![sweep.from, sweep.to, sweep.seconds].every(Number.isFinite) || sweep.seconds <= 0) {
            throw new Error("guide: expected id:from:to[:seconds], got \"" + text + "\"");
        }
        return sweep;
    }

    const api = {
        easeInOut,
        pingPong,
        parseSet,
        parseSweep
    };
    if (typeof document === "undefined") return api;



    const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fire = (el, type) => el.dispatchEvent(new Event(type, {
        bubbles: true
    }));

    function setRange(range, value, final) {
        range.value = String(value);
        fire(range, "input");
        if (final) fire(range, "change");
    }


    let motion = null;

    function stopMotion() {
        if (!motion) return;
        const m = motion;
        motion = null;
        cancelAnimationFrame(m.raf);
        if (m.range) fire(m.range, "change");
        m.onStop();
    }

    function animate({
        range,
        frame,
        onStop = () => {}
    }) {
        stopMotion();
        const m = {
            range,
            onStop,
            raf: 0
        };
        let start = null;
        const tick = (now) => {
            if (motion !== m) return;
            if (start === null) start = now;
            if (frame((now - start) / 1000) === false) stopMotion();
            else m.raf = requestAnimationFrame(tick);
        };
        motion = m;
        m.raf = requestAnimationFrame(tick);
    }


    function glide(range, from, to, seconds, done) {
        if (reducedMotion()) {
            setRange(range, to, true);
            if (done) done();
            return;
        }
        animate({
            range,
            frame(t) {
                const x = Math.min(1, t / seconds);
                setRange(range, from + (to - from) * easeInOut(x));
                if (x < 1) return true;
                setRange(range, to);
                return false;
            },
            onStop: done
        });
    }



    function addSweepButtons() {
        document.querySelectorAll(".options-sidebar input[type=range]:not([data-no-sweep])").forEach((range) => {
            const num = range.__opticsNum;
            if (!num) return;
            const wrap = num.input.closest(".optics-num-wrap");
            const name = range.getAttribute("aria-label") || "this value";
            const button = document.createElement("button");
            button.type = "button";
            button.className = "optics-sweep";
            button.title = "Sweep through the range";
            const paint = (on) => {
                button.setAttribute("aria-pressed", String(on));
                button.setAttribute("aria-label", (on ? "Stop sweeping: " : "Sweep: ") + name);
            };
            paint(false);
            button.addEventListener("click", () => {
                if (button.getAttribute("aria-pressed") === "true") return stopMotion();
                if (range.disabled) return;
                const lo = Number(range.min || 0),
                    hi = Number(range.max || 100),
                    from = Number(range.value);
                animate({
                    range,
                    frame: (t) => setRange(range, pingPong(lo, hi, from, 7, t)),
                    onStop: () => paint(false)
                });
                paint(true);
            });
            wrap.appendChild(button);


            const group = range.closest(".control-group");
            const value = group && group.querySelector(".control-label > :nth-child(2)");
            if (value && Number.parseFloat(value.textContent.replace("−", "-")) === Number(num.input.value) &&
                !/[=(]/.test(value.textContent)) value.classList.add("is-duplicate");
        });

        document.addEventListener("pointerdown", (event) => {
            if (!event.target.closest("input, select, [data-preset], canvas")) return;
            stopMotion();
            leaveTour();
        }, true);
        document.addEventListener("keydown", (event) => {
            if (event.target.matches && event.target.matches("input, select, canvas") && event.key !== "Tab") stopMotion();
        }, true);
    }




    const tourEnds = [];

    function leaveTour() {
        document.querySelectorAll("[data-optics-guide].is-active").forEach((guide) => guide.classList.remove("is-active"));
        tourEnds.forEach((end) => end());
    }

    function applyStep(step) {
        stopMotion();
        const preset = step.dataset.use && document.querySelector("[data-preset=\"" + step.dataset.use + "\"]");
        if (preset) preset.click();
        for (const [id, value] of parseSet(step.dataset.set)) {
            const el = document.getElementById(id);
            if (!el) throw new Error("guide: no control #" + id);
            if (el.type === "checkbox" || el.type === "radio") {
                el.checked = value === "on";
                fire(el, "input");
            } else if (el.type === "range") {
                setRange(el, value);
            } else {
                el.value = value;
                fire(el, "input");
            }
            fire(el, "change");
        }
    }

    function initGuide(guide) {
        const steps = [...guide.querySelectorAll("ol > li")];
        const [back, show, next] = ["back", "show", "next"].map((k) => guide.querySelector("[data-guide=" + k + "]"));
        const count = guide.querySelector(".optics-guide-count");
        let current = 0;

        function paint() {
            steps.forEach((step, i) => {
                step.classList.toggle("is-current", i === current);
                step.toggleAttribute("inert", i !== current);
            });
            const open = steps[current].classList.contains("is-shown");
            count.textContent = (current + 1) + " / " + steps.length;
            back.disabled = current === 0;
            show.textContent = open ? "Replay" : "Show me";
            show.classList.toggle("primary", !open);
            next.classList.toggle("primary", open && current < steps.length - 1);
            next.disabled = current === steps.length - 1;
        }

        function go(to) {
            current = to;
            applyStep(steps[current]);
            paint();
            guide.dispatchEvent(new CustomEvent("optics:step"));
        }
        back.addEventListener("click", () => go(current - 1));
        next.addEventListener("click", () => go(current + 1));
        show.addEventListener("click", () => {
            const step = steps[current];
            applyStep(step);
            const sweep = parseSweep(step.dataset.sweep);
            step.classList.add("is-shown");
            guide.classList.add("is-active");
            paint();
            guide.dispatchEvent(new CustomEvent("optics:shown", {
                detail: step.querySelector(".guide-see").textContent.trim()
            }));
            if (step.dataset.view) {
                const view = document.querySelector(step.dataset.view);
                const box = view.getBoundingClientRect();
                if (box.top < 0 || box.top > window.innerHeight * 0.75) {
                    view.scrollIntoView({
                        block: "center",
                        behavior: reducedMotion() ? "auto" : "smooth"
                    });
                }
            }
            if (sweep) glide(document.getElementById(sweep.id), sweep.from, sweep.to, sweep.seconds);
        });
        paint();
    }



    function autoplay() {
        const button = document.querySelector("[data-autoplay]");
        if (!button || reducedMotion() || window.OPTICS_NO_AUTOPLAY) return;
        if (button.getAttribute("aria-pressed") !== "true") button.click();
    }



    function addDock() {
        const sidebar = document.querySelector(".options-sidebar"),
            content = document.querySelector(".tool-content");
        if (!sidebar || !content) return;
        sidebar.id = sidebar.id || "optics-controls";
        const dock = document.createElement("div");
        dock.className = "optics-dock";
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "optics-dock-toggle";
        toggle.setAttribute("aria-controls", sidebar.id);
        const setOpen = (open) => {
            document.body.classList.toggle("optics-sheet-open", open);
            toggle.setAttribute("aria-expanded", String(open));
            toggle.textContent = open ? "Close controls" : "Controls";
        };
        setOpen(false);
        toggle.addEventListener("click", () => setOpen(!document.body.classList.contains("optics-sheet-open")));
        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && document.body.classList.contains("optics-sheet-open")) {
                setOpen(false);
                toggle.focus();
            }
        });
        dock.appendChild(toggle);

        const play = document.querySelector("[data-play]");
        if (play) {
            const mirror = document.createElement("button");
            mirror.type = "button";
            mirror.className = "optics-dock-play";
            const copy = () => {
                mirror.textContent = play.textContent.trim();
            };
            copy();
            new MutationObserver(copy).observe(play, {
                childList: true,
                characterData: true,
                subtree: true
            });
            mirror.addEventListener("click", () => play.click());
            dock.appendChild(mirror);
        }

        const guide = document.querySelector("[data-optics-guide]");
        if (guide) {
            const caption = document.createElement("p");
            caption.className = "optics-dock-caption";
            caption.hidden = true;
            dock.prepend(caption);
            const clear = () => {
                caption.hidden = true;
            };
            guide.addEventListener("optics:shown", (event) => {
                caption.textContent = event.detail;
                caption.hidden = false;
                setOpen(false);
            });
            guide.addEventListener("optics:step", clear);
            tourEnds.push(clear);

            if (!embedded) {
                const tour = document.createElement("button");
                tour.type = "button";
                tour.className = "optics-dock-tour";
                tour.textContent = "Tour";
                tour.setAttribute("aria-label", "Go to the guided tour");
                tour.addEventListener("click", () => {
                    setOpen(false);
                    guide.scrollIntoView({
                        block: "end",
                        behavior: reducedMotion() ? "auto" : "smooth"
                    });
                    guide.querySelector("[data-guide=show]").focus({
                        preventScroll: true
                    });
                });
                dock.appendChild(tour);
            }

            new IntersectionObserver(([entry]) => dock.classList.toggle("has-guide-in-view", entry.isIntersecting), {
                threshold: 0.6
            }).observe(guide);
        }
        document.body.appendChild(dock);
        new IntersectionObserver(([entry]) => {
            dock.classList.toggle("is-visible", entry.isIntersecting);
            if (!entry.isIntersecting) setOpen(false);
        }).observe(content);
    }

    const WORKSHEETS = {
        geometric_optics: "Test the thin-lens equation",
        fresnel: "Measure a refractive index",
        polarization: "Test Malus’s law",
        interference: "When two waves cancel",
        standing_waves: "Find the speed of light with standing waves",
        interferometers: "Measure with a Michelson interferometer",
        thin_films: "Design an anti-reflection coating",
        double_slit: "Measure a wavelength with two slits",
        diffraction: "Measure a slit from its diffraction pattern",
        diffraction_grating: "Measure wavelengths with a grating"
    };

    const embedded = document.documentElement.classList.contains("optics-embed");
    const pageURL = () => document.querySelector("link[rel=canonical]").href;


    function setupURL(embed) {
        const state = window.OpticsUI.pageState();
        const query = [embed ? "embed=1" : "", state ? state.query() : ""].filter(Boolean).join("&");
        return pageURL() + (query ? "?" + query : "");
    }


    function embedCode() {
        const escape = (text) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
        return "<iframe src=\"" + escape(setupURL(true)) + "\" title=\"" + escape(document.querySelector("h1").textContent.trim()) +
            "\" width=\"800\" height=\"600\" style=\"max-width:100%;border:1px solid #9aa6b5\" loading=\"lazy\" allow=\"clipboard-write\" allowfullscreen></iframe>";
    }


    function addClassPanel() {
        const content = document.querySelector(".tool-content");
        if (!content) return;
        const make = (tag, attrs, ...children) => {
            const node = document.createElement(tag);
            for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
            node.append(...children);
            return node;
        };
        const status = make("p", {
            class: "optics-class-status",
            role: "status"
        });
        const fields = [];
        const row = (id, label, button, read, done) => {
            const field = make("textarea", {
                id,
                readonly: "",
                rows: "2",
                spellcheck: "false"
            });
            const copy = make("button", {
                type: "button",
                class: "optics-export-btn"
            }, button);
            const fill = () => {
                field.value = read();
            };
            field.addEventListener("focus", () => {
                fill();
                field.select();
            });
            copy.addEventListener("click", async () => {
                fill();
                const ok = await window.OpticsUI.copyText(field.value);
                status.textContent = ok ? done : "The browser blocked copying. Select the text in the box and copy it.";
            });
            fields.push(fill);
            return make("div", {
                class: "optics-class-row"
            }, make("label", {
                for: id
            }, label), field, copy);
        };
        const more = make("p", {
            class: "optics-class-more"
        });
        const tool = new URL(pageURL()).pathname.split("/").filter(Boolean).pop();
        if (WORKSHEETS[tool]) {
            more.append(make("a", {
                href: "../optics/worksheets/" + tool + ".html"
            }, "Printable worksheet: " + WORKSHEETS[tool]));
        }
        more.append(make("a", {
            href: "../optics/"
        }, "All 23 optics tools in order"));

        content.after(make("section", {
                class: "optics-class",
                "aria-labelledby": "optics-class-h"
            },
            make("h2", {
                id: "optics-class-h"
            }, "Use in class"),
            make("p", {}, "Set up the experiment above first. Both boxes always hold the setup you see now."),
            row("optics-class-link", "Link to this setup", "Copy link", () => setupURL(false), "Link copied."),
            row("optics-class-code", "Embed it in a course page", "Copy embed code", embedCode,
                "Embed code copied. Paste it into the HTML view of your course page."),
            status, more));
        const refresh = () => fields.forEach((fill) => fill());
        window.addEventListener("optics:state", refresh);
        refresh();
        const state = window.OpticsUI.pageState();
        if (state) state.ready.then(refresh);
    }


    function addEmbedBar() {
        const main = document.querySelector("main"),
            title = document.querySelector("h1").textContent.trim();
        const bar = document.createElement("p"),
            name = document.createElement("span"),
            link = document.createElement("a");
        bar.className = "optics-embed-bar";
        name.textContent = title;
        link.textContent = "Open full page";
        link.setAttribute("aria-label", "Open the full page: " + title);
        const point = () => {
            link.href = setupURL(false);
        };
        point();
        ["pointerdown", "focus", "click"].forEach((type) => link.addEventListener(type, point));
        bar.append(name, link);
        main.prepend(bar);
        main.querySelectorAll("a[href]:not([href^='#'])").forEach((a) => {
            a.target = "_blank";
            a.rel = "noopener";
        });
    }

    function init() {
        if (!document.body.classList.contains("optics-lab")) return;
        addSweepButtons();
        document.querySelectorAll("[data-optics-guide]").forEach(initGuide);
        addDock();
        if (embedded) addEmbedBar();
        else addClassPanel();

        if (document.readyState === "complete") setTimeout(autoplay, 0);
        else window.addEventListener("load", autoplay);
    }
    init();

    return Object.assign(api, {
        stopMotion,
        glide,
        applyStep,
        isMoving: () => motion !== null
    });
});