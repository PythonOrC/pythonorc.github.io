(() => {
    const drive = document.querySelector('.drive');
    const video = drive.querySelector('video');
    const scenes = drive.querySelector('.drive-scenes');
    const buttons = [...scenes.querySelectorAll('button')];
    const inspect = document.querySelector('.drive-inspect');
    const frame = drive.querySelector('.drive-frame');
    const total = drive.querySelector('.drive-total');
    const [inMasks, background] = drive.querySelectorAll('.drive-labels strong');
    const bar = drive.querySelector('.drive-bar div');
    const format = new Intl.NumberFormat('en-US').format;
    // The poster is the same camera frame used in the example below.
    const example = 100;
    const rate = 16;
    let counts, current = example, poster = true;
    function render(time) {
        current = poster ? example : Math.floor(time * rate + .0001);
        const active = !poster && buttons.filter(b => +b.dataset.start <= time).pop();
        for (const button of buttons) {
            button.setAttribute('aria-current', String(button === active));
        }
        if (!counts) return;
        const i = Math.min(current, counts.length - 1);
        const [projected, kept, vehicles] = counts[i];
        frame.textContent = 'Frame ' + format(i + 1);
        total.textContent = format(kept) + ' of ' + format(projected) + ' kept';
        inMasks.textContent = format(vehicles);
        background.textContent = format(kept - vehicles);
        bar.style.transform = 'scaleX(' + vehicles / kept + ')';
    }
    function jump(seconds, play) {
        if (!play) video.pause();
        video.currentTime = seconds;
        if (play) video.play().catch(() => { /* Native controls remain available. */ });
    }
    for (const button of buttons) {
        button.addEventListener('click', () => jump(+button.dataset.start, true));
    }
    inspect.addEventListener('click', () => {
        jump(example / rate, false);
        video.focus({preventScroll: true});
        drive.scrollIntoView({block: 'center', behavior: 'instant'});
    });
    scenes.hidden = false;
    inspect.hidden = false;
    document.querySelector('.drive-frame-fallback').hidden = true;
    function update() {
        poster = false;
        render(video.currentTime);
    }
    video.addEventListener('seeked', update);
    video.addEventListener('play', update);
    if ('requestVideoFrameCallback' in video) {
        const sync = (_, {mediaTime}) => {
            render(mediaTime);
            video.requestVideoFrameCallback(sync);
        };
        video.requestVideoFrameCallback(sync);
    } else {
        video.addEventListener('timeupdate', () => render(video.currentTime));
    }
    // Full-frame counts from the original projection logs, in camera frame order.
    fetch('../assets/robotcar-drive.json')
        .then(response => response.json())
        .then(data => {
            if (data.fps !== rate || data.counts?.length !== 1009) return;
            counts = data.counts;
            render(current / rate);
            drive.querySelector('.drive-readout').hidden = false;
        })
        .catch(() => { /* The video and scene controls work without the counts. */ });
})();
