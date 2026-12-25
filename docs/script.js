const menuButton = document.getElementById('toggle-navigation-menu');
const menu = document.getElementById('navigation-menu');
const links = Array.from(menu.querySelectorAll('a'));
const sections = links.map(link => document.querySelector(link.hash));

function setMenu(open) {
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
}

menuButton.addEventListener('click', () => {
    setMenu(menuButton.getAttribute('aria-expanded') !== 'true');
});
document.addEventListener('click', event => {
    if (!menuButton.contains(event.target)) setMenu(false);
});
document.addEventListener('focusin', event => {
    if (!menu.contains(event.target) && event.target !== menuButton) setMenu(false);
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        menuButton.focus();
    }
});
window.matchMedia('(max-width: 46rem)').addEventListener('change', () => setMenu(false));

function updateNavigation() {
    const bottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    let current = 0;
    sections.forEach((section, index) => {
        if (bottom || section.getBoundingClientRect().top <= 110) current = index;
    });
    links.forEach((link, index) => {
        if (index === current) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
    });
}

// The section files contain trusted HTML. Keeping it intact preserves text like A* and D*.
async function loadSection(element) {
    const name = element.dataset.section;
    try {
        const response = await fetch(name + '.md');
        if (!response.ok) throw new Error(response.statusText);
        element.innerHTML = await response.text();
    } catch {
        element.textContent = 'Couldn’t load this section. Please refresh the page.';
    }
}

async function loadHomepage() {
    await Promise.all(Array.from(document.querySelectorAll('[data-section]'), loadSection));
    await document.fonts.ready;
    // The initial browser jump may have happened before the sections had a height.
    if (location.hash) {
        document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
    }
    updateNavigation();
    window.addEventListener('scroll', updateNavigation, { passive: true });
    window.addEventListener('resize', updateNavigation);
}

loadHomepage();
