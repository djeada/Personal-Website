(function(root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) module.exports = api;
    else root.StructureOperations = api;
})(typeof self !== "undefined" ? self : this, function() {
    "use strict";

    /*
     * Every operation is worked out before anything is drawn. record() returns the finished result and a list of
     * steps; a step holds the data as it is at that moment, one plain sentence, and what to mark in the drawing:
     *   focus  looked at now        seen   looked at before      wait   found, but its turn comes later
     *   hit    the answer           miss   where the search ended without one
     *   fresh  just written         gone   about to be removed
     * Items are named by their index in the data, vertices by their name, trie nodes by their prefix.
     */

    const clone = (value) => JSON.parse(JSON.stringify(value));
    const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
    const list = (items) => items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
    const indices = (count) => Array.from({ length: count }, (unused, index) => index);

    function isNumeric(value) {
        const text = String(value).trim();
        return text !== "" && Number.isFinite(Number(text));
    }

    /* Numbers by size and before words, words by their letters. */
    function compareValues(a, b) {
        if (isNumeric(a) && isNumeric(b)) return Math.sign(Number(a) - Number(b));
        if (isNumeric(a) !== isNumeric(b)) return isNumeric(a) ? -1 : 1;
        const left = String(a);
        const right = String(b);
        return left < right ? -1 : left > right ? 1 : 0;
    }

    const isSmaller = (a, b) => isNumeric(a) && isNumeric(b) ? "is smaller than" : "comes before";
    const isBigger = (a, b) => isNumeric(a) && isNumeric(b) ? "is bigger than" : "comes after";

    function rawHash(value) {
        let hash = 0;
        for (const char of Array.from({ length: String(value).length }, (unused, i) => String(value).charCodeAt(i))) hash = (hash * 31 + char) % 9973;
        return hash;
    }

    const bucketCountFor = (key) => key === "hashTable" ? 7 : 6;
    const hashValue = (value, bucketCount) => rawHash(value) % bucketCount;
    const entryKey = (entry) => String(typeof entry === "object" ? entry.key : entry);

    function hashExplanation(value, bucketCount) {
        const hash = rawHash(value);
        return `h("${value}") = ${hash}, ${hash} mod ${bucketCount} = ${hash % bucketCount}`;
    }

    function dequeEnd(rawValue) {
        return /^f(ront)?$/i.test(String(rawValue || "").trim()) ? "front" : "back";
    }

    /* ---- trees ---- */

    function insertBST(node, value) {
        if (!node) return { value, left: null, right: null };
        if (compareValues(value, node.value) < 0) node.left = insertBST(node.left, value);
        else node.right = insertBST(node.right, value);
        return node;
    }

    function buildBST(values) {
        return values.reduce((root, value) => insertBST(root, value), null);
    }

    function deleteBSTNode(node, target) {
        if (!node) return null;
        const order = compareValues(target, node.value);
        if (order < 0) node.left = deleteBSTNode(node.left, target);
        else if (order > 0) node.right = deleteBSTNode(node.right, target);
        else {
            if (!node.left) return node.right;
            if (!node.right) return node.left;
            let successor = node.right;
            while (successor.left) successor = successor.left;
            node.value = successor.value;
            node.right = deleteBSTNode(node.right, successor.value);
        }
        return node;
    }

    function preorder(node, values = []) {
        if (!node) return values;
        values.push(node.value);
        preorder(node.left, values);
        preorder(node.right, values);
        return values;
    }

    function inorder(node, values = []) {
        if (!node) return values;
        inorder(node.left, values);
        values.push(node.value);
        inorder(node.right, values);
        return values;
    }

    function swap(items, a, b) {
        [items[a], items[b]] = [items[b], items[a]];
    }

    function smallestChild(items, index) {
        const left = index * 2 + 1;
        if (left >= items.length) return -1;
        return left + 1 < items.length && compareValues(items[left + 1], items[left]) < 0 ? left + 1 : left;
    }

    function heapify(items) {
        for (let start = Math.floor(items.length / 2) - 1; start >= 0; start -= 1) {
            let index = start;
            for (let child = smallestChild(items, index); child >= 0 && compareValues(items[child], items[index]) < 0; child = smallestChild(items, index)) {
                swap(items, index, child);
                index = child;
            }
        }
        return items;
    }

    function buildTrie(words) {
        const root = { root: true, char: "", wordPrefix: "", terminal: false, children: {} };
        words.forEach((word) => {
            let node = root;
            Array.from(String(word)).forEach((char) => {
                if (!node.children[char]) node.children[char] = { char, wordPrefix: node.wordPrefix + char, terminal: false, children: {} };
                node = node.children[char];
            });
            node.terminal = true;
        });
        return root;
    }

    /* ---- graphs ---- */

    function neighborsOf(graph, node) {
        const found = [];
        graph.edges.forEach(([a, b]) => {
            const next = a === node ? b : b === node ? a : null;
            if (next && !found.includes(next)) found.push(next);
        });
        return found;
    }

    function hasEdge(graph, a, b) {
        return graph.edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
    }

    function componentCount(graph) {
        const seen = new Set();
        let count = 0;
        graph.nodes.forEach((start) => {
            if (seen.has(start)) return;
            count += 1;
            const queue = [start];
            seen.add(start);
            while (queue.length) neighborsOf(graph, queue.shift()).forEach((next) => {
                if (!seen.has(next)) {
                    seen.add(next);
                    queue.push(next);
                }
            });
        });
        return count;
    }

    /* An edge as an SVG path: straight, or curved round a vertex that would be in the way. */
    function edgePath(a, b, others, radius) {
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const length = Math.hypot(dx, dy) || 1;
        const at = (bend, t) => ({
            x: a.x + dx * t - (dy / length) * bend * 2 * t * (1 - t),
            y: a.y + dy * t + (dx / length) * bend * 2 * t * (1 - t)
        });
        const clearance = (bend) => {
            let nearest = Infinity;
            for (let t = 0.05; t < 1; t += 0.05) {
                const point = at(bend, t);
                others.forEach((other) => {
                    nearest = Math.min(nearest, Math.hypot(point.x - other.x, point.y - other.y));
                });
            }
            return nearest;
        };
        const place = ({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`;
        if (clearance(0) > radius + 5) return `M${place(a)}L${place(b)}`;
        const bends = [2.6, -2.6, 3.6, -3.6].map((factor) => factor * radius);
        const bend = bends.find((candidate) => clearance(candidate) > radius + 5) ?? bends[0];
        const middle = { x: (a.x + b.x) / 2 - (dy / length) * bend, y: (a.y + b.y) / 2 + (dx / length) * bend };
        return `M${place(a)}Q${place(middle)} ${place(b)}`;
    }

    /* ---- the recorder ---- */

    function recorder(before) {
        const steps = [];
        let cost = 0;
        return {
            steps,
            touch(count = 1) {
                cost += count;
            },
            step(text, marks = {}, state = before) {
                steps.push({ text, focus: [], seen: [], wait: [], hit: [], miss: [], fresh: [], gone: [], ...marks, state: clone(state), cost });
            },
            result(outcome) {
                return {
                    success: true,
                    tone: outcome.success === false ? "is-failure" : "is-success",
                    status: outcome.success === false ? "Finished: no match" : "Done",
                    returned: "nothing",
                    detail: "",
                    ...outcome,
                    returned: String(outcome.returned ?? "nothing"),
                    touched: cost,
                    steps,
                    after: clone(steps[steps.length - 1].state)
                };
            }
        };
    }

    const NAMES = {
        array: "array", linkedList: "list", stack: "stack", queue: "queue", deque: "deque",
        hashTable: "table", set: "set", map: "map", bst: "tree", heap: "heap", graph: "graph", trie: "trie"
    };

    /* Looks at the items one after the other, the only way to search without an order. */
    function scan(rec, items, order, value, describe) {
        for (let k = 0; k < order.length; k += 1) {
            const index = order[k];
            const same = String(items[index]) === value;
            rec.touch();
            rec.step(describe(k, index, same), {
                needle: value,
                focus: same ? [] : [index],
                hit: same ? [index] : [],
                seen: order.slice(0, k)
            });
            if (same) return k;
        }
        return -1;
    }

    function emptyResult(rec, key, action) {
        rec.step(`The ${NAMES[key]} is empty, so there is nothing to ${action}.`);
        return rec.result({ success: false, tone: "is-info", status: "Nothing to do", title: `The ${NAMES[key]} is empty`, returned: "empty", detail: "Add an item first, or press Reset.", trace: `The ${NAMES[key]} is empty.` });
    }

    function linearSearch(rec, key, items, value) {
        if (!items.length) return emptyResult(rec, key, "compare");
        const order = key === "stack" ? indices(items.length).reverse() : indices(items.length);
        const place = {
            array: (k, i) => `Slot ${i}`,
            linkedList: (k) => k ? "Follow the pointer to the next node" : "Start at the head",
            stack: (k) => k ? `${k} below the top` : "Start at the top",
            queue: (k) => k ? `${k} behind the front` : "Start at the front",
            deque: (k) => k ? `${k} behind the front` : "Start at the front"
        }[key];
        const at = scan(rec, items, order, value, (k, i, same) => `${place(k, i)}: ${items[i]} is ${same ? "the value. Stop here." : `not ${value}.`}`);
        const total = items.length;
        if (at < 0) {
            const last = order[total - 1];
            rec.step({
                array: `That was the last slot, so ${value} is not in the array.`,
                linkedList: `The last pointer is null. The list ends here, without ${value}.`,
                stack: `That was the bottom, so ${value} is not in the stack.`,
                queue: `That was the back, so ${value} is not in the queue.`,
                deque: `That was the back, so ${value} is not in the deque.`
            }[key], { needle: value, miss: [last], seen: order.slice(0, -1) });
            return rec.result({
                success: false,
                title: `${value} is not in the ${NAMES[key]}`,
                returned: "not found",
                detail: `To be sure of that, all ${plural(total, "item")} had to be looked at.`,
                trace: `${value} was not found after ${plural(total, "comparison")}.`
            });
        }
        return rec.result({
            title: `Found ${value}`,
            returned: value,
            detail: `Looked at ${at + 1} of ${plural(total, "item")}. ${key === "array" ? "Without an order there is no shortcut." : key === "linkedList" ? "A list can only be followed from its head." : `Only the ${key === "stack" ? "top is" : "ends are"} quick to reach.`}`,
            trace: key === "stack" ? `Found ${value} ${plural(at, "slot")} below the top.` : `Found ${value} at position ${at}.`
        });
    }

    function linearAdd(rec, key, items, value, second) {
        const front = key === "deque" && dequeEnd(second) === "front";
        const after = front ? [value, ...items] : [...items, value];
        const at = front ? 0 : after.length - 1;
        const end = front ? 0 : items.length - 1;
        const free = { ghost: front ? "front" : "back", focus: items.length && key !== "array" ? [end] : [] };
        if (key === "array") {
            rec.step(items.length ? `Slots 0 to ${items.length - 1} are taken, so slot ${items.length} is the next free one.` : "The array is empty, so slot 0 is free.", free);
        } else if (!items.length) {
            rec.step(`The ${NAMES[key]} is empty, so ${value} will be its only item.`, free);
        } else {
            rec.step({
                linkedList: `The tail pointer leads straight to the last node, ${items[end]}.`,
                stack: `${items[end]} is on top. A stack only changes at this end.`,
                queue: `${items[end]} is last in the queue. New items go behind it.`,
                deque: `${items[end]} is at the ${front ? "front" : "back"}. A deque can grow at both ends.`
            }[key], free);
        }
        rec.touch();
        rec.step({
            array: `Write ${value} into slot ${at}. Nothing else moves.`,
            linkedList: items.length ? `Let ${items[end]} point to a new node with ${value}. It is the new tail.` : `The new node ${value} is head and tail at once.`,
            stack: `Put ${value} on top.`,
            queue: `Put ${value} at the back.`,
            deque: `Put ${value} at the ${front ? "front" : "back"}.`
        }[key], { fresh: [at] }, after);
        const verb = { array: "Appended", linkedList: "Appended", stack: "Pushed", queue: "Enqueued", deque: "Pushed" }[key];
        const where = key === "array" ? ` in slot ${at}` : key === "deque" ? ` at the ${front ? "front" : "back"}` : "";
        return rec.result({
            title: `${verb} ${value}${where}`,
            returned: value,
            detail: key === "array" ? "One write. Only when the reserved space runs out must all items be copied to a bigger one." : "One write, however many items there are.",
            trace: `${verb} ${value}${where}.`
        });
    }

    /* Taking an item from an end that is known. */
    function takeEnd(rec, key, items, side) {
        const verb = { stack: "Popped", queue: "Dequeued", deque: "Popped" }[key];
        if (!items.length) return emptyResult(rec, key, "take out");
        const at = side === "top" ? items.length - 1 : 0;
        const value = items[at];
        rec.touch();
        rec.step(key === "stack" ? `Take ${value} off the top.` : `Take ${value} from the front.`, { gone: [at] });
        const after = items.filter((unused, index) => index !== at);
        const next = side === "top" ? after.length - 1 : 0;
        rec.step(after.length ? `${after[next]} is ${key === "stack" ? "on top" : "at the front"} now. No other item was touched.` : `The ${NAMES[key]} is empty now.`, { focus: after.length ? [next] : [] }, after);
        const where = key === "deque" ? " from the front" : "";
        return rec.result({
            title: `${verb} ${value}${where}`,
            returned: value,
            detail: "The end is always known, so this takes one step.",
            trace: key === "deque" ? `Popped front ${value}.` : `${verb} ${value}.`
        });
    }

    function peek(rec, key, items) {
        if (!items.length) return emptyResult(rec, key, "read");
        const at = key === "stack" ? items.length - 1 : 0;
        const value = items[at];
        const spot = { stack: "top", queue: "front", linkedList: "head" }[key];
        rec.touch();
        rec.step(key === "linkedList" ? `The head pointer leads straight to the first node, ${value}.` : `Read the ${spot} without taking it out: ${value}.`, { hit: [at] });
        return rec.result({
            title: `The ${spot} is ${value}`,
            returned: value,
            detail: `The ${spot} is always known, so nothing has to be searched.`,
            trace: `${key === "linkedList" ? "Head" : "Peek"}: ${value}.`
        });
    }

    function access(rec, items, index) {
        if (!items.length) return emptyResult(rec, "array", "read");
        const value = items[index];
        rec.touch();
        rec.step(`Slot ${index} starts ${plural(index, "slot")} after the beginning, so its place is known at once.`, { focus: [index] });
        rec.step(`Slot ${index} holds ${value}. No other slot was read.`, { hit: [index] });
        return rec.result({
            title: `Slot ${index} holds ${value}`,
            returned: value,
            detail: "One step, for the first slot and for the last.",
            trace: `Accessed index ${index}: ${value}.`
        });
    }

    function linearRemove(rec, key, items, value) {
        if (!items.length) return emptyResult(rec, key, "remove");
        const order = indices(items.length);
        const at = scan(rec, items, order, value, (k, i, same) => {
            const place = key === "array" ? `Slot ${i}` : k ? (key === "linkedList" ? "Next node" : `${k} behind the front`) : `Start at the ${key === "linkedList" ? "head" : "front"}`;
            return `${place}: ${items[i]} is ${same ? "the value." : `not ${value}.`}`;
        });
        if (at < 0) {
            rec.step(`That was the last item, so there is no ${value} to remove.`, { needle: value, miss: [items.length - 1], seen: order.slice(0, -1) });
            return rec.result({
                success: false,
                title: `${value} is not in the ${NAMES[key]}`,
                returned: "not found",
                detail: "Nothing was changed.",
                trace: `${value} was not present.`
            });
        }
        const found = rec.steps[rec.steps.length - 1];
        found.hit = [];
        found.gone = [at];
        const after = items.filter((unused, index) => index !== at);
        const moved = items.length - at - 1;
        let detail;
        let trace;
        if (key === "linkedList") {
            const text = !after.length ? `${value} was the only node, so the list is empty now.` :
                at === 0 ? `Move the head pointer on to ${after[0]}. No node moves.` :
                at === after.length ? `${items[at - 1]} points to null now and is the new tail.` :
                `Let ${items[at - 1]} point to ${items[at + 1]}. The node ${value} is out, and no other node moves.`;
            rec.step(text, { focus: after.length ? [Math.max(0, at - 1)] : [] }, after);
            detail = "Finding the node is the slow part. Taking it out changes one pointer.";
            trace = `Removed ${value} from position ${at} by changing one pointer.`;
        } else {
            rec.touch(moved);
            rec.step(moved ? `Move the ${moved === 1 ? "item" : `${moved} items`} behind it one place forward to close the gap.` : "It was the last item, so nothing has to move.", { focus: indices(moved).map((k) => at + k) }, after);
            detail = moved ? `${plural(at + 1, "comparison")}, then ${plural(moved, "item")} moved.` : `${plural(at + 1, "comparison")}, and nothing had to move.`;
            trace = `Removed ${value} from index ${at}; ${plural(moved, "element")} shifted left.`;
        }
        return rec.result({ title: `Removed ${value}`, returned: value, detail, trace });
    }

    /* ---- hash table, set and map ---- */

    function hashed(rec, key, items, operation, value, second) {
        const buckets = bucketCountFor(key);
        const isMap = key === "map";
        const noun = isMap ? "key" : "value";

        if (operation === "special" && key === "hashTable") {
            const chains = indices(buckets).map((bucket) => indices(items.length).filter((i) => hashValue(entryKey(items[i]), buckets) === bucket));
            const seen = [];
            chains.forEach((chain, bucket) => {
                rec.touch(chain.length);
                rec.step(chain.length ? `Bucket ${bucket} holds ${plural(chain.length, "entry", "entries")}.` : `Bucket ${bucket} is empty.`, { bucket, focus: chain, seen: seen.slice() });
                seen.push(...chain);
            });
            const load = (items.length / buckets).toFixed(2);
            const longest = Math.max(...chains.map((chain) => chain.length));
            rec.step(`${plural(items.length, "entry", "entries")} in ${buckets} buckets: ${items.length} / ${buckets} = ${load}.`, { seen });
            return rec.result({
                title: `The load factor is ${load}`,
                returned: load,
                detail: `The longest chain has ${plural(longest, "entry", "entries")}. The more a table fills up, the longer its chains get.`,
                trace: `Load factor ${items.length}/${buckets} = ${load}; longest chain ${longest}.`
            });
        }

        const bucket = hashValue(value, buckets);
        const chain = indices(items.length).filter((i) => hashValue(entryKey(items[i]), buckets) === bucket);
        const note = hashExplanation(value, buckets);
        const at = chain.findIndex((i) => entryKey(items[i]) === value);
        const index = at < 0 ? -1 : chain[at];
        rec.step(`Turn the ${noun} into a bucket number: ${note}.`, { bucket });
        const looked = at < 0 ? chain : chain.slice(0, at + 1);
        looked.forEach((i, k) => {
            rec.touch();
            const same = i === index;
            rec.step(same ? `${k ? "Next in the chain" : `First in bucket ${bucket}`}: ${value} is there.` : `${k ? "Next in the chain" : `First in bucket ${bucket}`}: ${entryKey(items[i])} is not ${value}.`, { bucket, needle: value, focus: same ? [] : [i], hit: same ? [i] : [], seen: chain.slice(0, k) });
        });
        if (!chain.length) rec.touch();
        const others = `The other ${buckets - 1} buckets were not touched.`;
        const none = chain.length ? `The chain ends here` : `Bucket ${bucket} is empty`;
        const adding = operation === "add" || (operation === "special" && key === "set");
        const taking = operation === "remove" || (operation === "special" && key === "set" && at >= 0);

        if (at < 0 && adding) {
            const after = [...items, isMap ? { key: value, value: second } : value];
            rec.step(`${none}, so ${value} is new. Store it in bucket ${bucket}.`, { bucket, fresh: [after.length - 1] }, after);
            const what = isMap ? `${value} with the value ${second}` : value;
            return rec.result({
                title: key === "set" && operation === "special" ? `${value} was missing, so it was added` : `Stored ${what} in bucket ${bucket}`,
                returned: isMap ? second : key === "set" ? "true" : value,
                detail: others,
                trace: `${note}; ${isMap ? `stored ${value} -> ${second}` : operation === "special" ? `toggled ${value} on` : `stored ${value}`} in bucket ${bucket}.`
            });
        }
        if (at < 0) {
            rec.step(`${none}, so ${value} is not in the ${NAMES[key]}.`, { bucket, miss: chain.length ? [chain[chain.length - 1]] : [], seen: chain.slice(0, -1) });
            return rec.result({
                success: false,
                title: `${value} is not in the ${NAMES[key]}`,
                returned: "not found",
                detail: others,
                trace: operation === "special" ? `${value} has no value.` : `${note}; bucket ${bucket} has no ${isMap ? "key " : ""}${value}.`
            });
        }
        if (taking) {
            const found = rec.steps[rec.steps.length - 1];
            found.hit = [];
            found.gone = [index];
            const after = items.filter((unused, i) => i !== index);
            rec.step(`Take ${value} out of the chain. Bucket ${bucket} holds ${plural(chain.length - 1, "entry", "entries")} now.`, { bucket }, after);
            return rec.result({
                title: operation === "special" ? `${value} was there, so it was removed` : `Removed ${value} from bucket ${bucket}`,
                returned: key === "set" ? (operation === "special" ? "false" : "true") : value,
                detail: others,
                trace: `${note}; ${operation === "special" ? `toggled ${value} off` : isMap ? `deleted key ${value} from bucket ${bucket}` : `unlinked ${value} from bucket ${bucket}`}.`
            });
        }
        if (isMap && operation === "add") {
            const old = items[index].value;
            const after = clone(items);
            after[index].value = second;
            rec.step(`A key is stored once, so its value ${old} is replaced by ${second}.`, { bucket, fresh: [index] }, after);
            return rec.result({ title: `${value} is ${second} now, it was ${old}`, returned: second, detail: others, trace: `${note}; updated ${value} to ${second}.` });
        }
        if (operation === "add") {
            rec.step(`${value} is already there, and each value is stored once.`, { bucket, hit: [index], seen: chain.slice(0, at) });
            return rec.result({ success: false, tone: "is-info", status: "Nothing changed", title: `${value} was already in the ${NAMES[key]}`, returned: key === "set" ? "false" : "unchanged", detail: others, trace: `${note}; ${value} already in bucket ${bucket}.` });
        }
        if (isMap && operation === "special") {
            rec.step(`Read the value next to the key: ${items[index].value}.`, { bucket, hit: [index], seen: chain.slice(0, at) });
            return rec.result({ title: `${value} has the value ${items[index].value}`, returned: items[index].value, detail: others, trace: `${value} maps to ${items[index].value}.` });
        }
        return rec.result({
            title: `Found ${value} in bucket ${bucket}`,
            returned: key === "hashTable" ? value : "true",
            detail: others,
            trace: `${note}; ${isMap ? `key ${value} is in bucket ${bucket}` : `found ${value} after ${plural(at + 1, "probe")}`}.`
        });
    }

    /* ---- binary search tree ---- */

    function tree(rec, items, operation, value) {
        const at = (key) => items.findIndex((item) => String(item) === String(key));
        const root = buildBST(items);
        if (operation === "special") {
            if (!root) return emptyResult(rec, "bst", "visit");
            const keys = inorder(root).map(String);
            keys.forEach((key, k) => {
                rec.touch();
                rec.step(`${k ? "Next" : "Go left as far as possible"}: ${key}. Written down so far: ${keys.slice(0, k + 1).join(", ")}.`, { focus: [at(key)], seen: keys.slice(0, k).map(at) });
            });
            rec.step(`All ${keys.length} keys are written down, and they are in order.`, { seen: keys.map(at) });
            return rec.result({
                title: "In-order traversal gives the keys in order",
                returned: keys.join(", "),
                detail: "Left part, node, right part, at every node. So every node is visited once.",
                trace: `In-order traversal: ${keys.join(", ")}.`
            });
        }
        if (!root && operation !== "add") return emptyResult(rec, "bst", operation === "search" ? "compare" : "remove");

        const path = [];
        let node = root;
        let found = false;
        while (node) {
            path.push(String(node.value));
            rec.touch();
            const order = compareValues(value, node.value);
            const marks = { needle: value, seen: path.slice(0, -1).map(at) };
            const here = at(node.value);
            if (order === 0) {
                found = true;
                rec.step(`This node is ${value}.`, { ...marks, [operation === "remove" ? "gone" : "hit"]: [here] });
                break;
            }
            const side = order < 0 ? "left" : "right";
            const relation = `${value} ${order < 0 ? isSmaller(value, node.value) : isBigger(value, node.value)} ${node.value}`;
            const next = node[side];
            if (next) rec.step(`${relation}: go ${side}.`, { ...marks, focus: [here] });
            else if (operation === "add") rec.step(`${relation}, and there is a free place on the ${side}.`, { ...marks, focus: [here] });
            else rec.step(`${relation}, but there is nothing on the ${side}. So ${value} is not in the tree.`, { ...marks, miss: [here] });
            node = next;
        }
        const walked = path.join(" -> ");
        if (operation === "add") {
            if (found) {
                return rec.result({ success: false, tone: "is-info", status: "Nothing changed", title: `${value} is already in the tree`, returned: "unchanged", detail: "Each key is stored once.", trace: `${value} already exists in the tree.` });
            }
            const after = [...items, value];
            rec.touch();
            rec.step(root ? `Put ${value} there as a new leaf.` : `The tree is empty, so ${value} becomes the root.`, { fresh: [after.length - 1], seen: path.map(at) }, after);
            return rec.result({
                title: `Inserted ${value}${root ? ` below ${path[path.length - 1]}` : " as the root"}`,
                returned: value,
                detail: root ? `${plural(path.length, "comparison")} led to the only place where ${value} keeps the order.` : "The first key is the root.",
                trace: `Inserted ${value} by following ${walked || "root"}.`
            });
        }
        if (!found) {
            return rec.result({
                success: false,
                title: `${value} is not in the tree`,
                returned: "not found",
                detail: `${plural(path.length, "comparison")} were enough, because ${value} could only be at that place.`.replace("1 comparison were", "1 comparison was"),
                trace: operation === "search" ? `${value} was not found; stopped after ${walked}.` : `${value} was not present; stopped after ${walked}.`
            });
        }
        if (operation === "search") {
            const skipped = items.length - path.length;
            return rec.result({
                title: `Found ${value}`,
                returned: value,
                detail: `${plural(path.length, "comparison")}. ${skipped ? `The other ${plural(skipped, "node")} could be skipped.` : ""}`.trim(),
                trace: `Found ${value} along ${walked}.`
            });
        }

        const after = preorder(deleteBSTNode(buildBST(items), value));
        const now = (key) => after.findIndex((item) => String(item) === String(key));
        let extra = 0;
        if (node.left && node.right) {
            let successor = node.right;
            const trail = [String(successor.value)];
            while (successor.left) {
                successor = successor.left;
                trail.push(String(successor.value));
            }
            extra = trail.length;
            trail.forEach((key, k) => {
                rec.touch();
                rec.step(`${k ? `Then left to ${key}` : `${value} has two children. Look for the next bigger key: right to ${key}`}${k === trail.length - 1 ? ", and nothing is further left." : "."}`, { gone: [at(value)], seen: path.slice(0, -1).map(at), focus: [at(key)] });
            });
            rec.step(`${successor.value} takes the place of ${value}. Everything left of it is still smaller.`, { fresh: [now(successor.value)] }, after);
        } else {
            const child = node.left || node.right;
            rec.step(child ? `${value} has one child, so ${child.value} moves up into its place.` : `${value} has no children, so it can simply be taken out.`, { fresh: child ? [now(child.value)] : [] }, after);
        }
        return rec.result({
            title: `Removed ${value}`,
            returned: value,
            detail: "The remaining keys are still in order.",
            trace: extra ? `Deleted ${value}: walked ${walked}, then ${extra} more ${extra === 1 ? "step" : "steps"} to its in-order successor.` : `Deleted ${value} after walking ${walked}.`
        });
    }

    /* ---- heap ---- */

    function siftUp(rec, items, index) {
        let swaps = 0;
        while (index > 0) {
            const parent = Math.floor((index - 1) / 2);
            const [mine, above] = [items[index], items[parent]];
            rec.touch();
            if (compareValues(mine, above) >= 0) {
                rec.step(`${mine} is not smaller than its parent ${above}, so it stays here.`, { hit: [index], focus: [parent] }, items);
                return swaps;
            }
            swap(items, index, parent);
            rec.step(`${mine} is smaller than its parent ${above}: swap them.`, { hit: [parent], focus: [index] }, items);
            index = parent;
            swaps += 1;
        }
        if (swaps) rec.step(`${items[0]} has reached the root. The heap is in order.`, { hit: [0] }, items);
        return swaps;
    }

    function siftDown(rec, items, index) {
        let swaps = 0;
        for (;;) {
            const child = smallestChild(items, index);
            if (child < 0) {
                rec.step(`${items[index]} has no children${swaps ? " now" : ""}. The heap is in order.`, { hit: [index] }, items);
                return swaps;
            }
            const [mine, below] = [items[index], items[child]];
            rec.touch();
            if (compareValues(mine, below) <= 0) {
                rec.step(`${mine} is not bigger than its children. The heap is in order.`, { hit: [index], focus: [child] }, items);
                return swaps;
            }
            swap(items, index, child);
            rec.step(`${mine} is bigger than its smaller child ${below}: swap them.`, { hit: [child], focus: [index] }, items);
            index = child;
            swaps += 1;
        }
    }

    function heap(rec, items, operation, value) {
        const work = items.slice();
        if (operation === "add") {
            work.push(value);
            rec.touch();
            rec.step(items.length ? `Put ${value} at the next free place, below ${work[Math.floor((work.length - 2) / 2)]}.` : `The heap is empty, so ${value} is the root.`, { fresh: [work.length - 1] }, work);
            const from = work.length - 1;
            const swaps = siftUp(rec, work, from);
            return rec.result({
                title: `Inserted ${value}`,
                returned: value,
                detail: `It moved up ${plural(swaps, "level")}. A heap this size never needs more than ${Math.floor(Math.log2(work.length))}.`,
                trace: `Inserted ${value} at index ${from} and bubbled up ${plural(swaps, "level")}.`
            });
        }
        if (!items.length) return emptyResult(rec, "heap", operation === "search" ? "compare" : "take out");
        if (operation === "special") {
            const min = work[0];
            rec.touch();
            rec.step(`The smallest value is always at the root: ${min}. Take it out.`, { gone: [0] });
            const last = work.pop();
            let swaps = 0;
            if (work.length) {
                work[0] = last;
                rec.step(`Move the last item, ${last}, up to the root.`, { fresh: [0] }, work);
                swaps = siftDown(rec, work, 0);
            } else rec.step("The heap is empty now.", {}, work);
            return rec.result({
                title: `The smallest value was ${min}`,
                returned: min,
                detail: work.length ? `Repairing the heap took ${plural(swaps, "swap")}. ${work[0]} is the smallest now.` : "It was the only item.",
                trace: `Extracted min ${min}; the last item sank ${plural(swaps, "level")}.`
            });
        }
        const order = indices(items.length);
        const at = scan(rec, items, order, value, (k, i, same) => `${k ? "Next" : "Start at the root"}, index ${i}: ${items[i]} is ${same ? "the value." : `not ${value}.`}`);
        if (at < 0) {
            rec.step(`That was the last item, so ${value} is not in the heap.`, { miss: [items.length - 1], seen: order.slice(0, -1) });
            return rec.result({
                success: false,
                title: `${value} is not in the heap`,
                returned: "not found",
                detail: "Only the root has a known place, so every item had to be looked at.",
                trace: operation === "search" ? `${value} was not found after ${plural(items.length, "comparison")}.` : `${value} was not present after scanning all ${items.length} slots.`
            });
        }
        if (operation === "search") {
            return rec.result({
                title: `Found ${value}`,
                returned: value,
                detail: `Looked at ${at + 1} of ${plural(items.length, "item")}. A heap only knows where its smallest value is.`,
                trace: `Found ${value} at index ${at}; arbitrary heap search is linear.`
            });
        }
        const found = rec.steps[rec.steps.length - 1];
        found.hit = [];
        found.gone = [at];
        const last = work.pop();
        let swaps = 0;
        if (at < work.length) {
            work[at] = last;
            rec.step(`Put the last item, ${last}, in its place.`, { fresh: [at] }, work);
            const parent = Math.floor((at - 1) / 2);
            swaps = at > 0 && compareValues(work[at], work[parent]) < 0 ? siftUp(rec, work, at) : siftDown(rec, work, at);
        } else rec.step("It was the last item, so nothing has to be repaired.", {}, work);
        return rec.result({
            title: `Removed ${value}`,
            returned: value,
            detail: `${plural(at + 1, "comparison")} to find it, then ${plural(swaps, "swap")} to repair the heap.`,
            trace: `Removed ${value} after ${plural(at + 1, "comparison")}, then ${plural(swaps, "repair swap")}.`
        });
    }

    /* ---- graph ---- */

    function traverse(rec, graph, target, kind) {
        const start = graph.nodes[0];
        const name = kind.toUpperCase();
        const all = !target;
        if (!start) return emptyResult(rec, "graph", "visit");
        const order = [];
        const known = new Set([start]);
        const parent = new Map([[start, null]]);
        let cycle = null;
        let found = false;

        const visit = (node, lead, waiting) => {
            order.push(node);
            rec.touch();
            found = node === target;
            const marks = { order: order.slice(), seen: order.slice(0, -1), wait: waiting, cycle };
            rec.step(found ? `${lead} ${node} is the vertex.` : lead, { ...marks, focus: found ? [] : [node], hit: found ? [node] : [] });
        };

        if (kind === "bfs") {
            const queue = [start];
            while (queue.length && !found) {
                const node = queue.shift();
                const fresh = neighborsOf(graph, node).filter((next) => !known.has(next));
                if (node === target) {
                    visit(node, `Take ${node} from the queue.`, queue.slice());
                    break;
                }
                fresh.forEach((next) => known.add(next));
                queue.push(...fresh);
                visit(node, `${order.length ? "Take" : "Start with"} ${node}${order.length ? " from the queue" : ""}. ${fresh.length ? `New ${fresh.length === 1 ? "neighbour" : "neighbours"}: ${list(fresh)}.` : "It has no new neighbours."} Queue: ${queue.join(", ") || "empty"}.`, queue.slice());
            }
        } else {
            const stack = [{ node: start, next: 0 }];
            visit(start, `Start with ${start}.`, []);
            let back = null;
            while (stack.length && !found) {
                const top = stack[stack.length - 1];
                const neighbors = neighborsOf(graph, top.node);
                if (top.next >= neighbors.length) {
                    stack.pop();
                    if (stack.length && back === null) back = top.node;
                    continue;
                }
                const next = neighbors[top.next];
                top.next += 1;
                if (known.has(next)) {
                    if (next !== parent.get(top.node) && !cycle) {
                        cycle = [top.node, next];
                        rec.step(`${top.node} also leads back to ${next}, which was visited before. That is a cycle.`, { order: order.slice(), seen: order.filter((node) => node !== top.node), focus: [top.node], cycle });
                    }
                    continue;
                }
                known.add(next);
                parent.set(next, top.node);
                stack.push({ node: next, next: 0 });
                visit(next, back === null ? `Go deeper, from ${top.node} to ${next}.` : `${back} has no new neighbour. Go back to ${top.node}, then to ${next}.`, []);
                back = null;
            }
        }

        const visited = order.join(" -> ");
        const total = graph.nodes.length;
        const rest = total - order.length;
        const exists = graph.nodes.includes(target);
        const walked = kind === "bfs" ? `BFS from ${start} dequeued ${visited}` : `DFS from ${start} visited ${visited}`;
        const loop = cycle ? `Edge ${cycle[0]} - ${cycle[1]} leads back to visited ${cycle[1]}: the graph has a cycle.` : "";
        const tree = kind === "dfs" && !found ? `No edge leads back to a visited vertex: no cycle${rest ? " in this part of the graph" : ""}.` : "";
        const wide = kind === "bfs" ? "It looks at everything one edge away, then two edges away, and so on." : "It follows one path to its end before it tries the next.";
        if (all) {
            const coverage = rest ? `${name} from ${start} visited ${order.length} of ${total} vertices (the rest are not reachable): ${visited}` : `${name} visited all ${total} vertices: ${visited}`;
            rec.step(rest ? `Nothing new is left. ${plural(rest, "vertex", "vertices")} cannot be reached from ${start}.` : "Nothing new is left: every vertex was visited.", { order: order.slice(), seen: order.slice(), cycle });
            return rec.result({
                tone: cycle ? "is-info" : "is-success",
                status: cycle ? "Cycle found" : "Traversal complete",
                title: cycle ? `Cycle found: edge ${cycle[0]} - ${cycle[1]} leads back to visited ${cycle[1]}` : coverage,
                returned: cycle ? "cycle" : `${order.length} visited`,
                detail: cycle ? coverage : wide,
                trace: `${walked}.`,
                note: loop || tree
            });
        }
        if (!found) {
            rec.step(exists ? `Nothing new is left. ${target} is in the graph, but no path leads to it from ${start}.` : `Nothing new is left, so ${target} is not in the graph.`, { order: order.slice(), seen: order.slice(0, -1), miss: [order[order.length - 1]], cycle });
        }
        return rec.result({
            success: found,
            title: found ? `Found ${target}` : exists ? `${target} cannot be reached from ${start}` : `${target} is not in the graph`,
            returned: found ? target : "not found",
            detail: loop || `Visited ${order.length} of ${plural(total, "vertex", "vertices")}. ${wide}`,
            trace: `${walked}${found ? ` and found ${target}.` : exists ? `; ${target} exists but is not reachable from ${start}.` : `; ${target} is not in the graph.`}`,
            note: loop || tree
        });
    }

    function graph(rec, data, operation, value, second, traversal) {
        if (operation === "search") return traverse(rec, data, value, traversal === "dfs" ? "dfs" : "bfs");
        const after = clone(data);
        const known = data.nodes.includes(value);
        if (operation === "add") {
            rec.touch();
            if (known) {
                rec.step(`${value} is already in the graph.`, { hit: [value] });
                return rec.result({ success: false, tone: "is-info", status: "Nothing changed", title: `${value} is already in the graph`, returned: "unchanged", detail: "Each vertex is stored once.", trace: `${value} already exists.` });
            }
            after.nodes.push(value);
            rec.step(`Add ${value} with an empty list of neighbours. It has no edges yet.`, { fresh: [value] }, after);
            return rec.result({ title: `Added vertex ${value}`, returned: value, detail: "Use Add edge to connect it.", trace: `Added vertex ${value}.` });
        }
        if (operation === "remove") {
            if (!data.nodes.length) return emptyResult(rec, "graph", "remove");
            if (!known) {
                rec.touch(data.nodes.length);
                rec.step(`None of the ${plural(data.nodes.length, "vertex", "vertices")} is called ${value}.`, { seen: data.nodes });
                return rec.result({ success: false, title: `${value} is not in the graph`, returned: "not found", detail: "Nothing was changed.", trace: `${value} was not present.` });
            }
            const lost = data.edges.filter((edge) => edge.includes(value));
            rec.touch(data.nodes.length + data.edges.length);
            rec.step(lost.length ? `${value} has ${plural(lost.length, "edge")}, to ${list(neighborsOf(data, value))}. They have to go too.` : `${value} has no edges.`, { gone: [value], goneEdges: lost, seen: neighborsOf(data, value) });
            after.nodes = data.nodes.filter((node) => node !== value);
            after.edges = data.edges.filter((edge) => !edge.includes(value));
            const parts = componentCount(after);
            const shape = !after.nodes.length ? "The graph is empty now." : parts === 1 ? "The graph is still connected." : `The graph now has ${parts} components.`;
            rec.step(`${value} is gone. ${shape}`, {}, after);
            return rec.result({
                title: `Removed vertex ${value}. ${shape}`,
                returned: value,
                detail: "Every list of neighbours had to be checked for it.",
                trace: `Removed vertex ${value} and ${plural(lost.length, "incident edge")}. ${shape}`
            });
        }
        rec.touch(2);
        if (value === second) {
            rec.step(`Both ends are ${value}. This graph has no edges from a vertex to itself.`, { hit: known ? [value] : [] });
            return rec.result({ success: false, tone: "is-info", status: "Nothing changed", title: `No edge from ${value} to itself`, returned: "self-loop skipped", detail: "Enter two different vertices.", trace: `Skipped self-loop on ${value}.` });
        }
        const created = [value, second].filter((node) => !data.nodes.includes(node));
        after.nodes.push(...created);
        if (hasEdge(data, value, second)) {
            rec.step(`${value} and ${second} are already neighbours.`, { hit: [value, second], edge: [value, second] });
            return rec.result({ success: false, tone: "is-info", status: "Nothing changed", title: `${value} and ${second} are already connected`, returned: `${value} - ${second}`, detail: "Each edge is stored once.", trace: `Edge ${value} - ${second} already exists.` });
        }
        rec.step(created.length ? `Add ${list(created)} first, because ${created.length === 1 ? "it is" : "they are"} not in the graph yet.` : `Look up both ends, ${value} and ${second}.`, { focus: [value, second].filter((node) => !created.includes(node)), fresh: created }, after);
        after.edges.push([value, second]);
        rec.step(`Write ${second} into the list of ${value}, and ${value} into the list of ${second}.`, { hit: [value, second], edge: [value, second] }, after);
        return rec.result({ title: `Connected ${value} and ${second}`, returned: `${value} - ${second}`, detail: "Two entries, however big the graph is.", trace: `Added edge ${value} - ${second}.` });
    }

    /* ---- trie ---- */

    function trie(rec, words, operation, value, second) {
        const prefixOnly = operation === "special";
        const word = (prefixOnly ? second : value).toLowerCase();
        const exists = words.includes(word);
        if (!words.length && operation !== "add") return emptyResult(rec, "trie", "follow");
        const nodes = new Set([""]);
        words.forEach((item) => Array.from({ length: item.length }, (unused, k) => nodes.add(item.slice(0, k + 1))));

        const trail = [""];
        let depth = 0;
        while (depth < word.length && nodes.has(word.slice(0, depth + 1))) {
            const prefix = word.slice(0, depth + 1);
            rec.touch();
            rec.step(`${depth ? "Letter" : "From the root, letter"} ${word[depth]}: go to the node for ${prefix}.`, { focus: [prefix], seen: trail.slice() });
            trail.push(prefix);
            depth += 1;
        }
        const reached = word.slice(0, depth);
        const missing = word.slice(depth);
        const stem = reached || "the root";

        if (operation === "add") {
            if (exists) {
                rec.step(`${word} already ends here as a word.`, { hit: trail });
                return rec.result({ success: false, tone: "is-info", status: "Nothing changed", title: `${word} is already in the trie`, returned: "unchanged", detail: "Each word is stored once.", trace: `${word} already exists.` });
            }
            const after = [...words, word];
            const fresh = Array.from(missing, (unused, k) => word.slice(0, depth + k + 1));
            rec.touch(missing.length);
            rec.step(missing ? `Below ${stem} there is no ${missing[0]}. Add ${missing.length === 1 ? "a node" : "nodes"} for ${list(Array.from(missing))} and mark the end of the word.` : `All letters are there already. Mark ${word} as a word.`, { seen: trail, fresh: fresh.length ? fresh : [word] }, after);
            return rec.result({
                title: `Inserted ${word}`,
                returned: word,
                detail: reached ? `The start ${reached} is shared with other words, so ${missing ? `only ${plural(missing.length, "node")} had to be added` : "no node had to be added"}.` : `No other word starts with ${word[0]}, so every letter needed a node.`,
                trace: `Inserted ${word}.`
            });
        }
        if (missing) {
            const text = `Below ${stem} there is no ${missing[0]}, so ${prefixOnly ? `no word starts with ${word}` : `${word} is not stored`}.`;
            if (!depth) rec.touch();
            rec.step(text, { miss: [reached], seen: trail.slice(0, -1) });
            return rec.result({
                success: false,
                title: prefixOnly ? `No word starts with ${word}` : `${word} is not in the trie`,
                returned: prefixOnly ? "no matches" : "not found",
                detail: `The walk stopped after ${plural(depth, "letter")}. No other word was looked at.`,
                trace: prefixOnly ? `Prefix ${word}: no matches.` : operation === "remove" ? `${word} was not present.` : `${word} is not a stored word.`
            });
        }
        if (prefixOnly) {
            const matches = words.filter((item) => item.startsWith(word));
            const below = Array.from(nodes).filter((prefix) => prefix.startsWith(word));
            rec.touch(matches.length);
            rec.step(`Every word below this node starts with ${word}: ${matches.join(", ")}.`, { seen: trail, hit: below });
            return rec.result({
                title: `${plural(matches.length, "word starts", "words start")} with ${word}`,
                returned: matches.join(", "),
                detail: "This is how a search box completes what you type.",
                trace: `Prefix ${word}: ${matches.join(", ")}.`
            });
        }
        if (!exists) {
            rec.step(`The letters are there, but no word ends here. ${word} is only the start of other words.`, { miss: [word], seen: trail.slice(0, -1) });
            return rec.result({ success: false, title: `${word} is not stored as a word`, returned: "not found", detail: "Only marked nodes end a word.", trace: operation === "remove" ? `${word} was not present.` : `${word} is not a stored word.` });
        }
        if (operation === "search") {
            rec.step(`A word ends at this node, so ${word} is stored.`, { hit: trail });
            return rec.result({ title: `Found ${word}`, returned: word, detail: `${plural(word.length, "letter")}, ${plural(word.length, "step")}. The number of stored words does not matter.`, trace: `Found word ${word}.` });
        }
        const after = words.filter((item) => item !== word);
        const left = new Set();
        after.forEach((item) => Array.from({ length: item.length }, (unused, k) => left.add(item.slice(0, k + 1))));
        const pruned = trail.slice(1).filter((prefix) => !left.has(prefix));
        rec.step(pruned.length ? `No other word needs ${list(pruned.map((prefix) => prefix[prefix.length - 1]))}, so ${pruned.length === 1 ? "this node goes" : "these nodes go"}.` : `Other words still need these letters, so only the mark goes.`, { seen: trail.filter((prefix) => !pruned.includes(prefix)), gone: pruned.length ? pruned : [word] });
        rec.step(`${word} is gone. ${after.length ? `${plural(after.length, "word")} left.` : "The trie is empty now."}`, {}, after);
        return rec.result({ title: `Removed ${word}`, returned: word, detail: "Letters shared with other words stay.", trace: `Deleted ${word} and pruned any node left without a word below it.` });
    }

    function record(key, state, operation, input = {}) {
        const rec = recorder(clone(state));
        const items = clone(state);
        const value = String(input.value ?? "");
        const second = String(input.second ?? "");
        if (key === "graph") return graph(rec, items, operation, value.toUpperCase(), second.toUpperCase(), input.traversal);
        if (key === "trie") return trie(rec, items, operation, value, second);
        if (key === "heap") return heap(rec, items, operation, value);
        if (key === "bst") return tree(rec, items, operation, value);
        if (["hashTable", "set", "map"].includes(key)) return hashed(rec, key, items, operation, value, second);
        if (operation === "add") return linearAdd(rec, key, items, value, second);
        if (operation === "search") return linearSearch(rec, key, items, value);
        if (operation === "remove") return key === "stack" ? takeEnd(rec, key, items, "top") : key === "queue" ? takeEnd(rec, key, items, "front") : linearRemove(rec, key, items, value);
        if (key === "array") return access(rec, items, Number(second));
        return key === "deque" ? takeEnd(rec, key, items, "front") : peek(rec, key, items);
    }

    /* A type is worth showing only when a structure mixes several. */
    function inferType(value) {
        if (value === null) return "null";
        if (typeof value === "object") return "entry";
        const text = String(value).trim();
        if (!text) return "empty";
        if (text === "true" || text === "false") return "boolean";
        if (isNumeric(text)) return "number";
        if (/^(\{.*\}|\[.*\])$/s.test(text)) {
            try {
                JSON.parse(text);
                return "json";
            } catch (error) {
                return "string";
            }
        }
        return "string";
    }

    function hasMixedTypes(items) {
        return Array.isArray(items) && items.every((item) => typeof item !== "object") && new Set(items.map(inferType)).size > 1;
    }

    /* The value as the chosen input type reads it, or a sentence that says what is wrong. */
    function readTyped(raw, type) {
        const text = String(raw ?? "").trim();
        if (type === "number") return isNumeric(text) ? { value: String(Number(text)) } : { error: `${text || "An empty field"} is not a number.` };
        if (type === "boolean") {
            if (/^(true|1|yes|y)$/i.test(text)) return { value: "true" };
            return /^(false|0|no|n)$/i.test(text) ? { value: "false" } : { error: `${text || "An empty field"} is neither true nor false.` };
        }
        if (type === "json") {
            try {
                return { value: JSON.stringify(JSON.parse(text)) };
            } catch (error) {
                return { error: `${text || "An empty field"} is not valid JSON.` };
            }
        }
        return { value: text };
    }

    return {
        record, clone, compareValues, isNumeric, hashValue, hashExplanation, bucketCountFor, entryKey, dequeEnd,
        buildBST, buildTrie, heapify, inorder, neighborsOf, hasEdge, componentCount, inferType, hasMixedTypes, readTyped, plural, edgePath
    };
});
