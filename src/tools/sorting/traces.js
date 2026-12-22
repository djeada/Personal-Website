(function(root) {
    "use strict";

    /* Every algorithm is run once, up front, and recorded as a list of frames. The
       page can then play, scrub and step back through it. A frame holds a full
       permutation of the items, so each bar keeps its identity while it moves. */
    function recorder(values) {
        const items = values.map((v, id) => ({
            v,
            id
        }));
        const frames = [];
        const done = new Set();
        const count = {
            cmp: 0,
            moves: 0
        };
        const rec = {
            items,
            done,
            count,
            at: (i) => items[i].v,
            swap(i, j) {
                [items[i], items[j]] = [items[j], items[i]];
            },
            add(line, text, extra = {}) {
                frames.push(Object.assign({
                    order: items.map((x) => x.id),
                    done: [...done],
                    on: [],
                    mark: [],
                    range: null,
                    ptr: {},
                    line,
                    text,
                    cmp: count.cmp,
                    moves: count.moves
                }, extra));
            },
            finish(line, text) {
                items.forEach((_, i) => done.add(i));
                rec.add(line, text || `Sorted, using ${count.cmp} comparisons and ${count.moves} writes.`);
                return {
                    values: values.slice(),
                    frames
                };
            }
        };
        rec.add(0, "The starting array.");
        return rec;
    }

    const A = {};

    A.bubble = {
        name: "Bubble Sort",
        idea: "Swap neighbours that are in the wrong order. Each pass carries the largest remaining value to the end.",
        call: "bubble_sort(a)",
        code: [
            "def bubble_sort(a):",
            "    for end in range(len(a) - 1, 0, -1):",
            "        swapped = False",
            "        for j in range(end):",
            "            if a[j] > a[j + 1]:",
            "                a[j], a[j + 1] = a[j + 1], a[j]",
            "                swapped = True",
            "        if not swapped:",
            "            break"
        ],
        trace(values) {
            const r = recorder(values);
            for (let end = values.length - 1; end > 0; end--) {
                let swapped = false;
                for (let j = 0; j < end; j++) {
                    const x = r.at(j),
                        y = r.at(j + 1),
                        ptr = {
                            j,
                            end
                        };
                    r.count.cmp++;
                    r.add(4, x > y ? `${x} is larger than ${y}, so they must swap.` : `${x} is not larger than ${y}, so they stay.`, {
                        on: [j, j + 1],
                        ptr
                    });
                    if (x > y) {
                        r.swap(j, j + 1);
                        r.count.moves += 2;
                        swapped = true;
                        r.add(5, `Swap: ${x} moves right.`, {
                            on: [j, j + 1],
                            ptr
                        });
                    }
                }
                r.done.add(end);
                if (!swapped) {
                    r.add(8, "A whole pass without a swap means the array is sorted. Stop early.");
                    break;
                }
                r.add(1, `${r.at(end)} is in its final place.`, {
                    mark: [end]
                });
            }
            return r.finish(0);
        }
    };

    A.selection = {
        name: "Selection Sort",
        idea: "Find the smallest remaining value and put it next. It makes few writes but always scans everything.",
        call: "selection_sort(a)",
        code: [
            "def selection_sort(a):",
            "    for i in range(len(a) - 1):",
            "        smallest = i",
            "        for j in range(i + 1, len(a)):",
            "            if a[j] < a[smallest]:",
            "                smallest = j",
            "        if smallest != i:",
            "            a[i], a[smallest] = a[smallest], a[i]"
        ],
        trace(values) {
            const r = recorder(values),
                n = values.length;
            for (let i = 0; i < n - 1; i++) {
                let min = i;
                for (let j = i + 1; j < n; j++) {
                    const less = r.at(j) < r.at(min);
                    r.count.cmp++;
                    r.add(4, less ? `${r.at(j)} is smaller than ${r.at(min)}: the new smallest.` : `${r.at(j)} is not smaller than ${r.at(min)}.`, {
                        on: [j],
                        mark: [min],
                        ptr: {
                            i,
                            j,
                            min
                        }
                    });
                    if (less) min = j;
                }
                if (min !== i) {
                    r.swap(i, min);
                    r.count.moves += 2;
                }
                r.done.add(i);
                r.add(min !== i ? 7 : 6, min !== i ? `Swap ${r.at(i)} into position ${i}.` : `${r.at(i)} is already in position ${i}.`, {
                    on: min !== i ? [i, min] : [i],
                    ptr: {
                        i
                    }
                });
            }
            return r.finish(0);
        }
    };

    A.insertion = {
        name: "Insertion Sort",
        idea: "Take the next value and slide it left into the part that is already in order. Very fast when the data is nearly sorted.",
        call: "insertion_sort(a)",
        code: [
            "def insertion_sort(a):",
            "    for i in range(1, len(a)):",
            "        key = a[i]",
            "        j = i - 1",
            "        while j >= 0 and a[j] > key:",
            "            a[j + 1] = a[j]",
            "            j -= 1",
            "        a[j + 1] = key"
        ],
        trace(values) {
            const r = recorder(values);
            r.done.add(0);
            for (let i = 1; i < values.length; i++) {
                const key = r.at(i);
                let j = i - 1;
                r.add(2, `Take ${key}. Everything to its left is already in order.`, {
                    mark: [i],
                    ptr: {
                        i
                    }
                });
                while (j >= 0) {
                    const bigger = r.at(j) > key;
                    r.count.cmp++;
                    r.add(4, bigger ? `${r.at(j)} is larger than ${key}, so it shifts right.` : `${r.at(j)} is not larger than ${key}: this is the place.`, {
                        on: [j],
                        mark: [j + 1],
                        ptr: {
                            i,
                            j
                        }
                    });
                    if (!bigger) break;
                    r.swap(j, j + 1);
                    r.count.moves++;
                    r.add(5, `Shift ${r.at(j + 1)} one place right.`, {
                        on: [j + 1],
                        mark: [j],
                        ptr: {
                            i,
                            j
                        }
                    });
                    j--;
                }
                r.count.moves++;
                r.done.add(i);
                r.add(7, `Write ${key} into position ${j + 1}.`, {
                    mark: [j + 1],
                    ptr: {
                        i
                    }
                });
            }
            return r.finish(0);
        }
    };

    A.merge = {
        name: "Merge Sort",
        idea: "Sort each half, then merge the two halves by always taking the smaller front value. Never slow, but needs extra memory.",
        call: "merge_sort(a, 0, len(a) - 1)",
        code: [
            "def merge_sort(a, lo, hi):",
            "    if lo >= hi:",
            "        return",
            "    mid = (lo + hi) // 2",
            "    merge_sort(a, lo, mid)",
            "    merge_sort(a, mid + 1, hi)",
            "    left, right = a[lo:mid + 1], a[mid + 1:hi + 1]",
            "    i = j = 0",
            "    for k in range(lo, hi + 1):",
            "        if j == len(right) or (i < len(left) and left[i] <= right[j]):",
            "            a[k] = left[i]",
            "            i += 1",
            "        else:",
            "            a[k] = right[j]",
            "            j += 1"
        ],
        trace(values) {
            const r = recorder(values),
                n = values.length;
            const sort = (lo, hi) => {
                if (lo >= hi) return;
                const mid = (lo + hi) >> 1;
                r.add(3, `Split positions ${lo} to ${hi} at ${mid}.`, {
                    range: [lo, hi],
                    ptr: {
                        lo,
                        mid,
                        hi
                    }
                });
                sort(lo, mid);
                sort(mid + 1, hi);
                const left = r.items.slice(lo, mid + 1),
                    right = r.items.slice(mid + 1, hi + 1);
                r.add(6, `Merge two sorted runs: ${lo} to ${mid} and ${mid + 1} to ${hi}.`, {
                    range: [lo, hi],
                    ptr: {
                        lo,
                        mid,
                        hi
                    }
                });
                let i = 0,
                    j = 0;
                for (let k = lo; k <= hi; k++) {
                    const both = i < left.length && j < right.length;
                    const takeLeft = j === right.length || (i < left.length && left[i].v <= right[j].v);
                    if (both) {
                        r.count.cmp++;
                        r.add(9, takeLeft ? `Left ${left[i].v} is not larger than right ${right[j].v}: take the left one.` : `Right ${right[j].v} is smaller than left ${left[i].v}: take the right one.`, {
                            on: [k, k + left.length - i],
                            range: [lo, hi],
                            ptr: {
                                k
                            }
                        });
                    }
                    const took = takeLeft ? left[i++] : right[j++];
                    const rest = [...left.slice(i), ...right.slice(j)];
                    r.items[k] = took;
                    rest.forEach((x, m) => {
                        r.items[k + 1 + m] = x;
                    });
                    r.count.moves++;
                    if (lo === 0 && hi === n - 1) r.done.add(k);
                    r.add(takeLeft ? 10 : 13, both ? `Write ${took.v} into position ${k}.` : `Only one run has values left. Copy ${took.v} into position ${k}.`, {
                        mark: [k],
                        range: [lo, hi],
                        ptr: {
                            k
                        }
                    });
                }
            };
            sort(0, n - 1);
            return r.finish(0);
        }
    };

    A.quick = {
        name: "Quick Sort",
        idea: "Pick a pivot, move smaller values to its left, then repeat on each side. Usually fast, slow when the pivots are bad.",
        call: "quick_sort(a, 0, len(a) - 1)",
        code: [
            "def quick_sort(a, lo, hi):",
            "    if lo >= hi:",
            "        return",
            "    pivot = a[hi]",
            "    i = lo",
            "    for j in range(lo, hi):",
            "        if a[j] <= pivot:",
            "            a[i], a[j] = a[j], a[i]",
            "            i += 1",
            "    a[i], a[hi] = a[hi], a[i]",
            "    quick_sort(a, lo, i - 1)",
            "    quick_sort(a, i + 1, hi)"
        ],
        trace(values) {
            const r = recorder(values);
            const sort = (lo, hi) => {
                if (lo >= hi) {
                    if (lo === hi) {
                        r.done.add(lo);
                        r.add(2, `${r.at(lo)} is alone in its part, so it is in place.`, {
                            range: [lo, hi]
                        });
                    }
                    return;
                }
                const pivot = r.at(hi),
                    range = [lo, hi];
                let i = lo;
                r.add(3, `Use the last value, ${pivot}, as the pivot.`, {
                    mark: [hi],
                    range,
                    ptr: {
                        lo,
                        hi
                    }
                });
                for (let j = lo; j < hi; j++) {
                    const x = r.at(j),
                        small = x <= pivot;
                    r.count.cmp++;
                    r.add(6, small ? `${x} is not larger than ${pivot}, so it belongs on the left.` : `${x} is larger than ${pivot}, so it stays on the right.`, {
                        on: [j],
                        mark: [hi],
                        range,
                        ptr: {
                            i,
                            j
                        }
                    });
                    if (small) {
                        if (i !== j) {
                            r.swap(i, j);
                            r.count.moves += 2;
                            r.add(7, `Swap ${x} into the left part.`, {
                                on: [i, j],
                                mark: [hi],
                                range,
                                ptr: {
                                    i,
                                    j
                                }
                            });
                        }
                        i++;
                    }
                }
                if (i !== hi) {
                    r.swap(i, hi);
                    r.count.moves += 2;
                }
                r.done.add(i);
                r.add(9, `The pivot ${pivot} goes between the two parts. That is its final place.`, {
                    mark: [i],
                    range,
                    ptr: {
                        i
                    }
                });
                sort(lo, i - 1);
                sort(i + 1, hi);
            };
            sort(0, values.length - 1);
            return r.finish(0);
        }
    };

    A.heap = {
        name: "Heap Sort",
        idea: "Arrange the array as a heap so the largest value is always first, then move it to the end again and again.",
        call: "heap_sort(a)",
        code: [
            "def sift_down(a, root, size):",
            "    while True:",
            "        largest = root",
            "        for child in (2 * root + 1, 2 * root + 2):",
            "            if child < size and a[child] > a[largest]:",
            "                largest = child",
            "        if largest == root:",
            "            return",
            "        a[root], a[largest] = a[largest], a[root]",
            "        root = largest",
            "",
            "def heap_sort(a):",
            "    for root in range(len(a) // 2 - 1, -1, -1):",
            "        sift_down(a, root, len(a))",
            "    for end in range(len(a) - 1, 0, -1):",
            "        a[0], a[end] = a[end], a[0]",
            "        sift_down(a, 0, end)"
        ],
        trace(values) {
            const r = recorder(values),
                n = values.length;
            const sift = (root, size) => {
                for (;;) {
                    let largest = root;
                    for (const child of [2 * root + 1, 2 * root + 2]) {
                        if (child >= size) continue;
                        const bigger = r.at(child) > r.at(largest);
                        r.count.cmp++;
                        r.add(4, bigger ? `Child ${r.at(child)} is larger than ${r.at(largest)}.` : `Child ${r.at(child)} is not larger than ${r.at(largest)}.`, {
                            on: [child, largest],
                            mark: largest === root ? [] : [root],
                            range: [0, size - 1],
                            ptr: {
                                root,
                                child
                            }
                        });
                        if (bigger) largest = child;
                    }
                    if (largest === root) return;
                    r.swap(root, largest);
                    r.count.moves += 2;
                    r.add(8, `Swap, so the parent ${r.at(root)} is larger than its children.`, {
                        on: [root, largest],
                        range: [0, size - 1],
                        ptr: {
                            root
                        }
                    });
                    root = largest;
                }
            };
            for (let root = (n >> 1) - 1; root >= 0; root--) sift(root, n);
            r.add(14, `The heap is built: the largest value, ${r.at(0)}, is at the front.`, {
                mark: [0]
            });
            for (let end = n - 1; end > 0; end--) {
                r.swap(0, end);
                r.count.moves += 2;
                r.done.add(end);
                r.add(15, `Move the largest value, ${r.at(end)}, to position ${end}.`, {
                    on: [0, end],
                    ptr: {
                        end
                    }
                });
                sift(0, end);
            }
            return r.finish(11);
        }
    };

    A.radix = {
        name: "Radix Sort",
        idea: "Never compares two values. It sorts by the last digit, then the next, keeping ties in order each time.",
        call: "radix_sort(a)",
        code: [
            "def radix_sort(a):",
            "    place = 1",
            "    while place <= max(a):",
            "        buckets = [[] for _ in range(10)]",
            "        for x in a:",
            "            buckets[x // place % 10].append(x)",
            "        a[:] = [x for bucket in buckets for x in bucket]",
            "        place *= 10"
        ],
        trace(values) {
            const r = recorder(values),
                max = Math.max(...values);
            for (let place = 1; place <= max; place *= 10) {
                const label = place === 1 ? "ones" : place === 10 ? "tens" : "hundreds",
                    digit = (x) => Math.floor(x.v / place) % 10,
                    buckets = Array.from({
                        length: 10
                    }, () => []);
                r.items.forEach((x) => buckets[digit(x)].push(x));
                r.add(5, `Drop every value into a bucket by its ${label} digit.`);
                const input = r.items.slice(),
                    out = buckets.flat(),
                    placed = new Set();
                out.forEach((x, k) => {
                    placed.add(x);
                    const next = [...out.slice(0, k + 1), ...input.filter((y) => !placed.has(y))];
                    next.forEach((y, m) => {
                        r.items[m] = y;
                    });
                    r.count.moves++;
                    r.add(6, `${x.v} comes out of bucket ${digit(x)} into position ${k}.`, {
                        mark: [k],
                        ptr: {
                            k
                        }
                    });
                });
            }
            return r.finish(0);
        }
    };

    if (typeof module !== "undefined" && module.exports) module.exports = A;
    else root.SortTraces = A;
})(typeof window !== "undefined" ? window : this);
