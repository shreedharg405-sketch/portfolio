// Contact Form Module - Optional Google Identity Services Verification + Cloudflare Resend API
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

    const modalBackdrop = document.getElementById('contactVerifyModal');
    const modalCloseBtn = document.getElementById('contactModalClose');
    const modalStatus = document.getElementById('contactModalStatus');
    const modalLoading = document.getElementById('contactModalLoading');
    const modalLoadingText = document.getElementById('contactModalLoadingText');
    const continueGoogleBtn = document.getElementById('continueGoogleBtn');
    const continueManualBtn = document.getElementById('continueManualBtn');
    const googleBtnFallback = document.getElementById('googleBtnFallback');
    const googleBtnContainer = document.getElementById('googleBtnContainer');

    if (!contactForm || !submitBtn) {
        return;
    }

    // In-memory state only (never store tokens or drafts in localStorage/sessionStorage)
    let pendingDraft = null;
    let isAuthenticating = false;
    let isSubmitting = false;
    let cachedGoogleClientId = null;
    let gsiLoadPromise = null;
    let gsiInitializedClientId = null;
    let activeCredentialHandler = null;

    const originalSubmitBtnHTML = submitBtn.innerHTML;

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

    function setModalStatus(message, variant = 'error') {
        if (!modalStatus) return;
        if (!message) {
            modalStatus.hidden = true;
            modalStatus.textContent = '';
            modalStatus.classList.remove('is-info');
            return;
        }
        modalStatus.textContent = message;
        modalStatus.classList.toggle('is-info', variant === 'info');
        modalStatus.hidden = false;
    }

    function setModalBusy(busy, loadingLabel = 'Processing...') {
        if (modalLoading && modalLoadingText) {
            modalLoading.hidden = !busy;
            modalLoadingText.textContent = loadingLabel;
        }
        if (continueGoogleBtn) continueGoogleBtn.disabled = busy;
        if (continueManualBtn) continueManualBtn.disabled = busy;
        if (modalCloseBtn) modalCloseBtn.disabled = isSubmitting;
    }

    function hideGoogleFallback() {
        if (googleBtnFallback) googleBtnFallback.hidden = true;
        if (googleBtnContainer) googleBtnContainer.innerHTML = '';
    }

    function openVerificationModal(draft) {
        pendingDraft = draft;
        setModalStatus('');
        hideGoogleFallback();
        setModalBusy(false);

        if (modalBackdrop) {
            modalBackdrop.hidden = false;
            if (continueGoogleBtn) {
                continueGoogleBtn.focus();
            }
        }
    }

    function closeVerificationModal(force = false) {
        if (isSubmitting && !force) return;
        isAuthenticating = false;
        activeCredentialHandler = null;
        pendingDraft = null;
        setModalStatus('');
        hideGoogleFallback();
        setModalBusy(false);

        if (modalBackdrop) {
            modalBackdrop.hidden = true;
        }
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

    async function submitContactPayload(payload) {
        if (isSubmitting) return;
        isSubmitting = true;
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fas fa-spinner fa-spin" aria-hidden="true"></i><span>Sending...</span>`;
        setModalBusy(true, payload.authMethod === 'google'
            ? 'Verifying Google account & sending message...'
            : 'Sending your message...');

        try {
            const response = await fetch('/api/contact', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            const data = await response.json().catch(() => ({}));

            if (response.ok && data.success) {
                contactForm.reset();
                clearFieldErrors();
                closeVerificationModal(true);
                window.showToast(data.message || 'Thank you! Your message has been sent successfully.', 'success');
            } else {
                const errMsg = data.message || 'Unable to send your message. Please try again.';
                setModalStatus(errMsg, 'error');
                window.showToast(errMsg, 'error');
            }
        } catch (err) {
            console.error('Contact form submission fetch error:', err);
            const fallbackErr = 'Unable to send your message. Please try again.';
            setModalStatus(fallbackErr, 'error');
            window.showToast(fallbackErr, 'error');
        } finally {
            isSubmitting = false;
            isAuthenticating = false;
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalSubmitBtnHTML;
            if (modalBackdrop && !modalBackdrop.hidden) {
                setModalBusy(false);
            }
        }
    }

    function showRenderedGoogleButtonFallback() {
        if (!googleBtnFallback || !googleBtnContainer || !window.google?.accounts?.id) {
            return;
        }
        googleBtnContainer.innerHTML = '';
        window.google.accounts.id.renderButton(googleBtnContainer, {
            type: 'standard',
            theme: 'filled_black',
            size: 'large',
            text: 'continue_with',
            shape: 'pill',
            width: 280
        });
        googleBtnFallback.hidden = false;
    }

    async function startGoogleVerification() {
        if (isSubmitting || isAuthenticating || !pendingDraft) {
            return;
        }

        isAuthenticating = true;
        setModalStatus('');
        hideGoogleFallback();
        setModalBusy(true, 'Connecting to Google...');

        try {
            const clientId = await fetchGoogleClientId();
            if (!clientId) {
                isAuthenticating = false;
                setModalBusy(false);
                setModalStatus('Google verification is not configured on the server yet. Please choose "Continue without Google" to send your message.', 'info');
                return;
            }

            await loadGoogleGsiScript();

            if (!window.google || !window.google.accounts || !window.google.accounts.id) {
                throw new Error('Google Identity Services did not initialize properly.');
            }

            // Capture current draft reference so cancelling/reopening never submits stale data
            const draftForAttempt = { ...pendingDraft };
            let attemptResolved = false;

            activeCredentialHandler = (response) => {
                if (attemptResolved || !modalBackdrop || modalBackdrop.hidden) {
                    return;
                }
                if (!response || typeof response.credential !== 'string' || !response.credential) {
                    isAuthenticating = false;
                    setModalBusy(false);
                    setModalStatus('Google authentication did not return a credential. Please try again or continue without Google.', 'error');
                    return;
                }

                attemptResolved = true;
                isAuthenticating = false;
                hideGoogleFallback();
                const idToken = response.credential;

                submitContactPayload({
                    ...draftForAttempt,
                    authMethod: 'google',
                    googleIdToken: idToken
                });
            };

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

            setModalBusy(true, 'Waiting for Google account selection...');

            window.google.accounts.id.prompt((notification) => {
                if (attemptResolved || !modalBackdrop || modalBackdrop.hidden) {
                    return;
                }

                if (notification.isDismissedMoment && notification.isDismissedMoment()) {
                    const reason = typeof notification.getDismissedReason === 'function'
                        ? notification.getDismissedReason()
                        : '';
                    if (reason !== 'credential_returned') {
                        isAuthenticating = false;
                        setModalBusy(false);
                        setModalStatus('Google authentication was cancelled. You can try again or choose "Continue without Google".', 'info');
                    }
                    return;
                }

                const notDisplayed = notification.isNotDisplayed && notification.isNotDisplayed();
                const skipped = notification.isSkippedMoment && notification.isSkippedMoment();

                if (notDisplayed || skipped) {
                    isAuthenticating = false;
                    setModalBusy(false);
                    showRenderedGoogleButtonFallback();
                }
            });
        } catch (err) {
            console.error('Google authentication initialization error:', err);
            isAuthenticating = false;
            setModalBusy(false);
            setModalStatus('Unable to start Google verification. You can try again or choose "Continue without Google".', 'error');
        }
    }

    // Clear invalid styling as user edits fields
    [nameInput, emailInput, subjectInput, messageInput].forEach((el) => {
        if (el) {
            el.addEventListener('input', () => el.classList.remove('is-invalid'));
        }
    });

    // Primary Submit Handler: validate first, then open optional verification modal
    contactForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (isSubmitting || isAuthenticating) {
            return;
        }

        const draft = validateContactForm();
        if (!draft) {
            return;
        }

        openVerificationModal(draft);
    });

    if (continueGoogleBtn) {
        continueGoogleBtn.addEventListener('click', () => {
            startGoogleVerification();
        });
    }

    if (continueManualBtn) {
        continueManualBtn.addEventListener('click', () => {
            if (isSubmitting || isAuthenticating || !pendingDraft) {
                return;
            }
            const draft = { ...pendingDraft };
            hideGoogleFallback();
            setModalStatus('');
            submitContactPayload({
                ...draft,
                authMethod: 'manual'
            });
        });
    }

    if (modalCloseBtn) {
        modalCloseBtn.addEventListener('click', () => closeVerificationModal(false));
    }

    if (modalBackdrop) {
        modalBackdrop.addEventListener('click', (e) => {
            if (e.target === modalBackdrop) {
                closeVerificationModal(false);
            }
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modalBackdrop && !modalBackdrop.hidden) {
            closeVerificationModal(false);
        }
    });
});
