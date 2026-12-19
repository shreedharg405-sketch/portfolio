// Cloudflare Pages Function / Worker Route: GET, POST, OPTIONS /api/contact
// Native Fetch API, Web Crypto API & Cloudflare Workers runtime compatible

const DEFAULT_ALLOWED_ORIGINS = ['https://portfolio-2ov.pages.dev'];
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_TOKENINFO_URL = 'https://oauth2.googleapis.com/tokeninfo';
const GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
const GOOGLE_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);

let jwksCache = {
    keys: null,
    expiresAt: 0
};

function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return typeof email === 'string' && emailRegex.test(email.trim());
}

/**
 * Resolve allowed origins from environment and restrict production CORS
 * strictly to the portfolio domain. Localhost origins are only permitted
 * when the worker itself is serving from localhost/127.0.0.1.
 */
export function getCorsContext(request, env) {
    const configured = env && typeof env.ALLOWED_ORIGINS === 'string'
        ? env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)
        : [];
    const allowedOrigins = configured.length > 0 ? configured : DEFAULT_ALLOWED_ORIGINS;

    let requestHostname = '';
    try {
        requestHostname = request && request.url ? new URL(request.url).hostname : '';
    } catch {
        requestHostname = '';
    }

    const isLocalHostRuntime = requestHostname === 'localhost' || requestHostname === '127.0.0.1';
    const requestOrigin = request && request.headers ? request.headers.get('Origin') : null;

    let isOriginAllowed = true;
    let allowOriginHeader = null;

    if (requestOrigin) {
        const isLocalOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(requestOrigin);
        if (allowedOrigins.includes(requestOrigin) || (isLocalHostRuntime && isLocalOrigin)) {
            allowOriginHeader = requestOrigin;
        } else {
            isOriginAllowed = false;
        }
    } else {
        allowOriginHeader = isLocalHostRuntime ? '*' : allowedOrigins[0];
    }

    const headers = {
        'Content-Type': 'application/json',
        'Vary': 'Origin',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Accept',
    };

    if (allowOriginHeader) {
        headers['Access-Control-Allow-Origin'] = allowOriginHeader;
    }

    return { headers, isOriginAllowed };
}

function decodeBase64UrlToBytes(input) {
    if (typeof input !== 'string' || !/^[A-Za-z0-9_-]+$/.test(input)) {
        throw new Error('Malformed base64url segment.');
    }
    const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (base64.length % 4)) % 4;
    const padded = base64 + '='.repeat(padLength);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

function decodeBase64UrlJson(segment) {
    const bytes = decodeBase64UrlToBytes(segment);
    const jsonText = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return JSON.parse(jsonText);
}

function parseMaxAgeSeconds(cacheControlHeader) {
    if (!cacheControlHeader) return 300;
    const match = cacheControlHeader.match(/max-age=(\d+)/i);
    return match ? Math.max(60, parseInt(match[1], 10)) : 300;
}

async function fetchGoogleJwks(forceRefresh = false) {
    const nowMs = Date.now();
    if (!forceRefresh && Array.isArray(jwksCache.keys) && nowMs < jwksCache.expiresAt) {
        return jwksCache.keys;
    }

    const res = await fetch(GOOGLE_JWKS_URL, {
        headers: { 'Accept': 'application/json' }
    });

    if (!res.ok) {
        throw new Error(`Failed to fetch Google JWKS (HTTP ${res.status}).`);
    }

    const data = await res.json();
    if (!data || !Array.isArray(data.keys)) {
        throw new Error('Invalid Google JWKS payload.');
    }

    const maxAgeSec = parseMaxAgeSeconds(res.headers.get('Cache-Control'));
    jwksCache = {
        keys: data.keys,
        expiresAt: nowMs + maxAgeSec * 1000
    };
    return data.keys;
}

/**
 * Cryptographically verify a Google ID token (JWT) using RS256 and Google JWKS,
 * and validate issuer, audience, expiration, and email_verified claims.
 */
export async function verifyGoogleIdToken(idToken, expectedClientId, options = {}) {
    if (typeof idToken !== 'string' || !idToken.trim()) {
        throw new Error('Missing Google ID token.');
    }
    if (typeof expectedClientId !== 'string' || !expectedClientId.trim()) {
        throw new Error('Google Client ID is not configured on the server.');
    }

    const parts = idToken.trim().split('.');
    if (parts.length !== 3) {
        throw new Error('Malformed Google ID token.');
    }

    let header;
    let payload;
    let signatureBytes;
    try {
        header = decodeBase64UrlJson(parts[0]);
        payload = decodeBase64UrlJson(parts[1]);
        signatureBytes = decodeBase64UrlToBytes(parts[2]);
    } catch {
        throw new Error('Unable to decode Google ID token.');
    }

    if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
        throw new Error('Unsupported or missing Google ID token signing header.');
    }

    const getJwks = options.jwksProvider || fetchGoogleJwks;
    let keys = await getJwks(false);
    let jwk = Array.isArray(keys)
        ? keys.find((k) => k && k.kid === header.kid && k.kty === 'RSA' && (!k.alg || k.alg === 'RS256'))
        : null;

    if (!jwk && !options.jwksProvider) {
        keys = await getJwks(true);
        jwk = Array.isArray(keys)
            ? keys.find((k) => k && k.kid === header.kid && k.kty === 'RSA' && (!k.alg || k.alg === 'RS256'))
            : null;
    }

    if (!jwk) {
        throw new Error('Matching Google public key not found.');
    }

    const cryptoKey = await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
    );

    const signedData = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const isValidSig = await crypto.subtle.verify(
        'RSASSA-PKCS1-v1_5',
        cryptoKey,
        signatureBytes,
        signedData
    );

    if (!isValidSig) {
        throw new Error('Invalid Google ID token signature.');
    }

    if (!payload || typeof payload !== 'object') {
        throw new Error('Invalid Google ID token claims.');
    }

    if (!GOOGLE_ISSUERS.has(payload.iss)) {
        throw new Error('Invalid Google ID token issuer.');
    }

    const expectedAud = expectedClientId.trim();
    const audValid = Array.isArray(payload.aud)
        ? payload.aud.includes(expectedAud) && payload.azp === expectedAud
        : payload.aud === expectedAud;
    if (!audValid) {
        throw new Error('Invalid Google ID token audience.');
    }

    const nowSeconds = typeof options.nowSeconds === 'number'
        ? options.nowSeconds
        : Math.floor(Date.now() / 1000);

    if (typeof payload.exp !== 'number' || nowSeconds >= payload.exp) {
        throw new Error('Google ID token has expired.');
    }

    if (typeof payload.nbf === 'number' && nowSeconds + 60 < payload.nbf) {
        throw new Error('Google ID token is not yet valid.');
    }

    if (typeof payload.iat === 'number' && payload.iat > nowSeconds + 300) {
        throw new Error('Google ID token issued-at timestamp is invalid.');
    }

    if (payload.email_verified !== true) {
        throw new Error('Google account email is not verified.');
    }

    if (typeof payload.email !== 'string' || !isValidEmail(payload.email)) {
        throw new Error('Google account email is missing or invalid.');
    }

    if (typeof payload.sub !== 'string' || !payload.sub.trim()) {
        throw new Error('Google account subject identifier is missing.');
    }

    return {
        sub: payload.sub.trim(),
        email: payload.email.trim(),
        name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : 'Not provided',
        emailVerified: true
    };
}

/**
 * Verify a Google OAuth2 access token strictly server-side using Google's
 * tokeninfo (audience + expiry) and OpenID Connect userinfo (email_verified + identity).
 */
export async function verifyGoogleAccessToken(accessToken, expectedClientId) {
    if (typeof accessToken !== 'string' || !accessToken.trim()) {
        throw new Error('Missing Google access token.');
    }
    if (typeof expectedClientId !== 'string' || !expectedClientId.trim()) {
        throw new Error('Google Client ID is not configured on the server.');
    }

    const token = accessToken.trim();
    const expectedAud = expectedClientId.trim();

    const tokenInfoRes = await fetch(`${GOOGLE_TOKENINFO_URL}?access_token=${encodeURIComponent(token)}`, {
        headers: { 'Accept': 'application/json' }
    });
    if (!tokenInfoRes.ok) {
        throw new Error('Google access token validation failed.');
    }

    const tokenInfo = await tokenInfoRes.json();
    const tokenAud = typeof tokenInfo.aud === 'string' ? tokenInfo.aud.trim() : '';
    const tokenAzp = typeof tokenInfo.azp === 'string' ? tokenInfo.azp.trim() : '';
    if (tokenAud !== expectedAud && tokenAzp !== expectedAud) {
        throw new Error('Invalid Google access token audience.');
    }

    const expiresIn = Number(tokenInfo.expires_in);
    if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
        throw new Error('Google access token has expired.');
    }

    const userInfoRes = await fetch(GOOGLE_USERINFO_URL, {
        headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/json'
        }
    });
    if (!userInfoRes.ok) {
        throw new Error('Unable to retrieve verified Google account profile.');
    }

    const userInfo = await userInfoRes.json();
    if (userInfo.email_verified !== true) {
        throw new Error('Google account email is not verified.');
    }
    if (typeof userInfo.email !== 'string' || !isValidEmail(userInfo.email)) {
        throw new Error('Google account email is missing or invalid.');
    }
    if (typeof userInfo.sub !== 'string' || !userInfo.sub.trim()) {
        throw new Error('Google account subject identifier is missing.');
    }

    return {
        sub: userInfo.sub.trim(),
        email: userInfo.email.trim(),
        name: typeof userInfo.name === 'string' && userInfo.name.trim() ? userInfo.name.trim() : 'Not provided',
        emailVerified: true
    };
}

/**
 * Parse browser, operating system, and device type from User-Agent.
 */
export function parseUserAgent(ua, secChMobile) {
    if (!ua || typeof ua !== 'string') {
        return {
            browser: 'Unavailable',
            os: 'Unavailable',
            device: secChMobile === '?1' ? 'Mobile' : 'Unavailable'
        };
    }

    let device = 'Desktop';
    if (/bot|crawl|spider|slurp|curl|wget|postman|insomnia|headless/i.test(ua)) {
        device = 'Bot / Script';
    } else if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) {
        device = 'Tablet';
    } else if (/mobile|iphone|ipod|android.*mobile|windows phone|blackberry/i.test(ua) || secChMobile === '?1') {
        device = 'Mobile';
    }

    let os = 'Unknown';
    if (/windows nt 10\.0/i.test(ua)) {
        os = 'Windows 10/11';
    } else if (/windows nt 6\.3/i.test(ua)) {
        os = 'Windows 8.1';
    } else if (/windows nt 6\.2/i.test(ua)) {
        os = 'Windows 8';
    } else if (/windows nt 6\.1/i.test(ua)) {
        os = 'Windows 7';
    } else if (/windows/i.test(ua)) {
        os = 'Windows';
    } else if (/cros/i.test(ua)) {
        os = 'ChromeOS';
    } else {
        const iosMatch = ua.match(/(?:iphone|ipad|ipod).*?os (\d+[._]\d+(?:[._]\d+)?)/i);
        const androidMatch = ua.match(/android (\d+(?:\.\d+)*)/i);
        const macMatch = ua.match(/mac os x (\d+[._]\d+(?:[._]\d+)?)/i);
        if (iosMatch) {
            os = `iOS ${iosMatch[1].replace(/_/g, '.')}`;
        } else if (androidMatch) {
            os = `Android ${androidMatch[1]}`;
        } else if (macMatch) {
            os = `macOS ${macMatch[1].replace(/_/g, '.')}`;
        } else if (/linux/i.test(ua)) {
            os = 'Linux';
        }
    }

    let browser = 'Unknown';
    const edgeMatch = ua.match(/Edg(?:e|A|iOS)?\/([\d.]+)/);
    const operaMatch = ua.match(/(?:OPR|Opera)\/([\d.]+)/);
    const samsungMatch = ua.match(/SamsungBrowser\/([\d.]+)/);
    const firefoxMatch = ua.match(/(?:Firefox|FxiOS)\/([\d.]+)/);
    const chromeMatch = ua.match(/(?:Chrome|CriOS)\/([\d.]+)/);
    const safariMatch = ua.match(/Version\/([\d.]+).*Safari\//);

    if (edgeMatch) {
        browser = `Microsoft Edge ${edgeMatch[1]}`;
    } else if (operaMatch) {
        browser = `Opera ${operaMatch[1]}`;
    } else if (samsungMatch) {
        browser = `Samsung Internet ${samsungMatch[1]}`;
    } else if (firefoxMatch) {
        browser = `Firefox ${firefoxMatch[1]}`;
    } else if (chromeMatch) {
        browser = `Chrome ${chromeMatch[1]}`;
    } else if (safariMatch) {
        browser = `Safari ${safariMatch[1]}`;
    } else if (/curl\/([\d.]+)/i.test(ua)) {
        browser = ua.match(/curl\/([\d.]+)/i)[0];
    }

    return { browser, os, device };
}

/**
 * Collect Cloudflare visitor metadata strictly server-side.
 */
export function collectVisitorMetadata(request) {
    const headers = request && request.headers ? request.headers : new Headers();
    const cf = (request && request.cf) || {};

    const forwardedFor = headers.get('X-Forwarded-For');
    const ip = headers.get('CF-Connecting-IP')
        || (forwardedFor ? forwardedFor.split(',')[0].trim() : null)
        || 'Unavailable';

    const userAgent = headers.get('User-Agent') || 'Unavailable';
    const secChMobile = headers.get('Sec-CH-UA-Mobile');
    const parsedUa = parseUserAgent(userAgent === 'Unavailable' ? '' : userAgent, secChMobile);

    return {
        ip,
        city: cf.city || 'Unavailable',
        region: cf.region || cf.regionCode || 'Unavailable',
        country: cf.country || 'Unavailable',
        isp: cf.asOrganization || 'Unavailable',
        asn: cf.asn !== undefined && cf.asn !== null ? `AS${cf.asn}` : 'Unavailable',
        timezone: cf.timezone || 'Unavailable',
        browser: parsedUa.browser,
        os: parsedUa.os,
        device: parsedUa.device,
        referrer: headers.get('Referer') || 'Direct / None',
        userAgent
    };
}

export async function onRequestGet(context) {
    const { request, env } = context || {};
    const { headers, isOriginAllowed } = getCorsContext(request, env);

    if (!isOriginAllowed) {
        return new Response(JSON.stringify({
            success: false,
            message: 'Origin not allowed.'
        }), { status: 403, headers });
    }

    const googleClientId = env && typeof env.GOOGLE_CLIENT_ID === 'string' && env.GOOGLE_CLIENT_ID.trim()
        ? env.GOOGLE_CLIENT_ID.trim()
        : null;

    return new Response(JSON.stringify({
        success: true,
        googleAuthEnabled: Boolean(googleClientId),
        googleClientId
    }), { status: 200, headers });
}

export async function onRequestPost(context) {
    const { request, env } = context || {};
    const { headers, isOriginAllowed } = getCorsContext(request, env);

    if (!isOriginAllowed) {
        return new Response(JSON.stringify({
            success: false,
            message: 'Origin not allowed.'
        }), { status: 403, headers });
    }

    try {
        let body;
        try {
            body = await request.json();
        } catch {
            return new Response(JSON.stringify({
                success: false,
                message: 'Invalid JSON payload.'
            }), { status: 400, headers });
        }

        // Ignore any client-supplied verification status or Google identity claims
        const { name, email, subject, message, authMethod, googleIdToken, googleAccessToken } = body || {};

        const trimmedName = typeof name === 'string' ? name.trim() : '';
        const trimmedEmail = typeof email === 'string' ? email.trim() : '';
        const trimmedSubject = typeof subject === 'string' ? subject.trim() : '';
        const trimmedMessage = typeof message === 'string' ? message.trim() : '';

        if (!trimmedName || !trimmedEmail || !trimmedSubject || !trimmedMessage) {
            return new Response(JSON.stringify({
                success: false,
                message: 'All fields (Name, Email, Subject, Message) are required.'
            }), { status: 400, headers });
        }

        if (!isValidEmail(trimmedEmail)) {
            return new Response(JSON.stringify({
                success: false,
                message: 'Please provide a valid email address.'
            }), { status: 400, headers });
        }

        if (trimmedName.length > 100 || trimmedEmail.length > 150 || trimmedSubject.length > 200 || trimmedMessage.length > 5000) {
            return new Response(JSON.stringify({
                success: false,
                message: 'Input exceeds maximum allowed length.'
            }), { status: 400, headers });
        }

        const normalizedAuthMethod = authMethod === undefined ? 'manual' : authMethod;
        if (normalizedAuthMethod !== 'google' && normalizedAuthMethod !== 'manual') {
            return new Response(JSON.stringify({
                success: false,
                message: 'Invalid authentication method.'
            }), { status: 400, headers });
        }

        let verifiedGoogle = null;
        let authMethodLabel = 'Manual Form Submission (No Google Sign-In)';
        let verificationStatus = 'UNVERIFIED';

        if (normalizedAuthMethod === 'google') {
            const googleClientId = env && typeof env.GOOGLE_CLIENT_ID === 'string'
                ? env.GOOGLE_CLIENT_ID.trim()
                : '';

            if (!googleClientId) {
                return new Response(JSON.stringify({
                    success: false,
                    message: 'Google authentication is not configured on the server. Please continue without Google.'
                }), { status: 500, headers });
            }

            try {
                if (typeof googleIdToken === 'string' && googleIdToken.trim()) {
                    verifiedGoogle = await verifyGoogleIdToken(googleIdToken, googleClientId);
                    authMethodLabel = 'Google Identity Services (ID Token Verified)';
                } else {
                    verifiedGoogle = await verifyGoogleAccessToken(googleAccessToken, googleClientId);
                    authMethodLabel = 'Google OAuth 2.0 (Account Verified)';
                }
                verificationStatus = 'VERIFIED';
            } catch (authErr) {
                console.warn('Google token verification failed:', authErr && authErr.message);
                return new Response(JSON.stringify({
                    success: false,
                    message: 'Google verification failed or expired. Please try verifying again.'
                }), { status: 401, headers });
            }
        }

        const apiKey = env ? env.RESEND_API_KEY : undefined;
        if (!apiKey) {
            console.error('RESEND_API_KEY environment variable is not defined in Cloudflare.');
            return new Response(JSON.stringify({
                success: false,
                message: 'Unable to send your message. Server configuration error.'
            }), { status: 500, headers });
        }

        const metadata = collectVisitorMetadata(request);
        const fromAddress = (env && env.RESEND_FROM_EMAIL) || 'Portfolio Contact <onboarding@resend.dev>';
        const toAddress = 'shreedharg405@gmail.com';
        const effectiveSenderName = verifiedGoogle ? verifiedGoogle.name : trimmedName;
        const effectiveSenderEmail = verifiedGoogle ? verifiedGoogle.email : trimmedEmail;
        const replyToAddress = effectiveSenderEmail;
        const formattedSubject = `[Portfolio Contact] [${verificationStatus}] ${trimmedSubject}`;
        const submissionDate = new Date().toLocaleString('en-US', {
            timeZone: 'Asia/Kolkata',
            dateStyle: 'full',
            timeStyle: 'medium'
        });

        const emailMismatch = verifiedGoogle
            && verifiedGoogle.email.toLowerCase() !== trimmedEmail.toLowerCase();

        const statusBadgeColor = verifiedGoogle ? '#1b7f4b' : '#b45309';
        const statusBadgeBg = verifiedGoogle ? '#ecfdf3' : '#fffbeb';
        const statusBadgeBorder = verifiedGoogle ? '#86efac' : '#fcd34d';

        const googleSectionHtml = verifiedGoogle
            ? `
                <tr>
                    <td style="padding: 6px 0; font-weight: bold; color: #333333; width: 170px;">Google Account Name:</td>
                    <td style="padding: 6px 0; color: #1f2937;">${escapeHtml(verifiedGoogle.name)}</td>
                </tr>
                <tr>
                    <td style="padding: 6px 0; font-weight: bold; color: #333333;">Google Verified Email:</td>
                    <td style="padding: 6px 0; color: #1f2937;"><a href="mailto:${escapeHtml(verifiedGoogle.email)}" style="color: #0070f3;">${escapeHtml(verifiedGoogle.email)}</a></td>
                </tr>
                <tr>
                    <td style="padding: 6px 0; font-weight: bold; color: #333333;">Google Subject ID:</td>
                    <td style="padding: 6px 0; color: #6b7280; font-family: monospace; font-size: 12px;">${escapeHtml(verifiedGoogle.sub)}</td>
                </tr>
                ${emailMismatch ? `
                <tr>
                    <td colspan="2" style="padding: 8px 10px; background-color: #fef2f2; border: 1px solid #fecaca; color: #991b1b; font-size: 13px; border-radius: 4px;">
                        <strong>Note:</strong> Form-entered email (<code>${escapeHtml(trimmedEmail)}</code>) differs from the verified Google account (<code>${escapeHtml(verifiedGoogle.email)}</code>).
                    </td>
                </tr>
                ` : ''}
            `
            : '';

        const htmlContent = `
            <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #ffffff;">
                <h2 style="color: #d4af37; border-bottom: 2px solid #d4af37; padding-bottom: 8px; margin-top: 0;">New Message From Portfolio</h2>

                <div style="margin-bottom: 18px; padding: 12px 14px; background-color: ${statusBadgeBg}; border: 1px solid ${statusBadgeBorder}; border-radius: 6px;">
                    <div style="font-size: 13px; color: #374151; margin-bottom: 6px;">
                        <strong>Email Verification Status:</strong>
                        <span style="display: inline-block; padding: 2px 8px; margin-left: 6px; border-radius: 4px; font-weight: bold; font-size: 12px; color: ${statusBadgeColor}; border: 1px solid ${statusBadgeBorder}; background-color: #ffffff;">
                            ${escapeHtml(verificationStatus)}
                        </span>
                    </div>
                    <div style="font-size: 13px; color: #374151;">
                        <strong>Authentication Method:</strong> ${escapeHtml(authMethodLabel)}
                    </div>
                </div>

                ${verifiedGoogle ? `
                <div style="margin-bottom: 18px; padding: 12px 14px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px;">
                    <h3 style="margin: 0 0 8px 0; color: #1e293b; font-size: 14px;">Verified Google Account Identity</h3>
                    <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                        ${googleSectionHtml}
                    </table>
                </div>
                ` : ''}

                <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
                    <tr>
                        <td style="padding: 8px 0; font-weight: bold; width: 170px; color: #333333;">Sender Name:</td>
                        <td style="padding: 8px 0; color: #555555;">${escapeHtml(effectiveSenderName)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 8px 0; font-weight: bold; color: #333333;">Sender Email:</td>
                        <td style="padding: 8px 0; color: #555555;"><a href="mailto:${escapeHtml(effectiveSenderEmail)}" style="color: #0070f3;">${escapeHtml(effectiveSenderEmail)}</a></td>
                    </tr>
                    ${verifiedGoogle ? `
                    <tr>
                        <td style="padding: 8px 0; font-weight: bold; color: #333333;">Form-Entered Name:</td>
                        <td style="padding: 8px 0; color: #555555;">${escapeHtml(trimmedName)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 8px 0; font-weight: bold; color: #333333;">Form-Entered Email:</td>
                        <td style="padding: 8px 0; color: #555555;">${escapeHtml(trimmedEmail)}</td>
                    </tr>
                    ` : ''}
                    <tr>
                        <td style="padding: 8px 0; font-weight: bold; color: #333333;">Subject:</td>
                        <td style="padding: 8px 0; color: #555555;">${escapeHtml(trimmedSubject)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 8px 0; font-weight: bold; color: #333333;">Date:</td>
                        <td style="padding: 8px 0; color: #777777; font-size: 13px;">${escapeHtml(submissionDate)} (IST)</td>
                    </tr>
                </table>

                <div style="background-color: #f9f9f9; padding: 15px; border-left: 4px solid #d4af37; border-radius: 4px; margin-bottom: 20px;">
                    <h3 style="margin-top: 0; color: #333333; font-size: 15px;">Message:</h3>
                    <p style="white-space: pre-wrap; color: #444444; line-height: 1.6; margin-bottom: 0;">${escapeHtml(trimmedMessage)}</p>
                </div>

                <div style="background-color: #f8f9fa; padding: 14px; border: 1px solid #e5e7eb; border-radius: 6px;">
                    <h3 style="margin: 0 0 10px 0; color: #333333; font-size: 14px;">Cloudflare Visitor Metadata</h3>
                    <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                        <tr><td style="padding: 4px 0; font-weight: bold; width: 170px; color: #4b5563;">IP Address:</td><td style="padding: 4px 0; color: #374151; font-family: monospace;">${escapeHtml(metadata.ip)}</td></tr>
                        <tr><td style="padding: 4px 0; font-weight: bold; color: #4b5563;">City:</td><td style="padding: 4px 0; color: #374151;">${escapeHtml(metadata.city)}</td></tr>
                        <tr><td style="padding: 4px 0; font-weight: bold; color: #4b5563;">Region:</td><td style="padding: 4px 0; color: #374151;">${escapeHtml(metadata.region)}</td></tr>
                        <tr><td style="padding: 4px 0; font-weight: bold; color: #4b5563;">Country:</td><td style="padding: 4px 0; color: #374151;">${escapeHtml(metadata.country)}</td></tr>
                        <tr><td style="padding: 4px 0; font-weight: bold; color: #4b5563;">ISP / Network Org:</td><td style="padding: 4px 0; color: #374151;">${escapeHtml(metadata.isp)}</td></tr>
                        <tr><td style="padding: 4px 0; font-weight: bold; color: #4b5563;">ASN:</td><td style="padding: 4px 0; color: #374151;">${escapeHtml(metadata.asn)}</td></tr>
                        <tr><td style="padding: 4px 0; font-weight: bold; color: #4b5563;">Browser:</td><td style="padding: 4px 0; color: #374151;">${escapeHtml(metadata.browser)}</td></tr>
                        <tr><td style="padding: 4px 0; font-weight: bold; color: #4b5563;">Operating System:</td><td style="padding: 4px 0; color: #374151;">${escapeHtml(metadata.os)}</td></tr>
                        <tr><td style="padding: 4px 0; font-weight: bold; color: #4b5563;">Device:</td><td style="padding: 4px 0; color: #374151;">${escapeHtml(metadata.device)}</td></tr>
                        <tr><td style="padding: 4px 0; font-weight: bold; color: #4b5563;">Timezone:</td><td style="padding: 4px 0; color: #374151;">${escapeHtml(metadata.timezone)}</td></tr>
                        <tr><td style="padding: 4px 0; font-weight: bold; color: #4b5563;">Referrer:</td><td style="padding: 4px 0; color: #374151; word-break: break-all;">${escapeHtml(metadata.referrer)}</td></tr>
                        <tr><td style="padding: 4px 0; font-weight: bold; color: #4b5563;">User-Agent:</td><td style="padding: 4px 0; color: #6b7280; word-break: break-all; font-size: 12px;">${escapeHtml(metadata.userAgent)}</td></tr>
                    </table>
                </div>

                <div style="margin-top: 25px; padding-top: 15px; border-top: 1px solid #eeeeee; font-size: 12px; color: #888888; text-align: center;">
                    Sent via Portfolio Contact Form (Cloudflare + Resend)
                </div>
            </div>
        `;

        const googleTextSection = verifiedGoogle
            ? [
                '',
                '--- Verified Google Account Identity ---',
                `Google Account Name: ${verifiedGoogle.name}`,
                `Google Verified Email: ${verifiedGoogle.email}`,
                `Google Subject ID: ${verifiedGoogle.sub}`,
                emailMismatch
                    ? `WARNING: Form-entered email (${trimmedEmail}) differs from verified Google email (${verifiedGoogle.email}).`
                    : null
            ].filter(Boolean).join('\n')
            : '';

        const textContent = [
            'New message from your portfolio',
            '',
            `Email Verification Status: ${verificationStatus}`,
            `Authentication Method: ${authMethodLabel}`,
            googleTextSection,
            '',
            '--- Contact Details ---',
            `Sender Name: ${effectiveSenderName}`,
            `Sender Email: ${effectiveSenderEmail}`,
            verifiedGoogle ? `Form-Entered Name: ${trimmedName}` : null,
            verifiedGoogle ? `Form-Entered Email: ${trimmedEmail}` : null,
            `Subject: ${trimmedSubject}`,
            `Date: ${submissionDate} (IST)`,
            '',
            'Message:',
            trimmedMessage,
            '',
            '--- Cloudflare Visitor Metadata ---',
            `IP Address: ${metadata.ip}`,
            `City: ${metadata.city}`,
            `Region: ${metadata.region}`,
            `Country: ${metadata.country}`,
            `ISP / Network Organization: ${metadata.isp}`,
            `ASN: ${metadata.asn}`,
            `Browser: ${metadata.browser}`,
            `Operating System: ${metadata.os}`,
            `Device: ${metadata.device}`,
            `Timezone: ${metadata.timezone}`,
            `Referrer: ${metadata.referrer}`,
            `User-Agent: ${metadata.userAgent}`
        ].filter((line) => line !== null).join('\n');

        const resendRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                from: fromAddress,
                to: [toAddress],
                reply_to: replyToAddress,
                subject: formattedSubject,
                html: htmlContent,
                text: textContent
            })
        });

        const resendData = await resendRes.json().catch(() => ({}));

        if (!resendRes.ok || (resendData && resendData.error)) {
            console.error('Resend API returned error:', resendData);
            return new Response(JSON.stringify({
                success: false,
                message: 'Unable to send your message. Please try again.'
            }), { status: 500, headers });
        }

        return new Response(JSON.stringify({
            success: true,
            verificationStatus,
            authMethod: normalizedAuthMethod,
            message: verifiedGoogle
                ? `Thank you! Your message has been sent with verified email (${verifiedGoogle.email}).`
                : 'Thank you! Your message has been sent successfully.'
        }), { status: 200, headers });

    } catch (err) {
        console.error('Unhandled error in Cloudflare Pages Function /api/contact:', err);
        return new Response(JSON.stringify({
            success: false,
            message: 'Unable to send your message. Please try again.'
        }), { status: 500, headers });
    }
}

export async function onRequestOptions(context) {
    const { request, env } = context || {};
    const { headers, isOriginAllowed } = getCorsContext(request, env);

    if (!isOriginAllowed) {
        return new Response(null, { status: 403, headers });
    }

    return new Response(null, {
        status: 204,
        headers
    });
}
