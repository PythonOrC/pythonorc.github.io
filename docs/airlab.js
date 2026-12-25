// One video carries all three views. Draw the two square regions from the
// displayed frame so they stay synchronized on narrow and wide screens.
(() => {
    const deck = document.querySelector('.replay-deck');
    const video = document.getElementById('drive');
    const play = document.getElementById('play-drive');
    const seek = document.getElementById('seek-drive');
    const elapsed = document.getElementById('elapsed');
    const jump = document.getElementById('jump-bend');
    const expand = document.getElementById('expand-drive');
    const maps = Array.from(deck.querySelectorAll('canvas'), item => item.getContext('2d'));

    function paint(source) {
        const size = source.videoHeight || source.naturalHeight;
        const width = source.videoWidth || source.naturalWidth;
        if (!size) return;
        maps.forEach((context, i) => {
            context.drawImage(source, width - size * (2 - i), 0, size, size, 0, 0, 340, 340);
        });
    }

    const still = new Image();
    let pendingTime = 56.8;
    function seekVideo(time) {
        displayTime(time);
        if (video.readyState >= 1) {
            video.currentTime = time;
            return;
        }
        pendingTime = time;
        // Loading stays opt-in, including a first interaction via a patch or the timeline.
        if (video.preload === 'none') {
            video.preload = 'auto';
            video.load();
        }
    }
    still.onload = () => {
        if (video.readyState < 2) paint(still);
    };
    still.src = video.poster;
    video.addEventListener('loadedmetadata', () => { video.currentTime = pendingTime; }, { once: true });

    function displayTime(time) {
        seek.value = time;
        seek.setAttribute('aria-valuetext', Number(seek.value) + ' seconds of 72.6');
        seek.style.setProperty('--progress', (time / seek.max * 100) + '%');
        elapsed.textContent = Math.floor(time/60) + ':' + String(Math.floor(time % 60)).padStart(2,'0') + '.' + Math.floor((time * 10 + .001) % 10);
    }

    displayTime(56.8);
    function drawFrame() {
        if (video.readyState >= 2) paint(video);
        if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(drawFrame);
    }
    drawFrame();
    if (!('requestVideoFrameCallback' in video)) {
        video.addEventListener('timeupdate', drawFrame);
    }
    video.addEventListener('loadeddata', () => paint(video));
    video.addEventListener('seeked', () => {
        video.removeAttribute('poster');
        paint(video);
    });
    video.addEventListener('timeupdate', () => displayTime(video.currentTime));
    video.addEventListener('ended', () => displayTime(Number(seek.max)));

    function updatePlay() {
        play.classList.toggle('playing', !video.paused);
        play.setAttribute('aria-label', video.paused ? 'Play replay' : 'Pause replay');
    }
    function fallback() {
        document.querySelector('.transport').hidden = true;
        jump.hidden = true;
        document.querySelector('#replay-description a').textContent = 'Open the MP4 recording';
    }
    video.addEventListener('play', updatePlay);
    video.addEventListener('pause', updatePlay);
    video.addEventListener('error', fallback);

    function togglePlay() {
        if (video.paused) {
            if (video.readyState === 0) seekVideo(Number(seek.value));
            video.play().catch(error => {
                if (error.name !== 'AbortError') fallback();
            });
        } else video.pause();
    }
    // Only measured times are selectable. Each row compares the same patch
    // to its own near observation. The map is a fixed mosaic of the full run.
    async function patches() {
        const [record, layout] = await Promise.all(['glare', 'patches'].map(async item => {
            const response = await fetch('../assets/airlab/airlab-' + item + '.json');
            if (!response.ok) throw new Error('Missing patch data');
            return response.json();
        }));
        const select = document.getElementById('patch-select');
        const slider = document.getElementById('distance');
        const map = document.querySelector('#mosaic svg');
        const readout = document.getElementById('distance-readout');
        const cells = document.querySelectorAll('#patches tbody td');
        const ends = document.querySelector('.range-ends');
        const ids = Object.keys(layout.patches);
        let samples = [];
        select.innerHTML = ids.map(id => `<option value="${id}">${id}</option>`).join('');
        function displayReading(index, moveVideo) {
            const row = samples[index];
            slider.value = index;
            slider.setAttribute('aria-valuetext', row.range.toFixed(1) + ' metres at ' + row.t + ' seconds');
            readout.textContent = `${row.range.toFixed(1)} m away · sample at ${row.t.toFixed(1)} s`;
            [row.radio, row.utonia, row.radioCost, row.utoniaCost].forEach((value, i) => {
                cells[i].textContent = value.toFixed(i < 2 ? 5 : 4);
            });
            if (moveVideo) {
                video.pause();
                seekVideo(row.t);
            }
        }
        function pick(id, time, seekTo) {
            select.value = String(id);
            samples = record.samples.filter(row => row.patch === Number(id));
            slider.max = samples.length - 1;
            slider.disabled = samples.length === 1;
            ends.firstElementChild.textContent = samples[0].range.toFixed(1) + ' m';
            ends.lastElementChild.textContent = samples.at(-1).range.toFixed(1) + ' m';
            const selected = String(id);
            map.innerHTML = [...ids.filter(item => item !== selected), selected].map(key => {
                const [x,y] = layout.patches[key];
                const active = key === selected;
                return `<circle cx="${x}" cy="${y}" r="${active ? 9 : 5.2}" class="${active ? 'selected' : ''}" data-id="${key}"><title>Patch ${key}</title></circle>`;
            }).join('');
            const nearest = samples.reduce((best, row, i) => Math.abs(row.t-time) < Math.abs(samples[best].t-time) ? i : best, 0);
            displayReading(nearest, seekTo);
        }
        select.onchange = () => pick(select.value, Number(seek.value), true);
        map.onclick = e => { if (e.target.dataset.id) pick(e.target.dataset.id, Number(seek.value), true); };
        slider.oninput = () => displayReading(+slider.value, true);
        jump.onclick = () => pick(102, 56.8, true);
        video.addEventListener('timeupdate', () => {
            if (video.seeking) return;
            const index = samples.findLastIndex(v => v.t <= video.currentTime + .01);
            if (index >= 0 && video.currentTime - samples[index].t < .4 && +slider.value !== index) displayReading(index, false);
        });
        pick(102, 56.8, false);
        document.getElementById('patches').hidden = false;
    }
    const patchesReady = patches().catch(error => console.error('Could not show patch readings',error));
    // Internal links can resolve before the data-driven figures reserve their height.
    function alignSection() {
        const section = document.getElementById(location.hash.slice(1));
        if (!section) return;
        const disclosure = section.closest('details');
        if (disclosure) disclosure.open = true;
        section.scrollIntoView({ behavior: 'instant' });
    }
    const loaded = new Promise(resolve => window.addEventListener('load', resolve, { once: true }));
    Promise.all([planningReady, patchesReady, loaded, document.fonts.ready]).then(alignSection);
    window.addEventListener('hashchange', () => {
        if (location.hash === '#encoders' || location.hash === '#neighbors') alignSection();
    });

    play.addEventListener('click', togglePlay);
    deck.querySelector('.replay-views').addEventListener('click', togglePlay);
    seek.addEventListener('input', () => {
        seekVideo(Number(seek.value));
    });

    if (document.fullscreenEnabled && deck.requestFullscreen) {
        expand.hidden = false;
        expand.addEventListener('click', () => {
            if (document.fullscreenElement) document.exitFullscreen();
            else deck.requestFullscreen();
        });
        document.addEventListener('fullscreenchange', () => {
            expand.setAttribute('aria-label', document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen');
        });
    }
    document.querySelector('.transport').hidden = false;
})();
// RISS paper, Fig. 7. Each 5 m bin gives [median, lower 95% CI, upper 95% CI]
// for RADIO, Utonia, then the paired Utonia minus RADIO difference (172 patches).
(() => {
    const metrics = [
        {
            name: 'Feature direction', label: 'Cosine distance', max: 0.09, digits: 5,
            bins: [
                [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
                [[0.010985566, 0.010023175, 0.013116309], [7.0091813e-05, 6.3032086e-05, 7.5769376e-05], [-0.010915801, -0.013059757, -0.0099524306]],
                [[0.023001843, 0.019904455, 0.027898328], [0.00017939729, 0.00015997662, 0.00021556387], [-0.022910636, -0.027704775, -0.019612533]],
                [[0.033617861, 0.029840748, 0.040102562], [0.00039196105, 0.00035222204, 0.00043999117], [-0.033150338, -0.039618343, -0.029567482]],
                [[0.043693987, 0.037109372, 0.047018039], [0.00059524416, 0.00053553594, 0.00065833329], [-0.043159819, -0.046410388, -0.03636998]],
                [[0.052271176, 0.047316105, 0.060805514], [0.00071920134, 0.00068006852, 0.00088350652], [-0.051694451, -0.060067619, -0.046705892]],
                [[0.060845052, 0.052195027, 0.069274895], [0.00087342165, 0.00080461754, 0.00094483836], [-0.059502821, -0.068154206, -0.051190791]],
                [[0.070814773, 0.059127765, 0.084923524], [0.00090951393, 0.00080184965, 0.0010546316], [-0.069632688, -0.083913465, -0.057955522]],
            ],
        },
        {
            name: 'Feature magnitude', label: 'Normalized RMSE', max: 1.6, digits: 3,
            bins: [
                [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
                [[0.55327087, 0.52594328, 0.59104748], [0.47145549, 0.42001355, 0.50334641], [-0.12291489, -0.15138112, -0.062295176]],
                [[0.84720393, 0.80258106, 0.91476028], [0.75324521, 0.68099913, 0.82506487], [-0.088058669, -0.12947335, -0.040152466]],
                [[1.0387261, 0.96504767, 1.1035949], [0.81612881, 0.77859963, 0.87544856], [-0.1666715, -0.23446191, -0.11352065]],
                [[1.1481183, 1.0724917, 1.2406427], [0.81481063, 0.7732107, 0.87021164], [-0.28855347, -0.33305338, -0.24598233]],
                [[1.2755433, 1.2206769, 1.3674514], [0.86787417, 0.82124929, 0.92653358], [-0.36776411, -0.44571913, -0.2817314]],
                [[1.3753036, 1.2945318, 1.4639337], [0.97121159, 0.90455857, 1.0253339], [-0.35052351, -0.43144043, -0.28945843]],
                [[1.4120709, 1.3332493, 1.5044568], [1.0319752, 0.98119252, 1.1371887], [-0.32098191, -0.35440125, -0.26531492]],
            ],
        },
        {
            name: 'Terrain cost', label: 'Absolute change', max: 0.12, digits: 4,
            bins: [
                [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
                [[0.056932807, 0.049690217, 0.066868998], [0.052633259, 0.043524504, 0.059877358], [-0.0013085417, -0.0085410625, 0.0054885373]],
                [[0.078750581, 0.070221052, 0.087492228], [0.070236117, 0.063289478, 0.081499107], [-0.001890298, -0.011564452, 0.0078863539]],
                [[0.090363652, 0.080268845, 0.099309914], [0.081677563, 0.071868438, 0.094654836], [-0.0038825721, -0.011925478, 0.0041475743]],
                [[0.10029399, 0.0913397, 0.10878556], [0.092911132, 0.07879734, 0.10106476], [-0.0029257666, -0.011520226, 0.0047840476]],
                [[0.10071269, 0.09094771, 0.10974908], [0.091167994, 0.082409292, 0.10664536], [-0.0074068941, -0.0156921, 0.002209045]],
                [[0.106615, 0.096575004, 0.11794403], [0.094038717, 0.086332228, 0.10297224], [-0.0084102154, -0.015852802, 0.003168417]],
                [[0.10719619, 0.094355993, 0.11954413], [0.10129147, 0.092793897, 0.10991442], [0.001175873, -0.014206689, 0.0093902014]],
            ],
        },
    ];

    const chart = document.getElementById('airlab-chart');
    const plots = chart.querySelectorAll('.plot svg');
    const measure = document.getElementById('measure');
    const definitions = [
        'Cosine distance measures the change in feature direction.',
        'Normalized RMSE measures feature change after scaling each channel by its training-set standard deviation.',
        'Absolute cost drift measures the change in SALON’s estimate of terrain difficulty.'
    ];

    function fillTable() {
        const metric = metrics[measure.value];
        const format = v => v.toFixed(metric.digits).replace('-', '−');
        document.getElementById('definition').textContent = definitions[measure.value];
        chart.querySelector('tbody').innerHTML = metric.bins.map(([camera, lidar, paired], i) => {
            const [delta, low, high] = paired.map(format);
            return `<tr><th scope="row">${i * 5}–${i * 5 + 5} m</th>
                <td>${format(camera[0])}</td><td>${format(lidar[0])}</td>
                <td>${delta} <span>[${low}, ${high}]</span></td></tr>`;
        }).join('');
    }
    measure.addEventListener('change', fillTable);
    fillTable();

    function plot(svg, metric) {
        const width = svg.clientWidth;
        const height = svg.clientHeight;
        if (width < 150) return;
        const left = 36;
        const right = width - 57;
        const top = 22;
        const bottom = height - 52;
        const x = meters => left + (right - left) * meters / 40;
        const y = v => bottom - (bottom - top) * v / metric.max;
        const unit = metric === metrics[1] ? 'Normalized RMSE' : 'Absolute cost change';
        const labels = [0, 10, 20, 30, 40];
        let markup = `<text x="${left}" y="10">${unit}</text>`;
        labels.forEach((d, i) => {
            const tick = +(i * metric.max / 4).toFixed(2);
            markup += `<path class="gridline" d="M${left} ${y(tick)}H${right}"/>
                <text x="${left - 8}" y="${y(tick) + 4}" text-anchor="end">${tick}</text>
                <text x="${x(d)}" y="${bottom + 19}" text-anchor="middle">${d}</text>`;
        });
        markup += `<text x="${(left + right) / 2}" y="${bottom + 40}" text-anchor="middle">Distance to patch (m)</text>`;

        const last = metric.bins.at(-1);
        const gap = Math.max(0, 22 - (y(last[1][0]) - y(last[0][0]))) / 2;
        ['radio', 'utonia'].forEach((cls, j) => {
            const points = k => metric.bins.map((bin, i) => `${x(i * 5 + 2.5)},${y(bin[j][k])}`);
            const band = points(1).concat(points(2).reverse()).join(' ');
            const value = last[j][0];
            const endY = y(value) + (j ? gap : -gap);
            markup += `<g class="${cls}">
                <polygon points="${band}" fill="currentColor" opacity="0.15"/>
                <polyline class="series" points="${points(0).join(' ')}"/>
                <path d="M${x(37.5) + 4} ${y(value)}L${right + 3} ${endY}" stroke="currentColor" opacity=".65"/>
                <text class="end" x="${right + 6}" y="${endY + 4}">${value.toFixed(metric.digits)}</text>`;
            metric.bins.forEach((bin, i) => {
                const symbol = j ? '<path class="point" d="M0 -5 5 0 0 5 -5 0Z"/>' : '<circle class="point" r="4"/>';
                markup += `<g transform="translate(${x(i * 5 + 2.5)},${y(bin[j][0])})">${symbol}</g>`;
            });
            markup += '</g>';
        });
        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        svg.innerHTML = markup;
    }
    function draw() {
        plot(plots[0], metrics[1]);
        plot(plots[1], metrics[2]);
    }
    chart.hidden = false;
    draw();
    new ResizeObserver(draw).observe(document.getElementById('plots'));
})();
