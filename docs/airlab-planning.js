// The exported paths are in grid coordinates. One cell is 0.4 m.
// A plan starts at the rear axle. The recorded line is distance sampled.
const planningReady = (() => {
    const get = id => document.getElementById(id);
    const base = '../assets/airlab/';
    const names = ['RADIO', '+ Supervision', 'Track B fusion'];
    const colors = ['#73c8ff', '#ffae6b', '#59efbb'];
    const descriptions = [
        'At the sunlit bend, the first two models cut across the inside of the turn. Track B follows the curve of the recorded path.',
        'On the grassy trail, extra training targets alone give the closest match. Using LiDAR features at planning time adds little here.',
        'One plan takes a wide detour and still finishes within 6 cm of the goal. Select Run 2 to isolate it.',
        'This frame is the closest to the three model medians. All three mean errors fall within 3 cm of one another.'
    ];
    const photos = ['A wooded trail emerges from shadow into sunlight.', 'Grass grows between two worn tracks.', 'A dusty trail curves through low vegetation.', 'A gently winding dirt path runs between trees.'];

    function switcher(id, onSelect) {
        const buttons = [...get(id).querySelectorAll('button')];
        buttons.forEach((button, i) => button.addEventListener('click', () => {
            buttons.forEach(item => item.setAttribute('aria-pressed', item === button));
            onSelect(i);
        }));
    }
    function compare(data) {
        const play = get('play-path');
        const progress = get('path-time');
        const run = get('run');
        const field = get('field');
        const charts = [get('routes')];
        let scene, moving = [], tick = 75, clock = 0, start;
        get('map-row').innerHTML = names.map((name, i) => `
            <div class="map-panel" style="--line:${colors[i]}">
                <div class="model"><span>${name}</span><strong></strong></div>
                <svg aria-hidden="true"></svg>
            </div>`).join('');
        charts.push(...get('map-row').querySelectorAll('svg'));
        field.querySelector('.cost-scale').style.background = `linear-gradient(90deg,${data.colors.join(',')})`;
        function showTime(step) {
            tick = Math.min(75, Math.max(0, step));
            progress.value = tick;
            progress.setAttribute('aria-valuetext', (tick / 10).toFixed(1) + ' seconds');
            get('seconds').textContent = (tick / 10).toFixed(1) + ' / 7.5 s';
            for (const {points, line, dot} of moving) {
                const [x,y] = points[tick];
                line.setAttribute('points', points.slice(0,tick + 1).join(' '));
                dot.setAttribute('cx', x);
                dot.setAttribute('cy', y);
                dot.style.display = tick === 75 ? 'none' : '';
            }
        }
        function stop() {
            cancelAnimationFrame(clock);
            clock = 0;
            play.classList.remove('playing');
            play.lastElementChild.textContent = tick === 75 ? 'Play plans' : 'Resume';
        }
        function animate(now) {
            const next = Math.floor((now - start) / 100);
            if (next !== tick) showTime(next);
            if (tick < 75) clock = requestAnimationFrame(animate);
            else stop();
        }
        play.addEventListener('click', () => {
            if (clock) return stop();
            if (tick === 75) showTime(0);
            play.classList.add('playing');
            play.lastElementChild.textContent = 'Pause';
            start = performance.now() - tick * 100;
            clock = requestAnimationFrame(animate);
        });
        progress.addEventListener('input', () => {
            showTime(+progress.value);
            stop();
        });
        document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

        function draw() {
            moving = [];
            const batch = +run.value;
            const crop = scene.wide;
            const [x,y,w,h] = crop;
            get('scale-bar').style.width = (25 / w * 100) + '%';
            const score = model => batch < 0 ? model.mhd : model.batchMhd[batch];
            const numbers = scene.models.map(model => score(model).toFixed(3) + ' m');
            const summary = batch < 0 ? 'Mean path error' : 'Run ' + (batch + 1) + ' path error';
            get('path-summary').textContent = summary + ' · Lower is closer';
            field.querySelectorAll('.model strong').forEach((el, i) => el.textContent = numbers[i]);
            charts.forEach((svg, chart) => {
                const paths = [];
                const layer = chart ? `<image href="${base + scene.models[chart-1].map}" width="250" height="250"/>` : `
                    <defs><pattern id="grid" width="25" height="25" patternUnits="userSpaceOnUse">
                    <path d="M25 0H0V25" stroke="#364454" stroke-width=".45" fill="none"/></pattern></defs>
                    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#grid)"/>`;
                svg.setAttribute('viewBox', crop.join(' '));
                scene.models.forEach((model, i) => {
                    if (chart && chart !== i + 1) return;
                    model.paths.forEach((plan, j) => {
                        if (batch < 0 || j === batch) paths.push({color: colors[i], points: [scene.start, ...plan]});
                    });
                });
                const traces = paths.map(({color,points}) => `
                    <polyline class="path-base" points="${points.join(' ')}"/>
                    <polyline class="path-trace" stroke="${color}"/>`).join('');
                const radius = w * (chart ? 0.011 : 0.008);
                const dots = paths.map(({color}) => `<circle class="marker" r="${radius}" fill="${color}"/>`).join('');
                const marker = (p,shape) => `<g transform="translate(${p.join(' ')}) scale(${radius * 1.3})">${shape}</g>`;
                svg.innerHTML = layer + traces + `
                    <polyline class="reference outline" points="${scene.reference.join(' ')}"/>
                    <polyline class="reference" points="${scene.reference.join(' ')}"/>` +
                    marker(scene.start,'<circle r="1" fill="#101822" stroke="white" stroke-width=".4"/>') +
                    marker(scene.reference.at(-1),'<rect x="-1" y="-1" width="2" height="2" fill="white" stroke="#101822" stroke-width=".3"/>') + dots;
                const lines = svg.querySelectorAll('.path-trace');
                const markers = svg.querySelectorAll('.marker');
                paths.forEach(({points}, i) => moving.push({points, line:lines[i], dot:markers[i]}));
            });
            showTime(tick);
            let note = descriptions[data.scenes.indexOf(scene)];
            if (scene.frame === 1743 && batch === 1) {
                const m = scene.models[1];
                note = `The model with extra supervision finishes ${(m.goalDistance[1]*100).toFixed(0)} cm from the goal. Its path error is still ${m.batchMhd[1].toFixed(2)} m because the middle of its route swings far from the recorded track.`;
            } else if (batch >= 0) {
                const errors = scene.models.map(score);
                const winner = errors.indexOf(Math.min(...errors));
                note = `${['The RADIO baseline','RADIO with extra supervision','Track B fusion'][winner]} comes closest on this run. The open circle marks the start and the square marks the recorded goal.`;
            }
            get('scene-info').textContent = note;
        }
        function choose(i) {
            scene = data.scenes[i];
            run.value = '-1';
            tick = 75;
            stop();
            get('camera').src = base + scene.camera;
            get('camera').alt = photos[i];
            get('frame-readout').textContent = scene.drive + ' · Frame ' + scene.frame;
            draw();
        }
        switcher('scenes', choose);
        run.addEventListener('change', draw);
        choose(0);
        field.hidden = false;
        get('path-fallback').hidden = true;

        function scores(i) {
            const stats = [data.means, data.medians, data.wins][i];
            const bound = [1, 0.6, data.errors.length][i];
            get('score-bars').innerHTML = stats.map((v,j) => `
                <div class="stat-row"><span>${names[j]}</span><i><b style="width:${v / bound * 100}%;background:var(--model-${j})"></b></i><strong>${i===2 ? v : v.toFixed(3)+' m'}</strong></div>`
            ).join('');
            get('score-note').textContent = [
                'Mean modified Hausdorff distance to the recorded path. Lower is closer.',
                'Half of the scored timestamps lie below each median. RADIO has the lowest median.',
                'Each timestamp counts once for the model closest to the recorded path. Track B ranks first at 66 of 183 timestamps.'
            ][i];
        }
        scores(0);
        switcher('summary-choice', scores);
        get('path-results').hidden = false;
    }
    async function load(file, render) {
        try {
            const r = await fetch(base + file);
            if (!r.ok) throw new Error('Missing data');
            render(await r.json());
        } catch (error) {
            console.error('Unable to load ' + file, error);
        }
    }
    const pathsReady = load('scenes.json', compare);

    function teachers(data) {
        const chart = get('drive-bars');
        let picked = 0;
        function draw(i) {
            const property = i ? 'nll' : 'mhd';
            const measure = data[property];
            const units = i ? '' : ' m';
            const values = data.drives.map(d => d[property][1] - d[property][0]);
            const max = Math.max(...values.map(Math.abs));
            get('teacher-note').textContent = i ?
                'Lower negative log likelihood (NLL) means the model assigned more probability to the recorded trajectory. Utonia raised NLL by 1.018. VolT lowered it by 0.179, with an interval that includes zero.' :
                'Utonia reduced mean path error by 19.1 cm and VolT by 4.5 cm relative to their respective controls. The interval for VolT’s change includes zero.';
            const [first, second] = get('drive-key').children;
            first.textContent = `↑ Utonia lower · ${measure.wins[0]} drives`;
            second.textContent = `↓ VolT lower · ${measure.wins[1]} drives`;
            chart.innerHTML = values.map((v,j) => `<button class="${v>0 ? 'favor-u' : 'favor-v'}" style="--delta:${Math.abs(v)/max*45}%" aria-label="Drive ${j+1}, ${v>0?'Utonia':'VolT'} lower by ${Math.abs(v).toFixed(3)}${units}"><i></i></button>`).join('');
            function select(j) {
                picked = j;
                const d = data.drives[j];
                const format = value => value.toFixed(3) + units;
                [...chart.children].forEach((b,k) => {
                    b.tabIndex = k === j ? 0 : -1;
                    b.setAttribute('aria-pressed', j === k);
                });
                get('drive-readout').innerHTML = `<b>Drive ${j+1}</b><span>${i ? d.eligible : d.frames} frames</span><span>Utonia <b>${format(d[property][0])}</b></span><span>VolT <b>${format(d[property][1])}</b></span><span class="gap-value">Gap <b>${format(Math.abs(values[j]))}</b></span>`;
            }
            [...chart.children].forEach((button,j) => {
                button.onclick = () => select(j);
                button.onfocus = () => select(j);
                button.onpointerenter = event => { if (event.pointerType === 'mouse') select(j); };
                button.onkeydown = event => {
                    const dx = {ArrowLeft:-1,ArrowRight:1,Home:-45,End:45}[event.key];
                    if (!dx) return;
                    event.preventDefault();
                    chart.children[Math.max(0,Math.min(j + dx,44))].focus();
                };
            });
            select(picked);
            const [u,v] = measure.means.map(x => x.toFixed(3) + units);
            get('teacher-caption').textContent = `Each bar shows the gap on one drive. Select a bar or use the arrow keys to inspect it. Across ${measure.n.toLocaleString('en-US')} frames the averages were ${u} for Utonia and ${v} for VolT.`;
        }
        draw(0);
        get('drive-chart').hidden = false;
        switcher('teacher-choice', draw);
    }
    const teachersReady = load('teachers.json', teachers);

    // Measured operating points from the summer paper, Table I.
    function compute(i) {
        const [latency,similarity] = [[357,1],[224,.787],[195,.707],[173,.662],[145,.611]][i];
        const throughput = 1000 / latency;
        get('compute-bars').innerHTML = [
            ['Throughput',throughput/7,throughput.toFixed(2)+' fps'],
            ['Map similarity',similarity,similarity.toFixed(3)]
        ].map(([name,fraction,value],j) => `<div class="stat-row"><span>${name}</span><i><b style="width:${fraction*100}%;background:var(--model-${j*2})"></b></i><strong>${value}</strong></div>`).join('');
    }
    switcher('voxel-choice', compute);
    compute(2);
    function resolution(data) {
        const figure = get('resolution');
        const slider = get('reveal');
        const width = get('map-width');
        const maps = figure.querySelectorAll('.map-picker');
        let scene = 'eight', quantity = 'cost', difference = false;
        let focus = data.scenes[scene].zoomCenterUV;

        function reveal() {
            figure.style.setProperty('--split', slider.value + '%');
            slider.setAttribute('aria-valuetext', slider.value + '% fine grid shown');
        }
        function setSource(id, name) {
            const image = get(id);
            const src = base + scene + '-' + name + '.png' + (name.startsWith('cost-') ? '?v=2' : '');
            if (image.getAttribute('src') !== src) image.src = src;
        }

        // All overview images share a square extent. Keep one normalized viewport
        // for the selection boxes and every detail layer, including differences.
        function updateRegion() {
            const size = Number(width.value);
            const span = size / data.mapWidthM;
            const [left, top] = focus.map(v => Math.max(0, Math.min(1 - span, v - span / 2)));
            const inset = quantity === 'cost' && size === data.zoomWidthM &&
                focus === data.scenes[scene].zoomCenterUV;
            const source = inset ? 'zoom' : quantity;
            setSource('fine', source + '-fine');
            setSource('coarse', source + (difference ? '-difference' : '-coarse'));
            figure.style.setProperty('--area-left', left * 100 + '%');
            figure.style.setProperty('--area-top', top * 100 + '%');
            figure.style.setProperty('--area-width', span * 100 + '%');
            figure.style.setProperty('--crop', inset || span === 1 ? 'none' :
                `scale(${1 / span}) translate(${-100 * left}%, ${-100 * top}%)`);
            const x = Math.round((left + span / 2) * data.mapWidthM);
            const y = Math.round((top + span / 2) * data.mapWidthM);
            get('map-position').textContent = `${size} m square centered ${x} m from the left, ${y} m from the top.`;
            const label = inset ? 'Trail detail' : span === 1 ? 'Full map' : 'Selected area';
            get('map-detail').textContent = difference ? 'Fine − coarse' : label;
        }
        function update() {
            const record = data.scenes[scene];
            const scale = data.scales[quantity + (difference ? '-difference' : '')];
            const unit = quantity === 'cost' ? '' : ' m/s';
            setSource('road-image', 'camera');
            get('road-image').alt = scene === 'eight' ? 'Wheel tracks across snow' : 'Rocky bend in a wooded trail';
            get('resolution-frame').textContent = 'Frame ' + record.frame;
            get('overview-scale').textContent = quantity === 'cost' ? 'Cost' : 'Mean speed';
            setSource('full-map', quantity + '-fine');
            setSource('difference', quantity + '-difference');
            get('coarse').alt = difference ? 'Fine minus coarse prediction' : 'Coarse prediction, 40 cm per cell';
            figure.classList.toggle('delta', difference);
            slider.disabled = difference;
            get('map-min').textContent = scale.min;
            get('map-max').textContent = scale.max + unit;
            figure.style.setProperty('--palette','linear-gradient(90deg,'+scale.stops.join(',')+')');
            get('detail-score').textContent = 'Path error on this frame · Fine ' + record.fine.mhd.toFixed(3) + ' m · Coarse ' + record.coarse.mhd.toFixed(3) + ' m';
            get('show-diff').setAttribute('aria-pressed',difference);
            get('show-diff').textContent = difference ? 'Compare grids' : 'Show difference';
            updateRegion();
        }

        function move(x, y) {
            if (+width.value === data.mapWidthM) width.value = data.zoomWidthM;
            const margin = Number(width.value) / data.mapWidthM / 2;
            focus = [x, y].map(v => Math.max(margin, Math.min(1 - margin, v)));
            updateRegion();
        }
        function reset() {
            focus = data.scenes[scene].zoomCenterUV;
            width.value = data.zoomWidthM;
            updateRegion();
        }
        for (const map of maps) {
            function point(event) {
                const box = map.getBoundingClientRect();
                move((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
            }
            map.addEventListener('pointerdown', event => {
                if (!event.isPrimary || event.button !== 0) return;
                map.setPointerCapture(event.pointerId);
                point(event);
            });
            map.addEventListener('pointermove', event => {
                if (event.isPrimary && map.hasPointerCapture(event.pointerId)) point(event);
            });
            map.addEventListener('keydown', event => {
                const offsets = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] };
                if (event.key === 'Home') {
                    event.preventDefault();
                    reset();
                } else if (offsets[event.key]) {
                    event.preventDefault();
                    const step = (event.shiftKey ? 5 : 1) / data.mapWidthM;
                    const [dx, dy] = offsets[event.key];
                    // Enlarging a crop near an edge can shift its visible center.
                    const margin = Number(width.value) / data.mapWidthM / 2;
                    const [x, y] = focus.map(v => Math.max(margin, Math.min(1 - margin, v)));
                    move(x + step * dx, y + step * dy);
                }
            });
            // Keyboard activation of a map jumps back to the selected trail.
            map.addEventListener('click', event => { if (!event.detail) reset(); });
        }
        slider.addEventListener('input', reveal);
        width.addEventListener('change', updateRegion);
        get('reset-area').addEventListener('click', reset);
        switcher('terrain', i => {
            scene = i ? 'lap' : 'eight';
            focus = data.scenes[scene].zoomCenterUV;
            update();
        });
        switcher('quantity', i => { quantity = i ? 'speed' : 'cost'; update(); });
        get('show-diff').onclick = () => { difference = !difference; update(); };
        reveal();
        update();
        figure.hidden = false;
    }
    return Promise.all([pathsReady, teachersReady, load('resolution.json', resolution)]);
})();

// Schematic, illustrating the operation order rather than measured activations.
(() => {
    const flow = document.getElementById('arch-flow');
    if (!flow) return;
    const svg = flow.ownerSVGElement;
    const buttons = [...document.querySelectorAll('#track-choice button')];
    const caption = document.getElementById('track-explanation');
    let early = true;
    const group = (x, y, content, cls = '') =>
        `<g transform="translate(${x} ${y})" class="${cls}">${content}</g>`;
    const label = (y, text, cls = '') =>
        `<text y="${y}" class="${cls}">${text}</text>`;
    const line = (d, color = '#a1b4ce', w = 1.8) =>
        `<path d="${d}" stroke="${color}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    const dot = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
    const camera = `
        <rect x="-54" y="-32" width="108" height="64" rx="4" fill="url(#arch-sky)"/>
        <circle cx="21" cy="-15" r="8" fill="#ffdfb3"/>
        <path d="M-54 3L-29-15 -13-4 0-9 30 3 54-12V30H-54Z" fill="#894952"/>
        <path d="M-54-14L-36-6 -19-9 2 5 11 6 40-6 54-3V31H-54Z" fill="#452d47"/>
        <path d="M-24 31Q-16 20 6 15T-6 4Q30 10 14 17T20 31Z" fill="#ffb88e"/>
        <rect x="-54" y="-32" width="108" height="64" rx="4" fill="none" stroke="currentColor" stroke-width="1.6"/>`;
    function scan() {
        let marks = '';
        for (let i = 0; i < 11; i++) {
            for (let j = -10; j <= 10; j++) {
                const x = j * (3.5 + .2 * i);
                const y = -7 + i * 3.5 - Math.max(0, Math.abs(j) - 4) * (3.8 + 1.6 * Math.sin(i + j));
                marks += dot(x, y, 1 + i * .06, Math.abs(j) < 4 ? '#b4f8f0' : '#36bcb0');
            }
        }
        return marks;
    }
    function features(lidar) {
        const colors = lidar ? ['#85f4dd','#1caeaa','#177079'] : ['#ffc2a0','#ef8061','#ad4853'];
        let plane = '', cubes = '';
        for (let j = 0; j < 5; j++) {
            for (let i = 0; i < 5; i++) {
                const x = (i - j) * 12, y = (i + j - 4) * 6 + (early ? 18 : 0);
                const selected = i === 2 && j === 2;
                const transparency = early ? .15 : .4 + .5 * ((i + j * 2 + Number(lidar)) % 4) / 3;
                plane += group(x, y, `<path d="M0-6L12 0 0 6-12 0Z" stroke="${selected ? '#fff' : colors[1]}" stroke-width="${selected ? 2 : .8}" fill="${colors[0]}" fill-opacity="${selected ? .95 : transparency}"/>`);
            }
        }
        if (!early) return plane + line('M-60 0v7l60 30 60-30V0M0 30v7', colors[1]);
        const cells = lidar ? [[0,1,2],[1,0,1],[0,2,0],[2,1,3],[3,1,1],[1,3,2],[3,3,0],[1,4,0]] :
            [[0,1,0],[1,0,2],[2,1,1],[1,2,3],[1,3,0],[3,1,2],[4,2,0],[3,4,1]];
        for (const [i,j,z] of cells) {
            const x = (i-j)*12, y = (i+j-4)*6 + 12 - z*10;
            plane += line(`M${x} ${y}L0 18`,colors[1],1.2);
            cubes += group(x,y,`<path fill="${colors[1]}" d="M-9 0L0 4.5V15L-9 10.5Z"/><path fill="${colors[2]}" d="M9 0L0 4.5V15L9 10.5Z"/><path fill="${colors[0]}" d="M0-4.5L9 0 0 4.5-9 0Z"/>`);
        }
        return plane + cubes + dot(0,18,3,'white');
    }
    function network() {
        let layers = '';
        for (let i = -2; i <= 2; i++) {
            const h = 12 + Math.abs(i) * 12;
            layers += `<rect x="${i*20-6}" y="${26-h*1.5}" width="12" height="${h}" rx="2" fill="${i===0 ? '#fff' : '#aaa4f9'}"/>`;
        }
        return line('M-40-25V-34H40V-25 M-20-10V-17H20V-10','#827dae',1.25) +
            line('M-40-10L0 14 40-10','#c5bfff',3) + layers;
    }
    function cost() {
        let tiles = '';
        const palette = ['#221846','#46246a','#9e307a','#ed6162','#ffcb8a'];
        for (let y = 0; y < 10; y++) {
            for (let x = 0; x < 10; x++) {
                const d = Math.abs(x - 4.5 - 2.1 * Math.sin(.53*y));
                tiles += `<rect x="${x*8-40}" y="${y*8-40}" width="7.55" height="7.55" fill="${palette[Math.min(4,Math.floor(d*.8))]}"/>`;
            }
        }
        return tiles;
    }
    function junction() {
        const ring = '<circle r="34" fill="#172841" stroke="url(#arch-mix)" stroke-width="2"/>';
        if (!early) return ring + line('M-15 -14H15M-15 0H15M-15 14H15','#bbccdd',2.5)
            + dot(-6,-14,5,'#ff9978') + dot(8,0,5,'#59e2cf') + dot(-1,14,5,'#c5bfff');
        return ring + line('M-16-13Q-8-13 0 0L15 0','#ff9978',3) +
            line('M-16 13Q-8 13 0 0L15 0','#59e2cf',3) +
            dot(-16,-13,4,'#ff9978') + dot(-16,13,4,'#59e2cf') + dot(15,0,5,'#d6ceff');
    }
    function draw() {
        const compact = svg.clientWidth < 715;
        const w = compact ? 360 : 920, h = compact ? 525 : 320;
        svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
        let html = group(w/2,22,label(0,early ? '3D VOXELS  ·  SCHEMATIC' : '2D MAPS  ·  SCHEMATIC','arch-label'));
        for (let i = 0; i < 2; i++) {
            const x = compact ? 90+i*180 : 94;
            const y = compact ? 73 : 86+i*146;
            const cls = i ? 'arch-laser' : 'arch-cam';
            const color = i ? '#59e2cf' : '#ffa080';
            html += group(x,y,(i ? scan() : camera) + label(55,i ? 'LiDAR' : 'Camera','arch-sensor') +
                label(73,i ? 'Utonia' : 'RADIO','arch-note'),cls);
            const fx = compact ? x : 300, fy = compact ? 215 : y;
            html += group(fx,fy,features(i) + label(63,early ? 'Voxel attention' : 'Overhead map'), 'arch-feature');
            if (compact) {
                html += line(`M${x} 154v16m-4-5 4 5 4-5`,color);
                html += line(`M${x} 288v27Q${x} 331 ${x+(i?-18:18)} 331H${i?214:146}`,color,2.5);
            } else {
                html += line(`M164 ${y}h57m-6-5 6 5-6 5`,color);
                html += line(`M371 ${y} C435 ${y} 417 ${i?172:146} 478 ${i?172:146}`,color,2.5);
            }
        }
        html += group(compact ? 180 : 510,compact ? 331 : 159,
            junction()+label(57,early ? 'Learned router' : 'Spatial gate'),'arch-feature');
        html += compact ? line('M180 397H86v12m-5-6 5 6 5-6 M143 450H213m-6-5 6 5-6 5')
            : line('M547 159H615m-6-5 6 5-6 5 M731 159H790m-6-5 6 5-6 5');
        html += group(compact ? 87 : 674,compact ? 450 : 159,network()+label(59,'Shared U-Net'));
        html += group(compact ? 269 : 843,compact ? 450 : 159,cost()+label(59,'Cost map'));
        flow.innerHTML = html;
    }
    function select(i) {
        early = i === 1;
        buttons.forEach((button, n) => button.setAttribute('aria-pressed', String(n === i)));
        document.getElementById('arch-title').textContent = buttons[i].textContent + ' schematic';
        caption.textContent = early
            ? 'For each ground cell, attention summarizes nearby 3D voxels separately for each sensor. The router uses both summaries and the number of available observations to weight the two streams. A missing stream receives zero weight.'
            : 'Each branch first builds a flat overhead map. At each cell, a learned gate weights the camera and LiDAR features by channel. The network adds this update to the original features before the shared U-Net.';
        document.getElementById('arch-detail').textContent = caption.textContent + ' The shared U-Net predicts a terrain cost map.';
        draw();
    }
    buttons.forEach((button, i) => button.addEventListener('click', () => select(i)));
    select(1);
    let previousWidth = svg.clientWidth;
    new ResizeObserver(() => {
        if (previousWidth !== svg.clientWidth) {
            previousWidth = svg.clientWidth;
            draw();
        }
    }).observe(svg);
})();
