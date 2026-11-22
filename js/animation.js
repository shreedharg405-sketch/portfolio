// ================================================================
// ADVANCED CREATIVE ANIMATIONS & SCROLL DYNAMICS CONTROLLER
// Features: Lenis Smooth Scroll, Ambient Starfield Particles,
//           Velocity Marquee Acceleration, 3D Project Parallax,
//           Focus Lighting, Numeric Roll & Scroll HUD
// ================================================================
'use strict';

document.addEventListener('DOMContentLoaded', () => {

    // ------------------------------------------------------------
    // 1. INERTIAL SMOOTH SCROLL (LENIS ENGINE)
    // ------------------------------------------------------------
    let lenis = null;
    if (typeof Lenis !== 'undefined') {
        lenis = new Lenis({
            duration: 1.15,
            easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
            orientation: 'vertical',
            gestureOrientation: 'vertical',
            smoothWheel: true,
            wheelMultiplier: 1.0,
            touchMultiplier: 1.6,
            infinite: false
        });
        window.lenis = lenis;

        function raf(time) {
            lenis.raf(time);
            requestAnimationFrame(raf);
        }
        requestAnimationFrame(raf);
    }

    // Smooth Anchor Navigation via Lenis
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
            const href = this.getAttribute('href');
            if (href && href !== '#' && href.length > 1) {
                const targetEl = document.querySelector(href);
                if (targetEl) {
                    e.preventDefault();
                    if (lenis) {
                        lenis.scrollTo(targetEl, { offset: -70, duration: 1.2 });
                    } else {
                        targetEl.scrollIntoView({ behavior: 'smooth' });
                    }
                }
            }
        });
    });

    // ------------------------------------------------------------
    // 2. DYNAMIC TYPING EFFECT IN HERO
    // ------------------------------------------------------------
    const typedRoleElement = document.getElementById('typedRole');
    if (typedRoleElement) {
        const roles = [
            'Software Developer',
            'Full-Stack Developer',
            'FastAPI & React Builder',
            'Embedded Systems & IoT Engineer',
            'ECE Engineering Student'
        ];
        let roleIndex = 0;
        let charIndex = 0;
        let isDeleting = false;
        let typingSpeed = 90;

        function typeLoop() {
            const currentRole = roles[roleIndex];

            if (isDeleting) {
                typedRoleElement.textContent = currentRole.substring(0, charIndex - 1);
                charIndex--;
                typingSpeed = 45;
            } else {
                typedRoleElement.textContent = currentRole.substring(0, charIndex + 1);
                charIndex++;
                typingSpeed = 90;
            }

            if (!isDeleting && charIndex === currentRole.length) {
                isDeleting = true;
                typingSpeed = 1800;
            } else if (isDeleting && charIndex === 0) {
                isDeleting = false;
                roleIndex = (roleIndex + 1) % roles.length;
                typingSpeed = 400;
            }

            setTimeout(typeLoop, typingSpeed);
        }

        setTimeout(typeLoop, 800);
    }

    // ------------------------------------------------------------
    // 4. INTERACTIVE PROJECT FILTERING WITH SPRING REVEAL
    // ------------------------------------------------------------
    const filterBtns = document.querySelectorAll('.project-filter-btn');
    const projectEntries = document.querySelectorAll('.project-entry');

    if (filterBtns.length > 0 && projectEntries.length > 0) {
        filterBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const category = btn.getAttribute('data-filter') || 'all';

                filterBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                projectEntries.forEach((entry, idx) => {
                    const entryCat = entry.getAttribute('data-category') || '';
                    const match = category === 'all' || entryCat.includes(category);

                    if (match) {
                        entry.style.display = 'grid';
                        setTimeout(() => {
                            entry.style.opacity = '1';
                            entry.style.transform = 'translateY(0) scale(1)';
                        }, idx * 40);
                    } else {
                        entry.style.opacity = '0';
                        entry.style.transform = 'translateY(18px) scale(0.97)';
                        setTimeout(() => {
                            if (!entry.getAttribute('data-category').includes(btn.getAttribute('data-filter') || 'all') && (btn.getAttribute('data-filter') !== 'all')) {
                                entry.style.display = 'none';
                            }
                        }, 250);
                    }
                });
            });
        });
    }

    // ------------------------------------------------------------
    // 5. STAGGERED SCROLL REVEAL OBSERVER
    // ------------------------------------------------------------
    const revealElements = document.querySelectorAll(
        '.reveal, .section-head, .project-entry, .skill-card, .work-entry, .edu-card, .credential-card, .stat-box, .info-list-card'
    );
    
    const revealObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach((entry, idx) => {
            if (entry.isIntersecting) {
                setTimeout(() => {
                    entry.target.classList.add('is-revealed');
                }, 50);
                observer.unobserve(entry.target);
            }
        });
    }, {
        threshold: 0.10,
        rootMargin: '0px 0px -40px 0px'
    });

    revealElements.forEach(el => revealObserver.observe(el));

    // ------------------------------------------------------------
    // 6. NUMERIC COUNTER ANIMATION WITH EXPONENTIAL EASING
    // ------------------------------------------------------------
    const statNumbers = document.querySelectorAll('.stat-num[data-count]');
    if (statNumbers.length > 0) {
        const statsObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const target = parseInt(entry.target.getAttribute('data-count'), 10);
                    if (!isNaN(target)) {
                        let startTime = null;
                        const duration = 1200; // ms

                        function animateCount(timestamp) {
                            if (!startTime) startTime = timestamp;
                            const progress = Math.min((timestamp - startTime) / duration, 1);
                            // Ease-out cubic curve
                            const easeOut = 1 - Math.pow(1 - progress, 3);
                            const current = Math.floor(easeOut * target);

                            entry.target.textContent = current < 10 ? `0${current}` : `${current}`;

                            if (progress < 1) {
                                requestAnimationFrame(animateCount);
                            } else {
                                entry.target.textContent = target < 10 ? `0${target}` : `${target}`;
                            }
                        }

                        requestAnimationFrame(animateCount);
                    }
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.35 });

        statNumbers.forEach(num => statsObserver.observe(num));
    }

    // ------------------------------------------------------------
    // 7. SCROLL DYNAMICS: VELOCITY MARQUEES, PARALLAX & HUD
    // ------------------------------------------------------------
    const marqueeTracks = document.querySelectorAll('.tool-marquee-track');
    let marqueeAnims = [];
    marqueeTracks.forEach(track => {
        if (track.getAnimations) {
            track.getAnimations().forEach(a => marqueeAnims.push(a));
        }
    });

    let velocityTimeout;
    function handleMarqueeVelocity(vel) {
        if (marqueeAnims.length === 0) {
            marqueeTracks.forEach(track => {
                if (track.getAnimations) {
                    track.getAnimations().forEach(a => marqueeAnims.push(a));
                }
            });
        }
        const mult = Math.min(3.8, Math.max(1, 1 + Math.abs(vel) * 0.07));
        marqueeAnims.forEach(anim => {
            if (anim && anim.playbackRate !== undefined) {
                anim.playbackRate = mult;
            }
        });

        clearTimeout(velocityTimeout);
        velocityTimeout = setTimeout(() => {
            marqueeAnims.forEach(anim => {
                if (anim && anim.playbackRate !== undefined) {
                    anim.playbackRate = 1;
                }
            });
        }, 160);
    }

    const heroContent = document.querySelector('.home-content');
    const heroLeft = document.querySelector('.home-left');
    const profileVisual = document.querySelector('.profile-visual-container');
    const heroScrollCue = document.querySelector('.hero-scroll-cue');
    const heroAura = document.querySelector('.hero-ambient-aura');
    const heroBeam = document.querySelector('.hero-light-beam');
    const heroWatermark = document.querySelector('.hero-watermark-text');
    const homeSection = document.getElementById('home');
    const sections = document.querySelectorAll('section[id]');

    // Desktop Interactive Mouse Parallax in Hero
    const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (homeSection && isFinePointer) {
        let mouseTicking = false;
        homeSection.addEventListener('mousemove', (e) => {
            if (!mouseTicking) {
                requestAnimationFrame(() => {
                    const rect = homeSection.getBoundingClientRect();
                    const xNorm = (e.clientX - rect.left) / rect.width - 0.5;
                    const yNorm = (e.clientY - rect.top) / rect.height - 0.5;

                    if (heroAura) {
                        heroAura.style.transform = `translate(${xNorm * 38}px, ${yNorm * 38}px) scale(1.02)`;
                    }
                    if (heroBeam) {
                        heroBeam.style.transform = `rotate(-25deg) translate(${xNorm * -24}px, ${yNorm * -24}px)`;
                    }
                    if (heroWatermark) {
                        heroWatermark.style.transform = `translateX(${xNorm * -32}px)`;
                    }
                    mouseTicking = false;
                });
                mouseTicking = true;
            }
        });
    }

    function onScrollFrame(scrollPos, velocity) {
        // A. Marquee velocity response
        if (Math.abs(velocity) > 0.08) {
            handleMarqueeVelocity(velocity);
        }

        // B. Hero Awwwards-style multi-plane depth & swipe parallax
        if (scrollPos < 1100) {
            if (heroContent) {
                heroContent.style.transform = `translateY(${(scrollPos * 0.08).toFixed(1)}px)`;
            }
            if (heroLeft) {
                const textOpacity = Math.max(0, 1 - scrollPos / 650);
                heroLeft.style.opacity = textOpacity.toFixed(2);
            }
            if (profileVisual) {
                const cardY = (scrollPos * 0.12).toFixed(1);
                const cardScale = Math.max(0.90, 1 - scrollPos * 0.00022).toFixed(3);
                profileVisual.style.transform = `translateY(${cardY}px) scale(${cardScale})`;
            }
            if (heroScrollCue) {
                const cueOpacity = Math.max(0, 1 - scrollPos / 140);
                const cueY = (scrollPos * 0.35).toFixed(1);
                heroScrollCue.style.opacity = cueOpacity.toFixed(2);
                heroScrollCue.style.transform = `translateY(${cueY}px)`;
                heroScrollCue.style.pointerEvents = cueOpacity < 0.1 ? 'none' : 'auto';
            }
            if (heroAura) {
                const auraY = (scrollPos * 0.22).toFixed(1);
                heroAura.style.transform = `translateY(${auraY}px)`;
            }
            if (heroWatermark) {
                const wmX = (scrollPos * -0.16).toFixed(1);
                heroWatermark.style.transform = `translateX(${wmX}px)`;
            }
        }

        // C. Project card parallax & active focus spotlight
        const vh = window.innerHeight;
        const centerY = vh / 2;

        projectEntries.forEach(card => {
            const rect = card.getBoundingClientRect();
            if (rect.top < vh && rect.bottom > 0) {
                const cardCenter = rect.top + rect.height / 2;
                const distFromCenter = Math.abs(centerY - cardCenter);

                if (distFromCenter < 240) {
                    card.classList.add('in-view-focus');
                } else {
                    card.classList.remove('in-view-focus');
                }

                // Parallax on image inside card
                const img = card.querySelector('.project-visual img');
                if (img) {
                    const progress = (vh - rect.top) / (vh + rect.height);
                    const yOffset = (progress - 0.5) * 32;
                    img.style.transform = `scale(1.08) translateY(${yOffset.toFixed(1)}px)`;
                }
            }
        });
    }

    let lastY = window.scrollY;
    if (lenis) {
        lenis.on('scroll', (e) => {
            onScrollFrame(e.scroll, e.velocity);
        });
    } else {
        window.addEventListener('scroll', () => {
            const currentY = window.scrollY;
            const vel = currentY - lastY;
            lastY = currentY;
            onScrollFrame(currentY, vel);
        }, { passive: true });
    }

    // Initial pass on load
    onScrollFrame(window.scrollY, 0);
});
