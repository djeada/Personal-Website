document.addEventListener("DOMContentLoaded", function() {
    const inputText = document.getElementById("input-text");
    const outputText = document.getElementById("output-text");
    const status = document.getElementById("example-status");
    const copyButton = document.getElementById("copy");

    function stripHTML(input) {
        const doc = new DOMParser().parseFromString(input, "text/html");
        return doc.body.textContent || "";
    }

    function update() {
        outputText.value = inputText.value.trim() ? stripHTML(inputText.value) : "";
    }

    inputText.addEventListener("input", () => {
        update();
        status.textContent = "Your text stays in this browser.";
    });
    document.getElementById("process").addEventListener("click", update);

    document.getElementById("clear").addEventListener("click", () => {
        inputText.value = "";
        update();
        status.textContent = "Paste your HTML into the first box.";
        inputText.focus();
    });

    document.getElementById("load-example").addEventListener("click", () => {
        inputText.value = inputText.defaultValue;
        update();
        status.textContent = "Example loaded and processed. Change it to see what happens.";
    });

    copyButton.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(outputText.value);
            status.textContent = "The plain text is on the clipboard.";
        } catch (error) {
            outputText.select();
            status.textContent = "Press Ctrl+C to copy the selected text.";
        }
    });

    document.getElementById("download").addEventListener("click", () => {
        const url = URL.createObjectURL(new Blob([outputText.value], {
            type: "text/plain"
        }));
        const link = document.createElement("a");
        link.href = url;
        link.download = "stripped_text.txt";
        link.click();
        URL.revokeObjectURL(url);
    });

    // The first click into the untouched example selects it, so pasting replaces it.
    let offered = false;
    inputText.addEventListener("click", () => {
        if (offered || inputText.value !== inputText.defaultValue) return;
        offered = true;
        if (inputText.selectionStart === inputText.selectionEnd) inputText.select();
    });

    // A browser may bring back typed text after a reload, and the result has to match it.
    update();
});
