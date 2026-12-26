// Each plate is a deterministic set of (x, y, depth, light) samples.
// The common 800 × 600 camera lets a particle travel between any two plates.
const researchClouds = (() => {
    const TAU = Math.PI * 2;
    const { cos, sin, sqrt, exp, abs, max, min, PI } = Math;
    let seed;
    let points;
    function random() {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        return seed / 4294967296;
    }
    const range = (lo, hi) => lo + (hi - lo) * random();
    const noise = () => (random() + random() + random() - 1.5) * 2;

    function dot(x, y, z, light) {
        const edge = min(x, 800 - x, y, 600 - y);
        if (edge > 0) points.push(x, y, z, light * min(1, edge / 36) * range(0.42, 1.28));
    }

    function ring(x, y, z, rx, ry, n, width, light) {
        for (let i = 0; i < n; i++) {
            const t = random() * TAU;
            const d = noise() * width;
            dot(x + (rx + d) * cos(t), y + (ry + d) * sin(t), z, light);
        }
    }

    // A rippled membrane, clustered cytoplasm and an optically denser nucleus.
    function cell(x, y, z, r, light, details) {
        const n = details ? 5900 : 480;
        const offset = random() * TAU;
        for (let k = 0; k < n; k++) {
            const t = random() * TAU;
            const h = range(-1, 1);
            const fold = 1 + 0.10 * sin(3 * t + offset) + 0.057 * cos(5 * t) + 0.026 * sin(11 * t + 2 * h);
            const rho = (random() < 0.25 ? random() ** 0.32 : 1) * fold * r;
            const d = sqrt(1 - h * h) * rho + noise() * r * 0.022;
            const u = d * cos(t);
            const v = d * sin(t) * 0.93;
            const shadow = (u + r * 0.1) ** 2 + (v - r * 0.04) ** 2 < (r * 0.47) ** 2;
            const lighting = (0.7 - 0.3 * sin(t) + 0.3 * h) * (shadow ? 0.14 : 1);
            dot(x + u, y + v, z + h * rho, light * lighting);
        }
        ring(x - 0.1 * r, y + 0.04 * r, z + 0.5 * r, 0.47 * r, 0.45 * r, n / 7, r * 0.027, 1.1 * light);
        if (!details) return;
        ring(x - 0.1 * r, y + 0.04 * r, z + 0.5 * r, 0.41 * r, 0.4 * r, 280, 0.8, 0.54);
        ring(x - 0.19 * r, y - 0.04 * r, z + 0.7 * r, 6, 5, 120, 1.4, 1.2);
        for (let k = 0; k < 48; k++) {
            const t = random() * TAU;
            const d = r * range(0.54, 0.89);
            const size = range(0.7, 3.6);
            ring(x + d * cos(t), y + d * sin(t), z + 10, size, size * 0.7, 22, 0.48, 1.2);
        }
    }

    // Sample a tapering neurite in short sections. Splits inherit the parent
    // tangent and depth so the branches actually meet when viewed obliquely.
    function arbor(x, y, z, angle, length, radius, depth, light, spines) {
        const steps = Math.ceil(length / 3.5);
        let bend = range(-0.08, 0.08);
        const pitch = range(-0.36, 0.36);
        const end = radius * (depth ? 0.56 : 0.15);
        for (let i = 0; i < steps; i++) {
            const u = i / steps;
            const width = end + (radius - end) * (1 - u) ** 2;
            bend = 0.73 * bend + range(-0.1, 0.1);
            angle += bend * (width > 5 ? 0.32 : 0.92);
            const dx = cos(angle);
            const dy = sin(angle);
            const size = length / steps;
            const count = size * (1.05 + 1.16 * width) * (spines ? 1.3 : 0.95);
            for (let k = 0; k < count; k++) {
                const a = random() * TAU;
                const f = random() * size;
                const v = (cos(a) * range(0.5, 1.05) * width) + noise() * 0.39;
                dot(x + dx * f - dy * v, y + dy * f + dx * v, z + width * sin(a), light * (0.88 + 0.34 * sin(a)));
            }
            x += dx * size;
            y += dy * size;
            z += pitch * size;
            if (spines && width < 5 && random() < 0.18) {
                const sign = random() < 0.5 ? 1 : -1;
                const reach = width + range(2.1, 6.4);
                for (let d = 0; d < reach; d += 0.8) {
                    dot(x - sign * dy * d, y + sign * dx * d, z, light * 0.7);
                }
                ring(x - sign * dy * reach, y + sign * dx * reach, z, 1.2, 1, 8, 0.45, light * 1.35);
            }
        }
        if (depth <= 0 || x < 0 || y < 0 || x > 800 || y > 600) return;
        const fork = random() < 0.5 ? -1 : 1;
        arbor(x, y, z, angle + fork * range(0.06, 0.38), length * range(0.69, 1.06),
            radius * 0.55, depth - 1, light * 0.94, spines);
        if (depth > 2 || random() < 0.79) {
            arbor(x, y, z, angle - fork * range(0.43, 1.19), length * range(0.5, 0.94),
                radius * 0.39, depth - 1, light * 0.85, spines);
        }
    }

    // The enlarged synapse has membrane profiles, vesicles, a narrow cleft
    // and receptor clusters. Keep the inset clear of surrounding dendrites.
    function synapse(x, y) {
        ring(x, y, 0, 110, 110, 1050, 0.42, 0.92);
        for (let k = 0; k < 4200; k++) {
            const a = range(-2.5, 2.5);
            const fill = random() < 0.39 ? sqrt(random()) : 1;
            const u = 70 * sin(a) * fill + noise() * 0.93;
            const v = 58 * cos(a) * fill - 58 + noise() * 0.93;
            if (u * u + v * v < 104 ** 2) dot(x + u, y + v, 0, fill < 1 ? 0.33 : 1);
        }
        for (const [u, v, radius] of [[-48,-40,8],[-29,-25,9],[-6,-12,10],[19,-19,8],[48,-34,9],
            [25,-49,10],[1,-40,6],[-22,-57,9],[-44,-74,9],[11,-77,9],[46,-67,7]]) {
            ring(x + u, y + v, 1, radius, radius, 95, 0.63, 1.06);
            for (let i = 0; i < 9; i++) dot(x + u + noise() * 3, y + v + noise() * 3, 2, 1.5);
        }
        for (let k = 0; k < 2500; k++) {
            const u = range(-96, 96);
            const surface = 18 + 0.003 * u * u + 0.9 * cos(0.17 * u);
            const v = surface + noise() + (random() < 0.56 ? 0 : random() * 63);
            if (u * u + v * v < 103 ** 2) dot(x + u, y + v, 0, v > surface + 3 ? 0.32 : 1.15);
        }
        for (let i = -4; i <= 4; i++) {
            for (let k = 0; k < 42; k++) {
                const u = i * 12 + range(-3, 3);
                dot(x + u, y + 18 + 0.003 * u * u + range(-5, 7), 0, 1.35);
            }
        }
        for (let k = 0; k < 68; k++) dot(x + noise() * 20, y + range(1, 13), 1, 1.95);
    }

    function microscopic() {
        const x = 302, y = 270;
        cell(x, y, 0, 57, 0.97, true);
        // Vary the branch sizes and leave a gap for the long axon.
        for (const [a, size, width] of [[-2.73,76,15],[-1.99,74,12],[-1.22,71,14],[-0.39,62,10],
            [0.23,49,7],[1.25,70,12],[1.97,80,16],[2.71,66,11]]) {
            arbor(x + 39 * cos(a), y + 39 * sin(a), 0, a, size, width, 5, 1.06, true);
        }
        for (let i = 0; i < 5500; i++) {
            const t = random();
            const a = random() * TAU;
            const d = (5 + 14 * exp(-12 * t)) * range(0.46, 1.05);
            const u = 336 + 252 * t;
            const v = 299 + 115 * t + 17 * sin(t * TAU);
            dot(u, v + d * sin(a) + noise(), d * cos(a), 0.89);
        }
        for (let i = 0; i < 5; i++) {
            arbor(588, 414, 0, -0.96 + i * 0.48, 47, 3.25, 3, 1.1, true);
        }
        for (let i = 0; i < points.length; i += 4) {
            const u = points[i] - 632, v = points[i + 1] - 163;
            if (u * u + v * v < 127 ** 2 || (abs(u) < 71 && v > 109 && v < 166)) points[i + 3] = 0;
        }
        synapse(632, 163);
        // A dotted callout from an axon terminal to the enlarged detail.
        for (let i = 0; i < 37; i++) {
            ring(588 - i, 414 - i * 4.7, 0, 0.58, 0.58, 4, 0.17, 1.1);
        }
        ring(588, 414, 0, 10, 10, 65, 0.4, 0.96);
    }

    function circuit() {
        const cells = [[63,166,-48],[174,95,6],[328,100,-24],[516,72,-43],[670,125,12],
            [197,251,38],[411,241,18],[563,196,-22],[720,286,-42],[84,395,13],
            [290,389,-12],[493,371,46],[626,442,-18],[170,515,-38],[420,526,6],[738,533,18]];
        // Continuous, curved axons join the somata across the tissue.
        for (let i = 0; i < cells.length; i++) {
            const [x, y, z] = cells[i];
            for (const [u, v, w] of cells.slice(i + 1)) {
                const length = Math.hypot(u - x, v - y);
                if (length > 252) continue;
                const curve = range(-0.35, 0.35);
                for (let k = 0; k < length * 2.3; k++) {
                    const t = random();
                    const d = sin(t * PI) * (curve + 0.035 * cos(t * 16)) + noise() * 0.003;
                    dot(x + (u - x) * t + (v - y) * d, y + (v - y) * t - (u - x) * d,
                        z + (w - z) * t, 0.69 + z / 150);
                }
            }
            const radius = 13 + z * 0.125;
            const light = 0.97 + z / 160;
            cell(x, y, z, radius, light, false);
            const angle = random() * TAU;
            for (let j = 0; j < 6; j++) {
                const a = angle + j * TAU / 6 + noise() * 0.18;
                arbor(x + radius * 0.63 * cos(a), y + radius * 0.63 * sin(a), z, a, range(27, 49),
                    radius * 0.29, 3, light, false);
            }
        }
    }

    function line(x, y, u, v, width, light, density) {
        const n = Math.hypot(u - x, v - y) * density;
        for (let i = 0; i < n; i++) {
            const t = random();
            dot(x + t * (u - x) + width * noise(), y + t * (v - y) + width * noise(), 0, light);
        }
    }

    function arrowhead(x, y, a, size) {
        for (const side of [-0.54, 0.54]) {
            line(x, y, x - size * cos(a + side), y - size * sin(a + side), 1.15, 1.32, 10);
        }
    }

    function learning() {
        const columns = [4, 6, 5, 3, 1].map((n, i) =>
            Array.from({ length: n }, (_, j) => [80 + i * 160, 300 + (j - (n - 1) / 2) * 69]));
        for (let i = 0; i < columns.length; i++) {
            for (const [x, y] of columns[i]) {
                for (const [u, v] of columns[i + 1] || []) {
                    const a = Math.atan2(v - y, u - x);
                    const dx = 22 * cos(a), dy = 22 * sin(a);
                    line(x + dx, y + dy, u - dx, v - dy, 0.58, range(0.32, 0.85), 1.42);
                }
                ring(x, y, 0, 22, 22, 382, 0.86, 1.18);
                ring(x, y, 0, 16, 16, 106, 0.49, 0.68);
                for (let j = 0; j < 384; j++) {
                    const h = range(-1, 1), t = random() * TAU;
                    const d = sqrt(1 - h * h) * 15;
                    dot(x + d * cos(t), y + d * sin(t), h * 15, 0.56 + 0.39 * h - 0.18 * sin(t));
                }
            }
        }
        // Trace a gradient path from the loss back through the hidden layers.
        const path = [2, 4, 3, 1, 0].map((row, i) => columns[i][row]);
        for (let i = 4; i > 0; i--) {
            const [x, y] = path[i], [u, v] = path[i - 1];
            const a = Math.atan2(v - y, u - x);
            const dx = 27 * cos(a), dy = 27 * sin(a);
            line(x + dx, y + dy, u - dx, v - dy, 1.55, 1.1, 9);
            arrowhead(u - dx, v - dy, a, 16);
        }
        for (const [from, to, y] of [[107, 693, 72], [693, 107, 528]]) {
            line(from, y, to, y, 1.15, 0.87, 5);
            arrowhead(to, y, to > from ? 0 : PI, 25);
        }
    }

    function agent() {
        // Intersecting bundles on a rotated sphere. Depth gives the back
        // strands less light and parallax when the pointer moves.
        for (let i = 0; i < 84; i++) {
            const phi = (i / 84) * TAU;
            for (let j = 0; j < 246; j++) {
                const t = (j / 246) * TAU;
                const r = 109 + 13 * cos(phi * 3 + t * 2);
                const a = phi + 0.7 * sin(t * 2);
                const x = r * cos(a) * sin(t), y = r * cos(t), z = r * sin(a) * sin(t);
                const u = y * 0.82 - 0.5724 * z;
                const h = z * 0.82 + 0.5724 * y;
                dot(192 + 0.866 * x + 0.5 * u + noise() * 0.42, 300 + 0.866 * u - 0.5 * x + noise() * 0.42,
                    h, 0.74 + h / 196);
            }
        }

        // A sampled relief surface, projected along two oblique axes.
        for (let j = 0; j < 109; j++) {
            for (let i = 0; i < 176; i++) {
                const u = i / 87.5 - 1, v = j / 54 - 1;
                const peak = (x, y, s) => exp(-s * ((u - x) ** 2 + (v - y) ** 2));
                const terrain = 120 * peak(-0.26, -0.4, 4.4) + 78 * peak(0.37, 0.28, 7)
                    + 60 * peak(-0.62, 0.53, 11) + 48 * peak(0.75, -0.68, 9);
                const ripple = sin(11 * u + 5 * v) * cos(10 * v - 2 * u) + 0.54 * cos(22 * u + 5 * v);
                const height = terrain * (1 + 0.085 * ripple) + 3 * ripple;
                dot(608 + u * 104 - v * 57, 347 + u * 32 + v * 52 - height, v * 58 + u * 28,
                    (0.48 + height / 134) * (j % 4 === 0 ? 1.55 : 0.71));
            }
        }

        // Two different paths give the action and feedback distinct directions.
        for (const sign of [-1, 1]) {
            const tip = sign < 0 ? 158 : 482;
            const rise = sign < 0 ? 81 : 47;
            for (let j = 0; j < 4200; j++) {
                const t = random() * PI;
                const thickness = (2.7 + 1.9 * sin(5 * t)) * sin(j * TAU / 7);
                dot(400 + sign * 206 * cos(t), tip + sign * (rise * sin(t) + thickness) + noise(), 0, 0.95);
            }
            arrowhead(400 - sign * 206, tip, -sign * PI / 2, 24);
        }
    }

    const models = [microscopic, circuit, learning, agent];
    const count = 48000;
    function build(index) {
        seed = 3912 + index;
        points = [];
        models[index]();
        // A faint halo of sparse points keeps the silhouettes porous.
        const total = points.length / 4;
        for (let i = 0; i < 3800; i++) {
            const k = 4 * Math.floor(random() * total);
            dot(points[k] + 19 * noise(), points[k + 1] + 19 * noise(),
                points[k + 2] + 40 * noise(), range(0.15, 0.65));
        }
        const result = new Float32Array(count * 4);
        // Shuffle while sampling without replacement so every branch gets
        // a fair share, without connecting neighboring points into streaks.
        let n = points.length / 4;
        for (let i = 0; i < count && n > 0; i++) {
            const k = 4 * Math.floor(random() * n--);
            for (let j = 0; j < 4; j++) {
                result[i * 4 + j] = points[k + j];
                points[k + j] = points[4 * n + j];
            }
        }
        points = null;
        return result;
    }
    return { count, build };
})();
