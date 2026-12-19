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
    // 4. 3D STACKED CARD DECK SWIPE & CATEGORY FILTERING
    // ------------------------------------------------------------
    const filterBtns = document.querySelectorAll('.project-filter-btn');
    const projectEntries = Array.from(document.querySelectorAll('.project-entry'));
    const projectsSection = document.getElementById('projects');
    const projectsTrack = document.getElementById('projectsTrack');
    const projectsStickyPin = document.getElementById('projectsStickyPin');
    const projectsDeck = document.getElementById('projectsDeck');
    const deckPrevBtn = document.getElementById('deckPrevBtn');
    const deckNextBtn = document.getElementById('deckNextBtn');
    const deckCounter = document.getElementById('deckCounter');
    const deckDotsWrap = document.getElementById('deckDots');

    let visibleCards = projectEntries.slice();
    let activeDeckIndex = 0;
    let isFlipping = false;
    let isStickyActive = false;
    let suppressScrollSync = false;
    let queuedScrollIdx = null;
    let activeStickyTop = 70;
    const projectEffect = projectsSection ? (projectsSection.getAttribute('data-project-effect') || '1') : '1';
    let bentoStripEl = null;
    let splitIndexEl = null;
    let portalRailEl = null;

    function renderPortalRail() {
        if (projectEffect !== '14' || !projectsDeck) return;
        const stage = projectsDeck.parentElement;
        if (!portalRailEl && stage) {
            portalRailEl = document.createElement('nav');
            portalRailEl.className = 'portal-rail';
            portalRailEl.setAttribute('aria-label', 'Project timeline navigation');
            stage.insertBefore(portalRailEl, projectsDeck);
        }
        if (!portalRailEl) return;
        portalRailEl.innerHTML = '';
        visibleCards.forEach((card, idx) => {
            const num = card.querySelector('.project-num')?.textContent?.trim() || '';
            const title = card.querySelector('.project-entry-title')?.textContent?.trim() || '';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'portal-rail-btn' + (idx === activeDeckIndex ? ' active' : '');
            btn.innerHTML = `<span class="portal-rail-num">${num}</span><span class="portal-rail-title">${title}</span>`;
            btn.addEventListener('click', () => {
                if (idx === activeDeckIndex) return;
                flipDeckTo(idx, idx > activeDeckIndex ? 1 : -1, true);
            });
            portalRailEl.appendChild(btn);
        });
    }

    function renderSplitIndex() {
        if (projectEffect !== '5' || !projectsDeck) return;
        const stage = projectsDeck.parentElement;
        if (!splitIndexEl && stage) {
            splitIndexEl = document.createElement('div');
            splitIndexEl.className = 'split-index';
            splitIndexEl.setAttribute('aria-label', 'Project index');
            stage.insertBefore(splitIndexEl, projectsDeck);
        }
        if (!splitIndexEl) return;
        splitIndexEl.innerHTML = '';
        visibleCards.forEach((card, idx) => {
            const num = card.querySelector('.project-num')?.textContent?.trim() || '';
            const title = card.querySelector('.project-entry-title')?.textContent?.trim() || '';
            const tags = card.querySelectorAll('.project-meta-row .tag');
            const sub = tags.length ? tags[tags.length - 1].textContent.trim() : '';
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'split-row' + (idx === activeDeckIndex ? ' active' : '');
            row.innerHTML = `
                <span class="split-row-num">${num}</span>
                <span class="split-row-info">
                    <span class="split-row-title">${title}</span>
                    <span class="split-row-sub">${sub}</span>
                </span>
                <i class="fas fa-arrow-right split-row-arrow" aria-hidden="true"></i>
            `;
            row.addEventListener('click', () => {
                if (idx === activeDeckIndex) return;
                flipDeckTo(idx, idx > activeDeckIndex ? 1 : -1, true);
            });
            splitIndexEl.appendChild(row);
        });
    }

    function renderBentoStrip() {
        if (projectEffect !== '4' || !projectsDeck) return;
        const stage = projectsDeck.parentElement;
        if (!bentoStripEl && stage) {
            bentoStripEl = document.createElement('div');
            bentoStripEl.className = 'bento-strip';
            bentoStripEl.setAttribute('aria-label', 'Select featured project');
            stage.appendChild(bentoStripEl);
        }
        if (!bentoStripEl) return;
        bentoStripEl.innerHTML = '';
        visibleCards.forEach((card, idx) => {
            const num = card.querySelector('.project-num')?.textContent?.trim() || '';
            const title = card.querySelector('.project-entry-title')?.textContent?.trim() || '';
            const imgSrc = card.querySelector('.project-visual img')?.getAttribute('src') || '';
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = 'bento-tile' + (idx === activeDeckIndex ? ' active' : '');
            tile.innerHTML = `
                <div class="bento-tile-thumb"><img src="${imgSrc}" alt="${title}"></div>
                <span class="bento-tile-num">${num}</span>
                <span class="bento-tile-title">${title}</span>
            `;
            tile.addEventListener('mousemove', (e) => {
                const r = tile.getBoundingClientRect();
                tile.style.setProperty('--mx', `${e.clientX - r.left}px`);
                tile.style.setProperty('--my', `${e.clientY - r.top}px`);
            });
            tile.addEventListener('click', () => {
                if (idx === activeDeckIndex) return;
                flipDeckTo(idx, idx > activeDeckIndex ? 1 : -1, true);
            });
            bentoStripEl.appendChild(tile);
        });
    }
    let drumAngle = 0;
    let drumRadius = 0;
    let rolodexAngle = 0;
    let rolodexRadius = 0;

    function getRolodexRadius(total) {
        if (!projectsDeck || total <= 1) return 0;
        const h = Math.max(260, parseFloat(projectsDeck.style.height) || projectsDeck.offsetHeight || 360);
        if (total === 2) return Math.round(h * 0.56);
        const apothem = (h / 2) / Math.tan(Math.PI / total);
        return Math.round(apothem + Math.max(30, h * 0.12));
    }

    function getDrumRadius(total) {
        if (!projectsDeck || total <= 1) return 0;
        const w = Math.max(280, projectsDeck.clientWidth || 720);
        if (total === 2) return Math.round(w * 0.44);
        const apothem = (w / 2) / Math.tan(Math.PI / total);
        return Math.round(apothem + Math.max(28, w * 0.08));
    }

    // Click side/edge faces on 3D effects (03, 06, 07, 08, 09, 11, 12, 13, 14) to bring to front
    if (projectEffect === '3' || projectEffect === '6' || projectEffect === '7' || projectEffect === '8' || projectEffect === '9' || projectEffect === '11' || projectEffect === '12' || projectEffect === '13' || projectEffect === '14') {
        projectEntries.forEach(card => {
            card.addEventListener('click', (e) => {
                if (e.target.closest('a, button')) return;
                const idx = visibleCards.indexOf(card);
                if (idx !== -1 && idx !== activeDeckIndex) {
                    const total = visibleCards.length;
                    let delta = idx - activeDeckIndex;
                    if (total > 2 && delta > total / 2) delta -= total;
                    if (total > 2 && delta < -total / 2) delta += total;
                    flipDeckTo(idx, delta >= 0 ? 1 : -1, true);
                }
            });
        });
    }

    // Inject vertical origami spine labels for Effect 13
    if (projectEffect === '13') {
        projectEntries.forEach(card => {
            if (card.querySelector('.accordion-spine')) return;
            const num = card.querySelector('.project-num')?.textContent?.trim() || '';
            const title = card.querySelector('.project-entry-title')?.textContent?.trim() || '';
            const spine = document.createElement('div');
            spine.className = 'accordion-spine';
            spine.innerHTML = `<span class="accordion-spine-num">${num}</span><span class="accordion-spine-title">${title}</span><span class="accordion-spine-dot"></span>`;
            card.prepend(spine);
        });
    }

    // Inject Apple-Wallet peek strips & click-to-open for Effect 02
    if (projectEffect === '2') {
        projectEntries.forEach(card => {
            if (card.querySelector('.deck-peek-strip')) return;
            const num = card.querySelector('.project-num')?.textContent?.trim() || '';
            const title = card.querySelector('.project-entry-title')?.textContent?.trim() || '';
            const strip = document.createElement('div');
            strip.className = 'deck-peek-strip';
            strip.innerHTML = `<span class="peek-left"><span class="peek-num">${num}</span><span>${title}</span></span><span class="peek-hint">Click to view &uarr;</span>`;
            card.prepend(strip);

            card.addEventListener('click', (e) => {
                if (e.target.closest('a, button')) return;
                const idx = visibleCards.indexOf(card);
                if (idx !== -1 && idx !== activeDeckIndex) {
                    flipDeckTo(idx, idx > activeDeckIndex ? 1 : -1, true);
                }
            });
        });
    }

    function pad2(n) {
        return String(n).padStart(2, '0');
    }

    function measureDeckHeight() {
        if (!projectsDeck || visibleCards.length === 0) return;
        if (projectEffect === '4' || projectEffect === '5' || projectEffect === '13') {
            projectsDeck.style.height = 'auto';
            return;
        }
        projectsDeck.style.height = 'auto';
        let maxH = 0;
        visibleCards.forEach(card => {
            const prevDisplay = card.style.display;
            const prevPos = card.style.position;
            const prevVis = card.style.visibility;
            card.style.display = 'grid';
            card.style.position = 'relative';
            card.style.visibility = 'hidden';
            const h = card.offsetHeight;
            if (h > maxH) maxH = h;
            card.style.display = prevDisplay;
            card.style.position = prevPos;
            card.style.visibility = prevVis;
        });
        projectsDeck.style.height = `${Math.max(310, maxH)}px`;
    }

    function setupStickyTrack() {
        if (!projectsSection || !projectsTrack || !projectsStickyPin) return;
        const pinHeight = projectsStickyPin.offsetHeight;
        const canPinDesktop = window.innerWidth > 768 && visibleCards.length > 1 && pinHeight <= window.innerHeight - 10;

        if (canPinDesktop) {
            activeStickyTop = Math.max(54, Math.min(72, Math.floor((window.innerHeight - pinHeight) * 0.55)));
            projectsStickyPin.style.top = `${activeStickyTop}px`;
            const stepPx = Math.max(200, Math.min(300, Math.round(window.innerHeight * 0.3)));
            const trackHeight = pinHeight + visibleCards.length * stepPx;
            projectsTrack.style.minHeight = `${trackHeight}px`;
            projectsSection.classList.remove('is-sticky-off');
            isStickyActive = true;
        } else {
            projectsSection.classList.add('is-sticky-off');
            projectsTrack.style.minHeight = 'auto';
            projectsStickyPin.style.top = '';
            isStickyActive = false;
        }
    }

    function syncScrollToDeckIndex(idx) {
        if (!isStickyActive || !projectsTrack || !projectsStickyPin || visibleCards.length <= 1) return;
        const total = visibleCards.length;
        const trackRect = projectsTrack.getBoundingClientRect();
        const maxTravel = Math.max(0, projectsTrack.offsetHeight - projectsStickyPin.offsetHeight);
        const inProjectsZone = trackRect.top <= activeStickyTop + 140 && trackRect.bottom >= window.innerHeight * 0.45;
        if (!inProjectsZone || maxTravel <= 0) return;

        const trackDocTop = trackRect.top + window.scrollY;
        const sliceRatio = idx === 0 ? 0.04 : (idx === total - 1 ? 0.96 : (idx + 0.5) / total);
        const targetScroll = trackDocTop - activeStickyTop + sliceRatio * maxTravel;
        suppressScrollSync = true;
        if (window.lenis) {
            window.lenis.scrollTo(targetScroll, { duration: 0.45 });
        } else {
            window.scrollTo({ top: targetScroll, behavior: 'smooth' });
        }
        setTimeout(() => { suppressScrollSync = false; }, 520);
    }

    function renderDots() {
        if (!deckDotsWrap) return;
        deckDotsWrap.innerHTML = '';
        visibleCards.forEach((_, idx) => {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'deck-dot' + (idx === activeDeckIndex ? ' active' : '');
            dot.setAttribute('aria-label', `Show project ${idx + 1}`);
            dot.addEventListener('click', () => {
                if (idx === activeDeckIndex) return;
                flipDeckTo(idx, idx > activeDeckIndex ? 1 : -1, true);
            });
            deckDotsWrap.appendChild(dot);
        });
    }

    function layoutDeck() {
        const total = visibleCards.length;
        const isMobile = window.innerWidth <= 920;
        const wing1X = isMobile ? 10 : 21;
        const wing2X = isMobile ? 18 : 35;
        const wing1Yaw = isMobile ? 16 : 26;
        const wing2Yaw = isMobile ? 24 : 38;

        projectEntries.forEach(card => {
            if (!visibleCards.includes(card)) {
                card.style.display = 'none';
                card.style.pointerEvents = 'none';
            }
        });

        if (projectEffect === '13') {
            visibleCards.forEach((card, idx) => {
                card.style.display = 'grid';
                card.classList.remove('is-deck-front', 'is-accordion-left', 'is-accordion-right');
                card.style.transform = '';
                card.style.opacity = '1';
                card.style.filter = '';
                card.style.pointerEvents = 'auto';
                card.style.zIndex = idx === activeDeckIndex ? '20' : '5';
                if (idx === activeDeckIndex) {
                    card.classList.add('is-deck-front');
                } else if (idx < activeDeckIndex) {
                    card.classList.add('is-accordion-left');
                } else {
                    card.classList.add('is-accordion-right');
                }
            });
            if (deckCounter) {
                deckCounter.textContent = total > 0 ? `${pad2(activeDeckIndex + 1)} / ${pad2(total)}` : '00 / 00';
            }
            const disableNav = total <= 1;
            if (deckPrevBtn) deckPrevBtn.disabled = disableNav;
            if (deckNextBtn) deckNextBtn.disabled = disableNav;
            if (deckDotsWrap) {
                const dots = deckDotsWrap.querySelectorAll('.deck-dot');
                dots.forEach((d, idx) => d.classList.toggle('active', idx === activeDeckIndex));
            }
            return;
        }

        if (projectEffect === '5') {
            visibleCards.forEach((card, idx) => {
                const isActive = idx === activeDeckIndex;
                card.style.display = isActive ? 'grid' : 'none';
                card.classList.remove('is-deck-front', 'is-deck-peek', 'is-flipping-out', 'is-peeling-out', 'is-bento-active', 'is-split-active');
                if (isActive) {
                    void card.offsetWidth;
                    card.classList.add('is-deck-front', 'is-split-active');
                    card.style.opacity = '1';
                    card.style.filter = 'none';
                    card.style.transform = '';
                    card.style.pointerEvents = 'auto';
                }
            });
            if (splitIndexEl) {
                splitIndexEl.querySelectorAll('.split-row').forEach((r, idx) => {
                    r.classList.toggle('active', idx === activeDeckIndex);
                });
            }
            if (deckCounter) {
                deckCounter.textContent = total > 0 ? `${pad2(activeDeckIndex + 1)} / ${pad2(total)}` : '00 / 00';
            }
            const disableNav = total <= 1;
            if (deckPrevBtn) deckPrevBtn.disabled = disableNav;
            if (deckNextBtn) deckNextBtn.disabled = disableNav;
            return;
        }

        if (projectEffect === '4') {
            visibleCards.forEach((card, idx) => {
                const isActive = idx === activeDeckIndex;
                card.style.display = isActive ? 'grid' : 'none';
                card.classList.remove('is-deck-front', 'is-deck-peek', 'is-flipping-out', 'is-peeling-out', 'is-bento-active');
                if (isActive) {
                    void card.offsetWidth;
                    card.classList.add('is-deck-front', 'is-bento-active');
                    card.style.opacity = '1';
                    card.style.filter = 'none';
                    card.style.pointerEvents = 'auto';
                }
            });
            if (bentoStripEl) {
                bentoStripEl.querySelectorAll('.bento-tile').forEach((t, idx) => {
                    t.classList.toggle('active', idx === activeDeckIndex);
                });
            }
            if (deckCounter) {
                deckCounter.textContent = total > 0 ? `${pad2(activeDeckIndex + 1)} / ${pad2(total)}` : '00 / 00';
            }
            const disableNav = total <= 1;
            if (deckPrevBtn) deckPrevBtn.disabled = disableNav;
            if (deckNextBtn) deckNextBtn.disabled = disableNav;
            return;
        }

        if (projectEffect === '7' && projectsDeck) {
            const angleStep = total > 0 ? 360 / total : 0;
            rolodexRadius = getRolodexRadius(total);
            projectsDeck.style.transform = total > 1
                ? `translateZ(-${rolodexRadius}px) rotateX(${rolodexAngle.toFixed(2)}deg)`
                : 'translateZ(0px) rotateX(0deg)';
            visibleCards.forEach((card, idx) => {
                card.style.display = 'grid';
                card.classList.remove('is-deck-front', 'is-deck-peek', 'is-fan-side', 'is-flipping-out', 'is-peeling-out');
                let rel = (idx - activeDeckIndex + total) % total;
                if (total > 2 && rel > total / 2) rel -= total;
                const isFront = rel === 0;
                const isNeighbor = Math.abs(rel) === 1;
                card.classList.toggle('is-deck-front', isFront);
                card.style.transform = total > 1
                    ? `rotateX(${(-idx * angleStep).toFixed(2)}deg) translateZ(${rolodexRadius}px)`
                    : 'translate3d(0px, 0px, 0px)';
                card.style.opacity = isFront ? '1' : (isNeighbor ? '0.68' : '0.18');
                card.style.filter = isFront ? 'none' : (isNeighbor ? 'brightness(0.58)' : 'brightness(0.32)');
                card.style.zIndex = isFront ? '40' : (isNeighbor ? '20' : '5');
                card.style.pointerEvents = (isFront || isNeighbor) ? 'auto' : 'none';
            });
            if (deckCounter) {
                deckCounter.textContent = total > 0 ? `${pad2(activeDeckIndex + 1)} / ${pad2(total)}` : '00 / 00';
            }
            const disableNav = total <= 1;
            if (deckPrevBtn) deckPrevBtn.disabled = disableNav;
            if (deckNextBtn) deckNextBtn.disabled = disableNav;
            if (deckDotsWrap) {
                const dots = deckDotsWrap.querySelectorAll('.deck-dot');
                dots.forEach((d, idx) => d.classList.toggle('active', idx === activeDeckIndex));
            }
            return;
        }

        if (projectEffect === '3' && projectsDeck) {
            const angleStep = total > 0 ? 360 / total : 0;
            drumRadius = getDrumRadius(total);
            projectsDeck.style.transform = total > 1
                ? `translateZ(-${drumRadius}px) rotateY(${drumAngle.toFixed(2)}deg)`
                : 'translateZ(0px) rotateY(0deg)';
            visibleCards.forEach((card, idx) => {
                card.style.display = 'grid';
                card.classList.remove('is-deck-front', 'is-deck-peek', 'is-flipping-out', 'is-peeling-out');
                let rel = (idx - activeDeckIndex + total) % total;
                if (total > 2 && rel > total / 2) rel -= total;
                const isFront = rel === 0;
                const isSide = Math.abs(rel) === 1;
                card.classList.toggle('is-deck-front', isFront);
                card.style.transform = total > 1
                    ? `rotateY(${(idx * angleStep).toFixed(2)}deg) translateZ(${drumRadius}px)`
                    : 'translate3d(0px, 0px, 0px)';
                card.style.opacity = isFront ? '1' : (isSide ? '0.72' : '0.24');
                card.style.filter = isFront ? 'none' : (isSide ? 'brightness(0.62)' : 'brightness(0.36)');
                card.style.zIndex = isFront ? '40' : (isSide ? '20' : '5');
                card.style.pointerEvents = (isFront || isSide) ? 'auto' : 'none';
            });
            if (deckCounter) {
                deckCounter.textContent = total > 0 ? `${pad2(activeDeckIndex + 1)} / ${pad2(total)}` : '00 / 00';
            }
            const disableNav = total <= 1;
            if (deckPrevBtn) deckPrevBtn.disabled = disableNav;
            if (deckNextBtn) deckNextBtn.disabled = disableNav;
            if (deckDotsWrap) {
                const dots = deckDotsWrap.querySelectorAll('.deck-dot');
                dots.forEach((d, idx) => d.classList.toggle('active', idx === activeDeckIndex));
            }
            return;
        }

        visibleCards.forEach((card, idx) => {
            card.style.display = 'grid';
            card.classList.remove('is-deck-front', 'is-deck-peek', 'is-fan-side', 'is-book-past', 'is-book-next', 'is-tunnel-ahead', 'is-iso-side', 'is-helix-side', 'is-portal-ahead', 'is-glare-sweep', 'is-flipping-out', 'is-peeling-out');

            if (projectEffect === '14') {
                const rel = (idx - activeDeckIndex + total) % total;
                if (rel === 0) {
                    card.classList.add('is-deck-front');
                    void card.offsetWidth;
                    card.classList.add('is-glare-sweep');
                    card.style.transform = `translate3d(${isMobile ? '0%' : '-2%'}, 0px, ${isMobile ? 28 : 48}px) rotateY(0deg) rotateX(0deg) scale(1)`;
                    card.style.opacity = '1';
                    card.style.zIndex = '50';
                    card.style.pointerEvents = 'auto';
                    card.style.filter = 'none';
                } else if (rel === 1 || rel === 2) {
                    card.classList.add('is-portal-ahead');
                    const tx = rel * (isMobile ? 5 : 13);
                    const ty = -rel * (isMobile ? 14 : 22);
                    const tz = -rel * (isMobile ? 115 : 165);
                    const ry = isMobile ? 0 : (rel === 1 ? 14 : 21);
                    const rx = isMobile ? 0 : (rel === 1 ? 5 : 8);
                    const sc = rel === 1 ? 0.85 : 0.72;
                    card.style.transform = `translate3d(${tx}%, ${ty}px, ${tz}px) rotateY(-${ry}deg) rotateX(${rx}deg) scale(${sc})`;
                    card.style.opacity = rel === 1 ? '0.78' : '0.44';
                    card.style.zIndex = rel === 1 ? '32' : '18';
                    card.style.pointerEvents = 'auto';
                    card.style.filter = rel === 1 ? 'brightness(0.72)' : 'brightness(0.46)';
                } else {
                    card.style.transform = `translate3d(${isMobile ? '-10%' : '-16%'}, 24px, -210px) rotateY(14deg) scale(0.80)`;
                    card.style.opacity = '0';
                    card.style.zIndex = '4';
                    card.style.pointerEvents = 'none';
                    card.style.filter = 'brightness(0.35)';
                }
                if (portalRailEl) {
                    portalRailEl.querySelectorAll('.portal-rail-btn').forEach((b, bi) => {
                        b.classList.toggle('active', bi === activeDeckIndex);
                    });
                }
                return;
            }

            if (projectEffect === '12') {
                let rel = (idx - activeDeckIndex + total) % total;
                if (total > 2 && rel > total / 2) rel -= total;
                if (rel === 0) {
                    card.classList.add('is-deck-front');
                    card.style.transform = `translate3d(0px, 0px, ${isMobile ? 30 : 58}px) rotateY(0deg) rotateZ(0deg) scale(1)`;
                    card.style.opacity = '1';
                    card.style.zIndex = '50';
                    card.style.pointerEvents = 'auto';
                    card.style.filter = 'none';
                } else {
                    const absRel = Math.abs(rel);
                    const angle = rel * 1.15;
                    const tx = Math.sin(angle) * (isMobile ? 16 : 30);
                    const ty = rel * (isMobile ? 34 : 52);
                    const tz = -absRel * (isMobile ? 115 : 165);
                    const ry = -Math.sin(angle) * (isMobile ? 18 : 34);
                    const rz = rel * (isMobile ? 2 : 3.5);
                    const sc = Math.max(0.58, 1 - absRel * 0.16);
                    card.classList.add('is-helix-side');
                    card.style.transform = `translate3d(${tx.toFixed(1)}%, ${ty}px, ${tz}px) rotateY(${ry.toFixed(1)}deg) rotateZ(${rz.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
                    card.style.opacity = absRel <= 2 ? String(Math.max(0.32, 0.88 - absRel * 0.24)) : '0';
                    card.style.zIndex = String(42 - absRel * 10);
                    card.style.pointerEvents = absRel <= 2 ? 'auto' : 'none';
                    card.style.filter = `brightness(${Math.max(0.36, 0.86 - absRel * 0.22).toFixed(2)})`;
                }
                return;
            }

            if (projectEffect === '11') {
                let rel = (idx - activeDeckIndex + total) % total;
                if (total > 2 && rel > total / 2) rel -= total;
                if (rel === 0) {
                    card.classList.add('is-deck-front');
                    card.style.transform = `translate3d(0px, ${isMobile ? -6 : -14}px, ${isMobile ? 40 : 96}px) rotateX(0deg) rotateZ(0deg) scale(1)`;
                    card.style.opacity = '1';
                    card.style.zIndex = '50';
                    card.style.pointerEvents = 'auto';
                    card.style.filter = 'none';
                } else if (Math.abs(rel) === 1) {
                    const s = rel > 0 ? 1 : -1;
                    card.classList.add('is-iso-side');
                    card.style.transform = `translate3d(${s * (isMobile ? 14 : 28)}%, ${isMobile ? 44 : 62}px, -150px) rotateX(${isMobile ? 28 : 38}deg) rotateZ(${-s * (isMobile ? 8 : 14)}deg) scale(${isMobile ? 0.80 : 0.75})`;
                    card.style.opacity = '0.78';
                    card.style.zIndex = '28';
                    card.style.pointerEvents = 'auto';
                    card.style.filter = 'brightness(0.72)';
                } else if (Math.abs(rel) === 2) {
                    const s = rel > 0 ? 1 : -1;
                    card.classList.add('is-iso-side');
                    card.style.transform = `translate3d(${s * (isMobile ? 24 : 44)}%, ${isMobile ? 68 : 98}px, -290px) rotateX(${isMobile ? 34 : 44}deg) rotateZ(${-s * (isMobile ? 12 : 20)}deg) scale(${isMobile ? 0.68 : 0.61})`;
                    card.style.opacity = '0.46';
                    card.style.zIndex = '16';
                    card.style.pointerEvents = 'auto';
                    card.style.filter = 'brightness(0.48)';
                } else {
                    card.style.transform = 'translate3d(0px, 128px, -390px) rotateX(52deg) scale(0.50)';
                    card.style.opacity = '0';
                    card.style.zIndex = '1';
                    card.style.pointerEvents = 'none';
                    card.style.filter = 'brightness(0.32)';
                }
                return;
            }

            if (projectEffect === '10') {
                const depth = Math.round(Math.min(420, (projectsDeck?.clientWidth || 780) / 2));
                let rel = (idx - activeDeckIndex + total) % total;
                if (total > 2 && rel > total / 2) rel -= total;
                if (rel === 0) {
                    card.classList.add('is-deck-front');
                    card.style.transform = `translateZ(-${depth}px) rotateY(0deg) translateZ(${depth}px)`;
                    card.style.opacity = '1';
                    card.style.zIndex = '50';
                    card.style.pointerEvents = 'auto';
                    card.style.filter = 'none';
                } else if (rel === 1 || (total === 2 && rel === -1)) {
                    card.style.transform = `translateZ(-${depth}px) rotateY(90deg) translateZ(${depth}px)`;
                    card.style.opacity = '0.68';
                    card.style.zIndex = '25';
                    card.style.pointerEvents = 'none';
                    card.style.filter = 'brightness(0.54)';
                } else if (rel === -1) {
                    card.style.transform = `translateZ(-${depth}px) rotateY(-90deg) translateZ(${depth}px)`;
                    card.style.opacity = '0.68';
                    card.style.zIndex = '25';
                    card.style.pointerEvents = 'none';
                    card.style.filter = 'brightness(0.54)';
                } else {
                    card.style.transform = `translateZ(-${depth}px) rotateY(${rel > 0 ? 180 : -180}deg) translateZ(${depth}px)`;
                    card.style.opacity = '0';
                    card.style.zIndex = '1';
                    card.style.pointerEvents = 'none';
                    card.style.filter = 'brightness(0.32)';
                }
                return;
            }

            if (projectEffect === '9') {
                const diff = idx - activeDeckIndex;
                if (diff === 0) {
                    card.classList.add('is-deck-front');
                    card.style.transform = `translate3d(${isMobile ? '0%' : '-3%'}, 0px, 36px) rotateY(${isMobile ? 0 : 4}deg) rotateX(0deg) scale(1)`;
                    card.style.opacity = '1';
                    card.style.zIndex = '50';
                    card.style.pointerEvents = 'auto';
                    card.style.filter = 'none';
                } else if (diff > 0) {
                    const tx = diff * (isMobile ? 6 : 13);
                    const ty = -diff * (isMobile ? 12 : 18);
                    const tz = -diff * (isMobile ? 120 : 170);
                    const ry = isMobile ? 0 : Math.min(28, 12 + diff * 5);
                    const rx = isMobile ? 0 : Math.min(8, 2 + diff * 2);
                    const sc = Math.max(0.54, 1 - diff * 0.145);
                    card.classList.add('is-tunnel-ahead');
                    card.style.transform = `translate3d(${tx}%, ${ty}px, ${tz}px) rotateY(-${ry}deg) rotateX(${rx}deg) scale(${sc.toFixed(3)})`;
                    card.style.opacity = diff <= 3 ? String(Math.max(0.24, 0.94 - diff * 0.22)) : '0';
                    card.style.zIndex = String(46 - diff * 6);
                    card.style.pointerEvents = diff <= 3 ? 'auto' : 'none';
                    card.style.filter = `brightness(${Math.max(0.32, 0.90 - diff * 0.19).toFixed(2)})`;
                } else {
                    card.style.transform = `translate3d(${isMobile ? '-20%' : '-30%'}, 28px, 320px) rotateY(16deg) scale(1.16)`;
                    card.style.opacity = '0';
                    card.style.zIndex = '60';
                    card.style.pointerEvents = 'none';
                    card.style.filter = 'brightness(1.15)';
                }
                return;
            }

            if (projectEffect === '10') {
                const depth = Math.round(Math.min(420, (projectsDeck?.clientWidth || 780) / 2));
                const deg = Math.max(-52, Math.min(52, dx * 0.16));
                draggingCard.style.transform = `translateZ(-${depth}px) rotateY(${deg.toFixed(2)}deg) translateZ(${depth}px)`;
                const total = visibleCards.length;
                const dir = dx < 0 ? 1 : -1;
                const adj = visibleCards[(activeDeckIndex + dir + total) % total];
                if (adj && adj !== draggingCard) {
                    adj.style.transition = 'none';
                    adj.style.transform = `translateZ(-${depth}px) rotateY(${(dir * 90 + deg).toFixed(2)}deg) translateZ(${depth}px)`;
                    adj.style.opacity = String(Math.min(1, 0.58 + Math.abs(deg) / 90).toFixed(2));
                }
                return;
            }
            if (projectEffect === '8') {
                const diff = idx - activeDeckIndex;
                if (diff === 0) {
                    card.classList.add('is-deck-front');
                    card.style.transform = 'translate3d(0px, 0px, 24px) rotateY(0deg)';
                    card.style.opacity = '1';
                    card.style.zIndex = '50';
                    card.style.pointerEvents = 'auto';
                    card.style.filter = 'none';
                } else if (diff < 0) {
                    const past = Math.abs(diff);
                    const angle = Math.min(118, 96 + (past - 1) * 6);
                    card.classList.add('is-book-past');
                    card.style.transform = `translate3d(${-past * 6}px, 0px, ${-past * 24}px) rotateY(-${angle}deg)`;
                    card.style.opacity = past === 1 ? '0.68' : (past === 2 ? '0.38' : '0.14');
                    card.style.zIndex = String(35 - past * 4);
                    card.style.pointerEvents = past <= 2 ? 'auto' : 'none';
                    card.style.filter = `brightness(${Math.max(0.28, 0.56 - past * 0.1).toFixed(2)})`;
                } else {
                    card.classList.add('is-book-next');
                    const tx = Math.min(isMobile ? 28 : 56, diff * (isMobile ? 10 : 18));
                    const ty = diff * 3;
                    const tz = -diff * 36;
                    card.style.transform = `translate3d(${tx}px, ${ty}px, ${tz}px) rotateY(-${Math.min(10, diff * 2.5)}deg) scale(${Math.max(0.88, 1 - diff * 0.025).toFixed(3)})`;
                    card.style.opacity = diff <= 3 ? String(Math.max(0.35, 0.92 - diff * 0.16)) : '0';
                    card.style.zIndex = String(46 - diff * 5);
                    card.style.pointerEvents = diff <= 3 ? 'auto' : 'none';
                    card.style.filter = `brightness(${Math.max(0.38, 0.85 - diff * 0.14).toFixed(2)})`;
                }
                return;
            }

            if (projectEffect === '6') {
                let rel = (idx - activeDeckIndex + total) % total;
                if (total > 2 && rel > total / 2) rel -= total;
                if (rel === 0) {
                    card.classList.add('is-deck-front');
                    card.style.transform = 'translate3d(0px, 0px, 50px) rotateZ(0deg) scale(1)';
                    card.style.opacity = '1';
                    card.style.zIndex = '60';
                    card.style.pointerEvents = 'auto';
                    card.style.filter = 'none';
                } else {
                    const absRel = Math.abs(rel);
                    const rot = Math.max(-23, Math.min(23, rel * (isMobile ? 6.5 : 8.5)));
                    const tx = rel * (isMobile ? 42 : 122);
                    const ty = absRel * (isMobile ? 16 : 30) + (isMobile ? 16 : 24);
                    const tz = -absRel * 62;
                    const sc = Math.max(0.70, 1 - absRel * 0.105);
                    const op = Math.max(0.32, 0.90 - absRel * 0.22);
                    const br = Math.max(0.38, 0.80 - absRel * 0.16);
                    card.classList.add('is-fan-side');
                    card.style.transform = `translate3d(${tx}px, ${ty}px, ${tz}px) rotateZ(${rot}deg) scale(${sc.toFixed(3)})`;
                    card.style.opacity = op.toFixed(2);
                    card.style.zIndex = String(40 - absRel * 8);
                    card.style.pointerEvents = 'auto';
                    card.style.filter = `brightness(${br.toFixed(2)})`;
                }
                return;
            }

            if (projectEffect === '2') {
                const depth = (idx - activeDeckIndex + total) % total;
                if (depth === 0) {
                    card.classList.add('is-deck-front');
                    card.style.transform = 'translate3d(0px, 0px, 0px) rotateX(0deg) rotateY(0deg) scale(1)';
                    card.style.opacity = '1';
                    card.style.zIndex = '40';
                    card.style.pointerEvents = 'auto';
                    card.style.filter = 'none';
                } else if (depth <= 3) {
                    const yStep = isMobile ? 24 : 30;
                    const y = -depth * yStep;
                    const z = -depth * 60;
                    const sc = 1 - depth * 0.045;
                    const op = depth === 1 ? 0.96 : (depth === 2 ? 0.80 : 0.52);
                    const br = depth === 1 ? 0.86 : (depth === 2 ? 0.68 : 0.50);
                    card.classList.add('is-deck-peek');
                    card.style.transform = `translate3d(0px, ${y}px, ${z}px) scale(${sc.toFixed(3)})`;
                    card.style.opacity = String(op);
                    card.style.zIndex = String(40 - depth * 10);
                    card.style.pointerEvents = 'auto';
                    card.style.filter = `brightness(${br})`;
                } else {
                    card.style.transform = `translate3d(0px, ${isMobile ? -80 : -106}px, -240px) scale(0.82)`;
                    card.style.opacity = '0';
                    card.style.zIndex = '1';
                    card.style.pointerEvents = 'none';
                    card.style.filter = 'brightness(0.4)';
                }
                return;
            }

            let rel = (idx - activeDeckIndex + total) % total;
            if (total > 2 && rel > total / 2) rel -= total;

            if (rel === 0) {
                card.classList.add('is-deck-front');
                card.style.transform = 'translate3d(0px, 0px, 36px) rotateY(0deg) rotateX(0deg) scale(1)';
                card.style.opacity = '1';
                card.style.zIndex = '40';
                card.style.pointerEvents = 'auto';
                card.style.filter = 'none';
            } else if (Math.abs(rel) === 1) {
                const sign = rel > 0 ? 1 : -1;
                card.style.transform = `translate3d(${sign * wing1X}%, 10px, -140px) rotateY(${-sign * wing1Yaw}deg) scale(0.86)`;
                card.style.opacity = '0.76';
                card.style.zIndex = '25';
                card.style.pointerEvents = 'none';
                card.style.filter = 'brightness(0.68)';
            } else if (Math.abs(rel) === 2) {
                const sign = rel > 0 ? 1 : -1;
                card.style.transform = `translate3d(${sign * wing2X}%, 18px, -270px) rotateY(${-sign * wing2Yaw}deg) scale(0.73)`;
                card.style.opacity = '0.42';
                card.style.zIndex = '15';
                card.style.pointerEvents = 'none';
                card.style.filter = 'brightness(0.45)';
            } else {
                card.style.transform = 'translate3d(0px, 22px, -380px) rotateY(0deg) scale(0.62)';
                card.style.opacity = '0';
                card.style.zIndex = '1';
                card.style.pointerEvents = 'none';
                card.style.filter = 'brightness(0.35)';
            }
        });

        if (deckCounter) {
            deckCounter.textContent = total > 0 ? `${pad2(activeDeckIndex + 1)} / ${pad2(total)}` : '00 / 00';
        }
        const disableNav = total <= 1;
        if (deckPrevBtn) deckPrevBtn.disabled = disableNav;
        if (deckNextBtn) deckNextBtn.disabled = disableNav;

        if (deckDotsWrap) {
            const dots = deckDotsWrap.querySelectorAll('.deck-dot');
            dots.forEach((d, idx) => d.classList.toggle('active', idx === activeDeckIndex));
        }
    }

    function flipDeckTo(targetIdx, direction, shouldSyncScroll = true) {
        const total = visibleCards.length;
        if (total <= 1 || targetIdx === activeDeckIndex) return;

        if (isFlipping) {
            if (!shouldSyncScroll) {
                queuedScrollIdx = targetIdx;
            }
            return;
        }
        isFlipping = true;
        if (projectEffect === '3') {
            const angleStep = 360 / total;
            let delta = targetIdx - activeDeckIndex;
            if (total > 2 && delta > total / 2) delta -= total;
            if (total > 2 && delta < -total / 2) delta += total;
            drumAngle -= delta * angleStep;
        }
        if (projectEffect === '7') {
            const angleStep = 360 / total;
            let delta = targetIdx - activeDeckIndex;
            if (total > 2 && delta > total / 2) delta -= total;
            if (total > 2 && delta < -total / 2) delta += total;
            rolodexAngle += delta * angleStep;
        }
        const outgoingCard = projectEffect === '2' && direction > 0 ? visibleCards[activeDeckIndex] : null;
        if (outgoingCard) {
            outgoingCard.classList.add('is-peeling-out');
            setTimeout(() => {
                activeDeckIndex = targetIdx;
                layoutDeck();
                outgoingCard.classList.remove('is-peeling-out');
            }, 130);
        } else {
            activeDeckIndex = targetIdx;
            layoutDeck();
        }

        if (shouldSyncScroll) {
            syncScrollToDeckIndex(targetIdx);
        }

        setTimeout(() => {
            isFlipping = false;
            if (queuedScrollIdx !== null && queuedScrollIdx !== activeDeckIndex) {
                const pending = queuedScrollIdx;
                queuedScrollIdx = null;
                flipDeckTo(pending, pending > activeDeckIndex ? 1 : -1, false);
            } else {
                queuedScrollIdx = null;
            }
        }, outgoingCard ? 320 : 200);
    }

    function flipDeck(direction, shouldSyncScroll = true) {
        const total = visibleCards.length;
        if (total <= 1) return;
        const nextIdx = (activeDeckIndex + direction + total) % total;
        flipDeckTo(nextIdx, direction, shouldSyncScroll);
    }

    if (deckNextBtn) deckNextBtn.addEventListener('click', () => flipDeck(1, true));
    if (deckPrevBtn) deckPrevBtn.addEventListener('click', () => flipDeck(-1, true));

    // Interactive horizontal pointer drag, touch swipe, trackpad swipe, and keyboard arrows
    if (projectsDeck) {
        let dragStartX = 0;
        let dragStartY = 0;
        let currentDx = 0;
        let lastMoveX = 0;
        let lastMoveTime = 0;
        let velocityX = 0;
        let draggingCard = null;
        let dragLockedAxis = null; // 'x' | 'y' | null
        let activePointerId = null;

        projectsDeck.addEventListener('dragstart', (e) => e.preventDefault());

        projectsDeck.addEventListener('pointerdown', (e) => {
            if (projectEffect === '4' || projectEffect === '5' || projectEffect === '13') return;
            if (isFlipping || visibleCards.length <= 1) return;
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            if (e.target.closest('a, button')) return;
            const front = visibleCards[activeDeckIndex];
            if (!front) return;

            draggingCard = front;
            activePointerId = e.pointerId;
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            lastMoveX = e.clientX;
            lastMoveTime = Date.now();
            velocityX = 0;
            currentDx = 0;
            dragLockedAxis = null;
        });

        projectsDeck.addEventListener('pointermove', (e) => {
            if (!draggingCard) return;
            const dx = e.clientX - dragStartX;
            const dy = e.clientY - dragStartY;

            if (!dragLockedAxis) {
                if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
                dragLockedAxis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
                if (dragLockedAxis === 'y') {
                    draggingCard = null;
                    activePointerId = null;
                    return;
                }
                draggingCard.classList.add('is-dragging');
                try { projectsDeck.setPointerCapture(activePointerId); } catch (_) {}
            }

            const now = Date.now();
            const dt = Math.max(1, now - lastMoveTime);
            velocityX = Math.abs(e.clientX - lastMoveX) / dt;
            lastMoveX = e.clientX;
            lastMoveTime = now;

            currentDx = dx;
            const absDx = Math.abs(dx);
            if (projectEffect === '3') {
                projectsDeck.classList.add('is-drum-dragging');
                const spinPreview = drumAngle + dx * 0.14;
                projectsDeck.style.transform = `translateZ(-${drumRadius}px) rotateY(${spinPreview.toFixed(2)}deg)`;
                return;
            }
            if (projectEffect === '7') {
                projectsDeck.classList.add('is-rolodex-dragging');
                const spinPreview = rolodexAngle - dx * 0.14;
                projectsDeck.style.transform = `translateZ(-${rolodexRadius}px) rotateX(${spinPreview.toFixed(2)}deg)`;
                return;
            }
            if (projectEffect === '10') {
                const depth = Math.round(Math.min(420, (projectsDeck?.clientWidth || 780) / 2));
                const deg = Math.max(-52, Math.min(52, dx * 0.16));
                draggingCard.style.transform = `translateZ(-${depth}px) rotateY(${deg.toFixed(2)}deg) translateZ(${depth}px)`;
                const total = visibleCards.length;
                const dir = dx < 0 ? 1 : -1;
                const adj = visibleCards[(activeDeckIndex + dir + total) % total];
                if (adj && adj !== draggingCard) {
                    adj.style.transition = 'none';
                    adj.style.transform = `translateZ(-${depth}px) rotateY(${(dir * 90 + deg).toFixed(2)}deg) translateZ(${depth}px)`;
                    adj.style.opacity = String(Math.min(1, 0.58 + Math.abs(deg) / 90).toFixed(2));
                }
                return;
            }
            if (projectEffect === '8') {
                const turnAngle = Math.max(-78, Math.min(8, dx * 0.22));
                draggingCard.style.transform = `translate3d(0px, 0px, 24px) rotateY(${turnAngle.toFixed(2)}deg)`;
                return;
            }
            const liftY = Math.min(10, absDx * 0.03);
            const yawDeg = Math.max(-24, Math.min(24, dx * 0.09));
            const depthZ = Math.max(-90, 36 - absDx * 0.45);
            const frontScale = Math.max(0.88, 1 - absDx * 0.0005);
            draggingCard.style.transform = `translate3d(${dx}px, ${-liftY}px, ${depthZ}px) rotateY(${yawDeg}deg) scale(${frontScale.toFixed(3)})`;

            // Preview incoming 3D wing swinging forward while dragging
            if (projectEffect === '1') {
                const total = visibleCards.length;
                const dir = dx < 0 ? 1 : -1;
                const peekCard = visibleCards[(activeDeckIndex + dir + total) % total];
                if (peekCard && peekCard !== draggingCard && total > 1) {
                    const pull = Math.min(1, absDx / 160);
                    const isMobile = window.innerWidth <= 920;
                    const wing1X = isMobile ? 10 : 21;
                    const wing1Yaw = isMobile ? 16 : 26;
                    const px = dir * wing1X * (1 - pull);
                    const py = 10 * (1 - pull);
                    const pz = -140 + 176 * pull;
                    const pyaw = -dir * wing1Yaw * (1 - pull);
                    const pScale = 0.86 + 0.14 * pull;
                    peekCard.style.transform = `translate3d(${px.toFixed(1)}%, ${py.toFixed(1)}px, ${pz.toFixed(1)}px) rotateY(${pyaw.toFixed(1)}deg) scale(${pScale.toFixed(3)})`;
                    peekCard.style.opacity = (0.76 + 0.24 * pull).toFixed(2);
                    peekCard.style.zIndex = pull > 0.5 ? '35' : '25';
                }
            }
        });

        // Subtle 3D tilt on active front card when hovering with mouse
        if (projectEffect !== '3' && projectEffect !== '4' && projectEffect !== '7' && projectEffect !== '10' && projectEffect !== '13' && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
            projectsDeck.addEventListener('mousemove', (e) => {
                if (draggingCard || isFlipping) return;
                const front = visibleCards[activeDeckIndex];
                if (!front) return;
                const rect = front.getBoundingClientRect();
                const nx = (e.clientX - rect.left) / rect.width - 0.5;
                const ny = (e.clientY - rect.top) / rect.height - 0.5;
                const rx = (-ny * 4.5).toFixed(2);
                const ry = (nx * 5.5).toFixed(2);
                if (projectEffect === '13') {
            visibleCards.forEach((card, idx) => {
                card.style.display = 'grid';
                card.classList.remove('is-deck-front', 'is-accordion-left', 'is-accordion-right');
                card.style.transform = '';
                card.style.opacity = '1';
                card.style.filter = '';
                card.style.pointerEvents = 'auto';
                card.style.zIndex = idx === activeDeckIndex ? '20' : '5';
                if (idx === activeDeckIndex) {
                    card.classList.add('is-deck-front');
                } else if (idx < activeDeckIndex) {
                    card.classList.add('is-accordion-left');
                } else {
                    card.classList.add('is-accordion-right');
                }
            });
            if (deckCounter) {
                deckCounter.textContent = total > 0 ? `${pad2(activeDeckIndex + 1)} / ${pad2(total)}` : '00 / 00';
            }
            const disableNav = total <= 1;
            if (deckPrevBtn) deckPrevBtn.disabled = disableNav;
            if (deckNextBtn) deckNextBtn.disabled = disableNav;
            if (deckDotsWrap) {
                const dots = deckDotsWrap.querySelectorAll('.deck-dot');
                dots.forEach((d, idx) => d.classList.toggle('active', idx === activeDeckIndex));
            }
            return;
        }

        if (projectEffect === '5') {
                    front.style.transform = `rotateY(${ry}deg) rotateX(${rx}deg)`;
                } else {
                    front.style.transform = `translate3d(0px, -2px, 44px) rotateY(${ry}deg) rotateX(${rx}deg) scale(1.008)`;
                }
            });

            projectsDeck.addEventListener('mouseleave', () => {
                if (draggingCard || isFlipping) return;
                if (projectEffect === '13') {
            visibleCards.forEach((card, idx) => {
                card.style.display = 'grid';
                card.classList.remove('is-deck-front', 'is-accordion-left', 'is-accordion-right');
                card.style.transform = '';
                card.style.opacity = '1';
                card.style.filter = '';
                card.style.pointerEvents = 'auto';
                card.style.zIndex = idx === activeDeckIndex ? '20' : '5';
                if (idx === activeDeckIndex) {
                    card.classList.add('is-deck-front');
                } else if (idx < activeDeckIndex) {
                    card.classList.add('is-accordion-left');
                } else {
                    card.classList.add('is-accordion-right');
                }
            });
            if (deckCounter) {
                deckCounter.textContent = total > 0 ? `${pad2(activeDeckIndex + 1)} / ${pad2(total)}` : '00 / 00';
            }
            const disableNav = total <= 1;
            if (deckPrevBtn) deckPrevBtn.disabled = disableNav;
            if (deckNextBtn) deckNextBtn.disabled = disableNav;
            if (deckDotsWrap) {
                const dots = deckDotsWrap.querySelectorAll('.deck-dot');
                dots.forEach((d, idx) => d.classList.toggle('active', idx === activeDeckIndex));
            }
            return;
        }

        if (projectEffect === '5') {
                    const front = visibleCards[activeDeckIndex];
                    if (front) front.style.transform = '';
                    return;
                }
                layoutDeck();
            });
        }

        function finishDeckDrag() {
            if (!draggingCard) return;
            const card = draggingCard;
            const dx = currentDx;
            const vel = velocityX;
            if (activePointerId !== null) {
                try { projectsDeck.releasePointerCapture(activePointerId); } catch (_) {}
            }
            draggingCard = null;
            dragLockedAxis = null;
            activePointerId = null;
            card.classList.remove('is-dragging');
            visibleCards.forEach(c => { c.style.transition = ''; });
            projectsDeck.classList.remove('is-drum-dragging');
            projectsDeck.classList.remove('is-rolodex-dragging');

            if (Math.abs(dx) > 45 || (Math.abs(dx) > 18 && vel > 0.35)) {
                flipDeck(dx < 0 ? 1 : -1, true);
            } else {
                layoutDeck();
            }
            currentDx = 0;
            velocityX = 0;
        }

        projectsDeck.addEventListener('pointerup', finishDeckDrag);
        projectsDeck.addEventListener('pointercancel', finishDeckDrag);

        // Laptop trackpad horizontal two-finger swipe support
        let wheelCooldownUntil = 0;
        projectsDeck.addEventListener('wheel', (e) => {
            if (visibleCards.length <= 1) return;
            if (Math.abs(e.deltaX) > 16 && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.15) {
                e.preventDefault();
                const now = Date.now();
                if (now < wheelCooldownUntil || isFlipping) return;
                wheelCooldownUntil = now + 420;
                flipDeck(e.deltaX > 0 ? 1 : -1, true);
            }
        }, { passive: false });
    }

    // Keyboard arrow support when interacting inside #projects
    if (projectsSection) {
        let isHoveringProjects = false;
        projectsSection.addEventListener('mouseenter', () => { isHoveringProjects = true; });
        projectsSection.addEventListener('mouseleave', () => { isHoveringProjects = false; });
        document.addEventListener('keydown', (e) => {
            if (!isHoveringProjects && !projectsSection.contains(document.activeElement)) return;
            if (e.key === 'ArrowRight') {
                e.preventDefault();
                flipDeck(1, true);
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                flipDeck(-1, true);
            }
        });
    }

    if (filterBtns.length > 0 && projectEntries.length > 0) {
        filterBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const category = btn.getAttribute('data-filter') || 'all';

                filterBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                visibleCards = projectEntries.filter(entry => {
                    const entryCat = entry.getAttribute('data-category') || '';
                    return category === 'all' || entryCat.includes(category);
                });

                activeDeckIndex = 0;
                drumAngle = 0;
                rolodexAngle = 0;
                queuedScrollIdx = null;
                measureDeckHeight();
                renderDots();
                renderBentoStrip();
                renderSplitIndex();
                renderPortalRail();
                layoutDeck();
                setupStickyTrack();
                syncScrollToDeckIndex(0);
            });
        });
    }

    measureDeckHeight();
    renderDots();
    renderBentoStrip();
    renderSplitIndex();
    renderPortalRail();
    layoutDeck();
    setupStickyTrack();
    window.addEventListener('load', () => {
        measureDeckHeight();
        layoutDeck();
        setupStickyTrack();
    });
    let deckResizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(deckResizeTimer);
        deckResizeTimer = setTimeout(() => {
            measureDeckHeight();
            layoutDeck();
            setupStickyTrack();
        }, 120);
    });

    // ------------------------------------------------------------
    // 5. STAGGERED SCROLL REVEAL OBSERVER
    // ------------------------------------------------------------
    const revealElements = document.querySelectorAll(
        '.reveal, .section-head, .skill-card, .work-entry, .edu-card, .credential-card, .stat-box, .info-list-card'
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
    // 6. STAT COUNTERS (STATIC / CONSTANT DISPLAY)
    // ------------------------------------------------------------
    // Numbers render directly from HTML without count-up delay.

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

    const homeSection = document.getElementById('home');
    const heroAura = document.querySelector('.hero-ambient-aura');
    const heroBeam = document.querySelector('.hero-light-beam');
    const heroWatermark = document.querySelector('.hero-watermark-text');

    // Desktop Interactive Mouse Parallax for subtle background glow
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
                        heroAura.style.transform = `translate(${xNorm * 28}px, ${yNorm * 28}px) scale(1.02)`;
                    }
                    if (heroBeam) {
                        heroBeam.style.transform = `rotate(-25deg) translate(${xNorm * -18}px, ${yNorm * -18}px)`;
                    }
                    if (heroWatermark) {
                        heroWatermark.style.transform = `translateX(${xNorm * -22}px)`;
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

        // C. Sticky scroll-through progression (01->06 down, 06->01 up) & focus highlight
        if (isStickyActive && !suppressScrollSync && projectsTrack && projectsStickyPin && visibleCards.length > 1) {
            const trackRect = projectsTrack.getBoundingClientRect();
            const maxTravel = Math.max(1, projectsTrack.offsetHeight - projectsStickyPin.offsetHeight);
            const scrolledIntoTrack = activeStickyTop - trackRect.top;
            const progress = Math.max(0, Math.min(1, scrolledIntoTrack / maxTravel));
            const total = visibleCards.length;
            const targetIdx = Math.max(0, Math.min(total - 1, Math.floor(progress * total * 0.9999)));

            if (targetIdx !== activeDeckIndex) {
                const dir = targetIdx > activeDeckIndex ? 1 : -1;
                if (Math.abs(targetIdx - activeDeckIndex) > 1) {
                    if (projectEffect === '3') {
                        const angleStep = 360 / total;
                        let delta = targetIdx - activeDeckIndex;
                        if (total > 2 && delta > total / 2) delta -= total;
                        if (total > 2 && delta < -total / 2) delta += total;
                        drumAngle -= delta * angleStep;
                    }
                    if (projectEffect === '7') {
                        const angleStep = 360 / total;
                        let delta = targetIdx - activeDeckIndex;
                        if (total > 2 && delta > total / 2) delta -= total;
                        if (total > 2 && delta < -total / 2) delta += total;
                        rolodexAngle += delta * angleStep;
                    }
                    activeDeckIndex = targetIdx;
                    queuedScrollIdx = null;
                    layoutDeck();
                } else {
                    flipDeckTo(targetIdx, dir, false);
                }
            }
        }

        const vh = window.innerHeight;
        const centerY = vh / 2;
        if (projectsDeck) {
            const rect = projectsDeck.getBoundingClientRect();
            const inView = rect.top < vh && rect.bottom > 0;
            const frontCard = visibleCards[activeDeckIndex];
            visibleCards.forEach(c => c.classList.remove('in-view-focus'));
            if (inView && frontCard && Math.abs(centerY - (rect.top + rect.height / 2)) < 320) {
                frontCard.classList.add('in-view-focus');
            }
        }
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
