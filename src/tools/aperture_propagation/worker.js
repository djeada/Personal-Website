importScripts("../shared/optics/core.js", "../shared/optics/propagation.js");

const P = self.OpticsModels.propagation;


let last = {
    key: "",
    grid: null,
    field: null
};

self.onmessage = (e) => {
    const {
        id,
        spec,
        N,
        L,
        params
    } = e.data;
    try {
        const t0 = performance.now();
        const key = JSON.stringify([spec, N, L]);
        if (last.key !== key) {
            const grid = P.createGrid(N, L);
            last = {
                key,
                grid,
                field: P.buildAperture(spec, grid)
            };
        }
        const {
            grid
        } = last;

        const field = {
            re: last.field.re.slice(),
            im: last.field.im.slice()
        };
        const res = P.propagate(field, grid, params);
        const ms = performance.now() - t0;
        self.postMessage({
            id,
            ok: true,
            ms,
            field: {
                re: field.re,
                im: field.im
            },
            res: {
                re: res.re,
                im: res.im,
                n: res.n,
                dx: res.dx,
                crop: res.crop,
                power: res.power,
                bandLimit: res.bandLimit,
                method: res.method,
                pad: res.pad
            }
        }, [field.re.buffer, field.im.buffer, res.re.buffer, res.im.buffer]);
    } catch (err) {
        self.postMessage({
            id,
            ok: false,
            error: String(err && err.message || err)
        });
    }
};