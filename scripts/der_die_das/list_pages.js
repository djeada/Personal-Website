"use strict";
// The word-list pages of the Der Die Das tool. Everything countable is measured on words.json;
// the sentences around it are written here. Menu, footer and head come from the game page.
const Rules = require("../../src/tools/der_die_das/rules.js");
const Lookup = require("../../src/tools/der_die_das/lookup.js");
const Lists = require("../../src/tools/der_die_das/lists.js");
const { escape } = require("./rules_block.js");

const URL_ROOT = "https://adamdjellouli.com/tools/der_die_das/lists/";
const { ARTICLE, GENDER, percent } = Rules;
const LEVELS = ["Essentials", "Core", "Expanding", "Advanced"];
const ROWS = 25;
const count = (n) => n.toLocaleString("en");
const nouns = (n) => `${count(n)} ${n === 1 ? "noun" : "nouns"}`;
const de = (text) => `<i lang="de">${text}</i>`;
const alphabetical = (list) => list.slice().sort((a, b) => a.word.localeCompare(b.word, "de") || a.articles.localeCompare(b.articles));

const TEXT = {
    ung: {
        title: ({ total }) => `German Nouns Ending in -ung: ${total} Words, Nearly All die`,
        description: ({ total, share, exceptions }) => `All ${total} common German nouns ending in -ung with article, plural and meaning. ${share} are die. See the ${exceptions} exceptions, then practise or print the list.`,
        why: [`The ending -ung turns a verb into a noun: ${de("wohnen")} becomes ${de("die Wohnung")}, ${de("lösen")} becomes ${de("die Lösung")}. Every noun made this way is feminine, and its plural adds -en: ${de("die Wohnungen")}.`,
            `The exceptions are not made from a verb with -ung. They belong to ${de("der Sprung")} and ${de("der Schwung")}, where -ung is part of the word itself.`]
    },
    "heit-keit-schaft": {
        title: () => "German Nouns Ending in -heit, -keit, -schaft: All die",
        description: ({ total }) => `${total} common German nouns ending in -heit, -keit and -schaft, all feminine, with plurals and English meanings. Practise them online or print the list.`,
        why: [`These endings make a noun for a quality, a state or a group: ${de("frei")} becomes ${de("die Freiheit")}, ${de("möglich")} becomes ${de("die Möglichkeit")}, ${de("der Freund")} becomes ${de("die Freundschaft")}. They are always feminine.`,
            "The plural, where there is one, adds -en. Many of these nouns name an idea and have no plural."]
    },
    "ion-taet": {
        title: () => "German Nouns Ending in -ion and -tät: List With Plurals",
        description: ({ total }) => `${total} common German nouns ending in -ion and -tät with article, plural and meaning. Nearly all are die: see the exceptions, then practise or print them.`,
        why: [`Most of these words look like their English cousins: ${de("die Information")}, ${de("die Situation")}, ${de("die Qualität")} (quality), ${de("die Universität")} (university). If English has -ion or -ty, the German noun is usually feminine. The plural adds -en.`,
            "The exceptions are people, animals and places that only happen to end in the same letters."]
    },
    "ie-ei": {
        title: () => "German Nouns Ending in -ie and -ei: die, With Exceptions",
        description: ({ total }) => `${total} common German nouns ending in -ie and -ei with article, plural and meaning, and the ones that are der or das instead. Practise them or print the list.`,
        why: [`Nouns in -ie are feminine, whether the ending is stressed (${de("die Energie")}, ${de("die Theorie")}) or not (${de("die Familie")}). So are nouns where -ei is an added ending, such as ${de("die Bäckerei")}, the place where a ${de("Bäcker")} works.`,
            `With -ei, check that it really is an ending. In ${de("der Schrei")} and ${de("der Brei")} it is part of the word, and those are not feminine.`]
    },
    "borrowed-feminine": {
        title: () => "German Nouns in -enz, -ik, -ur, -age, -ade, -ette, -ose",
        description: ({ total }) => `${total} common German nouns with endings from Latin, Greek and French that are nearly always die, with plurals, English meanings and the exceptions. Free to print.`,
        why: [`These endings came into German with words from Latin, Greek and French: ${de("die Konferenz")}, ${de("die Musik")}, ${de("die Kultur")}, ${de("die Garage")}, ${de("die Schokolade")}, ${de("die Zigarette")}, ${de("die Diagnose")}. As endings they are feminine.`,
            `A few native words end in the same letters. ${de("Die Frage")} and ${de("die Aussage")} are feminine as well, so the rule still gives the right answer. The words to learn separately are the exceptions under each ending.`]
    },
    e: {
        title: ({ exceptions }) => `German Nouns Ending in -e: Mostly die, ${exceptions} Exceptions`,
        description: ({ total, share }) => `${share} of ${total} common German nouns ending in -e are die. The full list with plurals and meanings, and every der and das exception grouped to learn.`,
        why: [`If a noun ends in -e and you have to guess, say ${de("die")}. The plural adds -n: ${de("die Lampe")}, ${de("die Lampen")}.`,
            `The der exceptions are mostly male people and animals: ${de("der Junge")}, ${de("der Kollege")}, ${de("der Löwe")}. Many das exceptions begin with Ge-: ${de("das Gemüse")}, ${de("das Gebäude")}, ${de("das Gemälde")}. The rest are few enough to learn on their own, starting with ${de("der Name")}, ${de("der Käse")}, ${de("das Auge")} and ${de("das Ende")}.`]
    },
    "er-erin": {
        title: ({ first }) => `German Nouns Ending in -er: der, die or das? ${first} Words`,
        description: ({ first, firstShare }) => `${firstShare} of ${first} common German nouns ending in -er are der. See which ones are die or das, with plurals and meanings, and the -erin nouns for women.`,
        why: [`When -er is added to a verb it names the person or thing that does it, and that noun is always masculine: ${de("lehren")} gives ${de("der Lehrer")}, ${de("rechnen")} gives ${de("der Rechner")}. The plural stays the same: ${de("die Lehrer")}.`,
            `In many other words -er is simply how the word ends. That is where the die and das nouns come from: ${de("die Mutter")}, ${de("die Nummer")}, ${de("das Zimmer")}, ${de("das Fenster")}. Learn those with their article.`,
            `Add -in for a woman and the noun is feminine: ${de("die Lehrerin")}, plural ${de("die Lehrerinnen")}.`]
    },
    chen: {
        title: ({ total }) => `German Nouns Ending in -chen: ${total} Words, Nearly All das`,
        description: ({ total }) => `${total} common German nouns ending in -chen with meanings. The ending makes any noun small and always das, even das Mädchen. Includes the words that only look alike.`,
        why: [`Add -chen to a noun and it becomes small or dear, and always neuter: ${de("das Brot")} becomes ${de("das Brötchen")}, ${de("die Katze")} becomes ${de("das Kätzchen")}. This is why the girl is ${de("das Mädchen")}. The ending -lein does the same: ${de("das Fräulein")}. The plural never changes.`,
            `Look at the letters before -chen. In ${de("der Kuchen")}, ${de("der Knochen")} and ${de("der Drachen")} there is no small version of anything: the word itself ends in -en. Words like these, with a vowel before -chen, are not counted here.`]
    },
    "neuter-endings": {
        title: () => "Neuter German Endings: -ment, -ett, -ma, -tum and -o",
        description: ({ total }) => `${total} common German nouns with endings that are usually das: -ment, -ett, -ma, -tum and -o. With plurals, English meanings and the der and die exceptions.`,
        why: ["Most of these are international words you already know, so the ending is quick to spot. These rules are weaker than the feminine ones: read the exceptions as part of the rule.",
            `Watch the plurals. Nouns in -o add -s (${de("die Autos")}), and nouns in -um and -ma often change their ending (${de("das Datum")}, ${de("die Daten")}; ${de("das Thema")}, ${de("die Themen")}).`]
    },
    "masculine-endings": {
        title: () => "Masculine German Endings: -ling, -ismus, -or, -ist, -ent",
        description: ({ total }) => `${total} common German nouns with endings that are usually der: -ling, -ismus, -or, -ist, -ant, -ent, -eur and -ig. With plurals, meanings and the exceptions.`,
        why: [`Many of these endings name a person: ${de("der Tourist")}, ${de("der Student")}, ${de("der Elefant")} for an animal, ${de("der Ingenieur")}, ${de("der Autor")}. Others name ideas (${de("der Optimismus")}) or things (${de("der Motor")}, ${de("der Honig")}).`,
            `Most person words in -ist, -ant and -ent add -en in every form except the basic one: ${de("der Student")}, but ${de("ich kenne den Studenten")}.`]
    },
    "by-meaning": {
        title: () => "German Noun Gender by Meaning: Days, Weather, Colours",
        description: ({ total }) => `Days, months, seasons, weather and compass points are der; colours, metals and verbs used as nouns are das. ${total} common German nouns with plurals and meanings.`,
        why: ["For some groups of nouns the meaning tells you the article, whatever the ending. These groups are small and very common, so they are worth learning first.",
            "The lists show the nouns of each group that are among the 6,000 most useful here. A few groups have a well-known odd one out, noted next to the group."]
    },
    "two-genders": {
        title: () => "German Nouns With Two Genders: der See or die See?",
        description: ({ pairs }) => `${pairs} German nouns whose meaning changes with the article, like der See (lake) and die See (sea), plus nouns where two articles are right. With plurals.`,
        why: [`Some German nouns are really two words that look the same. The article tells them apart: ${de("der See")} is a lake, ${de("die See")} is the sea. Often the plural differs too: ${de("die Bänder")} are ribbons, ${de("die Bände")} are books.`,
            "Other nouns have one meaning and two accepted articles, and a few change their article from one region to another. For those, pick one and use it everywhere."]
    }
};

const GROUP_NOTE = {
    days: `${de("Der Tag")}, ${de("der Monat")} and ${de("der Sommer")} are masculine as well. Odd ones out: ${de("die Woche")}, ${de("das Jahr")} and ${de("das Frühjahr")}.`,
    compass: `The points of the compass are masculine and have no plural.`,
    weather: `Wind, rain and storms are masculine. Odd ones out: ${de("das Wetter")}, ${de("das Gewitter")} and ${de("die Sonne")}.`,
    colours: `A colour used as a noun is neuter: ${de("das Rot der Rose")}, the red of the rose. Careful: ${de("die Orange")} is the fruit.`,
    metals: `Metals and most elements are neuter. Odd ones out: ${de("der Stahl")} and ${de("die Bronze")}.`,
    young: `The young of animals are usually neuter, like ${de("das Kind")} and ${de("das Baby")}. Odd one out: ${de("der Welpe")}, the puppy.`,
    infinitive: `Any verb can become a noun: write it with a capital letter and use ${de("das")}. ${de("Das Rauchen ist verboten")}, smoking is forbidden. Most have no plural. Where there is one it looks the same: ${de("das Treffen")}, ${de("die Treffen")}.`
};

const plural = (entry) => (entry.plural === "-" ? '<small lang="en">no plural</small>' : entry.plural ? escape(entry.plural) : '<small lang="en">not listed</small>');
const article = (entry) => entry.genders.map((gender) => `<b class="ddd-a-${gender}">${ARTICLE[gender]}</b>`).join('<small lang="en"> or </small>');
const row = (entry) => `<tr><th lang="de" scope="row"><span class="dl-article">${article(entry)}</span> ${escape(entry.word)}</th><td class="dl-plural" lang="de"><span>${plural(entry)}</span></td><td class="dl-meaning"><span>${escape(entry.meaning)}</span></td></tr>`;
const HEAD = '<thead><tr><th scope="col">Noun</th><th scope="col">Plural (die)</th><th scope="col">Meaning</th></tr></thead>';
const table = (body, label) => `<table class="dl-table"><caption>${label}</caption>${HEAD}
${body}
</table>`;

// Short tables side by side read better than one long one, on a screen and on paper.
function tables(entries, sort = alphabetical) {
    const list = sort(entries);
    const size = list.length <= 12 ? list.length : list.length <= ROWS * 2 ? Math.ceil(list.length / 2) : ROWS;
    const blocks = [];
    for (let i = 0; i < list.length; i += size) {
        const part = list.slice(i, i + size);
        const label = part.length > 1 ? `<span lang="de">${escape(part[0].word)}</span> to <span lang="de">${escape(part.at(-1).word)}</span>` : `<span lang="de">${escape(part[0].word)}</span>`;
        blocks.push(table(`<tbody>\n${part.map(row).join("\n")}\n</tbody>`, label));
    }
    return `<div class="dl-tables">\n${blocks.join("\n")}\n</div>`;
}

const section = (id, title, body) => `<section class="dl-part" id="${id}">
<h2>${title}</h2>
${body}
</section>`;

function byLevel(entries) {
    return LEVELS.map((name, i) => [name, entries.filter((entry) => entry.level === i + 1)])
        .filter(([, list]) => list.length)
        .map(([name, list]) => `<h3>${name} <small>${nouns(list.length)}</small></h3>\n${tables(list)}`).join("\n");
}

function exceptionTables(list) {
    if (list.length <= 12) return tables(list);
    return ["m", "n", "f"].map((gender) => [gender, list.filter((entry) => entry.articles === gender)])
        .filter(([, some]) => some.length)
        .map(([gender, some]) => `<h3><span class="ddd-a-${gender}" lang="de">${ARTICLE[gender]}</span> <small>${nouns(some.length)}</small></h3>\n${tables(some)}`).join("\n");
}

function endingSections(list, rules) {
    const stats = list.endings.map((ending) => {
        const rule = rules.rules().find((item) => item.suffix === ending);
        if (!rule) throw new Error(`-${ending} is no longer a reliable rule: change lists.js`);
        return rule;
    });
    const measured = (rule) => (rule.exceptions.length ? `${count(rule.hits)} of the ${nouns(rule.total)} ending in -${rule.suffix} are ${de(ARTICLE[rule.gender])} (${percent(rule.share)}).` : `All ${nouns(rule.total)} ending in -${rule.suffix} are ${de(ARTICLE[rule.gender])}.`);
    if (stats.length === 1) {
        const [rule] = stats;
        return { stats, html: [
            section("exceptions", `Exceptions to -${rule.suffix}`, `<p>${rule.exceptions.length === 1 ? "One noun is" : `${count(rule.exceptions.length)} nouns are`} not ${de(ARTICLE[rule.gender])}${rule.suffix === "e" ? ". An offensive word is left out" : ""}:</p>\n${exceptionTables(rule.exceptions)}`),
            section("nouns", `Nouns in -${rule.suffix} with ${de(ARTICLE[rule.gender])}`, `<p>The most useful nouns come first, in the four levels of the game, then in alphabetical order.</p>\n${byLevel(rule.words)}`)
        ] };
    }
    return { stats, html: stats.map((rule) => {
        const long = rule.words.length > 150;
        const except = rule.exceptions.length ? `<h3>Exceptions <small>${nouns(rule.exceptions.length)}</small></h3>\n${long ? exceptionTables(rule.exceptions).replace(/<(\/?)h3/g, "<$1h4") : tables(rule.exceptions)}` : "";
        const regular = long ? byLevel(rule.words) : `${except ? `<h3>Regular <small>${nouns(rule.words.length)}</small></h3>\n` : ""}${tables(rule.words)}`;
        return section(Lists.anchor(rule.suffix), `-${rule.suffix}`, `<p>${measured(rule)}</p>\n${long ? `${except}\n${regular}` : `${regular}\n${except}`}`);
    }) };
}

function groupSections(list, rules) {
    const groups = rules.groups();
    return list.groups.map((id) => {
        const group = groups.find((item) => item.id === id);
        const words = rules.wordsForRule(id);
        const calendar = (some) => some.slice().sort((a, b) => group.words.indexOf(a.word) - group.words.indexOf(b.word));
        return section(id, group ? group.title : "Verbs used as nouns", `<p>Always ${de(ARTICLE[group ? group.gender : "n"])} in this list. ${GROUP_NOTE[id]}</p>\n${tables(words, id === "days" ? calendar : alphabetical)}`);
    });
}

function pairSections(entries, second) {
    const pairs = Lists.pairs(entries, second);
    const either = alphabetical(entries.filter((entry) => entry.genders.length > 1 && !entry.homograph));
    const regional = alphabetical(entries.filter((entry) => entry.variants.length && !entry.homograph));
    const half = Math.ceil(pairs.length / 2);
    const groups = (some) => table(some.map(([, group]) => `<tbody class="dl-pair">\n${group.map(row).join("\n")}\n</tbody>`).join("\n"), `<span lang="de">${escape(some[0][0])}</span> to <span lang="de">${escape(some.at(-1)[0])}</span>`);
    const where = regional.map((entry) => `<tr><th lang="de" scope="row"><span class="dl-article">${article(entry)}</span> ${escape(entry.word)}</th><td lang="de">${entry.variants.map((gender) => ARTICLE[gender]).join(", ")}</td><td>${escape(entry.variantNote[0].toUpperCase() + entry.variantNote.slice(1))}</td></tr>`).join("\n");
    return { pairs, html: [
        section("meaning", "The article changes the meaning", `<p>${pairs.length} nouns with a different meaning for each article.</p>\n<div class="dl-tables">\n${groups(pairs.slice(0, half))}\n${groups(pairs.slice(half))}\n</div>`),
        section("either", "Two articles are right", `<p>${either.length} nouns that mean the same with either article.</p>\n${tables(either)}`),
        section("regions", "The article depends on the region", `<p>In standard German these take the first article. In some regions you will hear the other one.</p>\n<table class="dl-table dl-regions"><thead><tr><th scope="col">Standard</th><th scope="col">Also</th><th scope="col">Where</th></tr></thead>\n<tbody>\n${where}\n</tbody>\n</table>`)
    ] };
}

const summary = (stats) => stats.map((rule) => `<tr><th scope="row"><a href="#${Lists.anchor(rule.suffix)}">-${rule.suffix}</a></th><td lang="de"><b class="ddd-a-${rule.gender}">${ARTICLE[rule.gender]}</b></td><td>${percent(rule.share)}</td><td>${count(rule.hits)} of ${count(rule.total)}</td></tr>`).join("\n");
const SUMMARY_HEAD = '<thead><tr><th scope="col">Ending</th><th scope="col">Article</th><th scope="col">Share</th><th scope="col">Nouns</th></tr></thead>';

const actions = (list) => `<p class="dl-actions"><a class="btn primary" href="../index.html?list=${list.id}">${list.pairs ? "Practise nouns with two meanings" : "Practise these nouns"}</a><button class="btn" onclick="window.print()" type="button">Print</button></p>
<fieldset class="dl-blanks">
<legend>Leave blank to fill in</legend>
<label><input id="blankArticle" type="checkbox" /> Article</label>
<label><input id="blankPlural" type="checkbox" /> Plural</label>
<label><input id="blankMeaning" type="checkbox" /> Meaning</label>
</fieldset>`;
const CREDIT = 'Genders, plurals and most meanings from <a href="https://en.wiktionary.org/">Wiktionary</a> (CC BY-SA 4.0) via <a href="https://kaikki.org/">kaikki.org</a>; word frequency from OpenSubtitles 2018 via <a href="https://github.com/hermitdave/FrequencyWords">FrequencyWords</a> (CC BY-SA 4.0). This list is shared under the same licence.';

function main({ crumb, title, lead, body, foot = "" }) {
    const trail = [["Home", "/index.html"], ["Tools", "/core/tools.html"], ["Der Die Das Game", "/tools/der_die_das/index.html"], ...(crumb ? [["Noun lists", "/tools/der_die_das/lists/index.html"]] : [])];
    return `<main class="site-main dl" id="main-content" tabindex="-1">
<div aria-label="Breadcrumb" class="breadcrumbs" role="navigation">
<ol>
${trail.map(([name, href]) => `<li><a href="${href}">${name}</a></li>`).join("\n")}
<li><span aria-current="page">${crumb || "Noun lists"}</span></li>
</ol>
</div>
<header class="tool-header">
<h1>${title}</h1>
<p class="subtitle">${lead}</p>
</header>
${body}
<p class="dl-credit">${CREDIT}</p>
${foot}</main>`;
}

function build(entries) {
    const rules = Rules.create(entries);
    const { second } = Lookup.create(entries, rules);
    const total = count(entries.length);
    const pages = [];
    const overview = [];

    Lists.LISTS.forEach((list) => {
        const text = TEXT[list.id];
        const words = Lists.words(list, entries, rules, second);
        let html;
        let lead;
        let facts = { total: words.length };
        let rows;
        if (list.endings) {
            const { stats, html: parts } = endingSections(list, rules);
            const hits = stats.reduce((sum, rule) => sum + rule.hits, 0);
            const gender = ARTICLE[stats[0].gender];
            facts = { total: words.length, share: percent(hits / words.length), exceptions: words.length - hits, first: stats[0].total, firstShare: percent(stats[0].share) };
            const several = stats.length > 1 && list.id !== "er-erin";
            const [right, all] = several ? [hits, words.length] : [stats[0].hits, stats[0].total];
            lead = `${right === all ? `All ${nouns(all)}` : `${count(right)} of ${nouns(all)}`} ${several ? "with these endings" : `ending in -${stats[0].suffix}`} are ${de(gender)}${right === all ? "" : ` (${percent(right / all)})`}, counted on ${total} common German nouns.`;
            html = parts;
            if (stats.length > 1) html.unshift(`<section class="dl-part" id="overview">\n<h2>How reliable is each ending?</h2>\n<table class="dl-table dl-summary">${SUMMARY_HEAD}\n<tbody>\n${summary(stats)}\n</tbody>\n</table>\n</section>`);
            rows = stats.map((rule) => ({ name: `-${rule.suffix}`, href: Lists.link(rule.suffix).replace("lists/", ""), gender: rule.gender, share: percent(rule.share), total: rule.total }));
        } else if (list.groups) {
            html = groupSections(list, rules);
            lead = `${["Five", "Six", "Seven", "Eight"][list.groups.length - 5]} groups of German nouns where the meaning gives the article, with the ${words.length} that are among ${total} common nouns.`;
            rows = list.groups.map((id) => {
                const group = rules.groups().find((item) => item.id === id);
                return { name: group ? group.title : "Verbs used as nouns", href: `${list.id}.html#${id}`, gender: group ? group.gender : "n", share: "100%", total: rules.wordsForRule(id).length };
            });
        } else {
            const { pairs, html: parts } = pairSections(entries, second);
            facts = { total: words.length, pairs: pairs.length };
            html = parts;
            lead = `${pairs.length} nouns change their meaning with the article. Others are right with either, or change by region.`;
            rows = null;
        }
        const heading = list.endings ? `German nouns ending in ${list.name}` : list.groups ? "German nouns: gender by meaning" : "German nouns with two genders";
        const others = Lists.LISTS.filter((other) => other !== list);
        pages.push({
            file: `${list.id}.html`, address: list.id, title: text.title(facts), description: text.description(facts),
            main: main({
                crumb: list.endings ? list.name : heading.replace("German nouns: g", "G").replace("German nouns with", "Nouns with"), title: heading, lead,
                body: `${actions(list)}\n<section class="dl-part dl-why" id="why">\n<h2>The rule</h2>\n${text.why.map((line) => `<p>${line}</p>`).join("\n")}\n</section>\n${html.join("\n")}`,
                foot: `<section class="dl-part dl-more">\n<h2>More noun lists</h2>\n<ul>\n${others.map((other) => `<li><a href="${other.id}.html">${other.endings ? `Nouns in ${other.name}` : other.groups ? "Gender by meaning" : "Nouns with two genders"}</a></li>`).join("\n")}\n</ul>\n</section>\n`
            })
        });
        overview.push({ list, rows, facts });
    });

    const only = (gender) => percent(entries.filter((entry) => entry.articles === gender).length / entries.length);
    const block = (gender) => {
        const rows = overview.filter((item) => item.rows).flatMap((item) => item.rows).filter((item) => item.gender === gender)
            .sort((a, b) => parseInt(b.share, 10) - parseInt(a.share, 10) || b.total - a.total);
        return `<section class="dl-part dl-gender" id="${ARTICLE[gender]}">
<h2><span class="ddd-a-${gender}" lang="de">${ARTICLE[gender]}</span> <small>${GENDER[gender]}</small></h2>
<table class="dl-table dl-summary"><thead><tr><th scope="col">Ending or group</th><th scope="col">Right</th><th scope="col">Nouns</th></tr></thead>
<tbody>
${rows.map((item) => `<tr><th scope="row"><a href="${item.href}">${item.name}</a></th><td>${item.share}</td><td>${count(item.total)}</td></tr>`).join("\n")}
</tbody>
</table>
</section>`;
    };
    const pairCount = overview.find((item) => item.list.pairs).facts.pairs;
    pages.unshift({
        file: "index.html", address: "", title: "German Noun Lists by Gender: der, die, das to Print",
        description: "Which German endings are der, die or das, and how often each rule is right, counted on 6,000 nouns. Twelve lists with plurals and meanings to practise or print.",
        main: main({
            title: "German noun lists: der, die or das?",
            lead: `Every ending and word group that predicts the article, with how often it is right, counted on ${total} common German nouns.`,
            body: `<p class="dl-actions"><button class="btn" onclick="window.print()" type="button">Print this overview</button></p>
<section class="dl-part dl-why" id="use">
<h2>How to use the lists</h2>
<p>Of all ${total} nouns, ${only("m")} are ${de("der")}, ${only("f")} are ${de("die")} and ${only("n")} are ${de("das")}, so an ending that is right nine times in ten saves a lot of learning. Start with the endings near the top of each table. Below about 90%, learn the exceptions along with the rule.</p>
<p>Open an ending to see all its nouns with plural and meaning. Every list can be practised in the <a href="../index.html">Der Die Das game</a> or printed, with the article, plural or meaning left blank as an exercise.</p>
<p>No rule covers everything: ${pairCount} nouns even <a href="two-genders.html">change their meaning with the article</a>. To check a single word, use the <a href="../index.html#lookup">article lookup</a>.</p>
</section>
<div class="dl-genders">
${["f", "n", "m"].map(block).join("\n")}
</div>`
        })
    });
    return pages;
}

// Every replacement must find its place, so a change in the game page cannot leave a list page half done.
function swap(html, pattern, replacement, what) {
    if (!pattern.test(html)) throw new Error(`index.html: cannot find ${what}`);
    return html.replace(pattern, replacement);
}

function setTag(html, tag, having, attribute, value) {
    let found = false;
    const out = html.replace(new RegExp(`<${tag}\\b[^>]*>`, "g"), (markup) => {
        if (found || !markup.includes(having)) return markup;
        found = true;
        return markup.replace(new RegExp(`\\b${attribute}="[^"]*"`), () => `${attribute}="${escape(value).replace(/"/g, "&quot;")}"`);
    });
    if (!found) throw new Error(`index.html: cannot find <${tag}> with ${having}`);
    return out;
}

const keepEndings = (html) => html.replace(/>[^<]+</g, (text) => text.replace(/(^>|[\s(])(-[a-zäöü]+)(?![a-zäöü])/g, '$1<span class="dl-end">$2</span>'));

function wrap(template, page) {
    const url = URL_ROOT + page.address;
    // Links and files in the game page are relative to its own folder.
    let html = template.replace(/\b(href|src)="(?!https?:|\/|#|data:|mailto:)([^"]*)"/g, (_, name, value) => `${name}="../${value}"`);
    html = swap(html, /<main\b[\s\S]*<\/main>/, () => keepEndings(page.main), "<main>");
    html = swap(html, /<body class="[^"]*"/, '<body class="tool-page ddd-lists"', "<body>");
    html = swap(html, /<title>[^<]*<\/title>/, () => `<title>${escape(page.title)}</title>`, "<title>");
    html = setTag(html, "meta", 'name="description"', "content", page.description);
    html = setTag(html, "meta", 'property="og:title"', "content", page.title);
    html = setTag(html, "meta", 'property="og:description"', "content", page.description);
    html = setTag(html, "meta", 'property="og:url"', "content", url);
    html = setTag(html, "link", 'rel="canonical"', "href", url);
    const data = { "@context": "https://schema.org", "@type": "WebPage", name: page.title, url, description: page.description, inLanguage: "en" };
    html = swap(html, /(<script\b[^>]*id="structured-data"[^>]*>)[\s\S]*?(<\/script>)/, (_, open, close) => open + JSON.stringify(data) + close, "the structured data");
    html = swap(html, /[ \t]*<link\b[^>]*href="[^"]*shared\/learning\.css"[^>]*>\n?/, "", "learning.css");
    html = swap(html, /href="\.\.\/style\.css"/, 'href="style.css"', "style.css");
    return html.replace(/[ \t]*<script src="\.\.\/(?:rules|srs|sentences|lookup|daily|lists|app)\.js"><\/script>\n?/g, "");
}

module.exports = { build, wrap };
