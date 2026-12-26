// Draw at most one frame per repaint. A stationary page has no animation loop.
(() => {
    const intro = document.querySelector('.intro');
    const canvas = document.getElementById('particles');
    const ctx = canvas?.getContext('2d');
    if (!ctx || typeof researchClouds === 'undefined') return;

    const scenes = [...intro.querySelectorAll('.scene')];
    const labels = intro.querySelectorAll('.annotations');
    const buttons = intro.querySelectorAll('.steps button');
    const advance = intro.querySelector('.advance');
    const stage = intro.querySelector('.intro-stage');
    const figure = intro.querySelector('.sequence');
    const nav = document.querySelector('.masthead');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const descriptions = [
        'A neuron with a branching dendritic tree and an enlarged view of a synapse.',
        'Individual neurons connected into a circuit by winding axons.',
        'A forward pass through an artificial neural network, with gradients flowing back from the loss.',
        'An agent takes an action in its environment and receives an observation and a reward.'
    ];
    const last = scenes.length - 1;
    const { count, build } = researchClouds;
    const clouds = [];
    const clamp = x => Math.max(0, Math.min(1, x));
    const smooth = x => x * x * (3 - 2 * x);

    // Each particle has a stable trajectory and start time. Moving backwards
    // through the same scroll positions exactly reverses the breakup.
    const drift = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
        const angle = i * 2.399963;
        const radius = 32 + (i % 127) * 1.64;
        drift[i * 4] = Math.cos(angle) * radius;
        drift[i * 4 + 1] = Math.sin(angle) * radius;
        drift[i * 4 + 2] = (i % 173 - 86) * 2.6;
        drift[i * 4 + 3] = (i % 89) / 88;
    }

    let image;
    function sizeCanvas() {
        // Limit fill cost on high-DPI screens while retaining fine point detail.
        const width = Math.round(Math.min(1440, canvas.clientWidth * Math.max(1.35, devicePixelRatio)) / 4) * 4;
        if (width === image?.width || !width) return;
        canvas.width = width;
        canvas.height = width * 3 / 4;
        image = ctx.createImageData(width, canvas.height);
    }

    // Distribute each off-white sample over neighboring pixels. Adding light
    // rather than drawing opaque discs makes thin connections visible at 1×.
    const pointer = { x: 400, y: 300, power: 0 };
    function draw(index, progress) {
        const from = clouds[index] ??= build(index);
        const to = progress ? (clouds[index + 1] ??= build(index + 1)) : from;
        const { data, width, height } = image;
        const scale = width / 800;
        const gain = 1 + 0.43 * clamp(2 - index - progress);
        const intensity = 190 * scale ** 1.27 * gain;
        const tiltX = (pointer.x - 400) * pointer.power * 0.00022;
        const tiltY = (pointer.y - 300) * pointer.power * 0.00022;
        const stride = width * 4;
        // Fill RGB in one pass. Only alpha changes as particles accumulate.
        const pixels = new Uint32Array(data.buffer);
        data.set([255, 251, 239, 0]);
        pixels.fill(pixels[0]);
        for (let i = 0; i < from.length; i += 4) {
            let x = from[i], y = from[i + 1], z = from[i + 2], light = from[i + 3];
            if (progress) {
                const t = smooth(clamp(1.42 * progress - drift[i + 3] * 0.42));
                const scatter = 4 * t * (1 - t);
                const u = x + (to[i] - x) * t - 400;
                const v = y + (to[i + 1] - y) * t - 300;
                z += (to[i + 2] - z) * t + scatter * drift[i + 2];
                const perspective = 1000 / (1000 - scatter * z);
                x = 400 + (u + scatter * (drift[i] - 0.55 * v)) * perspective;
                y = 300 + (v + scatter * (drift[i + 1] + 0.55 * u)) * perspective;
                // Dissolve the outer edge of the cloud before it meets the
                // rectangular canvas. The assembled branches stay sharp.
                const radius2 = ((x - 400) / 400) ** 2 + ((y - 300) / 300) ** 2;
                const fade = smooth(clamp((radius2 - 0.42) / 0.58)) * clamp(scatter * 1.8);
                light = (light + (to[i + 3] - light) * t) * (1 - 0.28 * scatter) * (1 - fade);
            }
            if (pointer.power) {
                x += tiltX * z;
                y += tiltY * z;
                const dx = pointer.x - x, dy = pointer.y - y;
                const heat = Math.max(0, 1 - (dx * dx + dy * dy) / 12400) ** 2 * pointer.power;
                light *= 1 + 2.7 * heat;
                x += dx * heat * 0.09;
                y += dy * heat * 0.09;
            }
            x *= scale;
            y *= scale;
            if (x < 0 || x >= width - 1 || y < 0 || y >= height - 1) continue;
            const col = x | 0, row = y | 0;
            const a = x - col, b = y - row;
            const k = (col + row * width) * 4 + 3;
            const value = light * intensity;
            data[k] += value * (1 - a) * (1 - b);
            data[k + 4] += value * a * (1 - b);
            data[k + stride] += value * (1 - a) * b;
            data[k + stride + 4] += value * a * b;
        }
        ctx.putImageData(image, 0, 0);
    }

    let active = -1;
    let position = 0;
    let target = 0;
    let frame = 0;
    let lastTime = 0;
    let start = 0;
    let step = 0;
    let settleTimer;
    let settledAt = null;
    let pin;
    const runway = document.createElement('div');
    runway.className = 'runway';
    const aim = { ...pointer };

    function caption(index) {
        if (active === index) return;
        active = index;
        canvas.setAttribute('aria-label', descriptions[index]);
        scenes.forEach((scene, i) => {
            scene.setAttribute('aria-hidden', i !== index);
            buttons[i].setAttribute('aria-pressed', i === index);
            labels[i].hidden = i !== index;
        });
        const prompt = index === last ? 'View projects' : step ? 'Scroll to explore' : 'Next view';
        advance.firstChild.textContent = prompt + ' ';
        advance.querySelector('span').textContent = step || index === last ? '↓' : '→';
    }

    function tick(now) {
        frame = 0;
        const dt = lastTime ? Math.min(66, now - lastTime) : 16;
        lastTime = now;
        const follow = reduced.matches ? 1 : 1 - Math.exp(-dt / 78);
        position += (target - position) * follow;
        if (Math.abs(target - position) < 0.001) position = target;
        let moving = position !== target;
        for (const prop of ['x', 'y', 'power']) {
            pointer[prop] += (aim[prop] - pointer[prop]) * follow;
            if (Math.abs(aim[prop] - pointer[prop]) < 0.002) pointer[prop] = aim[prop];
            else moving = true;
        }

        const index = Math.floor(position);
        const progress = clamp((position - index - 0.19) / 0.62);
        caption(Math.round(position));
        labels[active].style.opacity = clamp(1 - Math.min(progress, 1 - progress) * 4);
        if (image) {
            if (progress === 1) draw(index + 1, 0);
            else draw(index, progress);
        }
        if (moving) request();
        else lastTime = 0;
    }

    function request() {
        if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
    }

    function scroll() {
        if (!step) return;
        const next = clamp((window.scrollY - start) / (step * last)) * last;
        // After settling early, moving the scroll position toward the same
        // scene should leave the assembled drawing intact.
        if (settledAt !== null) {
            if (next >= Math.min(settledAt, target) && next <= Math.max(settledAt, target)) return;
            settledAt = null;
        }
        if (target === next) return;
        // A navigation link can skip the entire sequence in one scroll.
        if (next === last && figure.getBoundingClientRect().bottom <= 0) position = last;
        target = next;
        request();
        clearTimeout(settleTimer);
        // A trackpad can come to rest mid-cloud. Complete the nearer drawing
        // without nudging the document or canceling the user's scroll.
        if (next % 1) {
            settleTimer = setTimeout(() => {
                settledAt = next;
                target = Math.round(next);
                request();
            }, 260);
        }
    }

    function layout() {
        clearTimeout(settleTimer);
        settledAt = null;
        const prior = pin;
        pin = getComputedStyle(stage).display === 'grid' ? stage : figure;
        prior?.classList.remove('pinned');
        pin.after(runway);
        const header = nav.getBoundingClientRect().height;
        const height = pin.getBoundingClientRect().height;
        const room = window.innerHeight - header - height;
        // On stacked phones, let the introduction scroll away before holding
        // just the figure. Very short screens keep all controls in normal flow.
        step = !reduced.matches && room >= -1 ? Math.round(window.innerHeight * 0.78) : 0;
        const inset = header + (pin === figure ? Math.max(0, room / 2) : 0);
        start = window.scrollY + pin.getBoundingClientRect().top - inset;
        intro.style.setProperty('--pin-top', inset + 'px');
        runway.style.height = step * last + 'px';
        pin.classList.toggle('pinned', !!step);
        sizeCanvas();
        active = -1;
        if (step) {
            target = Math.round(target);
            scroll();
        } else target = Math.round(position);
        position = target;
        caption(Math.round(position));
        request();
    }

    function choose(index) {
        if (step) {
            window.scrollTo({ top: start + index * step, behavior: 'smooth' });
        } else {
            target = index;
            request();
        }
    }

    buttons.forEach((button, i) => {
        button.addEventListener('click', () => choose(i));
        button.addEventListener('keydown', event => {
            const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
            if (!direction) return;
            event.preventDefault();
            const index = Math.max(0, Math.min(i + direction, last));
            buttons[index].focus({ preventScroll: true });
            choose(index);
        });
    });
    advance.addEventListener('click', () => {
        if (active < last) choose(active + 1);
        else location.hash = 'work';
    });

    function activate(event) {
        if (!event.isPrimary || reduced.matches) return;
        const bounds = canvas.getBoundingClientRect();
        aim.x = 800 * (event.clientX - bounds.left) / bounds.width;
        aim.y = 600 * (event.clientY - bounds.top) / bounds.height;
        if (!pointer.power) Object.assign(pointer, { x: aim.x, y: aim.y });
        aim.power = 1;
        request();
    }
    function release() {
        if (!aim.power) return;
        aim.power = 0;
        request();
    }

    canvas.addEventListener('pointermove', activate, { passive: true });
    canvas.addEventListener('pointerdown', activate, { passive: true });
    canvas.addEventListener('pointerleave', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('pointerup', event => { if (event.pointerType === 'touch') release(); });
    window.addEventListener('blur', release);
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('resize', layout);
    window.addEventListener('pageshow', layout);
    reduced.addEventListener('change', () => { release(); layout(); });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            cancelAnimationFrame(frame);
            frame = 0;
            release();
        } else request();
    });

    intro.classList.add('ready');
    layout();
    // Keep generation off the scroll path when the browser has idle time.
    if ('requestIdleCallback' in window) {
        function prepare(index) {
            if (index > last) return;
            requestIdleCallback(() => {
                clouds[index] ??= build(index);
                prepare(index + 1);
            });
        }
        prepare(1);
    }
})();
