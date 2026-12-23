// Every number in the optics worksheets and their answer keys, worked out with the models the tools use.
// `setups` holds the settings of the setup links on the worksheet page, read from the links themselves.
const DS = require("../../src/tools/shared/optics/doubleSlit.js");
const DF = require("../../src/tools/shared/optics/diffraction.js");
const GR = require("../../src/tools/shared/optics/grating.js");
const TF = require("../../src/tools/shared/optics/thinFilms.js");
const GO = require("../../src/tools/shared/optics/geometricOptics.js");
const FR = require("../../src/tools/shared/optics/fresnel.js");
const PO = require("../../src/tools/shared/optics/polarization.js");
const SW = require("../../src/tools/shared/optics/standingWaves.js");
const IN = require("../../src/tools/shared/optics/interference.js");
const IF = require("../../src/tools/shared/optics/interferometers.js");

const NM = 1e-9, UM = 1e-6, MM = 1e-3, DEG = Math.PI / 180;
const minus = (text) => text.replace("-", "\u2212");
const fixed = (x, digits) => minus(x.toFixed(digits));
const sig = (x, digits) => minus(x.toPrecision(digits));
const trim = (x, digits) => minus(String(Number(x.toPrecision(digits))));

function double_slit(setups) {
  const params = (s, change = {}) => {
    const v = { ...s, ...change };
    return { wavelength: v.lam * NM, slitSeparation: v.d * UM, slitWidth: v.a * UM, distance: Number(v.L), coherence: Number(v.coh) };
  };
  const { A, B, C } = setups, given = {}, answer = {};
  given.lamA = A.lam;
  [A.d, "250", "400"].forEach((d, i) => {
    const y3 = DS.interferenceOrders(params(A, { d })).find((o) => o.m === 3).y / MM;
    given["d" + i] = d;
    answer["y3-" + i] = fixed(y3, 2);
    answer["dy-" + i] = fixed(y3 / 3, 2);
    answer["lam-" + i] = fixed(d * UM * (Number((y3 / 3).toFixed(2)) * MM) / A.L / NM, 0);
  });
  ["0.5", "1", "2"].forEach((L, i) => {
    const dy = DS.paraxialFringeSpacing(params(B, { L })) / MM;
    given["L" + i] = L;
    answer["dyL-" + i] = fixed(dy, 2);
    answer["ratio-" + i] = fixed(dy / L, 2);
  });
  [C.a, "100", "125"].forEach((a, i) => {
    const missing = DS.interferenceOrders(params(C, { a }), C.hw * MM).filter((o) => o.missing && o.m > 0).map((o) => "\u00b1" + o.m);
    given["a" + i] = a;
    answer["da-" + i] = String(C.d / a);
    answer["miss-" + i] = missing.join(", ");
  });
  ["1", "0.5", "0"].forEach((coh, i) => {
    given["g" + i] = coh;
    answer["vis-" + i] = fixed(DS.theoreticalVisibility(params(B, { coh })), 2);
  });
  answer.slope = fixed(A.lam * NM * A.L / 1e-6, 2);
  Object.assign(given, { "q-lam": "633", "q-L": "2.00", "q-n": "8", "q-y": "26.4" });
  answer["q-d"] = fixed(8 * DS.paraxialFringeSpacing({ wavelength: 633 * NM, slitSeparation: 1, slitWidth: 0.1, distance: 2 }) / (26.4 * MM) / UM, 0);
  answer.centre = fixed(DS.intensityAtY(0, params(B, { coh: 0 })) / DS.intensityAtY(0, params(B)), 2);
  return { given, answer };
}

function diffraction(setups) {
  const params = (s, change = {}) => {
    const v = { ...s, ...change };
    return { type: v.ap, size: v.a * UM, lambda: v.lam * NM, L: v.L * MM };
  };
  const { A, B, C } = setups, given = { lamA: A.lam }, answer = {};
  ["50", A.a, "200"].forEach((a, i) => {
    const y = DF.firstMinimum(params(A, { a }));
    given["a" + i] = a;
    answer["y1-" + i] = sig(y / MM, 4);
    answer["width-" + i] = sig(2 * y / MM, 4);
    answer["back-" + i] = fixed(A.lam * NM * A.L * MM / y / UM, 0);
  });
  ["450", "550", "650"].forEach((lam, i) => {
    const y = DF.firstMinimum(params(A, { lam }));
    given["lam" + i] = lam;
    answer["ylam-" + i] = sig(y / MM, 4);
    answer["wlam-" + i] = sig(2 * y / MM, 4);
  });
  const circle = DF.firstMinimum(params(B)), slit = DF.firstMinimum(params(A));
  answer["c-slit"] = sig(slit / MM, 4);
  answer["c-circle"] = sig(circle / MM, 4);
  answer["c-ratio"] = fixed(circle / slit, 2);
  answer["p-slit"] = fixed(100 * DF.centralLobeFraction("slit"), 1);
  answer["p-circle"] = fixed(100 * DF.centralLobeFraction("circular"), 1);
  [C.L, "2000", "3000"].forEach((L, i) => {
    given["L" + i] = L;
    answer["nf-" + i] = fixed(DF.fresnelNumber(C.a * UM, C.lam * NM, L * MM), 3);
  });
  given.aC = C.a;
  answer["far"] = fixed((C.a * UM / 2) ** 2 / (C.lam * NM * 0.1), 1);
  Object.assign(given, { "q-lam": "650", "q-L": "1.50", "q-y": "9.0", "q-D": "100", "q-tel": "550" });
  answer["q-hair"] = fixed(650 * NM * 1.5 / (9 * MM) / UM, 0);
  const theta = DF.minima({ type: "circular", size: 0.1, lambda: 550 * NM, L: 1 }, 1)[0].theta;
  answer["q-theta"] = fixed(theta * 1e6, 1);
  answer["q-arcsec"] = fixed(theta / DEG * 3600, 1);
  return { given, answer };
}

function diffraction_grating(setups) {
  const { A, B } = setups, given = { lamA: A.l0, lpmA: A.lpm, dlB: B.dl, l0B: B.l0 }, answer = {};
  const pitch = (lpm) => 1e-3 / lpm;
  [A.lpm, "600", "1200"].forEach((lpm, i) => {
    const theta = GR.orderAngle(1, A.l0 * NM, pitch(lpm)) / DEG, shown = Number(theta.toFixed(3));
    given["lpm" + i] = lpm;
    answer["th-" + i] = fixed(theta, 3);
    answer["sin-" + i] = fixed(Math.sin(shown * DEG), 4);
    answer["lam-" + i] = fixed(Math.sin(shown * DEG) * pitch(lpm) / NM, 0);
    answer["max-" + i] = String(Math.max(...GR.allowedOrders(A.l0 * NM, pitch(lpm))));
  });
  [1, 2, 3, 4].forEach((m) => {
    const theta = GR.orderAngle(m, A.l0 * NM, pitch(A.lpm)) / DEG, shown = Number(theta.toFixed(3));
    given["m" + m] = String(m);
    answer["tm-" + m] = fixed(theta, 3);
    answer["sm-" + m] = fixed(Math.sin(shown * DEG) / m, 4);
  });
  const dark = [1, 2, 3, 4, 5, 6].filter((m) => GR.orderEnvelope(m, { d: 1, a: Number(A.af) }) < 1e-9);
  answer.dark = dark.join(", ");
  [[1, 500], [1, 1000], [2, 250], [2, 500]].forEach(([m, N], i) => {
    const d = pitch(B.lpm), l = B.l0 * NM, half = B.dl * NM / 2;
    given["rm" + i] = String(m);
    given["rN" + i] = String(N);
    answer["R-" + i] = String(GR.resolvingPower(m, N));
    answer["res-" + i] = GR.twoLineDip(l - half, l + half, [0.5, 0.5], { d, a: d * B.af, N }, m).resolved ? "yes" : "no";
  });
  answer.need = String(Math.ceil(B.l0 / B.dl));
  answer["need-2"] = String(Math.ceil(B.l0 / B.dl / 2));
  Object.assign(given, { "q-lpm": "600", "q-th": "23.0", "q-lpm2": "1200" });
  answer["q-lam"] = fixed(Math.sin(23 * DEG) * pitch(600) / NM, 0);
  answer["q-long"] = fixed(pitch(1200) / NM, 0);
  return { given, answer };
}

function thin_films(setups) {
  const stackOf = (s) => {
    const st = JSON.parse(s.st);
    return { n0: st.n0, ns: { n: st.ns, k: st.ks }, layers: st.L.map(([d, n, k]) => ({ d: d * NM, n, k })) };
  };
  const R = (stack, lam, theta = 0) => {
    const half = (pol) => TF.solve(stack, lam * NM, theta, pol).R;
    return (half("s") + half("p")) / 2;
  };
  const percent = (x) => fixed(100 * x, 2);
  const { A, B } = setups, given = { lamA: A.lam }, answer = {};
  const base = stackOf(A), one = (d, n) => ({ ...base, layers: [{ d: d * NM, n, k: 0 }] });
  const film = base.layers[0].n, quarter = TF.quarterWave(Number(A.lam), film);
  given.film = String(film);
  ["0", "50", quarter.toFixed(1), "150", (2 * quarter).toFixed(1)].forEach((d, i) => {
    given["d" + i] = d;
    answer["Rd-" + i] = percent(R(one(Number(d), film), A.lam));
  });
  ["1.23", String(film), "1.52", "1.70"].forEach((n, i) => {
    const d = TF.quarterWave(Number(A.lam), Number(n));
    given["n" + i] = n;
    answer["qw-" + i] = fixed(d, 1);
    answer["Rn-" + i] = percent(R(one(d, Number(n)), A.lam));
  });
  ["400", "450", "550", "650", "700"].forEach((lam, i) => {
    given["lam" + i] = lam;
    answer["Rl-" + i] = percent(R(base, lam));
  });
  answer.bare = percent(R({ ...base, layers: [] }, A.lam));
  ["B", "C", "D"].forEach((name, i) => {
    const mirror = stackOf(setups[name]);
    given["pairs" + i] = String((mirror.layers.length - 1) / 2);
    answer["Rb-" + i] = percent(R(mirror, setups[name].lam));
  });
  given.lamB = B.lam;
  const pair = stackOf(B).layers;
  let pairs = 1;
  while (TF.braggPeakR(1, pair[0].n, pair[1].n, base.ns.n, pairs) < 0.999) pairs++;
  answer.pairs = String(pairs);
  answer.ideal = fixed(Math.sqrt(base.ns.n), 2);
  given["q-laser"] = "1064";
  answer["q-d"] = fixed(TF.quarterWave(1064, film), 1);
  given["q-angle"] = "45";
  let best = 0, low = 1;
  for (let lam = 380; lam <= 700; lam++) {
    const r = R(base, lam, 45 * DEG);
    if (r < low) [best, low] = [lam, r];
  }
  answer["q-shift"] = String(Math.round(best / 10) * 10);
  return { given, answer };
}

function geometric_optics(setups) {
  const system = (s) => {
    const els = JSON.parse(s.els).map((e) => ({ type: e.t, z: e.z * MM, semi: e.semi * MM,
      ...(e.t === "thin" ? { f: e.f * MM } : {}), ...(e.t === "lens" ? { R1: e.R1 * MM, R2: e.R2 * MM, t: e.th * MM, material: e.material } : {}) }));
    return GO.buildSystem(els);
  };
  const image = (s, so) => GO.imageOf(system(s), { z: -so * MM, h: s.h * MM, atInfinity: false });
  const { A, B, C, D } = setups, given = {}, answer = {};
  const f = JSON.parse(A.els)[0].f;
  given.f = String(f);
  [A.so, "250", "200", "150", "120"].forEach((so, i) => {
    const im = image(A, Number(so)), si = im.si / MM;
    given["so" + i] = so;
    answer["si-" + i] = trim(si, 4);
    answer["m-" + i] = trim(im.m, 3);
    answer["sum-" + i] = fixed(1 / so + 1 / si, 4);
  });
  ["75", "50"].forEach((so, i) => {
    const im = image(A, Number(so));
    given["sv" + i] = so;
    answer["siv-" + i] = trim(im.si / MM, 4);
    answer["mv-" + i] = trim(im.m, 3);
  });
  [B, C].forEach((s, i) => {
    const [first, second] = JSON.parse(s.els);
    given["f1-" + i] = String(first.f);
    given["f2-" + i] = String(second.f);
    answer["len-" + i] = trim(second.z - first.z, 4);
    answer["M-" + i] = trim(GO.imageOf(system(s), { atInfinity: true, angle: s.ang * DEG }).angularMagnification, 3);
  });
  const rhos = [1, 0.5, 0.2, 0.1];
  const rays = GO.exactVsParaxial(system(D), { atInfinity: true, angle: 0, h: 0, z: -1 }, rhos, D.lam * NM);
  rhos.forEach((rho, i) => {
    const error = rays.rows[i].delta / UM;
    given["rho" + i] = String(rho);
    answer["err-" + i] = trim(error, 4);
    answer["errn-" + i] = trim(error / rho ** 2, 4);
  });
  answer["q-same"] = trim(2 * f, 4);
  Object.assign(given, { "q-cam": "50", "q-near": "1.0", "q-f1": "200", "q-M": "10" });
  answer["q-shift"] = fixed(GO.thinLensImage(50 * MM, 1).si / MM - 50, 1);
  answer["q-f2"] = trim(200 / 10, 3);
  answer["q-len"] = trim(200 + 200 / 10, 3);
  return { given, answer };
}

function fresnel(setups) {
  const at = (s, change = {}) => {
    const v = { ...s, ...change };
    return FR.solve(Number(v.n1), Number(v.n2), v.th * DEG, v.lam * NM);
  };
  const { A, B } = setups, given = { nA: A.n2 }, answer = {};
  [A.th, "40", "60", "80"].forEach((th, i) => {
    const shown = (at(A, { th }).theta2 / DEG).toFixed(2);
    given["th" + i] = th;
    answer["t2-" + i] = fixed(Number(shown), 2);
    answer["n-" + i] = fixed(Math.sin(th * DEG) / Math.sin(shown * DEG), 2);
  });
  ["1.33", B.n1, "2.42"].forEach((n, i) => {
    const shown = (FR.criticalAngle(Number(n), Number(B.n2)) / DEG).toFixed(2);
    given["m" + i] = n;
    answer["tc-" + i] = fixed(Number(shown), 2);
    answer["inv-" + i] = fixed(1 / Math.sin(shown * DEG), 2);
  });
  [B.th, "40", "41.5", "42", "60"].forEach((th, i) => {
    const sol = at(B, { th });
    given["tb" + i] = th;
    answer["rb-" + i] = sol.tir ? "TIR" : fixed(sol.theta2 / DEG, 2);
    answer["R-" + i] = fixed((sol.Rs + sol.Rp) / 2, 3);
  });
  const brewster = FR.brewsterAngle(Number(A.n1), Number(A.n2)) / DEG;
  ["0", "30", brewster.toFixed(2), "70", "80"].forEach((th, i) => {
    const sol = at(A, { th });
    given["tp" + i] = th;
    answer["Rs-" + i] = fixed(100 * sol.Rs, 1);
    answer["Rp-" + i] = fixed(100 * sol.Rp, 1);
  });
  answer.tan = fixed(Math.tan(brewster.toFixed(2) * DEG), 2);
  Object.assign(given, { "q-water": "1.33", "q-th": "50" });
  answer["q-t2"] = fixed(FR.solve(1, 1.33, 50 * DEG, 633 * NM).theta2 / DEG, 1);
  const water = FR.criticalAngle(1.33, 1) / DEG;
  answer["q-half"] = fixed(water, 2);
  answer["q-cone"] = fixed(2 * water, 1);
  answer["q-glare"] = fixed(FR.brewsterAngle(1, 1.33) / DEG, 1);
  return { given, answer };
}

function polarization(setups) {
  const NAMES = { P: "polarizer", H: "hwp" };
  const bench = (s) => s.b.split("_").map((e) => e.split("~"));
  const run = (s, elements) => PO.propagate({ psi: s.psi * DEG, delta: s.dl * DEG, dop: Number(s.p), I: 1 },
    elements.map(([type, a]) => ({ type: NAMES[type], angle: a * DEG })), { wavelength: s.lam * NM }).output.desc;
  const turned = (s, index, a) => run(s, bench(s).map(([type, old], i) => [type, i === index ? a : old]));
  const { A, B, C, D } = setups, given = {}, answer = {};
  [bench(A)[0][1], "30", "45", "60", "90"].forEach((a, i) => {
    given["a" + i] = a;
    answer["I-" + i] = fixed(turned(A, 0, a).S0, 4);
    answer["cos-" + i] = fixed(Math.cos(a * DEG) ** 2, 4);
  });
  [bench(B)[0][1], "45", "90"].forEach((a, i) => {
    const out = turned(B, 0, a);
    given["u" + i] = a;
    answer["uI-" + i] = fixed(out.S0, 4);
    answer["uD-" + i] = fixed(out.dop, 4);
  });
  [bench(C)[1][1], "20", "45", "70", "90"].forEach((a, i) => {
    const I = turned(C, 1, a).S0;
    given["m" + i] = a;
    answer["mI-" + i] = fixed(I, 4);
    answer["mF-" + i] = fixed(200 * I.toFixed(4), 1);
  });
  [bench(D)[0][1], "15", "22.5", "30", "45"].forEach((a, i) => {
    const out = turned(D, 0, a);
    given["h" + i] = a;
    answer["hO-" + i] = fixed(out.orientation / DEG, 1);
    answer["hI-" + i] = fixed(out.S0, 4);
  });
  given["q-share"] = "a quarter";
  answer["q-angle"] = fixed(Math.acos(Math.sqrt(0.25)) / DEG, 0);
  Object.assign(given, { "q-m1": "30", "q-m2": "60" });
  answer["q-three"] = fixed(200 * run(C, [["P", 0], ["P", 30], ["P", 60], ["P", 90]]).S0, 1);
  answer["q-two"] = answer["mF-2"];
  return { given, answer };
}

function standing_waves(setups) {
  const { A, B } = setups, given = { LA: A.L }, answer = {};
  const mode = (change = {}) => {
    const v = { ...A, ...change };
    return SW.resonatorModeFrequency(Number(v.m), Number(v.n), v.L * UM, Math.PI, Math.PI) / 1e12;
  };
  [A.m, "2", "3", "4"].forEach((m, i) => {
    const nu = Number(mode({ m }).toPrecision(4)), lam = 2 * A.L / m;
    given["m" + i] = m;
    answer["nodes-" + i] = String(Number(m) + 1);
    answer["lam-" + i] = trim(lam, 3);
    answer["nu-" + i] = sig(nu, 4);
    answer["c-" + i] = fixed(lam * UM * nu * 1e12 / 1e8, 3);
  });
  ["1", "2", "4"].forEach((L, i) => {
    const nu = Number(mode({ L }).toPrecision(4));
    given["L" + i] = L;
    answer["nuL-" + i] = sig(nu, 4);
    answer["prod-" + i] = fixed(nu * L, 1);
  });
  [A.n, "1.33", "1.5", "2.42"].forEach((n, i) => {
    const nu = Number(mode({ n }).toPrecision(4)), v = 2 * A.L * UM * nu * 1e12 / 1e8;
    given["n" + i] = n;
    answer["nun-" + i] = sig(nu, 4);
    answer["v-" + i] = fixed(v, 3);
    answer["cv-" + i] = fixed(SW.C / 1e8 / Number(v.toFixed(3)), 2);
  });
  ["1", B.rm, "0.2", "0"].forEach((r, i) => {
    const p = SW.profile({ mode: "single", n: Number(B.n), L: B.L * UM, nu: B.f * 1e12, r: { mag: Number(r), phase: B.rp * DEG } }, 50);
    given["r" + i] = r;
    answer["max-" + i] = fixed(p.eMax, 3);
    answer["min-" + i] = fixed(p.eMin, 3);
    answer["V-" + i] = fixed((p.eMax - p.eMin) / (p.eMax + p.eMin), 2);
  });
  Object.assign(given, { "q-cm": "6.1", "q-GHz": "2.45", "q-string": "65", "q-v": "286", "q-laser": "30" });
  answer["q-c"] = fixed(2 * 0.061 * 2.45e9 / 1e8, 2);
  answer["q-f"] = fixed(286 / (2 * 0.65), 0);
  answer["q-f2"] = fixed(286 / 0.65, 0);
  answer["q-fsr"] = fixed(SW.freeSpectralRange(1, 0.3) / 1e6, 0);
  return { given, answer };
}

function interference(setups) {
  const { A, B } = setups, given = {}, answer = {};
  const waves = (s) => [IN.makeWave(1, 1, 0, 1), IN.makeWave(Number(s.a2), Number(s.lr), s.ph * DEG, 1)];
  const unit = IN.singleIntensity(1);
  const both = (s) => {
    const [w1, w2] = waves(s);
    return { beat: IN.beat(w1, w2), ratio: w2.f / w1.f, dOmega: w2.omega - w1.omega };
  };
  [A.ph, "60", "90", "120", "180"].forEach((ph, i) => {
    const [w1, w2] = waves({ ...A, ph });
    given["ph" + i] = ph;
    answer["path-" + i] = trim(ph / 360, 3);
    answer["I-" + i] = fixed(Math.abs(IN.detectedIntensity(w1, w2, Number(A.xp), 0, 0, 1)) / unit, 3);
  });
  [A.a2, "0.8", "0.5", "0.2"].forEach((a2, i) => {
    const { Imax, Imin } = IN.intensityExtremes(1, Number(a2), 1, 0, 0);
    given["a" + i] = a2;
    answer["max-" + i] = fixed(Imax / unit, 3);
    answer["min-" + i] = fixed(Math.abs(Imin) / unit, 3);
    answer["V-" + i] = fixed(IN.predictedVisibility(1, Number(a2), 1, 0, 0), 3);
  });
  [B.lr, "1.05", "1.02"].forEach((lr, i) => {
    const { beat, ratio } = both({ ...B, lr });
    given["lr" + i] = lr;
    answer["f-" + i] = fixed(ratio, 4);
    answer["df-" + i] = fixed(beat.fBeat, 4);
    answer["T-" + i] = fixed(beat.TBeat, 2);
  });
  const { beat, dOmega } = both(B);
  [B.T, "5.5", "11", "16.5"].forEach((T, i) => {
    given["T" + i] = T;
    answer["beats-" + i] = trim(T / beat.TBeat, 2);
    answer["VT-" + i] = fixed(IN.predictedVisibility(1, 1, 1, dOmega, Number(T)), 3);
  });
  Object.assign(given, { "q-amp": "90", "q-f1": "440", "q-f2": "443", "q-l1": "632", "q-l2": "633" });
  answer["q-left"] = fixed(100 * IN.intensityExtremes(1, 0.9, 1, 0, 0).Imin / unit, 0);
  answer["q-beats"] = String(443 - 440);
  answer["q-THz"] = fixed(299792458 * (1 / (632 * NM) - 1 / (633 * NM)) / 1e12, 2);
  return { given, answer };
}

function interferometers(setups) {
  const run = (s, change = {}) => {
    const v = { ...s, ...change }, d = v.d * UM;
    const spec = IF.spectrum({ kind: v.spec, lambda0: v.lam * NM, dLambda: v.spec === "mono" ? 0 : 10 ** v.bw * NM, ratio: Number(v.nar), tauMax: 1e-11 });
    const A = IF.armCoefficients({ type: v.mode, L1: v.L1 * MM, L2: v.L2 * MM, d });
    return { spec, opd: 2 * d, P: IF.detect(null, spec, { coefficients: A }).P, V: IF.measureVisibility(null, spec, 0, { coefficients: A }).V };
  };
  const { A, B, C } = setups, given = { lamA: A.lam }, answer = {};
  [A.d, "20", "100"].forEach((d, i) => {
    const count = Math.floor(run(A, { d }).opd / (A.lam * NM));
    given["d" + i] = d;
    answer["N-" + i] = String(count);
    answer["lam-" + i] = fixed(2 * d * UM / count / NM, 1);
  });
  [0, 2, 4, 6, 8].forEach((presses, i) => {
    const { P } = run(B, { d: (presses * B.lam / 16e3).toFixed(6) });
    given["s" + i] = String(presses);
    answer["P1-" + i] = fixed(Math.abs(P[0]), 4);
    answer["P2-" + i] = fixed(Math.abs(P[1]), 4);
  });
  const half = IF.coherenceLengths(run(C).spec).beatOPD / 4 / UM;
  [C.d, "75", half.toFixed(1), "220", (2 * half).toFixed(1)].forEach((d, i) => {
    given["n" + i] = d;
    answer["Vn-" + i] = fixed(run(C, { d }).V, 3);
  });
  given.lamC = C.lam;
  answer.split = fixed((C.lam * NM) ** 2 / (4 * half.toFixed(1) * UM) / NM, 3);
  ["D", "E", "F"].forEach((name, i) => {
    const s = setups[name], width = String(Math.round(10 ** s.bw)), { spec } = run(s);
    given["w" + i] = width;
    answer["rule-" + i] = trim((s.lam * NM) ** 2 / (width * NM) / UM, 3);
    answer["lc-" + i] = trim(IF.coherenceLengths(spec).halfVisibility / UM, 3);
  });
  given.lamD = setups.D.lam;
  Object.assign(given, { "q-N": "500", "q-t": "10", "q-n": "1.5" });
  answer["q-move"] = fixed(500 * A.lam * NM / 2 / UM, 1);
  answer["q-shift"] = fixed(2 * 0.5 * 10 * UM / (A.lam * NM), 1);
  return { given, answer };
}

module.exports = { geometric_optics, fresnel, polarization, interference, standing_waves, interferometers, thin_films, double_slit, diffraction, diffraction_grating };
