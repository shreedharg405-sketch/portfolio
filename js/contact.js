// Contact Form Module - Direct Form Validation & Submission (No Google Verification Required)
'use strict';

document.addEventListener('DOMContentLoaded', () => {
    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    // Create Toast Container dynamically if it doesn't exist
    function getToastContainer() {
        let container = document.getElementById('toastContainer');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toastContainer';
            container.className = 'toast-container';
            document.body.appendChild(container);
        }
        return container;
    }

    // Export showToast helper for global UI notifications (XSS-safe textContent)
    window.showToast = function (message, type = 'success', duration = 6000) {
        const container = getToastContainer();
        const toast = document.createElement('div');
        toast.className = `toast-message toast-${type}`;

        const iconClass = type === 'success'
            ? 'fa-check-circle'
            : (type === 'warning' ? 'fa-exclamation-triangle' : 'fa-times-circle');

        const icon = document.createElement('i');
        icon.className = `fas ${iconClass} toast-icon`;

        const textSpan = document.createElement('span');
        textSpan.className = 'toast-text';
        textSpan.textContent = message;

        const closeBtn = document.createElement('button');
        closeBtn.className = 'toast-close';
        closeBtn.setAttribute('aria-label', 'Close');
        closeBtn.textContent = '\u00d7';

        toast.appendChild(icon);
        toast.appendChild(textSpan);
        toast.appendChild(closeBtn);
        container.appendChild(toast);

        requestAnimationFrame(() => {
            toast.classList.add('toast-show');
        });

        closeBtn.addEventListener('click', () => {
            toast.classList.remove('toast-show');
            setTimeout(() => toast.remove(), 300);
        });

        setTimeout(() => {
            if (toast.parentNode) {
                toast.classList.remove('toast-show');
                setTimeout(() => toast.remove(), 300);
            }
        }, duration);
    };

    const contactForm = document.getElementById('contactForm');
    const submitBtn = document.getElementById('submitBtn');
    const nameInput = document.getElementById('nameInput');
    const emailInput = document.getElementById('emailInput');
    const subjectInput = document.getElementById('subjectInput');
    const messageInput = document.getElementById('messageInput');

    if (!contactForm || !submitBtn) {
        return;
    }

    let isSubmitting = false;
    const originalSubmitBtnHTML = submitBtn.innerHTML;
    submitBtn.disabled = false;

    function setSubmitBusy(busy, label = 'Sending...') {
        if (busy) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<i class="fas fa-spinner fa-spin" aria-hidden="true"></i><span>${label}</span>`;
        } else {
            submitBtn.innerHTML = originalSubmitBtnHTML;
            submitBtn.disabled = false;
        }
    }

    function clearFieldErrors() {
        [nameInput, emailInput, subjectInput, messageInput].forEach((el) => {
            if (el) el.classList.remove('is-invalid');
        });
    }

    function readFormFields() {
        return {
            name: (nameInput ? nameInput.value : '').trim(),
            email: (emailInput ? emailInput.value : '').trim(),
            subject: (subjectInput ? subjectInput.value : '').trim(),
            message: (messageInput ? messageInput.value : '').trim()
        };
    }

    function validateContactForm() {
        clearFieldErrors();
        const draft = readFormFields();

        if (!draft.name || !draft.email || !draft.subject || !draft.message) {
            if (!draft.name && nameInput) nameInput.classList.add('is-invalid');
            if (!draft.email && emailInput) emailInput.classList.add('is-invalid');
            if (!draft.subject && subjectInput) subjectInput.classList.add('is-invalid');
            if (!draft.message && messageInput) messageInput.classList.add('is-invalid');
            const firstEmpty = [nameInput, emailInput, subjectInput, messageInput].find((el) => el && !el.value.trim());
            if (firstEmpty) firstEmpty.focus();
            window.showToast('Please fill in all required fields.', 'error');
            return null;
        }

        if (!EMAIL_REGEX.test(draft.email)) {
            if (emailInput) {
                emailInput.classList.add('is-invalid');
                emailInput.focus();
            }
            window.showToast('Please provide a valid email address.', 'error');
            return null;
        }

        if (draft.name.length > 100 || draft.email.length > 150 || draft.subject.length > 200 || draft.message.length > 5000) {
            window.showToast('One or more fields exceed the maximum allowed length.', 'error');
            return null;
        }

        return draft;
    }

    [nameInput, emailInput, subjectInput, messageInput].forEach((el) => {
        if (el) {
            el.addEventListener('input', () => {
                el.classList.remove('is-invalid');
            });
        }
    });

    contactForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (isSubmitting) return;

        const draft = validateContactForm();
        if (!draft) return;

        isSubmitting = true;
        setSubmitBusy(true, 'Sending...');

        try {
            const response = await fetch('/api/contact', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify({
                    ...draft,
                    authMethod: 'manual'
                })
            });

            const data = await response.json().catch(() => ({}));

            if (response.ok && data.success) {
                contactForm.reset();
                clearFieldErrors();
                window.showToast(data.message || 'Thank you! Your message has been sent successfully.', 'success');
            } else {
                window.showToast(data.message || 'Unable to send your message. Please try again.', 'error');
            }
        } catch (err) {
            console.error('Contact form submission fetch error:', err);
            window.showToast('Unable to send your message. Please try again.', 'error');
        } finally {
            isSubmitting = false;
            setSubmitBusy(false);
        }
    });
});
