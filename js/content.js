// ============================================
// Dynamic portfolio content
// Loads About text, Skills, Experience and Projects from the database
// (read-only, public) and renders them with the site's existing classes,
// so the original design, hover effects and scroll animations still apply.
// Hero, profile picture and Get In Touch stay static in index.html.
// ============================================
(function () {
    'use strict';

    const config = window.PORTFOLIO_CONFIG || {};
    const REQUEST_TIMEOUT_MS = 10000;

    const SKILL_CATEGORIES = [
        { key: 'languages', title: 'Languages' },
        { key: 'tools', title: 'Frameworks & Tools' },
        { key: 'coursework', title: 'Relevant Coursework', gridClass: 'focus-areas', itemClass: 'focus-item' }
    ];

    // ---------- helpers ----------

    // Build DOM nodes without innerHTML so stored text can never inject markup.
    function el(tag, attrs, children) {
        const node = document.createElement(tag);
        Object.entries(attrs || {}).forEach(([key, value]) => {
            if (value === null || value === undefined || value === false) return;
            if (key === 'className') node.className = value;
            else if (key === 'text') node.textContent = value;
            else node.setAttribute(key, value === true ? '' : value);
        });
        (children || []).forEach(child => {
            if (child === null || child === undefined) return;
            node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
        });
        return node;
    }

    // Only allow http(s) links and the repo's own assets/ folder.
    function safeUrl(url, { allowAssets = true } = {}) {
        if (!url || typeof url !== 'string') return null;
        const trimmed = url.trim();
        if (/^https?:\/\//i.test(trimmed)) return trimmed;
        if (allowAssets && /^assets\/[A-Za-z0-9._/-]+$/.test(trimmed) && !trimmed.includes('..')) return trimmed;
        return null;
    }

    // Images that fail to load are removed instead of showing a broken icon.
    function removeOnError(img, containerToRemove) {
        img.addEventListener('error', () => (containerToRemove || img).remove(), { once: true });
        return img;
    }

    async function fetchTable(path) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
        try {
            const response = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
                headers: { apikey: config.supabaseAnonKey, Accept: 'application/json' },
                signal: controller.signal
            });
            if (!response.ok) throw new Error(`Request failed (${response.status})`);
            return await response.json();
        } finally {
            clearTimeout(timer);
        }
    }

    function setStatus(container, message) {
        container.replaceChildren(el('p', { className: 'content-status', role: 'status', text: message }));
    }

    function finish(container, animated) {
        container.removeAttribute('aria-busy');
        if (animated && animated.length && typeof window.animateOnScroll === 'function') {
            window.animateOnScroll(animated);
        }
    }

    // Plain text -> paragraphs. Blank line = new paragraph, **text** = bold.
    function formattedParagraph(text, className) {
        const p = el('p', { className });
        text.split(/(\*\*[^*]+?\*\*)/g).forEach(part => {
            if (/^\*\*[^*]+\*\*$/.test(part)) p.appendChild(el('strong', { text: part.slice(2, -2) }));
            else if (part) p.appendChild(document.createTextNode(part));
        });
        return p;
    }

    const ERROR_MESSAGE = 'This section couldn’t be loaded right now. Please refresh the page to try again.';

    // ---------- renderers ----------

    function renderAbout(rows) {
        const container = document.getElementById('aboutText');
        if (!container) return;
        const text = rows && rows[0] && rows[0].description;
        if (!text) {
            container.replaceChildren();
            return finish(container);
        }
        const paragraphs = text.split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
        container.replaceChildren(...paragraphs.map((p, i) => formattedParagraph(p, i === 0 ? 'about-intro' : null)));
        finish(container);
    }

    function renderSkills(rows) {
        const container = document.getElementById('skillsWrapper');
        if (!container) return;
        const items = [];
        const categories = SKILL_CATEGORIES.map(category => {
            const skills = rows.filter(skill => skill.category === category.key);
            if (!skills.length) return null;
            const grid = el('div', { className: ['skills-grid', category.gridClass].filter(Boolean).join(' ') },
                skills.map(skill => {
                    const item = el('div', { className: ['skill-item', category.itemClass].filter(Boolean).join(' '), text: skill.name });
                    items.push(item);
                    return item;
                }));
            return el('div', { className: 'skills-category' }, [
                el('h3', { className: 'skills-category-title', text: category.title }),
                grid
            ]);
        }).filter(Boolean);

        if (!categories.length) setStatus(container, 'Skills coming soon.');
        else container.replaceChildren(...categories);
        finish(container, items);
    }

    function renderExperience(rows) {
        const container = document.getElementById('experienceList');
        if (!container) return;
        if (!rows.length) {
            container.replaceChildren();
            return finish(container);
        }
        container.replaceChildren(...rows.map(exp => {
            const logoUrl = safeUrl(exp.company_logo_url);
            const logo = logoUrl
                ? removeOnError(el('img', { className: 'cnl-logo', src: logoUrl, alt: `${exp.company_title} logo`, loading: 'lazy' }))
                : null;
            const highlights = exp.description.split(/\n+/).map(line => line.trim()).filter(Boolean)
                .map(line => el('p', { text: line }));
            return el('div', { className: 'cnl-experience' }, [
                el('h3', { className: 'skills-category-title', text: exp.company_title }),
                el('p', { className: 'experience-position', text: exp.position }),
                logo,
                el('div', { className: 'cnl-highlights' }, highlights)
            ]);
        }));
        finish(container);
    }

    const DOWNLOAD_ICON = () => {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        [['width', '20'], ['height', '20'], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2'], ['aria-hidden', 'true']]
            .forEach(([k, v]) => svg.setAttribute(k, v));
        [['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }],
         ['polyline', { points: '7 10 12 15 17 10' }],
         ['line', { x1: '12', y1: '15', x2: '12', y2: '3' }]].forEach(([tag, attrs]) => {
            const child = document.createElementNS(ns, tag);
            Object.entries(attrs).forEach(([k, v]) => child.setAttribute(k, v));
            svg.appendChild(child);
        });
        return svg;
    };

    function renderProjects(rows) {
        const container = document.getElementById('projectsGrid');
        if (!container) return;
        if (!rows.length) {
            setStatus(container, 'Projects coming soon.');
            return finish(container);
        }
        const cards = rows.map(project => {
            const bannerUrl = safeUrl(project.banner_url);
            const repoUrl = safeUrl(project.repository_url, { allowAssets: false });
            const reportUrl = safeUrl(project.report_url);

            let imageBlock = null;
            if (bannerUrl) {
                imageBlock = el('div', { className: 'project-image' });
                imageBlock.appendChild(removeOnError(
                    el('img', { src: bannerUrl, alt: project.title, loading: 'lazy' }), imageBlock));
            }

            const tech = (project.technologies || []).filter(Boolean);
            const links = [];
            if (repoUrl) {
                const label = /github\.com/i.test(repoUrl) ? 'View on GitHub' : 'View Repository';
                links.push(el('a', { href: repoUrl, target: '_blank', rel: 'noopener noreferrer', className: 'btn btn-outline', text: label }));
            }
            if (reportUrl) {
                links.push(el('a', { href: reportUrl, target: '_blank', rel: 'noopener noreferrer', download: true, className: 'btn btn-outline' },
                    [el('span', { text: 'Download Report' }), DOWNLOAD_ICON()]));
            }

            return el('div', { className: 'project-card' }, [
                imageBlock,
                el('div', { className: 'project-content' }, [
                    el('h3', { className: 'project-title', text: project.title }),
                    el('p', { className: 'project-description', text: project.description }),
                    tech.length ? el('div', { className: 'project-tech' }, tech.map(t => el('span', { className: 'tech-badge', text: t }))) : null,
                    links.length ? el('div', { className: 'project-links' }, links) : null
                ])
            ]);
        });
        container.replaceChildren(...cards);
        finish(container, cards);
    }

    // ---------- load ----------

    const sections = [
        { id: 'aboutText', path: 'about?select=description&id=eq.1', render: renderAbout },
        { id: 'skillsWrapper', path: 'skills?select=name,category&order=display_order.asc,id.asc', render: renderSkills },
        { id: 'experienceList', path: 'experiences?select=company_title,position,description,company_logo_url&order=display_order.asc,id.asc', render: renderExperience },
        { id: 'projectsGrid', path: 'projects?select=title,description,banner_url,repository_url,report_url,technologies&order=display_order.asc,id.asc', render: renderProjects }
    ];

    function showError(section) {
        const container = document.getElementById(section.id);
        if (!container) return;
        setStatus(container, ERROR_MESSAGE);
        container.querySelector('.content-status').classList.add('content-status--error');
        finish(container);
    }

    function load() {
        const configured = config.supabaseUrl && config.supabaseAnonKey && !/YOUR-/.test(config.supabaseUrl + config.supabaseAnonKey);
        if (!configured) {
            console.error('Portfolio content: set supabaseUrl and supabaseAnonKey in js/config.js');
            sections.forEach(showError);
            return;
        }

        Promise.allSettled(sections.map(section =>
            fetchTable(section.path)
                .then(rows => section.render(rows))
                .catch(error => {
                    console.error(`Portfolio content (${section.id}):`, error);
                    showError(section);
                })
        )).then(() => {
            // If the visitor arrived on a link like /#projects, the page height
            // just changed — scroll to the intended section again.
            const target = location.hash && location.hash.length > 1 && document.getElementById(location.hash.slice(1));
            if (target) {
                window.scrollTo({ top: target.getBoundingClientRect().top + window.pageYOffset - 80 });
            }
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load);
    else load();
})();
