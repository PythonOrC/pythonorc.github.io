// The small script in each page's head applies the saved color before first paint.
(() => {
    const root = document.documentElement;
    const button = document.getElementById('theme-toggle');
    function showTheme(theme) {
        root.dataset.theme = theme;
        const next = theme === 'dark' ? 'light' : 'dark';
        button.setAttribute('aria-label', 'Switch to ' + next + ' theme');
    }

    showTheme(root.dataset.theme || 'light');
    button.addEventListener('click', () => {
        showTheme(root.dataset.theme === 'light' ? 'dark' : 'light');
        try {
            localStorage.setItem('theme', root.dataset.theme);
        } catch {
            // Theme switching still works with browser storage disabled.
        }
    });
    window.addEventListener('pageshow', event => {
        if (event.persisted) {
            try {
                showTheme(localStorage.getItem('theme') === 'dark' ? 'dark' : 'light');
            } catch {
                // Keep the theme of the restored page.
            }
        }
    });
})();
