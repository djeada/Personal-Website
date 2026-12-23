// Keeps what a student types on a worksheet, and prints long answers in full.
(function() {
    "use strict";
    const fields = [...document.querySelectorAll("main input, main textarea")];
    // Only this tab remembers the answers: the next student at a shared computer must not see them.
    const key = "optics-worksheet:" + location.pathname.replace(/\.html$/, "");

    let saved = [];
    try {
        saved = JSON.parse(sessionStorage.getItem(key)) || [];
    } catch {
        // Storage is blocked. The worksheet still works, but a reload empties it.
    }

    // A text box can't grow on paper, so a printed answer comes from this copy.
    const copies = new Map(fields.filter((field) => field.matches("textarea")).map((field) => {
        const copy = document.createElement("div");
        copy.className = "ws-written";
        copy.setAttribute("aria-hidden", "true");
        field.after(copy);
        return [field, copy];
    }));

    function copyForPrint() {
        copies.forEach((copy, field) => {
            copy.textContent = field.value;
            field.classList.toggle("is-filled", field.value.trim() !== "");
        });
    }

    fields.forEach((field, i) => {
        if (saved.length === fields.length && saved[i] && !field.value) field.value = saved[i];
    });
    copyForPrint();

    document.querySelector("main").addEventListener("input", () => {
        copyForPrint();
        try {
            sessionStorage.setItem(key, JSON.stringify(fields.map((field) => field.value)));
        } catch {
            // Storage is blocked or full.
        }
    });
    window.addEventListener("beforeprint", copyForPrint);
})();