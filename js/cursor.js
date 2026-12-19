// ================================================================
// CREATIVE INTERACTIONS: 3D CARD TILT, HOLOGRAPHIC DEPTH & MAGNETIC PHYSICS
// ================================================================
'use strict';

document.addEventListener('DOMContentLoaded', () => {

    const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    // 0. Custom Motion-Trail Circle Cursor (Glowing Dot + 3 Spring-Glide Terracotta Rings)
    if (isFinePointer) {
        const dot = document.createElement('div');
        dot.className = 'custom-cursor-dot';
        dot.setAttribute('aria-hidden', 'true');

        const ringConfigs = [
            { cls: 'custom-cursor-ring ring-lead', lerp: 0.22 },
            { cls: 'custom-cursor-ring ring-trail-1', lerp: 0.13 },
            { cls: 'custom-cursor-ring ring-trail-2', lerp: 0.08 }
        ];

        const rings = ringConfigs.map(cfg => {
            const el = document.createElement('div');
            el.className = cfg.cls;
            el.setAttribute('aria-hidden', 'true');
            document.body.appendChild(el);
            return { el, lerp: cfg.lerp, x: -100, y: -100 };
        });

        document.body.appendChild(dot);

        let mouseX = -100;
        let mouseY = -100;
        let isActivated = false;
        let rafId = null;

        const interactiveSel = 'a, button, [role="button"], .portal-rail-btn, .social-icon, .project-entry.is-portal-ahead, .deck-dot, .filter-btn';
        const textInputSel = 'input, textarea, select, [contenteditable="true"]';

        function animateRings() {
            let leadX = mouseX;
            let leadY = mouseY;
            rings.forEach((r, idx) => {
                const targetX = idx === 0 ? mouseX : leadX;
                const targetY = idx === 0 ? mouseY : leadY;
                r.x += (targetX - r.x) * r.lerp;
                r.y += (targetY - r.y) * r.lerp;
                r.el.style.transform = `translate3d(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
                leadX = r.x;
                leadY = r.y;
            });
            rafId = requestAnimationFrame(animateRings);
        }

        document.addEventListener('mousemove', (e) => {
            mouseX = e.clientX;
            mouseY = e.clientY;
            dot.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0) translate(-50%, -50%)`;

            if (!isActivated) {
                isActivated = true;
                rings.forEach(r => { r.x = mouseX; r.y = mouseY; });
                document.body.classList.add('has-custom-cursor');
                if (!rafId) rafId = requestAnimationFrame(animateRings);
            }

            dot.classList.remove('is-hidden');
            rings.forEach(r => r.el.classList.remove('is-hidden'));
        }, { passive: true });

        document.addEventListener('mouseover', (e) => {
            const target = e.target;
            if (!target || !target.closest) return;
            const isText = !!target.closest(textInputSel);
            const isInteractive = !isText && !!target.closest(interactiveSel);
            rings.forEach(r => {
                r.el.classList.toggle('is-hover', isInteractive);
                r.el.classList.toggle('is-text', isText);
            });
            dot.classList.toggle('is-hover', isInteractive);
            dot.classList.toggle('is-text', isText);
        }, { passive: true });

        document.addEventListener('mousedown', () => {
            rings.forEach(r => r.el.classList.add('is-pressed'));
            dot.classList.add('is-pressed');
        }, { passive: true });

        document.addEventListener('mouseup', () => {
            rings.forEach(r => r.el.classList.remove('is-pressed'));
            dot.classList.remove('is-pressed');
        }, { passive: true });

        document.addEventListener('mouseleave', () => {
            dot.classList.add('is-hidden');
            rings.forEach(r => r.el.classList.add('is-hidden'));
        });

        document.addEventListener('mouseenter', () => {
            if (!isActivated) return;
            dot.classList.remove('is-hidden');
            rings.forEach(r => r.el.classList.remove('is-hidden'));
        });
    }

    // 1. Dynamic Card Border Glow & 3D Holographic Tilt
    const interactiveCards = document.querySelectorAll(
        '.tilt-card, .project-entry, .profile-card-frame, .skill-card, .work-entry, .edu-card, .credential-card, .stat-box'
    );

    interactiveCards.forEach(card => {
        // Inject localized border-glow element if not present
        if (!card.querySelector('.card-border-glow')) {
            const glow = document.createElement('div');
            glow.className = 'card-border-glow';
            card.appendChild(glow);
        }

        if (isFinePointer) {
            let bounds;

            function onMouseMove(e) {
                if (!bounds) bounds = card.getBoundingClientRect();
                const mouseX = e.clientX;
                const mouseY = e.clientY;
                const leftX = mouseX - bounds.left;
                const topY = mouseY - bounds.top;

                // Update localized card glow position
                card.style.setProperty('--card-mouse-x', `${leftX}px`);
                card.style.setProperty('--card-mouse-y', `${topY}px`);

                // Project deck cards manage their own 3D stacked transform
                if (card.classList.contains('project-entry')) return;

                // 3D Perspective Tilt calculation
                const centerX = leftX - bounds.width / 2;
                const centerY = topY - bounds.height / 2;
                const rotateX = (-centerY / (bounds.height / 2)) * 6.5;
                const rotateY = (centerX / (bounds.width / 2)) * 6.5;

                card.style.transform = `perspective(1100px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-4px)`;
            }

            card.addEventListener('mouseenter', () => {
                bounds = card.getBoundingClientRect();
                if (!card.classList.contains('project-entry')) {
                    card.style.transition = 'transform 0.12s ease-out, border-color 0.25s, box-shadow 0.25s';
                }
                card.classList.add('is-tilting');
            });

            card.addEventListener('mousemove', onMouseMove);

            card.addEventListener('mouseleave', () => {
                if (!card.classList.contains('project-entry')) {
                    card.style.transition = 'transform 0.55s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.25s, box-shadow 0.25s';
                    card.style.transform = 'perspective(1100px) rotateX(0deg) rotateY(0deg) translateY(0px)';
                }
                card.classList.remove('is-tilting');
                bounds = null;
            });
        }
    });

    // 2. Elastic Magnetic Attraction on Interactive Buttons
    if (isFinePointer) {
        const magneticElements = document.querySelectorAll(
            '.button, .social-icon, .theme-toggle, .project-filter-btn, .deck-nav-btn, .footer-back-to-top, .back-to-top'
        );

        magneticElements.forEach(btn => {
            btn.addEventListener('mousemove', (e) => {
                const rect = btn.getBoundingClientRect();
                const x = e.clientX - rect.left - rect.width / 2;
                const y = e.clientY - rect.top - rect.height / 2;
                btn.style.transition = 'transform 0.1s ease-out';
                btn.style.transform = `translate(${x * 0.26}px, ${y * 0.26}px)`;
            });

            btn.addEventListener('mouseleave', () => {
                btn.style.transition = 'transform 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
                btn.style.transform = 'translate(0px, 0px)';
            });
        });
    }

    // 3. Floating Tech Badges Proximity Repulsion in Hero
    const floatingBadges = document.querySelectorAll('.floating-badge');
    if (floatingBadges.length > 0 && isFinePointer) {
        window.addEventListener('mousemove', (e) => {
            floatingBadges.forEach(badge => {
                const rect = badge.getBoundingClientRect();
                const badgeCenterX = rect.left + rect.width / 2;
                const badgeCenterY = rect.top + rect.height / 2;
                const dx = e.clientX - badgeCenterX;
                const dy = e.clientY - badgeCenterY;
                const distance = Math.hypot(dx, dy);

                if (distance < 110) {
                    const force = (110 - distance) / 110;
                    const moveX = -(dx / distance) * force * 16;
                    const moveY = -(dy / distance) * force * 16;
                    badge.style.transform = `translate(${moveX}px, ${moveY}px) scale(1.04)`;
                } else {
                    badge.style.transform = '';
                }
            });
        }, { passive: true });
    }
});
