/**
 * @purpose Caché ligera para resolver tokens CSS del tema activo hacia Canvas 2D.
 *          Evita getComputedStyle en bucles a 60 fps e invalida al cambiar de tema.
 */
(function () {
    'use strict';

    let _cacheKey = null;
    let _cache = Object.create(null);

    function _currentThemeKey() {
        if (typeof document === 'undefined' || !document.documentElement) { return ''; }
        const b = document.body;
        const t = b && b.getAttribute ? (b.getAttribute('data-theme') || '') : '';
        return t + '|' + (document.documentElement.className || '');
    }

    function getThemeToken(name, depth) {
        if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') {
            return 'var(' + name + ')';
        }
        const key = _currentThemeKey();
        if (key !== _cacheKey) {
            _cacheKey = key;
            _cache = Object.create(null);
        }
        if (Object.prototype.hasOwnProperty.call(_cache, name)) {
            return _cache[name];
        }
        const target = document.body || document.documentElement;
        let val = target ? getComputedStyle(target).getPropertyValue(name).trim() : '';
        const d = depth || 0;
        if (val && val.startsWith('var(') && val.endsWith(')') && d < 4) {
            const inner = val.slice(4, -1).split(',')[0].trim();
            const nested = getThemeToken(inner, d + 1);
            if (nested && !nested.startsWith('var(')) { val = nested; }
        }
        const resolved = val || ('var(' + name + ')');
        if (val) { _cache[name] = val; }
        return resolved;
    }

    function resolveCssColor(color) {
        if (typeof color !== 'string') { return color; }
        const trimmed = color.trim();
        if (trimmed.startsWith('var(') && trimmed.endsWith(')')) {
            const inner = trimmed.slice(4, -1).split(',')[0].trim();
            return getThemeToken(inner);
        }
        return color;
    }

    function withColorAlpha(color, alpha) {
        const c = resolveCssColor(color);
        if (typeof c === 'string' && c.startsWith('#') && c.length >= 7) {
            const r = parseInt(c.slice(1, 3), 16);
            const g = parseInt(c.slice(3, 5), 16);
            const b = parseInt(c.slice(5, 7), 16);
            return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
        }
        const pct = Math.max(0, Math.min(100, Math.round(alpha * 100)));
        return 'color-mix(in srgb, ' + c + ' ' + pct + '%, transparent)';
    }

    window.getThemeToken = getThemeToken;
    window.resolveCssColor = resolveCssColor;
    window.withColorAlpha = withColorAlpha;
})();
