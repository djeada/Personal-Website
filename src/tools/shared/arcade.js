(function() {
    "use strict";

    function attach(frame, button) {
        let active = false;
        let userExited = false;
        let settling = false;
        const doc = document;
        const nativeElement = () => doc.fullscreenElement || doc.webkitFullscreenElement || null;
        const label = button.querySelector(".arcade-btn-label");

        function apply(on) {
            active = on;
            frame.classList.toggle("is-fullscreen", on);
            doc.body.classList.toggle("arcade-locked", on);
            button.setAttribute("aria-pressed", String(on));
            button.setAttribute("aria-label", on ? "Exit full screen" : "Full screen");
            if (label) label.textContent = on ? "Exit" : "Full screen";
            if (on) window.scrollTo(0, 0);
        }

        async function settle() {
            if (settling) return;
            settling = true;
            while (active !== Boolean(nativeElement())) {
                const method = active ?
                    frame.requestFullscreen || frame.webkitRequestFullscreen :
                    doc.exitFullscreen || doc.webkitExitFullscreen;
                if (!method) break;
                const wanted = active;
                try {
                    await (wanted ? method.call(frame, {
                        navigationUI: "hide"
                    }) : method.call(doc));
                } catch (e) {
                    if (wanted === active) break;
                    continue;
                }
                if (wanted === active) break;
            }
            settling = false;
        }

        function enter() {
            if (active) return;
            apply(true);
            settle();
        }

        function exit(byUser) {
            if (byUser) userExited = true;
            apply(false);
            settle();
        }

        function toggle() {
            if (active) exit(true);
            else {
                userExited = false;
                enter();
            }
        }

        function autoEnter() {
            if (active || userExited) return;
            if (window.matchMedia("(pointer: coarse)").matches) enter();
        }

        function onNativeChange() {
            if (!settling && active && !nativeElement()) {
                userExited = true;
                apply(false);
            }
        }

        doc.addEventListener("fullscreenchange", onNativeChange);
        doc.addEventListener("webkitfullscreenchange", onNativeChange);
        button.addEventListener("click", () => {
            toggle();
            button.blur();
        });

        return {
            enter,
            exit,
            toggle,
            autoEnter,
            get active() {
                return active;
            }
        };
    }

    window.ArcadeFullscreen = {
        attach
    };
})();