// ============================================
// Reusable admin UI components: DOM helper, icons, toasts, modal,
// confirm dialog, form fields and file-upload field.
// All text is set via textContent — never innerHTML with user data.
// ============================================
(function () {
    'use strict';

    // ---------- DOM helper ----------
    function h(tag, attrs, children) {
        const node = document.createElement(tag);
        Object.entries(attrs || {}).forEach(([key, value]) => {
            if (value === null || value === undefined || value === false) return;
            if (key === 'className') node.className = value;
            else if (key === 'text') node.textContent = value;
            else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
            else if (key === 'dataset') Object.assign(node.dataset, value);
            else node.setAttribute(key, value === true ? '' : value);
        });
        [].concat(children || []).forEach(child => {
            if (child === null || child === undefined || child === false) return;
            node.appendChild(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child);
        });
        return node;
    }

    // ---------- Icons (static markup, no user data) ----------
    const ICON_PATHS = {
        x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
        check: '<polyline points="20 6 9 17 4 12"/>',
        alert: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
        plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
        edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
        trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
        image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
        file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
        link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>'
    };
    function icon(name) {
        const span = document.createElement('span');
        span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name]}</svg>`;
        return span.firstChild;
    }

    // ---------- Busy state for buttons ----------
    function setBusy(button, busy, busyLabel) {
        if (busy) {
            button.dataset.label = button.dataset.label || button.textContent.trim();
            button.disabled = true;
            button.replaceChildren(h('span', { className: 'spinner', 'aria-hidden': 'true' }), busyLabel || 'Saving…');
        } else {
            button.disabled = false;
            if (button.dataset.label) button.replaceChildren(button.dataset.label);
            delete button.dataset.label;
        }
    }

    // ---------- Toasts ----------
    function toast(message, type) {
        const container = document.getElementById('toasts');
        const node = h('div', { className: `toast ${type === 'error' ? 'error' : ''}`, role: type === 'error' ? 'alert' : 'status' },
            [icon(type === 'error' ? 'alert' : 'check'), h('span', { text: message })]);
        container.appendChild(node);
        setTimeout(() => {
            node.classList.add('leaving');
            setTimeout(() => node.remove(), 250);
        }, type === 'error' ? 6000 : 3500);
    }

    // ---------- Modal ----------
    // onSubmit may return false (or throw) to keep the modal open.
    function openModal({ title, content, submitLabel = 'Save', busyLabel = 'Saving…', submitClass = 'btn-primary', size, onSubmit }) {
        const previouslyFocused = document.activeElement;
        const titleId = `modal-title-${Date.now()}`;
        const submitButton = h('button', { type: 'submit', className: `btn ${submitClass}`, text: submitLabel });
        const cancelButton = h('button', { type: 'button', className: 'btn btn-secondary', text: 'Cancel' });
        const closeButton = h('button', { type: 'button', className: 'modal-close', 'aria-label': 'Close' }, icon('x'));
        let saving = false;

        const form = h('form', { className: `modal ${size === 'sm' ? 'modal-sm' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, novalidate: true }, [
            h('div', { className: 'modal-header' }, [h('h2', { id: titleId, text: title }), closeButton]),
            h('div', { className: 'modal-body' }, content),
            h('div', { className: 'modal-footer' }, [cancelButton, submitButton])
        ]);
        const backdrop = h('div', { className: 'modal-backdrop' }, form);

        function close() {
            if (saving) return;
            document.removeEventListener('keydown', onKey);
            backdrop.remove();
            document.body.style.overflow = '';
            if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
        }

        function onKey(event) {
            if (event.key === 'Escape') close();
            if (event.key === 'Tab') {
                const focusable = [...form.querySelectorAll('button, [href], input, select, textarea')].filter(el => !el.disabled && el.offsetParent !== null);
                if (!focusable.length) return;
                const first = focusable[0], last = focusable[focusable.length - 1];
                if (event.shiftKey && document.activeElement === first) { last.focus(); event.preventDefault(); }
                else if (!event.shiftKey && document.activeElement === last) { first.focus(); event.preventDefault(); }
            }
        }

        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (saving) return;
            saving = true;
            setBusy(submitButton, true, busyLabel);
            cancelButton.disabled = closeButton.disabled = true;
            let keepOpen = false;
            try {
                keepOpen = (await onSubmit()) === false;
            } catch (error) {
                keepOpen = true;
                console.error(error);
                toast(error.userMessage || friendlyError(error), 'error');
            } finally {
                saving = false;
                setBusy(submitButton, false);
                cancelButton.disabled = closeButton.disabled = false;
            }
            if (!keepOpen) close();
        });
        cancelButton.addEventListener('click', close);
        closeButton.addEventListener('click', close);
        backdrop.addEventListener('mousedown', (event) => { if (event.target === backdrop) close(); });
        document.addEventListener('keydown', onKey);

        document.body.appendChild(backdrop);
        document.body.style.overflow = 'hidden';
        const firstInput = form.querySelector('input:not([type=file]), textarea, select');
        (firstInput || submitButton).focus();
        return { close, form };
    }

    // Confirmation prompt; resolves true only after onConfirm succeeds.
    function confirmDialog({ title, message, confirmLabel = 'Delete', busyLabel = 'Deleting…', onConfirm }) {
        return new Promise(resolve => {
            let done = false;
            const modal = openModal({
                title,
                size: 'sm',
                content: h('p', { className: 'confirm-text', text: message }),
                submitLabel: confirmLabel,
                busyLabel,
                submitClass: 'btn-danger',
                onSubmit: async () => {
                    await onConfirm();
                    done = true;
                }
            });
            // Resolve once the modal leaves the DOM (confirmed or cancelled).
            const observer = new MutationObserver(() => {
                if (!document.body.contains(modal.form)) {
                    observer.disconnect();
                    resolve(done);
                }
            });
            observer.observe(document.body, { childList: true });
            modal.form.querySelector('.btn-danger').focus();
        });
    }

    // ---------- Form fields ----------
    let fieldCounter = 0;
    function textField({ label, name, value = '', required = false, multiline = false, rows = 5, type = 'text', maxLength, hint, placeholder }) {
        const id = `f-${name}-${++fieldCounter}`;
        const input = multiline
            ? h('textarea', { className: 'textarea', id, name, rows, maxlength: maxLength, placeholder })
            : h('input', { className: 'input', id, name, type, maxlength: maxLength, placeholder, autocomplete: 'off' });
        input.value = value || '';
        if (required) input.required = true;
        const errorText = h('div', { className: 'error-text', id: `${id}-error`, 'aria-live': 'polite' });
        input.setAttribute('aria-describedby', `${id}-error`);
        const counter = maxLength && multiline ? h('div', { className: 'char-count' }) : null;
        const updateCount = () => { if (counter) counter.textContent = `${input.value.length} / ${maxLength}`; };
        input.addEventListener('input', () => { updateCount(); setError(''); });
        updateCount();

        const wrapper = h('div', { className: 'field' }, [
            h('label', { for: id }, [label, required ? null : h('span', { className: 'optional', text: ' (optional)' })]),
            input,
            hint ? h('div', { className: 'hint', text: hint }) : null,
            counter,
            errorText
        ]);
        function setError(message) {
            errorText.textContent = message || '';
            wrapper.classList.toggle('has-error', Boolean(message));
            if (message) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
        }
        return { wrapper, input, setError, value: () => input.value.trim() };
    }

    // ---------- Upload field ----------
    // kind: 'image' | 'pdf'. resolveUrl turns stored relative paths into
    // something the admin page can preview (e.g. "assets/x.png" -> "../assets/x.png").
    function uploadField({ label, kind, accept, extensions, maxBytes, currentUrl, resolveUrl, hint }) {
        const id = `u-${++fieldCounter}`;
        const state = { file: null, removed: false, currentUrl: currentUrl || null };
        let objectUrl = null;

        const fileInput = h('input', { type: 'file', id, accept: accept.join(','), className: 'sr-only' });
        const preview = h('div', { className: 'upload-preview' });
        const name = h('div', { className: 'upload-name' });
        const status = h('div', { className: 'upload-status' });
        const chooseButton = h('button', { type: 'button', className: 'btn btn-secondary btn-sm' });
        const removeButton = h('button', { type: 'button', className: 'btn btn-ghost-danger btn-sm', text: 'Remove' });
        const errorText = h('div', { className: 'error-text', 'aria-live': 'polite' });
        const box = h('div', { className: 'upload' }, [
            preview,
            h('div', { className: 'upload-info' }, [name, status]),
            h('div', { className: 'upload-buttons' }, [chooseButton, removeButton]),
            fileInput
        ]);
        const sizeText = `${Math.round(maxBytes / 1024 / 1024)} MB`;
        const wrapper = h('div', { className: 'field' }, [
            h('span', { className: 'label' }, [label, h('span', { className: 'optional', text: ' (optional)' })]),
            box,
            h('div', { className: 'hint', text: hint || `${extensions.map(e => e.toUpperCase()).join(', ')} · up to ${sizeText}` }),
            errorText
        ]);

        function fileLabel(url) {
            try { return decodeURIComponent(url.split('/').pop().split('?')[0]); } catch { return url; }
        }

        function render() {
            if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = null; }
            const hasNew = Boolean(state.file);
            const existing = !state.removed && state.currentUrl;
            preview.replaceChildren();

            if (hasNew) {
                if (kind === 'image') {
                    objectUrl = URL.createObjectURL(state.file);
                    preview.appendChild(h('img', { src: objectUrl, alt: 'Selected image preview' }));
                } else preview.appendChild(icon('file'));
                name.textContent = state.file.name;
                status.textContent = `New file · ${(state.file.size / 1024 / 1024).toFixed(2)} MB — uploads when you save`;
            } else if (existing) {
                const href = resolveUrl(state.currentUrl);
                if (kind === 'image') {
                    const img = h('img', { src: href, alt: 'Current image' });
                    img.addEventListener('error', () => img.replaceWith(icon('image')), { once: true });
                    preview.appendChild(img);
                } else preview.appendChild(icon('file'));
                name.replaceChildren(h('a', { href, target: '_blank', rel: 'noopener noreferrer', text: fileLabel(state.currentUrl) }));
                status.textContent = 'Current file';
            } else {
                preview.appendChild(icon(kind === 'image' ? 'image' : 'file'));
                name.textContent = 'No file';
                status.textContent = state.removed ? 'Will be removed when you save' : 'Click Choose or drop a file here';
            }
            chooseButton.textContent = hasNew || existing ? 'Replace' : 'Choose';
            removeButton.hidden = !(hasNew || existing);
        }

        function validateFile(file) {
            const ext = (file.name.split('.').pop() || '').toLowerCase();
            if (!accept.includes(file.type) || !extensions.includes(ext)) {
                return `Unsupported file type. Use ${extensions.map(e => e.toUpperCase()).join(', ')}.`;
            }
            if (file.size > maxBytes) return `File is too large (max ${sizeText}).`;
            if (file.size === 0) return 'File is empty.';
            return null;
        }

        function pick(file) {
            if (!file) return;
            const problem = validateFile(file);
            errorText.textContent = problem || '';
            if (problem) return;
            state.file = file;
            state.removed = false;
            render();
        }

        chooseButton.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', () => { pick(fileInput.files[0]); fileInput.value = ''; });
        removeButton.addEventListener('click', () => {
            errorText.textContent = '';
            if (state.file) state.file = null;
            else state.removed = true;
            render();
        });
        ['dragenter', 'dragover'].forEach(type => box.addEventListener(type, (e) => { e.preventDefault(); box.classList.add('dragover'); }));
        ['dragleave', 'drop'].forEach(type => box.addEventListener(type, (e) => { e.preventDefault(); box.classList.remove('dragover'); }));
        box.addEventListener('drop', (e) => pick(e.dataTransfer.files[0]));

        render();
        return { wrapper, state };
    }

    // ---------- Errors ----------
    function friendlyError(error) {
        if (!error) return 'Something went wrong.';
        if (error.code === '23505') return 'That already exists.';
        if (error.code === '23514' || error.code === '23502') return 'Some of the values were rejected by the server. Check the fields and try again.';
        if (error.code === '42501' || error.status === 401 || error.status === 403) return 'You are not authorized to do that. Try signing in again.';
        if (error.message && /fetch|network/i.test(error.message)) return 'Network error. Check your connection and try again.';
        if (error.statusCode === '413' || /exceeded the maximum allowed size/i.test(error.message || '')) return 'File is too large.';
        if (/mime type/i.test(error.message || '')) return 'That file type is not allowed.';
        return error.message || 'Something went wrong.';
    }

    window.AdminUI = { h, icon, setBusy, toast, openModal, confirmDialog, textField, uploadField, friendlyError };
})();
