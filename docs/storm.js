(() => {
    const panel = document.querySelector('.storm-panel');
    const video = panel.querySelector('video');
    const clock = panel.querySelector('time');
    const moments = [...panel.querySelectorAll('.storm-moments button')];
    const regions = [...panel.querySelectorAll('.storm-regions button')];
    const play = panel.querySelector('.storm-play');
    const timeline = panel.querySelector('input');
    const ticks = panel.querySelector('.storm-ticks');
    const rate = 4; // Each one-minute map occupies six frames of the 24 fps movie.
    let preview = true;
    let frame;
    let minute = -1;
    const stamp = offset => new Date(Date.UTC(2003, 9, 29, 6, 11 + offset)).toISOString().slice(11, 16);

    function select(buttons, index) {
        buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(index === i)));
    }

    const choices = document.querySelector('.coverage-choices');
    const views = Array.from(choices.querySelectorAll('button'));
    const maps = document.querySelectorAll('.coverage-maps img');
    const captions = document.querySelectorAll('.coverage-figure figcaption span');
    views.forEach((button, index) => button.addEventListener('click', () => {
        select(views, index);
        maps.forEach((map, i) => {
            map.hidden = i !== index;
            captions[i].hidden = i !== index;
        });
    }));
    choices.hidden = false;

    function display(offset) {
        if (minute === offset) return;
        minute = offset;
        timeline.value = minute;
        clock.textContent = stamp(minute) + ' UTC';
        clock.dateTime = '2003-10-29T' + stamp(minute) + 'Z';
        timeline.setAttribute('aria-valuetext', clock.textContent);
        ticks.style.setProperty('--progress', 100 * minute / timeline.max + '%');
        select(moments, moments.findIndex(b => Number(b.dataset.minute) === minute));
    }

    function moveTo(offset) {
        preview = false;
        video.pause();
        // Seek just past the frame boundary to avoid a rounding error landing on the previous minute.
        video.currentTime = offset / rate + 0.01;
        display(offset);
    }

    function renderClock() {
        if (!preview && !video.seeking) {
            display(Math.min(Number(timeline.max), Math.floor(video.currentTime * rate)));
        }
        if (!video.paused) frame = requestAnimationFrame(renderClock);
    }

    function buttonState() {
        const playing = !video.paused;
        play.textContent = playing ? 'Pause' : video.ended ? 'Replay' : 'Play';
        play.setAttribute('aria-label', playing ? 'Pause the map' :
            preview || video.ended ? 'Play the full storm replay' : 'Play from ' + clock.textContent);
    }

    if (video.canPlayType('video/mp4')) {
        panel.classList.add('enhanced');
        video.controls = false;
        display(timeline.valueAsNumber);
        moments.forEach(button => {
            const offset = Number(button.dataset.minute);
            const tick = document.createElement('i');
            tick.style.left = 100 * offset / timeline.max + '%';
            ticks.append(tick);
            button.addEventListener('click', () => {
                moveTo(offset);
                highlight(offsets.indexOf(offset));
            });
        });
        timeline.addEventListener('input', () => moveTo(timeline.valueAsNumber));
        play.addEventListener('click', () => {
            if (!video.paused) return video.pause();
            if (preview || video.ended) moveTo(0);
            video.play().catch(error => {
                if (error.name !== 'AbortError') nativeControls();
            });
        });
        video.addEventListener('play', () => {
            preview = false;
            cancelAnimationFrame(frame);
            renderClock();
            buttonState();
        });
        video.addEventListener('pause', () => {
            cancelAnimationFrame(frame);
            renderClock();
            buttonState();
        });
        video.addEventListener('seeked', buttonState);
        video.addEventListener('ended', buttonState);
        function nativeControls() {
            panel.classList.remove('enhanced');
            video.controls = true;
        }
        video.addEventListener('error', nativeControls);
        // Origins in the map's longitude/latitude rectangle. The standalone film's
        // title and key are cropped only when the matching HTML controls are visible.
        const crops = [[1, 0, 0], [3.1, 0.37, 0.043], [3.5, 0.005, 0.018]];
        regions.forEach((button, i) => button.addEventListener('click', () => {
            const [zoom, x, y] = crops[i];
            select(regions, i);
            video.style.transform = 'scale(' + zoom + ') translate(' + (-100 * x) + '%, ' + (-80 * y) + '%)';
        }));
        if ('IntersectionObserver' in window) {
            new IntersectionObserver(entries => {
                if (!entries[0].isIntersecting) video.pause();
            }).observe(panel);
        }
    }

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
    const labels = offsets.map(stamp);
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

    svg.setAttribute('tabindex', '0');
    svg.addEventListener('keydown', event => {
        const next = { ArrowLeft: position - 1, ArrowRight: position + 1, Home: 0, End: offsets.length - 1 }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        highlight(Math.max(0, Math.min(offsets.length - 1, next)));
    });
    pick(0);
    new ResizeObserver(draw).observe(svg);
})();
