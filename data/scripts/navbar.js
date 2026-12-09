// Navbar and navigation logic
function initializeNavbar() {
    const navbar = document.querySelector('.navbar');
    const navToggle = document.querySelector('.nav-toggle');
    const navMenu = document.querySelector('.nav-menu');
    const navLinks = document.querySelectorAll('.nav-link');
    if (navToggle && navMenu) {
        navToggle.addEventListener('click', function() {
            navMenu.classList.toggle('active');
            navToggle.classList.toggle('active');
            document.body.style.overflow = navMenu.classList.contains('active') ? 'hidden' : 'auto';
        });
    }
    navLinks.forEach(link => {
        link.addEventListener('click', function() {
            navMenu.classList.remove('active');
            navToggle.classList.remove('active');
            document.body.style.overflow = 'auto';
            if (this.hasAttribute('data-donate')) return;
            navLinks.forEach(l => l.classList.remove('active'));
            this.classList.add('active');
            // počas plynulého scrollu na sekciu scroll-spy nemení zvýraznenie (bez preblikávania)
            window.__navLock = true;
            clearTimeout(window.__navLockTimer);
            const unlock = () => { window.__navLock = false; clearTimeout(window.__navLockTimer); window.removeEventListener('scrollend', unlock); updateActiveNavLink(); };
            window.addEventListener('scrollend', unlock, { once: true });
            window.__navLockTimer = setTimeout(unlock, 1400);
        });
    });
    let lastScrollY = window.scrollY;
    let ticking = false;
    function updateNavbar() {
        const currentScrollY = window.scrollY;
        if (currentScrollY > 50) {
            navbar.classList.add('scrolled');
        } else {
            navbar.classList.remove('scrolled');
        }
        lastScrollY = currentScrollY;
        ticking = false;
    }
    function requestNavbarUpdate() {
        if (!ticking) {
            requestAnimationFrame(updateNavbar);
            ticking = true;
        }
    }
    window.addEventListener('scroll', requestNavbarUpdate, { passive: true });
    navLinks.forEach(link => {
        link.addEventListener('click', function(e) {
            const href = this.getAttribute('href');
            if (href.startsWith('#')) {
                e.preventDefault();
                const targetElement = document.querySelector(href);
                if (targetElement) {
                    const offsetTop = targetElement.offsetTop - 80; 
                    window.scrollTo({
                        top: offsetTop,
                        behavior: 'smooth'
                    });
                }
            }
        });
    });
    document.addEventListener('click', function(e) {
        if (!navbar.contains(e.target) && navMenu.classList.contains('active')) {
            navMenu.classList.remove('active');
            navToggle.classList.remove('active');
            document.body.style.overflow = 'auto';
        }
    });
    window.addEventListener('resize', function() {
        if (window.innerWidth > 768) {
            navMenu.classList.remove('active');
            navToggle.classList.remove('active');
            document.body.style.overflow = 'auto';
        }
    });
}

function updateActiveNavLink() {
    if (window.__navLock) return;
    const sections = document.querySelectorAll('section[id], [id="home"]');
    const navLinks = document.querySelectorAll('.nav-link');
    let currentSection = 'home';
    sections.forEach(section => {
        const sectionTop = section.offsetTop - 100;
        const sectionHeight = section.offsetHeight;
        if (window.scrollY >= sectionTop && window.scrollY < sectionTop + sectionHeight) {
            currentSection = section.getAttribute('id');
        }
    });
    navLinks.forEach(link => {
        link.classList.remove('active');
        if (link.getAttribute('href') === `#${currentSection}`) {
            link.classList.add('active');
        }
    });
}

let scrollSpyTicking = false;
function requestScrollSpyUpdate() {
    if (!scrollSpyTicking) {
        requestAnimationFrame(updateActiveNavLink);
        scrollSpyTicking = true;
        setTimeout(() => {
            scrollSpyTicking = false;
        }, 100);
    }
}
window.addEventListener('scroll', requestScrollSpyUpdate, { passive: true });

document.addEventListener('DOMContentLoaded', function() {
    initializeNavbar();
});
