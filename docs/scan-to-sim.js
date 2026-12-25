(() => {
    const rig = document.querySelector('.map-rig');
    const caption = rig.querySelector('.rig-notes p');
    const labels = rig.querySelectorAll('.rig-mark');
    const buttons = rig.querySelectorAll('button');
    const descriptions = [
        caption.textContent,
        'I calibrated the camera against the LiDAR so each visible point could pick up color from a matching image. Depth helped me reject points hidden behind other surfaces.',
        'A long press starts or stops a recording. A tap marks a waypoint, so I can flag a useful view while I walk.',
        'The battery sits below the grip. The rig records on board, so I can walk around a workspace without a cable running to a computer.'
    ];
    function selectRig(index) {
        buttons.forEach((button, i) => {
            labels[i].classList.toggle('active', i === index);
            button.setAttribute('aria-pressed', String(i === index));
        });
        caption.textContent = descriptions[index];
    }
    buttons.forEach((button, i) => button.addEventListener('click', () => selectRig(i)));
    selectRig(0);

    const films = [...document.querySelectorAll('.scan-film, .grasp-demo')];
    const videos = [...document.querySelectorAll('main video')];
    const inView = new IntersectionObserver(entries => {
        for (const entry of entries) {
            if (!entry.isIntersecting) entry.target.querySelector('video').pause();
        }
    });
    videos.forEach(video => video.addEventListener('play', () => {
        videos.forEach(other => { if (other !== video) other.pause(); });
    }));
    for (const film of films) {
        const video = film.querySelector('video');
        const chapters = [...film.querySelectorAll('[data-time]')];
        function sync() {
            const selected = chapters.filter(button => Number(button.dataset.time) <= video.currentTime).pop();
            chapters.forEach(button => button.setAttribute('aria-pressed', String(button === selected)));
        }
        chapters.forEach(button => button.addEventListener('click', () => {
            video.currentTime = Number(button.dataset.time);
            video.play().catch(() => { /* Native controls remain available. */ });
        }));
        video.addEventListener('timeupdate', sync);
        video.addEventListener('seeked', sync);
        sync();
        inView.observe(film);
    }
    const compare = document.querySelector('.scan-compare');
    const wipe = compare.querySelector('.scan-wipe');
    const canvas = wipe.querySelector('canvas');
    const context = canvas.getContext('2d', {alpha: false});
    const poster = wipe.querySelector('img');
    const split = wipe.querySelector('input');
    const player = wipe.querySelector('video');
    const play = compare.querySelector('.scan-transport button');
    const seek = compare.querySelector('.scan-transport input');
    const clock = compare.querySelector('output');
    const description = compare.querySelector('.scan-description');
    const sides = [...wipe.querySelectorAll('.scan-sides span')];
    const choices = [...compare.querySelectorAll('.scan-choices button')];
    let selected, firstPlay, frame;
    inView.observe(compare);

    // Both views occupy the same encoded frame. A seek or dropped frame affects both equally.
    function draw() {
        if (player.readyState < 2 || player.seeking) return;
        const {width, height} = canvas;
        const x = Math.round(width * split.valueAsNumber / 100);
        if (x) context.drawImage(player, 0, 0, x, height, 0, 0, x, height);
        if (x < width) context.drawImage(player, width + x, 0, width - x, height, x, 0, width - x, height);
        canvas.hidden = false;
        poster.hidden = true;
    }
    function tick() {
        if (!Number.isFinite(player.duration)) return;
        seek.value = player.currentTime;
        clock.textContent = player.currentTime.toFixed(1) + ' / ' + player.duration.toFixed(1) + ' s';
        seek.setAttribute('aria-valuetext', player.currentTime.toFixed(1) + ' seconds');
    }
    function animate() {
        draw();
        tick();
        if (!player.paused) frame = requestAnimationFrame(animate);
    }
    function positionSplit() {
        wipe.style.setProperty('--divide', split.value + '%');
        split.setAttribute('aria-valuetext', split.value + '% ' + sides[0].textContent +
            ', ' + (100 - split.valueAsNumber) + '% ' + sides[1].textContent);
        draw();
    }
    function choose(button) {
        if (button === selected) return;
        player.pause();
        selected = button;
        firstPlay = true;
        const {clip, left, right, note} = button.dataset;
        choices.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
        description.textContent = note;
        sides[0].textContent = left;
        sides[1].textContent = right;
        split.setAttribute('aria-label', 'Compare ' + left + ' on the left with ' + right + ' on the right');
        split.value = button.dataset.split;
        wipe.setAttribute('aria-busy', 'true');
        play.textContent = 'Play';
        play.disabled = seek.disabled = true;
        player.src = '../assets/scan/' + clip + '.mp4';
        player.load();
        positionSplit();
    }

    player.addEventListener('loadedmetadata', () => {
        canvas.width = player.videoWidth / 2;
        canvas.height = player.videoHeight;
        seek.max = player.duration;
        player.currentTime = Number(selected.dataset.start);
        tick();
    });
    player.addEventListener('seeked', () => {
        draw();
        tick();
        wipe.removeAttribute('aria-busy');
        play.disabled = seek.disabled = false;
    });
    player.addEventListener('play', () => {
        play.textContent = 'Pause';
        cancelAnimationFrame(frame);
        animate();
    });
    player.addEventListener('pause', () => {
        cancelAnimationFrame(frame);
        play.textContent = player.ended ? 'Replay' : 'Play';
        draw();
        tick();
    });
    player.addEventListener('ended', () => { play.textContent = 'Replay'; });
    function fallback() {
        wipe.removeAttribute('aria-busy');
        const link = document.createElement('a');
        link.href = player.src;
        link.textContent = 'Open the two views side by side';
        description.replaceChildren(link);
    }
    player.addEventListener('error', fallback);
    play.addEventListener('click', () => {
        if (!player.paused) return player.pause();
        if (firstPlay || player.ended) player.currentTime = 0;
        firstPlay = false;
        const current = selected;
        player.play().catch(error => {
            if (selected === current && error.name !== 'AbortError') fallback();
        });
    });
    seek.addEventListener('input', () => {
        firstPlay = false;
        player.pause();
        player.currentTime = seek.valueAsNumber;
        tick();
    });
    split.addEventListener('input', positionSplit);
    choices.forEach(b => b.addEventListener('click', () => choose(b)));
    function openTableFit() {
        if (location.hash === '#table-fit') choose(document.getElementById('table-fit'));
    }
    window.addEventListener('hashchange', openTableFit);
    document.querySelector('a[href="#table-fit"]').addEventListener('click', () => choose(document.getElementById('table-fit')));
    openTableFit();
    const preload = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        preload.disconnect();
        if (!selected) choose(choices[0]);
    }, {rootMargin: '240px'});
    preload.observe(compare);
})();
