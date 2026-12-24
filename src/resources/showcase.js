// The projects page: marks the section in view and plays the clips.
// A clip starts as a still picture. Its video is added when the picture scrolls into view, so nothing is
// downloaded for clips nobody reaches, and the page is complete without this script.
(() => {
    const watch = (elements, options, onChange) => {
        if (!('IntersectionObserver' in window)) return;
        const observer = new IntersectionObserver(entries => entries.forEach(entry => onChange(entry.target, entry.isIntersecting)), options);
        elements.forEach(element => observer.observe(element));
    };

    const links = [...document.querySelectorAll('.pj-bar a')];
    const strip = document.querySelector('.pj-bar ul');
    watch(links.map(link => document.getElementById(link.hash.slice(1))).filter(Boolean), {
        rootMargin: '-40% 0px -55% 0px'
    }, (section, visible) => {
        const link = links.find(candidate => candidate.hash === '#' + section.id);
        if (!visible) return link.removeAttribute('aria-current');
        links.forEach(other => other.removeAttribute('aria-current'));
        link.setAttribute('aria-current', 'true');
        strip.scrollLeft = link.offsetLeft - strip.offsetLeft - 16;
    });

    const button = document.getElementById('pj-motion');
    const inView = new Set();
    let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData;

    const add = image => {
        const video = document.createElement('video');
        Object.assign(video, {
            src: image.dataset.clip,
            muted: true,
            loop: true,
            playsInline: true,
            width: image.width,
            height: image.height
        });
        video.setAttribute('aria-hidden', 'true');
        video.addEventListener('playing', () => video.classList.add('is-ready'), {
            once: true
        });
        image.after(video);
        return video;
    };
    const update = image => {
        const video = image.parentElement.querySelector('video');
        if (playing && inView.has(image))(video || add(image)).play().catch(() => {});
        else video?.pause();
    };

    const clips = [...document.querySelectorAll('img[data-clip]')];
    watch(clips, {
        threshold: .2
    }, (image, visible) => {
        inView[visible ? 'add' : 'delete'](image);
        update(image);
    });

    const label = () => button.textContent = playing ? 'Pause clips' : 'Play clips';
    button.addEventListener('click', () => {
        playing = !playing;
        label();
        clips.forEach(update);
    });
    label();
    button.hidden = false;
})();
