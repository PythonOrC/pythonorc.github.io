// The source images and chart shapes are from Hu & Xu's public GEM 2024 slides.
(() => {
    const panel = document.querySelector('.storm-panel');
    const view = panel.querySelector('.storm-view');
    const field = view.querySelector('.storm-field img');
    const error = view.querySelector('.storm-error img');
    const split = view.querySelector('.storm-split');
    const clock = panel.querySelector('time');
    const note = panel.querySelector('.storm-note');
    const moments = [...panel.querySelectorAll('.storm-moments button')];
    const regions = [...panel.querySelectorAll('.storm-regions button')];
    const play = panel.querySelector('.storm-play');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const scenes = [
        ['Most of the map is quiet. When the measured change is close to zero, even a small difference can produce a large relative error.',
            'Mostly green field with small patches of blue in the north.', 'Many white station markers during the quiet interval.'],
        ['Within five minutes, the first deep blue patches appear over Alaska, Canada and the North Atlantic. A second band forms near Antarctica.',
            'Strong changes appear in both polar regions.', 'Low error markers appear at some northern stations.'],
        ['In Alaska, a disturbance less than 100 miles across puts neighboring stations on opposite sides of a sharp change in the field.',
            'Adjacent positive and negative disturbances over Alaska.', 'A cluster of white station markers in Alaska.'],
        [note.textContent, field.alt, error.alt],
        ['The dark band over North America has receded. The field across much of the map is closer to the green seen at the start of this interval.',
            'The strong negative patches have receded across North America.', 'Station errors vary as the local disturbance weakens.']
    ];
    // Source plot origins as fractions of longitude and latitude span.
    const crops = [[1, 0, 0], [2.8, 0.355, 0.02], [3.3, 0, 0]];
    const images = new Map();
    let current = 3;
    let playing = false;
    let paused = false;
    let timer;
    let generation = 0;
    let selected = 0;

    function select(buttons, index) {
        buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(index === i)));
    }

    function reveal(percent) {
        const pos = Math.round(percent);
        split.value = pos;
        split.setAttribute('aria-valuetext', pos + '% field map, ' + (100 - pos) + '% error map');
        view.style.setProperty('--divider', pos + '%');
    }

    function load(index) {
        if (!images.has(index)) {
            const stamp = moments[index].textContent.replace(':', '');
            const pair = ['field', 'error'].map(kind => {
                const img = new Image();
                img.src = '../assets/storm/' + kind + '-' + stamp + '.jpg';
                return img.decode().then(() => img);
            });
            images.set(index, Promise.all(pair));
        }
        return images.get(index);
    }

    async function show(index) {
        const request = ++generation;
        try {
            const pair = await load(index);
            if (request !== generation) return false;
            const time = moments[index].textContent;
            current = index;
            select(moments, index);
            field.src = pair[0].src;
            error.src = pair[1].src;
            [note.textContent, field.alt, error.alt] = scenes[index];
            clock.textContent = time + ' UTC';
            clock.dateTime = '2003-10-29T' + time + 'Z';
            return true;
        } catch {
            images.delete(index);
            if (request === generation) {
                stop();
                note.textContent = 'This map pair could not load. Try the time again or open the original GEM slides below.';
            }
            return false;
        }
    }

    function stop(resumable = false) {
        generation++;
        cancelAnimationFrame(timer);
        paused = resumable;
        playing = false;
        play.removeAttribute('data-playing');
        play.textContent = paused ? 'Resume' : 'Play';
    }

    // Only the divider moves between snapshots. The map never invents an intermediate observation.
    async function step(index, resume) {
        if (!await show(index) || !playing) return;
        const start = performance.now();
        const errorStop = selected === 2 ? 14 : selected === 1 ? 30 : 40;
        const from = resume ? Number(split.value) : (index % 2 ? errorStop : 92);
        const to = index % 2 ? 92 : errorStop;
        function animate(now) {
            const t = (now - start) / 4500;
            if (!reduced.matches) {
                const progress = Math.min(1, Math.max(0, (t - 0.2) / 0.48));
                reveal(from + (to - from) * (1 - Math.cos(Math.PI * progress)) / 2);
            }
            if (t < 1) timer = requestAnimationFrame(animate);
            else if (index + 1 < scenes.length) step(index + 1, false);
            else stop();
        }
        timer = requestAnimationFrame(animate);
    }

    play.addEventListener('click', () => {
        if (playing) return stop(true);
        playing = true;
        play.toggleAttribute('data-playing', true);
        play.textContent = 'Pause';
        step(paused ? current : 0, paused);
    });
    moments.forEach((button, index) => button.addEventListener('click', () => {
        stop();
        show(index);
    }));
    regions.forEach((button, index) => button.addEventListener('click', () => {
        selected = index;
        select(regions, index);
        const [zoom, x, y] = crops[index];
        view.style.setProperty('--zoom', zoom);
        view.style.setProperty('--ox', x);
        view.style.setProperty('--oy', y);
        if (!playing) reveal(index === 2 ? 22 : index === 1 ? 34 : 43);
    }));
    split.addEventListener('input', () => {
        if (playing) stop(true);
        reveal(Number(split.value));
    });
    reveal(Number(split.value));

    // These polylines trace the figures on slides 9-14, with each panel calibrated to its own
    // tick marks. They are for visual comparison only. No exact sample values are reported.
    const offsets = [0, 5, 13, 24, 34, 38, 66, 93, 112];
    const sites = [
        ['NGK', 11, -1200, 300, 500, 'The estimate captures the sharp drop at 06:49 UTC and the recovery. Both curves rise above zero before 08:00 UTC.'],
        ['FYU', 9, -2600, 500, 1000, 'At 06:35 UTC the measurement and estimate have opposite signs. By 06:49 both show a deep trough. I used this contrast to identify a small disturbance in Alaska.'],
        ['SMI', 10, -2600, 500, 1000, 'The Canadian station recorded two sharp drops. The reconstruction captures the timing of both, with a shallower second drop.'],
        ['KAK', 13, -180, 60, 50, 'In Japan, the estimate follows the long decline and the turn upward near the end of the interval.'],
        ['PAC', 14, -150, 260, 100, 'In South America, both curves climb to a peak around 06:49 UTC and then swing below zero.'],
        ['BOU', 12, -200, 550, 200, 'Both curves rise to a peak around 06:49 UTC. The estimate rises higher and falls faster than the measurement.']
    ];
    // Y positions in thousandths of each chart's plotted height, from the top.
    const curves = {
        NGK: [[223, 359, 347, 489, 681, 843, 506, 109, 219], [233, 358, 349, 500, 655, 871, 489, 96, 225]],
        FYU: [[102, 638, 478, 358, 564, 910, 690, 322, 262], [116, 578, 469, 92, 688, 937, 695, 312, 256]],
        SMI: [[261, 918, 635, 372, 605, 832, 494, 248, 240], [205, 835, 557, 369, 532, 718, 615, 252, 215]],
        KAK: [[354, 138, 333, 579, 667, 796, 821, 879, 708], [312, 100, 233, 546, 642, 767, 821, 904, 725]],
        PAC: [[590, 234, 395, 263, 185, 98, 373, 900, 902], [629, 259, 337, 215, 178, 71, 407, 910, 905]],
        BOU: [[712, 544, 609, 507, 411, 327, 481, 827, 909], [684, 343, 463, 357, 249, 109, 625, 797, 763]]
    };
    const chart = document.querySelector('.storm-traces');
    const svg = chart.querySelector('svg');
    const controls = [...chart.querySelectorAll('.trace-sites button')];
    const output = chart.querySelector('output');
    const labels = offsets.map(m => new Date(Date.UTC(2003, 9, 29, 6, 11 + m)).toISOString().slice(11, 16));
    let site = 0;
    let position = 5;
    let highlight;

    function draw() {
        const [key, , low, high, tick] = sites[site];
        const w = svg.clientWidth;
        const h = svg.clientHeight;
        const left = 48;
        const right = w - 23;
        const top = 20;
        const height = h - 57;
        const x = i => left + offsets[i] / 112 * (right - left);
        const y = v => top + v * height / 1000;
        const horizontal = [];
        for (let n = Math.floor(high / tick) * tick; n >= low; n -= tick) {
            const py = y(1000 * (high - n) / (high - low));
            horizontal.push(`<line x1="${left}" x2="${right}" y1="${py}" y2="${py}" class="grid"/>
                <text x="${left - 8}" y="${py + 4}" text-anchor="end">${n}</text>`);
        }
        const ticks = w < 460 ? [0, 5, 6, 8] : [0, 3, 5, 6, 7, 8];
        const times = ticks.map(i => `<text x="${x(i)}" y="${h - 12}" text-anchor="middle">${labels[i]}</text>`);
        const paths = curves[key].map((row, i) =>
            `<path class="${i ? 'estimated' : 'observed'}" d="M${row.map((v, j) => x(j) + ' ' + y(v)).join(' L')}"/>`);
        svg.innerHTML = `${horizontal.join('')}${times.join('')}
            <line class="cursor" y1="${top}" y2="${top + height}"/>
            ${paths.join('')}
            <circle r="6" class="observed"/><circle r="3" class="estimated"/>`;
        svg.setAttribute('aria-label', key + ' on 29 October 2003. ' + sites[site][5]);
        const cursor = svg.querySelector('.cursor');
        const dots = svg.querySelectorAll('circle');
        highlight = index => {
            position = index;
            const px = x(index);
            cursor.setAttribute('x1', px);
            cursor.setAttribute('x2', px);
            dots.forEach((dot, k) => {
                dot.setAttribute('cx', px);
                dot.setAttribute('cy', y(curves[key][k][index]));
            });
            output.textContent = labels[index] + ' UTC';
        };
        highlight(position);
    }

    function pick(index) {
        site = index;
        select(controls, index);
        const [key, page, , , , story] = sites[site];
        chart.querySelector('.trace-story').textContent = story;
        const source = chart.querySelector('.trace-source');
        source.textContent = 'original ' + key + ' chart';
        source.href = '../assets/gem-2024-slides.pdf#page=' + page;
        draw();
    }

    controls.forEach((button, i) => button.addEventListener('click', () => pick(i)));

    function scrub(event) {
        const r = svg.getBoundingClientRect();
        const minute = (event.clientX - r.left - 48) / (r.width - 71) * 112;
        const index = offsets.reduce((best, time, i) =>
            Math.abs(time - minute) < Math.abs(offsets[best] - minute) ? i : best, 0);
        highlight(index);
    }
    svg.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        svg.setPointerCapture(event.pointerId);
        scrub(event);
    });
    svg.addEventListener('pointermove', event => {
        if (svg.hasPointerCapture(event.pointerId)) scrub(event);
    });

    pick(0);
    new ResizeObserver(draw).observe(svg);

    const dialog = document.querySelector('.storm-film');
    const movie = dialog.querySelector('video');
    document.querySelector('.storm-watch').addEventListener('click', event => {
        if (!dialog.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (playing) stop(true);
        dialog.showModal();
        movie.play().catch(() => { /* The native controls also allow manual playback. */ });
    });
    dialog.addEventListener('close', () => movie.pause());
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && playing) stop(true);
    });
})();
