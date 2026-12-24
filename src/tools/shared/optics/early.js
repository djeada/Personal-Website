// Runs in the head of every optics tool, before the page is drawn, so that nothing jumps.
(function() {
    "use strict";
    const root = document.documentElement;

    // ?embed=1: only the simulation, without ads. The rest of the embed is in lab.js and lab.css.
    if (new URLSearchParams(location.search).get("embed") === "1") {
        root.classList.add("optics-embed");
        const policy = document.createElement("meta");
        policy.httpEquiv = "Content-Security-Policy";
        policy.content = "script-src 'self' 'unsafe-inline' blob:";
        document.head.appendChild(policy);
        return;
    }

    // The reel recorder films single panels, without the tour in them.
    if (window.OPTICS_NO_AUTOPLAY) return;

    // On a phone the guided tour goes right under the first plot, so that the simulation is on the first screen.
    const phone = window.matchMedia("(max-width: 620px)");
    const home = document.createComment("the guided tour is here on wide screens");

    // The part of the first panel that holds its first drawing.
    function firstPlot() {
        const canvas = [...document.querySelectorAll(".canvas-area .optics-panel canvas")].find((c) => c.offsetParent);
        let part = canvas;
        while (part && !part.parentElement.classList.contains("optics-panel")) part = part.parentElement;
        return part;
    }

    function place() {
        const guide = document.querySelector("[data-optics-guide]"),
            plot = firstPlot();
        if (!guide || !plot) return;
        if (!home.parentNode) guide.before(home);
        const target = phone.matches ? plot : home;
        if (target.nextSibling === guide) return;
        const focused = guide.contains(document.activeElement) ? document.activeElement : null;
        target.after(guide);
        if (focused) focused.focus({
            preventScroll: true
        });
    }

    // The plots get their height from the tool's script. lab.css doesn't draw that part of the
    // page before then, because everything below the plots would jump.
    if (phone.matches) root.classList.add("optics-pending");
    // On a small screen the settings open from the bar that lab.js adds at the bottom. Until then they
    // stay hidden, or they would show for a moment and take the page with them when they go.
    root.classList.add("optics-dock-pending");
    document.addEventListener("DOMContentLoaded", () => {
        place();
        root.classList.remove("optics-pending", "optics-dock-pending");
        phone.addEventListener("change", place);
        // Some tools swap their whole set of plots. The tour then moves to the first plot of the new set.
        const guide = document.querySelector("[data-optics-guide]");
        if (guide) new ResizeObserver(() => {
            if (!guide.offsetParent) place();
        }).observe(guide);
    });
})();