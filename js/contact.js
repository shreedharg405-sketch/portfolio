// Contact Form Module - Mandatory Google Auth on Submit (One Tap + Top-Right Popup Fallback)
'use strict';

document.addEventListener('DOMContentLoaded', () => {
    const GSI_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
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
    const googleFallbackWrap = document.getElementById('googleFallbackWrap');
    const googleFallbackBtn = document.getElementById('googleFallbackBtn');
    const googlePopupClose = document.getElementById('googlePopupClose');

    if (!contactForm || !submitBtn) {
        return;
    }

    // In-memory state only (never store tokens or drafts in browser storage)
    let isSubmitting = false;
    let cachedGoogleClientId = null;
    let gsiLoadPromise = null;
    let gsiInitializedClientId = null;
    let activeCredentialHandler = null;
    let prewarmStarted = false;

    const originalSubmitBtnHTML = submitBtn.innerHTML;

    function setSubmitBusy(busy, label = 'Sending...') {
        submitBtn.disabled = busy;
        if (busy) {
            submitBtn.innerHTML = `<i class="fas fa-spinner fa-spin" aria-hidden="true"></i><span>${label}</span>`;
        } else {
            submitBtn.innerHTML = originalSubmitBtnHTML;
        }
    }

    function hideGoogleFallback() {
        if (googleFallbackWrap) googleFallbackWrap.hidden = true;
        if (googleFallbackBtn) googleFallbackBtn.innerHTML = '';
    }

    function showGoogleFallback() {
        if (!googleFallbackWrap || !googleFallbackBtn || !window.google?.accounts?.id) {
            return false;
        }
        googleFallbackBtn.innerHTML = '';
        window.google.accounts.id.renderButton(googleFallbackBtn, {
            type: 'standard',
            theme: 'filled_blue',
            size: 'large',
            text: 'continue_with',
            shape: 'pill',
            width: 280
        });
        googleFallbackWrap.hidden = false;
        return true;
    }

    function clearFieldErrors() {
        [nameInput, emailInput, subjectInput, messageInput].forEach((el) => {
            if (el) el.classList.remove('is-invalid');
        });
    }

    function validateContactForm() {
        clearFieldErrors();

        const name = (nameInput ? nameInput.value : '').trim();
        const email = (emailInput ? emailInput.value : '').trim();
        const subject = (subjectInput ? subjectInput.value : '').trim();
        const message = (messageInput ? messageInput.value : '').trim();

        if (!name || !email || !subject || !message) {
            if (!name && nameInput) nameInput.classList.add('is-invalid');
            if (!email && emailInput) emailInput.classList.add('is-invalid');
            if (!subject && subjectInput) subjectInput.classList.add('is-invalid');
            if (!message && messageInput) messageInput.classList.add('is-invalid');
            const firstEmpty = [nameInput, emailInput, subjectInput, messageInput].find((el) => el && !el.value.trim());
            if (firstEmpty) firstEmpty.focus();
            window.showToast('Please fill in all required fields.', 'error');
            return null;
        }

        if (!EMAIL_REGEX.test(email)) {
            if (emailInput) {
                emailInput.classList.add('is-invalid');
                emailInput.focus();
            }
            window.showToast('Please provide a valid email address.', 'error');
            return null;
        }

        if (name.length > 100 || email.length > 150 || subject.length > 200 || message.length > 5000) {
            window.showToast('One or more fields exceed the maximum allowed length.', 'error');
            return null;
        }

        return { name, email, subject, message };
    }

    function loadGoogleGsiScript() {
        if (window.google && window.google.accounts && window.google.accounts.id) {
            return Promise.resolve();
        }
        if (gsiLoadPromise) {
            return gsiLoadPromise;
        }

        gsiLoadPromise = new Promise((resolve, reject) => {
            const existing = document.querySelector(`script[src="${GSI_SCRIPT_URL}"]`);
            if (existing) {
                existing.addEventListener('load', () => resolve(), { once: true });
                existing.addEventListener('error', () => {
                    gsiLoadPromise = null;
                    reject(new Error('Unable to load Google Identity Services.'));
                }, { once: true });
                return;
            }

            const script = document.createElement('script');
            script.src = GSI_SCRIPT_URL;
            script.async = true;
            script.defer = true;
            script.onload = () => resolve();
            script.onerror = () => {
                gsiLoadPromise = null;
                reject(new Error('Unable to load Google Identity Services.'));
            };
            document.head.appendChild(script);
        });

        return gsiLoadPromise;
    }

    async function fetchGoogleClientId() {
        if (cachedGoogleClientId) {
            return cachedGoogleClientId;
        }

        const res = await fetch('/api/contact', {
            method: 'GET',
            headers: { 'Accept': 'application/json' }
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data || !data.googleAuthEnabled || !data.googleClientId) {
            return null;
        }

        cachedGoogleClientId = data.googleClientId;
        return cachedGoogleClientId;
    }

    function ensureGsiInitialized(clientId) {
        if (!clientId || !window.google?.accounts?.id) {
            return false;
        }
        if (gsiInitializedClientId !== clientId) {
            window.google.accounts.id.initialize({
                client_id: clientId,
                callback: (res) => {
                    if (typeof activeCredentialHandler === 'function') {
                        activeCredentialHandler(res);
                    }
                },
                auto_select: false,
                cancel_on_tap_outside: true,
                use_fedcm_for_prompt: true,
                itp_support: true
            });
            gsiInitializedClientId = clientId;
        }
        return true;
    }

    async function prewarmGoogleSignIn() {
        if (prewarmStarted) return;
        prewarmStarted = true;
        try {
            const clientId = await fetchGoogleClientId();
            if (!clientId) return;
            await loadGoogleGsiScript();
            ensureGsiInitialized(clientId);
        } catch {
            // Silent pre-warm failure; handled explicitly on form submit
        }
    }

    async function submitVerifiedMessage(draft, googleIdToken) {
        setSubmitBusy(true, 'Sending...');
        hideGoogleFallback();

        try {
            const response = await fetch('/api/contact', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify({
                    ...draft,
                    authMethod: 'google',
                    googleIdToken
                })
            });

            const data = await response.json().catch(() => ({}));

            if (response.ok && data.success) {
                contactForm.reset();
                clearFieldErrors();
                hideGoogleFallback();
                window.showToast(data.message || 'Thank you! Your message has been sent successfully.', 'success');
            } else {
                window.showToast(data.message || 'Unable to send your message. Please try again.', 'error');
            }
        } catch (err) {
            console.error('Contact form submission fetch error:', err);
            window.showToast('Unable to send your message. Please try again.', 'error');
        } finally {
            isSubmitting = false;
            activeCredentialHandler = null;
            setSubmitBusy(false);
        }
    }

    function cancelSubmission(toastMessage, toastType = 'warning') {
        isSubmitting = false;
        activeCredentialHandler = null;
        setSubmitBusy(false);
        if (toastMessage) {
            window.showToast(toastMessage, toastType);
        }
    }

    // Quietly pre-warm GIS only after the visitor starts interacting with the form (zero initial UI)
    contactForm.addEventListener('focusin', () => {
        prewarmGoogleSignIn();
    }, { once: true });

    if (googlePopupClose) {
        googlePopupClose.addEventListener('click', () => {
            hideGoogleFallback();
            cancelSubmission('Message not sent. Please continue with Google to send your message.', 'warning');
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && googleFallbackWrap && !googleFallbackWrap.hidden) {
            hideGoogleFallback();
            cancelSubmission('Message not sent. Please continue with Google to send your message.', 'warning');
        }
    });

    // Clear invalid styling as user edits fields
    [nameInput, emailInput, subjectInput, messageInput].forEach((el) => {
        if (el) {
            el.addEventListener('input', () => el.classList.remove('is-invalid'));
        }
    });

    contactForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (isSubmitting) {
            return;
        }

        const draft = validateContactForm();
        if (!draft) {
            return;
        }

        hideGoogleFallback();
        isSubmitting = true;
        setSubmitBusy(true, 'Verifying...');

        try {
            const clientId = cachedGoogleClientId || await fetchGoogleClientId().catch(() => null);
            if (!clientId) {
                cancelSubmission('Google verification is unavailable right now. Message was not sent.', 'error');
                return;
            }

            if (!window.google?.accounts?.id) {
                await loadGoogleGsiScript();
            }

            if (!ensureGsiInitialized(clientId)) {
                cancelSubmission('Google verification failed to load. Message was not sent.', 'error');
                return;
            }

            let resolved = false;

            activeCredentialHandler = (response) => {
                if (resolved) return;
                if (response && typeof response.credential === 'string' && response.credential) {
                    resolved = true;
                    const currentDraft = validateContactForm() || draft;
                    submitVerifiedMessage(currentDraft, response.credential);
                } else {
                    resolved = true;
                    cancelSubmission('Google confirmation is required. Message was not sent.', 'warning');
                }
            };

            if (typeof document.cookie === 'string') {
                document.cookie = 'g_state=; Max-Age=0; path=/';
            }

            window.google.accounts.id.prompt((notification) => {
                if (resolved) return;

                if (notification.isDismissedMoment && notification.isDismissedMoment()) {
                    const reason = typeof notification.getDismissedReason === 'function'
                        ? notification.getDismissedReason()
                        : '';
                    if (reason !== 'credential_returned') {
                        resolved = true;
                        cancelSubmission('Message not sent. Please continue with Google to send your message.', 'warning');
                    }
                    return;
                }

                const notDisplayed = notification.isNotDisplayed && notification.isNotDisplayed();
                const skipped = notification.isSkippedMoment && notification.isSkippedMoment();
                if (notDisplayed || skipped) {
                    // Browser suppressed One Tap (e.g. FedCM cooldown): open top-right Google button popup
                    isSubmitting = false;
                    setSubmitBusy(false);
                    if (!showGoogleFallback()) {
                        activeCredentialHandler = null;
                        window.showToast('Message not sent. Please continue with Google to send your message.', 'warning');
                    }
                }
            });
        } catch (err) {
            console.error('Google verification error:', err);
            cancelSubmission('Google verification failed. Message was not sent.', 'error');
        }
    });
});
