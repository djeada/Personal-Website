// The word-list pages in lists/, shared by the page generator and the game (?list=ung).
(function(root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) module.exports = api;
    else root.DDDLists = api;
})(typeof self !== "undefined" ? self : this, function() {
    "use strict";

    const LISTS = [{
        id: "ung",
        name: "-ung",
        endings: ["ung"]
    }, {
        id: "heit-keit-schaft",
        name: "-heit, -keit and -schaft",
        endings: ["heit", "keit", "schaft"]
    }, {
        id: "ion-taet",
        name: "-ion and -tät",
        endings: ["ion", "tät"]
    }, {
        id: "ie-ei",
        name: "-ie and -ei",
        endings: ["ie", "ei"]
    }, {
        id: "borrowed-feminine",
        name: "-enz, -ik, -ur, -age, -ade, -ette and -ose",
        endings: ["enz", "ik", "ur", "age", "ade", "ette", "ose"]
    }, {
        id: "e",
        name: "-e",
        endings: ["e"]
    }, {
        id: "er-erin",
        name: "-er and -erin",
        endings: ["er", "erin"]
    }, {
        id: "chen",
        name: "-chen",
        endings: ["chen"]
    }, {
        id: "neuter-endings",
        name: "-ment, -ett, -ma, -tum and -o",
        endings: ["ment", "ett", "ma", "tum", "o"]
    }, {
        id: "masculine-endings",
        name: "-ling, -ismus, -or, -ist, -ant, -ent, -eur and -ig",
        endings: ["ling", "ismus", "or", "ist", "ant", "ent", "eur", "ig"]
    }, {
        id: "by-meaning",
        name: "gender by meaning",
        groups: ["days", "compass", "weather", "colours", "metals", "young", "infinitive"]
    }, {
        id: "two-genders",
        name: "nouns with two genders",
        pairs: true
    }];

    // Better meanings for nouns where the word list has a fragment of a dictionary entry or a rare sense.
    const CLEARER = {
        "Affäre|f": "affair",
        "Anatomie|f": "anatomy",
        "Anspannung|f": "tension, strain",
        "Appartement|n": "flat, apartment",
        "Araber|m": "Arab",
        "Aufklärung|f": "clarification; the Enlightenment",
        "Auflage|f": "edition; condition",
        "Aufnahme|f": "recording; admission",
        "Aufseher|m": "supervisor, guard",
        "Australier|m": "Australian",
        "Auszeichnung|f": "award, honour",
        "Badehose|f": "swimming trunks",
        "Bankier|m": "banker",
        "Becher|m": "mug, cup",
        "Beförderung|f": "promotion; transport",
        "Beratung|f": "advice, consultation",
        "Bescherung|f": "giving of Christmas presents",
        "Besitzerin|f": "female owner",
        "Betäubung|f": "anaesthetic, numbness",
        "Beule|f": "bump, dent",
        "Bibel|f": "Bible",
        "Botschafterin|f": "female ambassador",
        "Bärchen|n": "little bear; darling",
        "Chemikalie|f": "chemical",
        "Container|m": "container",
        "Dornröschen|n": "Sleeping Beauty",
        "Drogerie|f": "chemist's, drugstore",
        "Eidechse|f": "lizard",
        "Elf|f": "eleven, a football team",
        "Entbindung|f": "childbirth",
        "Erkrankung|f": "illness, disease",
        "Fakultät|f": "faculty (of a university)",
        "Fassung|f": "version; composure",
        "Fischchen|n": "little fish",
        "Flieger|m": "pilot; plane",
        "Folie|f": "foil, film",
        "Freundchen|n": "pal, buster (as a threat)",
        "Frischling|m": "young wild boar",
        "Fritte|f": "chip, French fry",
        "Führung|f": "leadership; guided tour",
        "Fünfer|m": "five-euro note",
        "Gardine|f": "net curtain",
        "Geländer|n": "railing, banister",
        "Genosse|m": "comrade",
        "Golf|m": "gulf",
        "Griechisch|n": "Greek (language)",
        "Groschen|m": "groschen (old coin)",
        "Hacker|m": "hacker (computers)",
        "Hausmeister|m": "caretaker, janitor",
        "Henker|m": "hangman, executioner",
        "Holländer|m": "Dutchman",
        "Hunderter|m": "hundred-euro note",
        "Hähnchen|n": "chicken (to eat)",
        "Händchen|n": "little hand; knack",
        "Häschen|n": "bunny",
        "Häuschen|n": "small house, cottage",
        "Karo|n": "diamonds (in cards), check",
        "Kippe|f": "cigarette, cigarette end",
        "Klippe|f": "cliff",
        "Knarre|f": "gun (slang), ratchet",
        "Kompanie|f": "company (of soldiers)",
        "Kriminalpolizei|f": "criminal investigation police",
        "Kripo|f": "criminal investigation police",
        "Kristall|m": "crystal (mineral)",
        "Kämpferin|f": "female fighter",
        "Kästchen|n": "small box",
        "Kätzchen|n": "kitten",
        "Köpfchen|n": "little head; brains",
        "Körbchen|n": "small basket",
        "Landstraße|f": "country road",
        "Leiterin|f": "female leader, manager",
        "Londoner|m": "Londoner",
        "Mai|m": "May",
        "Mannschaft|f": "team, crew",
        "Mappe|f": "folder",
        "Mark|f": "mark (old currency)",
        "Memme|f": "coward, wimp",
        "Messe|f": "trade fair; Mass",
        "Mieze|f": "pussycat",
        "Mille|f": "thousand (of money)",
        "Moment|n": "factor; moment (in physics)",
        "Männchen|n": "male animal; little man",
        "März|m": "March",
        "Mäuschen|n": "little mouse",
        "Olympiade|f": "Olympic Games",
        "Ordnung|f": "order, tidiness",
        "Pater|m": "father (priest)",
        "Patsche|f": "tight spot",
        "Perser|m": "Persian",
        "Pfleger|m": "nurse, carer",
        "Prüfung|f": "exam, test",
        "Püppchen|n": "little doll",
        "Rate|f": "instalment; rate",
        "Rechner|m": "computer, calculator",
        "Reportage|f": "report, documentary",
        "Revier|n": "district; police station",
        "Rübe|f": "turnip, beet",
        "Sauerei|f": "mess, disgrace",
        "Schnalle|f": "buckle",
        "Schneewittchen|n": "Snow White",
        "Schneider|m": "tailor",
        "Schräger|m": "slash (the sign /)",
        "Schweinchen|n": "little pig",
        "Schweizer|m": "Swiss person",
        "Schwimmer|m": "swimmer",
        "Sendung|f": "programme, broadcast; shipment",
        "Seuche|f": "epidemic, disease",
        "Seufzer|m": "sigh",
        "Single|f": "single (record)",
        "Spanner|m": "peeping Tom",
        "Spannung|f": "tension, suspense; voltage",
        "Speicher|m": "storage, memory; attic",
        "Sprecher|m": "speaker, spokesperson",
        "Spüle|f": "kitchen sink",
        "Stereoanlage|f": "stereo system",
        "Streber|m": "swot, nerd",
        "Stäbchen|n": "small stick, chopstick",
        "Säure|f": "acid",
        "Tonne|f": "barrel; ton",
        "Torte|f": "layer cake",
        "Treff|n": "clubs (in cards)",
        "Trockner|m": "dryer",
        "Täubchen|n": "little dove; darling",
        "Tüte|f": "bag",
        "Ungeziefer|n": "vermin, pests",
        "Vermieterin|f": "landlady",
        "Verpflegung|f": "food, catering",
        "Vulkanier|m": "Vulcan (Star Trek)",
        "Wache|f": "guard; police station",
        "Würstchen|n": "small sausage",
        "Zauber|m": "magic, spell, charm",
        "Zehner|m": "ten-euro note",
        "Zwanziger|m": "twenty-euro note"
    };
    // The word list writes every meaning with a small first letter.
    const PROPER = /(^|, )(african|albanian|american|april|arab|august|austrian|bavarian|belgian|berliner|bible|briton|canadian|catholic|christendom|christian|christmas|colombian|december|easter|egyptian|february|frenchman|friday|gaul|genevan|greek|hun|indian|irishman|italian|january|japanese|jew|july|june|klingon|korean|mexican|monday|muscovite|neanderthal|new Year|north Pole|norwegian|november|october|parisian|prussian|roman|satan|saturday|scot|september|spaniard|sunday|swede|swiss|thursday|tuesday|turk|viking|wednesday)(?![a-z])/g;

    function meaning(id, text) {
        return CLEARER[id] || text.replace(PROPER, (_, before, name) => before + name[0].toUpperCase() + name.slice(1));
    }

    const byId = (id) => LISTS.find((list) => list.id === id) || null;
    const parts = (list) => list.endings || list.groups || [];
    const forRule = (id) => LISTS.find((list) => parts(list).includes(id)) || null;
    const anchor = (id) => id.replace("ä", "ae");

    function link(id) {
        const list = forRule(id);
        return list ? `lists/${list.id}.html${parts(list).length > 1 ? `#${anchor(id)}` : ""}` : "";
    }

    // Nouns whose meaning depends on the article, as [word, entries], in alphabetical order.
    function pairs(entries, second) {
        const words = new Map();
        entries.concat(second).forEach((entry) => {
            if (!words.has(entry.word)) words.set(entry.word, []);
            words.get(entry.word).push(entry);
        });
        return Array.from(words)
            .filter(([, group]) => group.length > 1)
            .sort((a, b) => a[0].localeCompare(b[0], "de"));
    }

    function hasPair(word, entries, second) {
        return entries.concat(second).filter((entry) => entry.word === word).length > 1;
    }

    // Every noun of a list, exceptions included.
    function words(list, entries, rules, second) {
        if (list.pairs) return pairs(entries, second).flatMap(([, group]) => group);
        return parts(list).flatMap((id) => rules.wordsForRule(id));
    }

    return {
        LISTS,
        anchor,
        byId,
        forRule,
        hasPair,
        link,
        meaning,
        pairs,
        parts,
        words
    };
});