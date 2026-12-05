"""Render the single navigation badge used by every generated page."""

from __future__ import annotations

import html


# Same preference key as the marketplace hub pages (prototype-amazon/script.js).
THEME_INIT = (
    "try{var t=localStorage.getItem('mg-theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');"
    "document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme='light'}"
)


def render_global_nav(lang: str, switch_href: str) -> str:
    es = lang == "es"
    # Same information architecture as the marketplace header on the homepage.
    items = (
        [("Inicio", "/"), ("Explorar trabajo", "/catalog.html?section=all"), ("Sobre mí", "/about.html"),
         ("CV", "/cv-es.html"), ("Contacto", "/contact.html")]
        if es else
        [("Home", "/index-en.html"), ("Explore work", "/catalog-en.html?section=all"),
         ("About", "/about-en.html"), ("CV", "/cv-en.html"), ("Contact", "/contact-en.html")]
    )
    links = "".join(f'<li><a href="{html.escape(href)}">{html.escape(label)}</a></li>' for label, href in items)
    nav_label = "Navegación principal" if es else "Main navigation"
    menu_label = "Abrir menú" if es else "Open menu"
    locale = "EN" if es else "ES"
    hreflang = "en" if es else "es"
    switch_label = "View in English" if es else "Ver en español"
    theme_label = "Modo oscuro" if es else "Dark mode"
    return (
        '<header class="global-nav" data-global-nav>\n'
        # Runs before the page paints, so the saved light/dark choice never flashes.
        f'  <script>{THEME_INIT}</script>\n'
        '  <div class="global-nav__badge">\n'
        f'    <a class="global-nav__logo" href="{"/" if es else "/index-en.html"}">Matías Gaglio</a>\n'
        f'    <button class="global-nav__toggle" type="button" aria-controls="global-menu" aria-expanded="false" aria-label="{menu_label}" data-global-nav-toggle><span></span><span></span><span></span></button>\n'
        f'    <nav class="global-nav__menu" id="global-menu" aria-label="{nav_label}" data-global-nav-menu><ul>{links}<li class="global-nav__theme"><button type="button" data-theme-toggle><span aria-hidden="true">◐</span> <span data-theme-label>{theme_label}</span></button></li><li class="global-nav__locale"><a href="{switch_href}" hreflang="{hreflang}" aria-label="{switch_label}">{locale}</a></li></ul></nav>\n'
        '  </div>\n'
        '</header>\n'
    )
