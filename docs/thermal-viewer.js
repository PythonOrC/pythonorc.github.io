(() => {
    const video = document.querySelector('#crossing video');
    const chapters = document.querySelector('.crossing-chapters');
    if (video && chapters) {
        const jump = Array.from(chapters.querySelectorAll('button'));
        for (const button of jump) {
            button.addEventListener('click', () => {
                video.currentTime = Number(button.dataset.time);
                video.play().catch(() => video.focus());
            });
        }
        video.addEventListener('timeupdate', () => {
            jump.forEach((button, i) => {
                if (video.currentTime >= Number(button.dataset.time) &&
                    (!jump[i + 1] || video.currentTime < Number(jump[i + 1].dataset.time))) {
                    button.setAttribute('aria-current', 'true');
                } else button.removeAttribute('aria-current');
            });
        });
        chapters.hidden = false;
    }

    const root = document.querySelector('#segment-viewer .seg-demo');
    if (!root) return;
    const dataUrl = new URL('thermal-queries.json', document.currentScript.src);
    const find = selector => root.querySelector(selector);
    const all = selector => Array.from(root.querySelectorAll(selector));
    const cameras = all('.seg-scenes button');
    const choices = all('.seg-cases button');
    const play = find('.seg-play');
    const input = find('input');
    const comparison = all('.seg-checks button');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const pictures = [
        ['Thermal', 'A bench and a pillar in a covered arcade.', 'Bright tree trunks beside a lawn.'],
        ['RGB', 'The path runs along a row of columns.', 'A courtyard with a table and trees beyond a shaded walkway.']
    ];
    const names = [
        ['Pillar', 'Open paving', 'Tree', 'Foreground'],
        ['Column', 'Passage', 'Table', 'Courtyard']
    ];
    const explanations = [
        [
            'The thermal model flags a segment that crosses the base of the pillar.',
            'On the same image, the model identifies a clear route across the paving.',
            'The segment crosses the clearance zone around the tree.',
            'The model correctly accepts this shorter segment across the foreground.',
            'The model flags open ground to the right of the tree.',
            'The model accepts a segment that clips the tree’s clearance zone.'
        ],
        [
            'The RGB model flags a path into the column on the left.',
            'The model identifies a clear stretch of pavement beside the column.',
            'The model flags a segment near the table, even though the blocking cell is out of view.',
            'The model accepts a clear stretch to the left of the table.',
            'The model rejects a clear segment just beyond the shade.',
            'The model accepts a segment that reaches an obstacle zone on the right.'
        ]
    ];

    function select(buttons, index) {
        buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    }

    // Each row of the stored grid runs along the robot’s forward axis.
    // Looking down from above, forward points up and positive lateral points left.
    function drawMap(grid) {
        const ctx = find('canvas').getContext('2d');
        const style = getComputedStyle(root);
        const palette = ['--clear', '--blocked', '--unknown'].map(name => style.getPropertyValue(name));
        // The original 100 x 100 map places the robot at the center of cell (50, 50).
        // The saved crop starts at row 26, column 51. Its nominal 50th column
        // falls beyond the source array, leaving 49 columns in each of 50 rows.
        const columns = grid.length / 50;
        ctx.fillStyle = palette[2];
        ctx.fillRect(0, 0, 500, 500);
        for (let i = 0; i < grid.length; i++) {
            ctx.fillStyle = palette[grid[i]] || palette[2];
            ctx.fillRect(485 - Math.floor(i / columns) * 10, 485 - (i % columns) * 10, 10, 10);
        }
        ctx.strokeStyle = '#19253533';
        ctx.lineWidth = 1;
        for (let i = 50; i < 500; i += 50) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i, 500);
            ctx.moveTo(0, i);
            ctx.lineTo(500, i);
            ctx.stroke();
        }
        ctx.fillStyle = '#101c2b';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(250, 471);
        ctx.lineTo(263, 497);
        ctx.lineTo(250, 493);
        ctx.lineTo(237, 497);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    function trace(svg, points, width) {
        svg.replaceChildren();
        const add = (tag, attrs) => {
            const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
            for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
            svg.append(node);
            return node;
        };
        const ink = '#101c2b';
        const line = '#ffdf48';
        const path = points.join(' ');
        const scale = width / 500;
        for (const [color, weight] of [[ink, 13], [line, 7]]) {
            const el = add('polyline', {
                points: path, pathLength: 1, fill: 'none', stroke: color,
                'stroke-width': weight * scale, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
            });
            if (!reduced.matches && el.animate) {
                el.setAttribute('stroke-dasharray', '1 1');
                el.animate([{strokeDashoffset: 1}, {strokeDashoffset: 0}], {duration: 640, easing: 'ease-in-out'});
            }
        }
        add('circle', {cx: points[0], cy: points[1], r: 8 * scale, stroke: ink, 'stroke-width': 4 * scale, fill: line});
        const end = add('circle', {
            cx: points.at(-2), cy: points.at(-1), r: 9 * scale, stroke: ink, 'stroke-width': 4 * scale, fill: '#fff'
        });
        if (!reduced.matches && end.animate) {
            end.animate([{opacity: 0}, {opacity: 1}], {delay: 540, duration: 120, fill: 'backwards'});
        }
    }

    function setup(scenes) {
        let camera = 0;
        let example = 0;
        let timer;
        const [photoSvg, mapSvg] = all('svg');

        let visibleFrame;
        function showFrame(scene, index) {
            const frame = scene.frames[index];
            if (visibleFrame === frame) return;
            visibleFrame = frame;
            const [width, height] = scene.size;
            const photo = find('img');
            find('.seg-views').style.setProperty('--aspect', width / height + 'fr');
            photo.width = width;
            photo.height = height;
            photo.alt = pictures[camera][index + 1];
            photo.src = frame.photo;
            photoSvg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
            find('figcaption').textContent = pictures[camera][0] + ' · Frame ' + frame.number;
            drawMap(frame.grid);
        }

        function showExample(index) {
            example = index;
            const scene = scenes[camera];
            const query = scene.paths[index];
            showFrame(scene, query.frame);
            select(choices, index);
            select(comparison, index - choices.length);
            trace(photoSvg, query.pixels, scene.size[0]);
            const [x0, y0, x1, y1] = query.meters;
            trace(mapSvg, [250 - y0 * 50, 500 - x0 * 50, 250 - y1 * 50, 500 - x1 * 50], 500);
            showTrial(input.valueAsNumber);
        }

        function showTrial(cutoff) {
            const scene = scenes[camera];
            const query = scene.paths[example];
            const prediction = query.score >= cutoff;
            const reported = cutoff.toFixed(5) === scene.threshold.toFixed(5);
            const wording = prediction === query.blocked
                ? (prediction ? 'obstacle detected' : 'clear path accepted')
                : (prediction ? 'false alarm' : 'missed obstacle');
            const output = find('.seg-explore');
            find('.seg-result strong').textContent =
                query.length.toFixed(2) + (reported ? ' m  ·  Model ' : ' m  ·  Trial ') +
                (prediction ? 'blocked' : 'clear') + '  ·  LiDAR ' + (query.blocked ? 'blocked' : 'clear');
            find('.seg-result span').textContent = reported ? explanations[camera][example]
                : 'At the original cutoff, the model ' +
                    (query.score >= scene.threshold ? 'flagged' : 'accepted') + ' this segment.';
            output.textContent = (reported ? 'Recorded cutoff' : 'Trial cutoff') +
                ' · Score ' + query.score.toFixed(5) + ' · ' + wording + '.';
            output.classList.toggle('seg-match', prediction === query.blocked);
            output.classList.toggle('seg-mismatch', prediction !== query.blocked);
        }

        function showRates(cutoff) {
            find('output').textContent = cutoff.toFixed(5);
            showTrial(cutoff);
            const bars = all('.seg-track i');
            // Scores were saved at five decimal places. Integer units preserve ties at the cutoff.
            const limit = Math.round(cutoff * 100000);
            all('.seg-metric strong').forEach((label, i) => {
                const scores = scenes[camera].scores[i];
                const count = scores.reduce((n, value) => n + Number(i === 0 ? value >= limit : value < limit), 0);
                const rate = (100 * count / scores.length).toFixed(1) + '%';
                label.textContent = count.toLocaleString('en-US') + ' / ' + scores.length.toLocaleString('en-US') + ' (' + rate + ')';
                bars[i].style.width = rate;
            });
        }

        function reset() {
            input.value = scenes[camera].threshold.toFixed(5);
            showRates(input.valueAsNumber);
        }

        function showScene(index) {
            camera = index;
            select(cameras, index);
            choices.forEach((button, i) => { button.textContent = names[camera][i]; });
            input.value = scenes[camera].threshold.toFixed(5);
            showExample(example);
            showRates(input.valueAsNumber);
        }

        function stop() {
            clearInterval(timer);
            timer = null;
            play.classList.remove('playing');
            play.textContent = 'Play all';
        }
        play.addEventListener('click', () => {
            if (timer) return stop();
            video?.pause();
            reset();
            play.classList.add('playing');
            play.textContent = 'Stop';
            showExample(0);
            timer = setInterval(() => {
                if (example === choices.length - 1) stop();
                else showExample(example + 1);
            }, 3600);
        });
        cameras.forEach((button, i) => button.addEventListener('click', () => {
            stop();
            showScene(i);
        }));
        choices.forEach((button, i) => button.addEventListener('click', () => {
            stop();
            showExample(i);
        }));
        comparison.forEach((button, i) => button.addEventListener('click', () => {
            stop();
            reset();
            showExample(choices.length + i);
        }));
        find('details').addEventListener('toggle', event => {
            if (!event.currentTarget.open) {
                if (example >= choices.length) showExample(0);
                reset();
            }
        });
        input.addEventListener('input', () => {
            stop();
            showRates(input.valueAsNumber);
        });
        find('.seg-reset').addEventListener('click', reset);
        video?.addEventListener('play', stop);
        document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
        showScene(0);
        root.nextElementSibling.hidden = true;
        root.hidden = false;
    }

    fetch(dataUrl).then(response => {
        if (!response.ok) throw new Error('Could not load the recorded camera examples.');
        return response.json();
    }).then(setup).catch(() => {
        root.nextElementSibling.textContent = 'The recorded examples could not load. Refresh to try again.';
    });
})();
