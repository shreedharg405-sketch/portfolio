// ================================================================
// CREATIVE INTERACTIONS: 3D CARD TILT, HOLOGRAPHIC DEPTH & MAGNETIC PHYSICS
// ================================================================
'use strict';

document.addEventListener('DOMContentLoaded', () => {

    const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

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

                // 3D Perspective Tilt calculation
                const centerX = leftX - bounds.width / 2;
                const centerY = topY - bounds.height / 2;
                const rotateX = (-centerY / (bounds.height / 2)) * 6.5;
                const rotateY = (centerX / (bounds.width / 2)) * 6.5;

                card.style.transform = `perspective(1100px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-4px)`;
            }

            card.addEventListener('mouseenter', () => {
                bounds = card.getBoundingClientRect();
                card.style.transition = 'transform 0.12s ease-out, border-color 0.25s, box-shadow 0.25s';
                card.classList.add('is-tilting');
            });

            card.addEventListener('mousemove', onMouseMove);

            card.addEventListener('mouseleave', () => {
                card.style.transition = 'transform 0.55s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.25s, box-shadow 0.25s';
                card.style.transform = 'perspective(1100px) rotateX(0deg) rotateY(0deg) translateY(0px)';
                card.classList.remove('is-tilting');
                bounds = null;
            });
        }
    });

    // 2. Elastic Magnetic Attraction on Interactive Buttons
    if (isFinePointer) {
        const magneticElements = document.querySelectorAll(
            '.button, .social-icon, .theme-toggle, .project-filter-btn, .footer-back-to-top, .back-to-top'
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
