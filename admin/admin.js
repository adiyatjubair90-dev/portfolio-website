// ============================================
// Admin dashboard
// Access is checked here for UX, but every write is ALSO checked by the
// database (Row-Level Security) — a non-admin can't change data even by
// calling the API directly.
// ============================================
(function () {
    'use strict';

    const { client, isAdmin } = window.AdminAuth;
    const { h, icon, setBusy, toast, openModal, confirmDialog, textField, uploadField, friendlyError } = window.AdminUI;
    const config = window.PORTFOLIO_CONFIG;

    const view = document.getElementById('view');
    let signingOut = false;
    let renderToken = 0;

    // ---------- Limits (mirror the database and storage rules) ----------
    const MB = 1024 * 1024;
    const UPLOADS = {
        logo: { bucket: 'logos', kind: 'image', maxBytes: 2 * MB, accept: ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'], extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg'] },
        banner: { bucket: 'banners', kind: 'image', maxBytes: 5 * MB, accept: ['image/png', 'image/jpeg', 'image/webp'], extensions: ['png', 'jpg', 'jpeg', 'webp'] },
        report: { bucket: 'reports', kind: 'pdf', maxBytes: 20 * MB, accept: ['application/pdf'], extensions: ['pdf'] }
    };
    const SKILL_CATEGORIES = [
        { key: 'languages', title: 'Languages' },
        { key: 'tools', title: 'Frameworks & Tools' },
        { key: 'coursework', title: 'Relevant Coursework' }
    ];

    // ---------- Auth guard ----------
    async function guard() {
        try {
            const { data } = await client.auth.getSession();
            if (!data.session) return location.replace('login.html');
            if (!(await isAdmin())) {
                await client.auth.signOut();
                return location.replace('login.html?reason=unauthorized');
            }
            document.getElementById('sidebarUser').textContent = data.session.user.email || '';
            document.getElementById('authGate').hidden = true;
            document.getElementById('adminShell').hidden = false;
            route();
        } catch (error) {
            console.error(error);
            document.querySelector('#authGate span').textContent = 'Could not verify access. Check your connection and refresh.';
            document.querySelector('#authGate .spinner').hidden = true;
        }
    }

    client.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT' && !signingOut) location.replace('login.html?reason=expired');
    });

    document.getElementById('logoutButton').addEventListener('click', async () => {
        signingOut = true;
        await client.auth.signOut().catch(() => {});
        location.replace('login.html');
    });

    // ---------- Mobile sidebar ----------
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    const menuButton = document.getElementById('menuButton');
    function setSidebar(open) {
        sidebar.classList.toggle('open', open);
        overlay.hidden = !open;
        menuButton.setAttribute('aria-expanded', String(open));
    }
    menuButton.addEventListener('click', () => setSidebar(!sidebar.classList.contains('open')));
    overlay.addEventListener('click', () => setSidebar(false));

    // ---------- Router ----------
    const ROUTES = { dashboard: renderDashboard, about: renderAbout, skills: renderSkills, experience: renderExperience, projects: renderProjects };

    function route() {
        const name = location.hash.slice(1);
        const key = ROUTES[name] ? name : 'dashboard';
        document.querySelectorAll('.nav-item[data-route]').forEach(link => {
            const active = link.dataset.route === key;
            link.classList.toggle('active', active);
            if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
        });
        setSidebar(false);
        const token = ++renderToken;
        view.replaceChildren();
        ROUTES[key](token);
        window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', route);

    const isCurrent = (token) => token === renderToken;

    function pageHeader(title, subtitle, action) {
        return h('div', { className: 'page-header' }, [
            h('div', {}, [h('h1', { text: title }), subtitle ? h('p', { text: subtitle }) : null]),
            action || null
        ]);
    }
    const loadingRow = (text) => h('div', { className: 'loading-row' }, [h('span', { className: 'spinner', 'aria-hidden': 'true' }), text || 'Loading…']);
    const errorRow = (error) => h('div', { className: 'empty-row', role: 'alert', text: `Couldn't load this data: ${friendlyError(error)}` });

    // ---------- Data helpers ----------
    // Supabase returns zero rows (not an error) when RLS blocks an update or
    // delete, so treat "nothing changed" as a failure.
    async function mutate(query) {
        const { data, error } = await query.select();
        if (error) throw error;
        if (!data || data.length === 0) {
            const err = new Error('Not saved');
            err.userMessage = 'Nothing was saved — you may not be authorized or the item no longer exists. Try refreshing.';
            throw err;
        }
        return data[0];
    }

    function previewUrl(url) {
        if (!url) return null;
        return /^https?:\/\//i.test(url) ? url : `../${url}`;
    }

    function storagePath(url, bucket) {
        const prefix = `${config.supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/${bucket}/`;
        return url && url.startsWith(prefix) ? decodeURIComponent(url.slice(prefix.length).split('?')[0]) : null;
    }

    async function uploadFile(spec, file) {
        const ext = (file.name.split('.').pop() || '').toLowerCase();
        const path = `${crypto.randomUUID()}.${ext}`;
        const { error } = await client.storage.from(spec.bucket).upload(path, file, {
            contentType: file.type, cacheControl: '31536000', upsert: false
        });
        if (error) {
            error.userMessage = `Upload failed: ${friendlyError(error)}`;
            throw error;
        }
        return client.storage.from(spec.bucket).getPublicUrl(path).data.publicUrl;
    }

    // Files in the repo's assets/ folder aren't in storage, so they're left alone.
    async function deleteStoredFile(spec, url) {
        const path = storagePath(url, spec.bucket);
        if (!path) return;
        const { error } = await client.storage.from(spec.bucket).remove([path]);
        if (error) console.warn('Could not remove old file', path, error);
    }

    // Upload new files, write the row, then clean up replaced files.
    // If the database write fails, freshly uploaded files are removed again.
    async function saveWithFiles(fileFields, writeRow) {
        const uploaded = [];
        const toDelete = [];
        const urls = {};
        try {
            for (const [column, { field, spec }] of Object.entries(fileFields)) {
                const { file, removed, currentUrl } = field.state;
                if (file) {
                    urls[column] = await uploadFile(spec, file);
                    uploaded.push([spec, urls[column]]);
                    if (currentUrl) toDelete.push([spec, currentUrl]);
                } else if (removed) {
                    urls[column] = null;
                    if (currentUrl) toDelete.push([spec, currentUrl]);
                } else {
                    urls[column] = currentUrl || null;
                }
            }
            const row = await writeRow(urls);
            await Promise.all(toDelete.map(([spec, url]) => deleteStoredFile(spec, url)));
            return row;
        } catch (error) {
            await Promise.all(uploaded.map(([spec, url]) => deleteStoredFile(spec, url)));
            throw error;
        }
    }

    function cleanLine(value) {
        return value.replace(/[ \t]+/g, ' ').trim();
    }

    // =====================================================================
    // Dashboard
    // =====================================================================
    async function renderDashboard(token) {
        const stats = [
            { label: 'Skills', table: 'skills', route: 'skills' },
            { label: 'Experiences', table: 'experiences', route: 'experience' },
            { label: 'Featured Projects', table: 'projects', route: 'projects' }
        ];
        const values = stats.map(() => h('div', { className: 'stat-value', text: '–' }));
        view.append(
            pageHeader('Dashboard', 'An overview of your portfolio content.'),
            h('div', { className: 'stats' }, stats.map((stat, i) =>
                h('a', { className: 'stat-card', href: `#${stat.route}` }, [
                    h('div', { className: 'stat-label', text: `Total ${stat.label.toLowerCase()}` }),
                    values[i],
                    h('div', { className: 'stat-link', text: `Manage ${stat.label.toLowerCase()} →` })
                ]))),
            h('p', { className: 'dashboard-note', text: 'Changes you save here appear on the public portfolio immediately. The hero section, profile picture and contact section are fixed and not editable here.' })
        );

        const results = await Promise.all(stats.map(stat =>
            client.from(stat.table).select('id', { count: 'exact', head: true })));
        if (!isCurrent(token)) return;
        results.forEach(({ count, error }, i) => {
            values[i].textContent = error ? '!' : String(count ?? 0);
            if (error) values[i].title = friendlyError(error);
        });
        if (results.some(r => r.error)) toast('Some counts could not be loaded.', 'error');
    }

    // =====================================================================
    // About Me
    // =====================================================================
    async function renderAbout(token) {
        const panel = h('div', { className: 'panel' }, loadingRow());
        view.append(pageHeader('About Me', 'Edit the text of your About Me section. Your profile picture and layout stay the same.'), panel);

        const { data, error } = await client.from('about').select('description, updated_at').eq('id', 1).maybeSingle();
        if (!isCurrent(token)) return;
        if (error) return panel.replaceChildren(errorRow(error));

        const field = textField({
            label: 'About Me text', name: 'about', value: data ? data.description : '', required: true, multiline: true, rows: 12, maxLength: 5000,
            hint: 'Leave a blank line between paragraphs. Wrap words in **double asterisks** to make them bold (shown in blue on the site).'
        });
        const updated = h('span', { className: 'hint' });
        const showUpdated = (iso) => { updated.textContent = iso ? `Last saved ${new Date(iso).toLocaleString()}` : ''; };
        showUpdated(data && data.updated_at);
        const saveButton = h('button', { type: 'submit', className: 'btn btn-primary', text: 'Save Changes' });

        const form = h('form', { novalidate: true }, [
            field.wrapper,
            h('div', { className: 'panel-actions', style: 'align-items:center;justify-content:space-between' }, [updated, saveButton])
        ]);
        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            const text = field.input.value.trim();
            if (!text) return field.setError('About Me text cannot be empty.');
            setBusy(saveButton, true);
            try {
                const row = await mutate(client.from('about').update({ description: text }).eq('id', 1));
                field.input.value = row.description;
                showUpdated(row.updated_at);
                toast('About Me updated.');
            } catch (err) {
                console.error(err);
                toast(err.userMessage || friendlyError(err), 'error');
            } finally {
                setBusy(saveButton, false);
            }
        });
        panel.replaceChildren(form);
    }

    // =====================================================================
    // Skills
    // =====================================================================
    async function renderSkills(token) {
        const nameField = textField({ label: 'Skill name', name: 'skill', required: true, maxLength: 80, placeholder: 'e.g. React' });
        const categorySelect = h('select', { className: 'select', id: 'skillCategory', name: 'category' },
            SKILL_CATEGORIES.map(c => h('option', { value: c.key, text: c.title })));
        const addButton = h('button', { type: 'submit', className: 'btn btn-primary', style: 'margin-top:1.6rem' }, [icon('plus'), 'Add Skill']);
        const addForm = h('form', { className: 'skill-add-form', novalidate: true }, [
            nameField.wrapper,
            h('div', { className: 'field' }, [h('label', { for: 'skillCategory', text: 'Group' }), categorySelect]),
            addButton
        ]);
        const listPanel = h('div', { className: 'panel' }, loadingRow());
        view.append(
            pageHeader('Skills', 'Add or remove the skill tags shown on your portfolio.'),
            h('div', { className: 'panel' }, [h('h2', { text: 'Add a skill' }), addForm]),
            listPanel
        );

        let skills = [];
        const { data, error } = await client.from('skills').select('id, name, category').order('display_order').order('id');
        if (!isCurrent(token)) return;
        if (error) return listPanel.replaceChildren(errorRow(error));
        skills = data;

        function renderList() {
            listPanel.replaceChildren(h('h2', { text: `All skills (${skills.length})` }), ...SKILL_CATEGORIES.map(category => {
                const items = skills.filter(s => s.category === category.key);
                return h('div', { className: 'skill-group' }, [
                    h('h3', {}, [category.title, h('span', { className: 'count', text: ` · ${items.length}` })]),
                    h('div', { className: 'tag-list' }, items.length ? items.map(skill =>
                        h('span', { className: 'tag' }, [
                            skill.name,
                            h('button', {
                                type: 'button', className: 'tag-remove', 'aria-label': `Remove ${skill.name}`, title: 'Remove',
                                onClick: () => removeSkill(skill)
                            }, icon('x'))
                        ])) : h('span', { className: 'tag-empty', text: 'No skills in this group yet.' }))
                ]);
            }));
        }

        async function removeSkill(skill) {
            const removed = await confirmDialog({
                title: 'Remove skill?',
                message: `"${skill.name}" will be removed from your portfolio.`,
                confirmLabel: 'Remove',
                busyLabel: 'Removing…',
                onConfirm: () => mutate(client.from('skills').delete().eq('id', skill.id))
            });
            if (removed) {
                skills = skills.filter(s => s.id !== skill.id);
                renderList();
                toast(`Removed "${skill.name}".`);
            }
        }

        addForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            const name = cleanLine(nameField.input.value);
            if (!name) return nameField.setError('Enter a skill name.');
            const existing = skills.find(s => s.name.toLowerCase() === name.toLowerCase());
            if (existing) {
                const group = SKILL_CATEGORIES.find(c => c.key === existing.category).title;
                return nameField.setError(`"${existing.name}" is already in ${group}.`);
            }
            setBusy(addButton, true, 'Adding…');
            try {
                const { data: row, error: err } = await client.from('skills')
                    .insert({ name, category: categorySelect.value }).select('id, name, category').single();
                if (err) throw err;
                skills.push(row);
                renderList();
                nameField.input.value = '';
                nameField.input.focus();
                toast(`Added "${row.name}".`);
            } catch (err) {
                console.error(err);
                if (err.code === '23505') nameField.setError('That skill already exists.');
                else toast(friendlyError(err), 'error');
            } finally {
                setBusy(addButton, false);
            }
        });

        renderList();
    }

    // =====================================================================
    // Experience
    // =====================================================================
    async function renderExperience(token) {
        const addButton = h('button', { type: 'button', className: 'btn btn-primary' }, [icon('plus'), 'Add Experience']);
        const list = h('div', { className: 'item-list' }, loadingRow());
        view.append(pageHeader('Experience', 'Each line of the description appears as its own point on the site.', addButton), list);

        let items = [];
        const { data, error } = await client.from('experiences').select('*').order('display_order').order('id');
        if (!isCurrent(token)) return;
        if (error) return list.replaceChildren(errorRow(error));
        items = data;

        function renderList() {
            if (!items.length) {
                list.replaceChildren(h('div', { className: 'panel empty-row', text: 'No experience yet. Click "Add Experience" to create one.' }));
                return;
            }
            list.replaceChildren(...items.map(exp => {
                const media = h('div', { className: 'item-media' });
                if (exp.company_logo_url) {
                    const img = h('img', { src: previewUrl(exp.company_logo_url), alt: `${exp.company_title} logo` });
                    img.addEventListener('error', () => img.replaceWith('Logo unavailable'), { once: true });
                    media.appendChild(img);
                } else media.textContent = 'No logo';
                return h('article', { className: 'item-card row' }, [
                    media,
                    h('div', { className: 'item-body' }, [
                        h('div', { className: 'item-title', text: exp.company_title }),
                        h('div', { className: 'item-sub', text: exp.position }),
                        h('div', { className: 'item-desc', text: exp.description })
                    ]),
                    h('div', { className: 'item-actions' }, [
                        h('button', { type: 'button', className: 'btn btn-secondary btn-sm', onClick: () => openEditor(exp) }, [icon('edit'), 'Edit']),
                        h('button', { type: 'button', className: 'btn btn-ghost-danger btn-sm', onClick: () => remove(exp) }, [icon('trash'), 'Delete'])
                    ])
                ]);
            }));
        }

        function openEditor(existing) {
            const company = textField({ label: 'Company Title', name: 'company', value: existing && existing.company_title, required: true, maxLength: 120 });
            const position = textField({ label: 'Position', name: 'position', value: existing && existing.position, required: true, maxLength: 120 });
            const description = textField({
                label: 'Description', name: 'description', value: existing && existing.description, required: true, multiline: true, rows: 7, maxLength: 5000,
                hint: 'Put each point on its own line.'
            });
            const logo = uploadField({ label: 'Company Logo', ...UPLOADS.logo, currentUrl: existing && existing.company_logo_url, resolveUrl: previewUrl });

            openModal({
                title: existing ? 'Edit Experience' : 'Add Experience',
                submitLabel: 'Save Experience',
                content: [company.wrapper, position.wrapper, description.wrapper, logo.wrapper],
                onSubmit: async () => {
                    const values = { company_title: cleanLine(company.input.value), position: cleanLine(position.input.value), description: description.input.value.trim() };
                    let valid = true;
                    if (!values.company_title) { company.setError('Company title is required.'); valid = false; }
                    if (!values.position) { position.setError('Position is required.'); valid = false; }
                    if (!values.description) { description.setError('Description is required.'); valid = false; }
                    if (!valid) return false;

                    const row = await saveWithFiles({ company_logo_url: { field: logo, spec: UPLOADS.logo } }, (urls) => {
                        const payload = { ...values, ...urls };
                        return existing
                            ? mutate(client.from('experiences').update(payload).eq('id', existing.id))
                            : mutate(client.from('experiences').insert(payload));
                    });
                    if (existing) items = items.map(item => (item.id === row.id ? row : item));
                    else items.push(row);
                    renderList();
                    toast(existing ? 'Experience updated.' : 'Experience added.');
                }
            });
        }

        async function remove(exp) {
            const removed = await confirmDialog({
                title: 'Delete experience?',
                message: `"${exp.company_title}" will be permanently removed from your portfolio.`,
                onConfirm: async () => {
                    await mutate(client.from('experiences').delete().eq('id', exp.id));
                    await deleteStoredFile(UPLOADS.logo, exp.company_logo_url);
                }
            });
            if (removed) {
                items = items.filter(item => item.id !== exp.id);
                renderList();
                toast('Experience deleted.');
            }
        }

        addButton.addEventListener('click', () => openEditor(null));
        renderList();
    }

    // =====================================================================
    // Featured Projects
    // =====================================================================
    function normalizeRepoUrl(value) {
        let url = value.trim();
        if (!url) return { url: null };
        if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) url = `https://${url}`;
        try {
            const parsed = new URL(url);
            if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname.includes('.')) throw new Error('bad');
            return { url: parsed.href };
        } catch {
            return { error: 'Enter a valid web address, e.g. https://github.com/you/project' };
        }
    }

    function parseTechnologies(value) {
        const seen = new Set();
        return value.split(',').map(cleanLine).filter(t => {
            const key = t.toLowerCase();
            if (!t || seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }

    async function renderProjects(token) {
        const addButton = h('button', { type: 'button', className: 'btn btn-primary' }, [icon('plus'), 'Add Project']);
        const list = h('div', { className: 'item-list projects' }, loadingRow());
        view.append(pageHeader('Featured Projects', 'Projects appear on your portfolio in the order shown here.', addButton), list);

        let items = [];
        const { data, error } = await client.from('projects').select('*').order('display_order').order('id');
        if (!isCurrent(token)) return;
        if (error) return list.replaceChildren(errorRow(error));
        items = data;

        function renderList() {
            if (!items.length) {
                list.replaceChildren(h('div', { className: 'panel empty-row', style: 'grid-column:1/-1', text: 'No projects yet. Click "Add Project" to create one.' }));
                return;
            }
            list.replaceChildren(...items.map(project => {
                const media = h('div', { className: 'item-media' });
                if (project.banner_url) {
                    const img = h('img', { src: previewUrl(project.banner_url), alt: '' });
                    img.addEventListener('error', () => img.replaceWith('Banner unavailable'), { once: true });
                    media.appendChild(img);
                } else media.textContent = 'No banner';
                const chips = [];
                if (project.repository_url) chips.push(h('span', { className: 'chip yes' }, [icon('link'), 'Repository']));
                if (project.report_url) chips.push(h('span', { className: 'chip yes' }, [icon('file'), 'Report']));
                (project.technologies || []).slice(0, 4).forEach(t => chips.push(h('span', { className: 'chip', text: t })));
                if ((project.technologies || []).length > 4) chips.push(h('span', { className: 'chip', text: `+${project.technologies.length - 4}` }));
                return h('article', { className: 'item-card' }, [
                    media,
                    h('div', { className: 'item-body' }, [
                        h('div', { className: 'item-title', text: project.title }),
                        h('div', { className: 'item-desc', text: project.description }),
                        chips.length ? h('div', { className: 'item-meta' }, chips) : null
                    ]),
                    h('div', { className: 'item-actions' }, [
                        h('button', { type: 'button', className: 'btn btn-secondary btn-sm', onClick: () => openEditor(project) }, [icon('edit'), 'Edit']),
                        h('button', { type: 'button', className: 'btn btn-ghost-danger btn-sm', onClick: () => remove(project) }, [icon('trash'), 'Delete'])
                    ])
                ]);
            }));
        }

        function openEditor(existing) {
            const title = textField({ label: 'Project Title', name: 'title', value: existing && existing.title, required: true, maxLength: 150 });
            const description = textField({ label: 'Description', name: 'description', value: existing && existing.description, required: true, multiline: true, rows: 6, maxLength: 5000 });
            const banner = uploadField({ label: 'Project Banner', ...UPLOADS.banner, currentUrl: existing && existing.banner_url, resolveUrl: previewUrl });
            const repo = textField({ label: 'Project Directory / Repository URL', name: 'repo', type: 'url', value: existing && existing.repository_url, maxLength: 500, placeholder: 'https://github.com/…' });
            const report = uploadField({ label: 'Project Report', ...UPLOADS.report, currentUrl: existing && existing.report_url, resolveUrl: previewUrl });
            const tech = textField({
                label: 'Technologies', name: 'tech', value: existing ? (existing.technologies || []).join(', ') : '', maxLength: 800,
                placeholder: 'e.g. Arduino, C/C++, AutoCAD', hint: 'Comma-separated. Shown as badges on the project card.'
            });

            openModal({
                title: existing ? 'Edit Project' : 'Add Project',
                submitLabel: 'Save Project',
                content: [title.wrapper, description.wrapper, banner.wrapper, repo.wrapper, report.wrapper, tech.wrapper],
                onSubmit: async () => {
                    const values = { title: cleanLine(title.input.value), description: description.input.value.trim() };
                    const repoResult = normalizeRepoUrl(repo.input.value);
                    const technologies = parseTechnologies(tech.input.value);
                    let valid = true;
                    if (!values.title) { title.setError('Project title is required.'); valid = false; }
                    if (!values.description) { description.setError('Description is required.'); valid = false; }
                    if (repoResult.error) { repo.setError(repoResult.error); valid = false; }
                    if (technologies.length > 20) { tech.setError('Use 20 technologies or fewer.'); valid = false; }
                    if (technologies.some(t => t.length > 40)) { tech.setError('Each technology must be 40 characters or fewer.'); valid = false; }
                    if (!valid) return false;

                    const row = await saveWithFiles({
                        banner_url: { field: banner, spec: UPLOADS.banner },
                        report_url: { field: report, spec: UPLOADS.report }
                    }, (urls) => {
                        const payload = { ...values, repository_url: repoResult.url, technologies, ...urls };
                        return existing
                            ? mutate(client.from('projects').update(payload).eq('id', existing.id))
                            : mutate(client.from('projects').insert(payload));
                    });
                    if (existing) items = items.map(item => (item.id === row.id ? row : item));
                    else items.push(row);
                    renderList();
                    toast(existing ? 'Project updated.' : 'Project added.');
                }
            });
        }

        async function remove(project) {
            const removed = await confirmDialog({
                title: 'Delete project?',
                message: `"${project.title}" will be permanently removed from your portfolio, along with its uploaded banner and report.`,
                onConfirm: async () => {
                    await mutate(client.from('projects').delete().eq('id', project.id));
                    await Promise.all([
                        deleteStoredFile(UPLOADS.banner, project.banner_url),
                        deleteStoredFile(UPLOADS.report, project.report_url)
                    ]);
                }
            });
            if (removed) {
                items = items.filter(item => item.id !== project.id);
                renderList();
                toast('Project deleted.');
            }
        }

        addButton.addEventListener('click', () => openEditor(null));
        renderList();
    }

    guard();
})();
