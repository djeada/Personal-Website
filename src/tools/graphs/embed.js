// First script in the head of the grid page and of DP Lab, before anything is drawn.
// ?embed=1 shows the tool alone, without ads. The styles are in practice.css.
(function() {
    "use strict";

    const root = document.documentElement;
    const embedded = new URLSearchParams(window.location.search).get("embed") === "1";
    if (embedded) {
        root.classList.add("tool-embed");
        // The ad script comes from another site, so this keeps it from loading.
        const policy = document.createElement("meta");
        policy.httpEquiv = "Content-Security-Policy";
        policy.content = "script-src 'self' 'unsafe-inline' blob:";
        document.head.appendChild(policy);
    }

    const title = () => document.querySelector("h1").textContent.trim();
    const escape = (text) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

    function address(query, embed) {
        const all = [embed ? "embed=1" : "", query].filter(Boolean).join("&");
        return document.querySelector("link[rel=canonical]").href + (all ? `?${all}` : "");
    }

    function make(tag, attrs, ...children) {
        const node = document.createElement(tag);
        Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
        node.append(...children);
        return node;
    }

    async function copyFrom(field) {
        try {
            await navigator.clipboard.writeText(field.value);
            return true;
        } catch (error) {
            field.focus();
            field.select();
            return document.execCommand("copy");
        }
    }

    // Only in a frame: the title and the way to the full page, with the same setup.
    function addBar(query) {
        const main = document.querySelector("main");
        const link = make("a", {
            "aria-label": `Open the full page: ${title()}`,
            target: "_blank",
            rel: "noopener"
        }, "Open full page");
        const point = () => {
            link.href = address(query(), false);
        };
        point();
        ["pointerdown", "focus", "click"].forEach((type) => link.addEventListener(type, point));
        main.prepend(make("p", {
            class: "embed-bar"
        }, make("span", {}, title()), link));
        main.querySelectorAll("a[href]:not([href^='#'])").forEach((a) => {
            a.target = "_blank";
            a.rel = "noopener";
        });
    }

    // Only on the full page: a link to this setup, and the code that puts it in another page.
    function addPanel(query, note) {
        const status = make("p", {
            class: "share-status",
            role: "status"
        });
        const fills = [];
        const row = (id, text, button, read, done) => {
            const field = make("textarea", {
                id,
                readonly: "",
                rows: "2",
                spellcheck: "false"
            });
            const copy = make("button", {
                type: "button",
                class: "action-btn"
            }, button);
            const fill = () => {
                const value = read();
                if (field.value !== value) field.value = value;
            };
            fills.push(fill);
            field.addEventListener("focus", () => {
                fill();
                field.select();
            });
            copy.addEventListener("click", async () => {
                fill();
                status.textContent = await copyFrom(field) ? done : "The browser blocked copying. Select the text in the box and copy it.";
            });
            return make("div", {
                class: "share-row"
            }, make("label", {
                for: id
            }, text), field, copy);
        };
        const frame = () => `<iframe src="${escape(address(query(), true))}" title="${escape(title())}" width="800" height="600" ` +
            'style="max-width:100%;border:1px solid #9aa6b5" loading="lazy" allow="clipboard-write" allowfullscreen></iframe>';
        const box = make("section", {
                class: "share-box",
                "aria-labelledby": "share-title"
            },
            make("h2", {
                id: "share-title"
            }, "Use in class"),
            make("p", {}, note),
            row("share-link", "Link to this setup", "Copy link", () => address(query(), false), "Link copied."),
            row("share-code", "Embed it in a course page", "Copy embed code", frame, "Embed code copied. Paste it into the HTML view of your course page."),
            status);
        document.querySelector(".tool-content").after(box);
        const refresh = () => fills.forEach((fill) => fill());
        refresh();
        // The boxes follow the tool above them without the tool having to report every change.
        ["pointerenter", "focusin"].forEach((type) => box.addEventListener(type, refresh));
        new IntersectionObserver((seen) => {
            if (seen.some((entry) => entry.isIntersecting)) refresh();
        }).observe(box);
        return refresh;
    }

    window.ToolShare = {
        embedded,
        // query: gives the current setup as a query string. note: what the two boxes hold.
        mount(query, note) {
            if (embedded) {
                addBar(query);
                return () => {};
            }
            return addPanel(query, note);
        }
    };
})();