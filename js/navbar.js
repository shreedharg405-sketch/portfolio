// Navbar & Scroll Progress Module — Smart Scroll Direction Behaviour (Hide on Scroll Down, Reveal on Scroll Up)
document.addEventListener('DOMContentLoaded', () => {
    const progressBar   = document.getElementById('scrollProgress');
    const header        = document.getElementById('header');
    const navLinks      = document.querySelectorAll('.nav-link');
    const allSecs       = document.querySelectorAll('section[id]');
    const backToTop     = document.getElementById('backToTop');
    const hamburger     = document.getElementById('hamburger');
    const mobileOverlay = document.getElementById('mobileNavOverlay');

    let lastScrollY = Math.max(0, window.scrollY || document.documentElement.scrollTop);
    let isTicking   = false;
    const scrollThreshold = 8; // Minimal movement to prevent jitter/flicker

    function updateNavbar() {
        const currentScrollY = Math.max(0, window.scrollY || document.documentElement.scrollTop);
        const docHeight      = document.documentElement.scrollHeight;
        const winHeight      = window.innerHeight || document.documentElement.clientHeight;
        const maxScroll      = docHeight - winHeight;

        // 1. Interactive reading progress bar
        if (progressBar && maxScroll > 0) {
            progressBar.style.width = Math.min(100, Math.max(0, (currentScrollY / maxScroll * 100))) + '%';
        }

        // 2. Active section link highlighting
        let active = '';
        allSecs.forEach(sec => {
            if (currentScrollY >= sec.offsetTop - 160) active = sec.id;
        });
        navLinks.forEach(lnk => {
            lnk.classList.toggle('active', lnk.getAttribute('href').includes('#' + active));
        });

        // 3. Back to top button visibility
        if (backToTop) {
            backToTop.classList.toggle('visible', currentScrollY > 400);
        }

        // 4. Smart Scroll Direction Behaviour (Hide Down, Show Up)
        if (header) {
            const isMenuOpen = hamburger && hamburger.classList.contains('open');

            // Requirement 1 & 5: When reaching or near the very top, always show navbar in default resting state
            if (currentScrollY <= 20) {
                header.classList.remove('nav-hidden');
                header.classList.remove('scrolled');
                lastScrollY = currentScrollY;
            } else if (!isMenuOpen && currentScrollY <= maxScroll) {
                // Ignore rubber-band bounce past document bottom
                const delta = currentScrollY - lastScrollY;

                if (Math.abs(delta) >= scrollThreshold) {
                    if (delta > 0 && currentScrollY > 80) {
                        // Requirement 2 & 4: Scrolling downward -> smoothly hide navbar
                        header.classList.add('nav-hidden');
                    } else if (delta < 0) {
                        // Requirement 3: Scrolling upward -> immediately reveal navbar
                        header.classList.remove('nav-hidden');
                        header.classList.add('scrolled');
                    }
                    lastScrollY = currentScrollY;
                }
            }
        }

        isTicking = false;
    }

    function onScrollRequest() {
        if (!isTicking) {
            window.requestAnimationFrame(updateNavbar);
            isTicking = true;
        }
    }

    // High performance passive scroll listener
    window.addEventListener('scroll', onScrollRequest, { passive: true });

    // Initial check on load
    updateNavbar();

    // Hook into Lenis smooth scrolling engine if active
    if (window.lenis) {
        window.lenis.on('scroll', onScrollRequest);
    } else {
        const checkLenis = setInterval(() => {
            if (window.lenis) {
                window.lenis.on('scroll', onScrollRequest);
                clearInterval(checkLenis);
            }
        }, 120);
        setTimeout(() => clearInterval(checkLenis), 3000);
    }

    // Mobile Hamburger Menu integration
    if (hamburger && mobileOverlay) {
        hamburger.addEventListener('click', () => {
            const willOpen = !hamburger.classList.contains('open');
            hamburger.classList.toggle('open');
            mobileOverlay.classList.toggle('open');
            document.body.classList.toggle('no-scroll');
            if (willOpen && header) {
                header.classList.remove('nav-hidden');
            }
        });

        document.querySelectorAll('.mobile-nav-link').forEach(lnk => {
            lnk.addEventListener('click', () => {
                hamburger.classList.remove('open');
                mobileOverlay.classList.remove('open');
                document.body.classList.remove('no-scroll');
            });
        });
    }

    // Smooth Back To Top button triggers
    const footerBackToTop = document.getElementById('footerBackToTop');
    if (footerBackToTop) {
        footerBackToTop.addEventListener('click', (e) => {
            e.preventDefault();
            if (header) {
                header.classList.remove('nav-hidden');
            }
            if (window.lenis) {
                window.lenis.scrollTo(0, { duration: 1.2 });
            } else {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        });
    }

    if (backToTop) {
        backToTop.addEventListener('click', () => {
            if (header) {
                header.classList.remove('nav-hidden');
            }
            if (window.lenis) {
                window.lenis.scrollTo(0, { duration: 1.2 });
            } else {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        });
    }
});
