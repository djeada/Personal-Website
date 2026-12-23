"use strict";
// Writes the gender rules on the game page and the word-list pages from words.json:
//
//     node scripts/der_die_das/build_pages.js           write what is out of date
//     node scripts/der_die_das/build_pages.js --check   only report it
//
// In a full site build this runs after add_search_features.py, like the phonics pages, because the
// lists take their menu, footer and head from the finished game page.
const fs = require("fs");
const path = require("path");
const { PAGE, TOOL, apply, load, squash } = require("./rules_block.js");
const { build, wrap } = require("./list_pages.js");

function output() {
    const template = apply(fs.readFileSync(PAGE, "utf8"));
    const files = { "index.html": template };
    build(load()).forEach((page) => {
        files[`lists/${page.file}`] = wrap(template, page);
    });
    return files;
}

function stale(files = output()) {
    return Object.keys(files).filter((file) => {
        const target = path.join(TOOL, file);
        return !fs.existsSync(target) || squash(fs.readFileSync(target, "utf8")) !== squash(files[file]);
    });
}

function run(check) {
    const files = output();
    const old = stale(files);
    if (check) {
        old.forEach((file) => console.error(`Out of date: ${file}`));
        if (old.length) console.error("Run: node scripts/der_die_das/build_pages.js");
        process.exitCode = old.length ? 1 : 0;
        return;
    }
    fs.mkdirSync(path.join(TOOL, "lists"), { recursive: true });
    old.forEach((file) => fs.writeFileSync(path.join(TOOL, file), files[file]));
    console.log(`Der Die Das pages: ${old.length} written, ${Object.keys(files).length - old.length} unchanged.`);
}

module.exports = { output, stale };
if (require.main === module) run(process.argv.includes("--check"));
