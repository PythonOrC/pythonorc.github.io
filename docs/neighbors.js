(() => {
    const figure = document.getElementById('neighbors');
    if (!figure) return;

    // Each position is a recorded camera pixel (1024 × 544). Scores are set IoU percentages.
    const scenes = {
        '030': {
            visible: '10,433', camera: 'Dirt track curving between banks of grass.',
            a: ['Dirt track', 343, 355, '74.7', '22.5', 'VINO and Utonia follow the sweep of the track. VolT-S also selects many points high on the grassy slope.'],
            b: ['Grassy slope', 641, 217, '51.5', '8.7', 'VINO and Utonia select a band of grass below the trees. VolT-S spreads farther uphill and across the track.']
        },
        '075': {
            visible: '9,357', camera: 'A wet road bends past trees and tall grass.',
            a: ['Road surface', 422, 267, '62.5', '48.6', 'All three trace the road diagonally. Here VolT-S has its highest overlap with Utonia among the eight queries.'],
            b: ['Tree crown', 598, 98, '55.8', '15.6', 'Utonia stays on the marked crown. VINO also picks up part of the tree to its left, and VolT-S extends farther across the canopy.']
        },
        '120': {
            visible: '10,145', camera: 'Gravel road between a grassy field and a line of trees.',
            a: ['Gravel road', 563, 332, '43.4', '18.5', 'VINO and Utonia trace the road into the foreground. VolT-S concentrates many of its matches near the far end of the road.'],
            b: ['Left grass verge', 338, 263, '40.0', '11.4', 'VINO and Utonia both pick up the far verge but disagree on the nearby ground. This is their lowest overlap in the set.']
        },
        '186': {
            visible: '8,182', camera: 'A gravel path crosses a clearing with a treeline on the left.',
            a: ['Gravel path', 508, 330, '53.3', '15.1', 'VINO and Utonia select long arcs on the nearby ground. VolT-S places many matches near the horizon.'],
            b: ['Left treeline', 128, 125, '47.2', '15.2', 'VINO and Utonia concentrate on the trees at left. VolT-S scatters more matches across the distant edge of the clearing.']
        }
    };
    const find = selector => figure.querySelector(selector);
    const options = find('.nb-pickers');
    const camera = find('.nb-camera img');
    const source = '../assets/airlab/neighbors/';
    const reading = find('.nb-reading');
    const scores = document.createElement('span');
    scores.className = 'nb-sr';
    reading.append(scores);

    function render() {
        const key = find('#nb-scene').value;
        const point = find('input:checked').value;
        const scene = scenes[key];
        const [name, , , vino, volt, note] = scene[point];
        const current = name.toLowerCase();

        camera.src = source + key + '.webp';
        camera.alt = scene.camera;
        find('#nb-visible').textContent = scene.visible + ' visible points';
        for (const letter of ['a', 'b']) {
            const [label, x, y] = scene[letter];
            const marker = find('.nb-camera label[for="nb-' + letter + '"]');
            marker.style.left = 100 * (x + 0.5) / 1024 + '%';
            marker.style.top = 100 * (y + 0.5) / 544 + '%';
            marker.title = label;
            marker.classList.toggle('nb-active', letter === point);
            find('#nb-' + letter + ' + label span').textContent = label;
        }
        // One lossless image holds all three original panels for this query.
        for (const panel of figure.querySelectorAll('.nb-panel')) {
            panel.src = source + key + '-' + point + '.webp';
            panel.alt = panel.parentElement.querySelector('strong').textContent + ' matches for the ' + current + '.';
        }
        find('#nb-vino').textContent = vino + '%';
        find('#nb-volt').textContent = volt + '%';
        find('.nb-reading strong').textContent = name;
        find('.nb-reading span').textContent = note;
        scores.textContent = ' Overlap with Utonia is ' + vino + '% for VINO stage 2 and ' + volt + '% for VolT-S.';
    }

    options.addEventListener('change', render);
    options.hidden = false;
    render();
})();


// Reproject the measured, camera-visible returns in a local vehicle frame.
// XYZ are signed millimetres (forward, left, up). The last word contains
// Utonia, VINO, VolT and query flags, in one four-bit group per query.
(() => {
    const root = document.getElementById('neighbors');
    const get = id => document.getElementById(id);
    const canvas = get('cloud');
    const context = canvas.getContext('2d', { alpha: false });
    const modeButtons = [...get('cloud-mode').children];
    const palette = ['Camera RGB', 'Utonia', 'VINO stage 2', 'VolT-S'];
    const buffers = new Map();
    const pi = Math.PI;
    let mode = 1, data = null, scene, drag, pending;
    let yaw, pitch, zoom;
    function draw() {
        pending = false;
        if (!data) return;
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
            canvas.width = Math.round(w*dpr);
            canvas.height = Math.round(h*dpr);
        }
        const c = context;
        c.setTransform(dpr,0,0,dpr,0,0);
        c.fillStyle = '#0d1725';
        c.fillRect(0,0,w,h);
        const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
        const focal = Math.min(h * 1.49, w * .82) * zoom;
        // Pinhole camera orbiting a point on the forward section of the trail.
        function project(x,y,z) {
            const dx = x - 11.5, dz = z + .6;
            const right = sy*dx - cy*y, forward = cy*dx + sy*y;
            const depth = 26 + cp*forward - sp*dz;
            return [w/2 + right*focal/depth, h*.475 - (sp*forward+cp*dz)*focal/depth, depth];
        }
        c.strokeStyle = '#243447';
        c.lineWidth = .8;
        function gridLine(p,q) {
            if (p[2]<1 || q[2]<1) return;
            c.beginPath();
            c.moveTo(p[0],p[1]);
            c.lineTo(q[0],q[1]);
            c.stroke();
        }
        for (let k = -15; k <= 15; k += 5) gridLine(project(0,k,-2.35),project(25,k,-2.35));
        for (let k = 0; k <= 25; k += 5) gridLine(project(k,-15,-2.35),project(k,15,-2.35));
        const shift = get('nb-b').checked ? 4 : 0;
        const {xyz, rgb} = data;
        const points = [];
        let query, matches = 0;
        for (let j = 0; j < xyz.length; j += 4) {
            const flags = xyz[j+3] >> shift;
            const gold = mode && (flags & (1 << (mode - 1)));
            if (gold) matches++;
            const p = project(xyz[j]/1000,xyz[j+1]/1000,xyz[j+2]/1000);
            if (flags & 8) query = p;
            if (p[2] < .5 || p[0]<-3 || p[0]>w+3 || p[1]<-3 || p[1]>h+3) continue;
            const size = Math.max(1.3,Math.min(4.5, (gold ? 3.4 : mode ? 2.3 : 3.3)*26/p[2]*Math.sqrt(zoom)));
            const shade = mode ? (gold ? '#ffca56' : data.shades[j/4]) : rgb[j/4];
            points.push([p[0],p[1],p[2],size,shade]);
        }
        points.sort((a,b) => b[2] - a[2]);
        for (const [x,y,,r,color] of points) {
            c.fillStyle = color;
            c.fillRect(x-r/2,y-r/2,r,r);
        }
        if (query) {
            c.beginPath();
            c.arc(query[0],query[1],8,0,pi*2);
            c.lineWidth = 4;
            c.strokeStyle = '#142234';
            c.stroke();
            c.lineWidth = 2.2;
            c.strokeStyle = '#fff';
            c.stroke();
        }
        get('cloud-count').textContent = mode ? matches.toLocaleString('en-US') + ' matches' : 'Projected RGB';
        get('cloud-key').textContent = mode ? 'Gold · ' + palette[mode] + ' matches' : 'Color sampled from the camera';
    }
    function redraw() {
        if (!pending) requestAnimationFrame(draw);
        pending = true;
    }
    function setView(y, p, z) {
        yaw = y;
        pitch = Math.max(-.12,Math.min(pi/2,p));
        zoom = Math.min(3.6,Math.max(.35,z));
        get('overhead').textContent = pitch === pi/2 ? 'Oblique' : 'Top view';
        redraw();
    }
    function reset() { setView(-.47,.55,.9); }
    function changeMode(i) {
        mode = i;
        modeButtons.forEach((b,k) => b.setAttribute('aria-pressed',i===k));
        redraw();
    }
    async function load(key) {
        const fetchData = async name => {
            const response = await fetch('../assets/airlab/neighbors/' + key + name + '.bin');
            if (!response.ok) throw new Error('Missing scan');
            return response.arrayBuffer();
        };
        const [coords,colors] = await Promise.all([fetchData(''),fetchData('-rgb')]);
        const xyz = new Int16Array(coords), bytes = new Uint8Array(colors);
        if (xyz.length * 3 !== bytes.length * 4) throw new Error('Scan and color counts differ');
        const shades = [], rgb = [];
        for (let j=0; j<xyz.length/4; j++) {
            const height = Math.min(1, Math.max(0, (xyz[j*4+2] + 2150) / 3800));
            shades.push(`rgb(${Math.floor(65+68*height)},${Math.floor(101+80*height)},${Math.floor(138+68*height)})`);
            rgb.push(`rgb(${bytes[j*3]},${bytes[j*3+1]},${bytes[j*3+2]})`);
        }
        return {xyz,shades,rgb};
    }
    async function show() {
        const key = get('nb-scene').value;
        if (key !== scene) {
            scene = key;
            data = null;
            context.clearRect(0,0,canvas.width,canvas.height);
            get('cloud-count').textContent = 'Loading scan…';
            try {
                if (!buffers.has(key)) buffers.set(key,load(key));
                const next = await buffers.get(key);
                if (scene !== key) return;
                data = next;
                reset();
            } catch {
                buffers.delete(key);
                scene = null;
                get('cloud-count').textContent = 'Scan unavailable';
                get('cloud-key').textContent = 'See the matching views below.';
            }
        }
        redraw();
    }
    get('reset-cloud').onclick = reset;
    get('zoom-in').onclick = () => setView(yaw,pitch,zoom * 1.25);
    get('zoom-out').onclick = () => setView(yaw,pitch,zoom / 1.25);
    get('overhead').onclick = () => pitch === pi/2 ? reset() : setView(0,pi/2,.51);
    modeButtons.forEach((button,i) => button.onclick = () => changeMode(i));
    canvas.onpointerdown = e => {
        if (!data || !e.isPrimary || e.button) return;
        canvas.setPointerCapture(e.pointerId);
        drag = {x:e.clientX,y:e.clientY,yaw,pitch,id:e.pointerId};
    };
    canvas.onpointermove = e => {
        if (!drag || drag.id !== e.pointerId) return;
        setView(drag.yaw + (e.clientX-drag.x)*.012, drag.pitch - (e.clientY-drag.y)*.01, zoom);
    };
    canvas.ondblclick = reset;
    canvas.onlostpointercapture = () => { drag = null; };
    canvas.onkeydown = e => {
        const action = {ArrowLeft:[-.15,0,1], ArrowRight:[.15,0,1], ArrowUp:[0,.1,1], ArrowDown:[0,-.1,1], '+':[0,0,1.2], '=':[0,0,1.2], '-':[0,0,.83]}[e.key];
        if (e.key === 'Home') { e.preventDefault(); reset(); }
        if (!action) return;
        e.preventDefault();
        setView(yaw+action[0],pitch+action[1],zoom*action[2]);
    };
    reset();
    get('cloud-toolbar').hidden = false;
    root.querySelector('.nb-pickers').addEventListener('change',show);
    new ResizeObserver(redraw).observe(canvas);
    const observer = new IntersectionObserver(entries => {
        if (entries[0].isIntersecting) { observer.disconnect(); show(); }
    },{rootMargin:'450px'});
    observer.observe(canvas);
})();
