import Lenis from '@studio-freight/lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

// ==========================================
// CONFIGURACIÓN DE LENIS (SCROLL FLUIDO)
// ==========================================
const lenis = new Lenis({
  duration: 1.2,
  easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
  smooth: true,
  smoothTouch: false, 
});

lenis.on('scroll', ScrollTrigger.update);

gsap.ticker.add((time) => {
  lenis.raf(time * 1000); 
});

gsap.ticker.lagSmoothing(0);

// ==========================================
// ANIMACIONES DE ENTRADA (GSAP)
// ==========================================

gsap.from('.hero-content', {
  y: 40,
  opacity: 0,
  duration: 1.5,
  ease: 'power3.out',
  delay: 0.3
});

// Usamos matchMedia de GSAP para que la animación SOLO ocurra en pantallas grandes (PC/Tablets grandes)
let mm = gsap.matchMedia();

mm.add("(min-width: 901px)", () => {
  gsap.from('.service-card', {
    scrollTrigger: {
      trigger: '.services-section',
      start: 'top 80%',
      end: 'bottom 20%',
      toggleActions: 'play reverse play reverse' 
    },
    y: 60,
    opacity: 0,
    duration: 1.2,
    stagger: 0.2,
    ease: 'power3.out',
    clearProps: "transform, box-shadow"
  });
});

gsap.from('.carousel-container', {
  scrollTrigger: {
    trigger: '.videos-section',
    start: 'top 80%',
    end: 'bottom 20%',
    toggleActions: 'play reverse play reverse'
  },
  y: 50,
  opacity: 0,
  duration: 1.2,
  ease: 'power3.out'
});

gsap.from('.contact-info, .contact-form-container', {
  scrollTrigger: {
    trigger: '.contact-section',
    start: 'top 80%',
    end: 'bottom 20%',
    toggleActions: 'play reverse play reverse'
  },
  y: 40,
  opacity: 0,
  duration: 1.2,
  stagger: 0.2,
  ease: 'power3.out'
});

// ==========================================
// 🔴 CORRECCIÓN 1: SCROLL SUAVE PARA ENLACES
// ==========================================
// Actualizado para apuntar a la nueva clase .nav-link

const navLinks = document.querySelectorAll('.nav-link'); 
const headerOffset = 100; // Ajustado para dar más margen a la cápsula flotante

navLinks.forEach(link => {
  link.addEventListener('click', (e) => {
    e.preventDefault(); 
    const targetId = link.getAttribute('href'); 
    
    if (targetId && targetId !== '#') {
      lenis.scrollTo(targetId, {
        offset: -headerOffset,
        duration: 1.5,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t))
      });
    }
  });
});

// ==========================================
// 🔴 CORRECCIÓN 2: SCROLL SPY
// ==========================================
// Actualizado para resaltar la clase correcta en el nuevo menú

const sections = document.querySelectorAll('section');

sections.forEach((section) => {
  ScrollTrigger.create({
    trigger: section,
    start: 'top center',
    end: 'bottom center',
    onToggle: (self) => {
      if (self.isActive) {
        // Quita la clase 'active' de todos los enlaces nuevos
        document.querySelectorAll('.nav-link').forEach((link) => link.classList.remove('active'));
        
        // Busca el enlace correspondiente y le añade 'active'
        const activeLink = document.querySelector(`.nav-link[href="#${section.id}"]`);
        if (activeLink) {
          activeLink.classList.add('active');
        }
      }
    }
  });
});

// ==========================================
// EFECTO PARALLAX GLOBAL
// ==========================================

const parallaxContainers = gsap.utils.toArray('.parallax-container');

parallaxContainers.forEach(container => {
  const bg = container.querySelector('.parallax-bg');
//nigga
  if (bg) {
    gsap.to(bg, {
      yPercent: 20, 
      ease: 'none', 
      scrollTrigger: {
        trigger: container,
        start: 'top bottom', 
        end: 'bottom top', 
        scrub: 1
      }
    });
  }
});

// ==========================================
// SCROLLBAR INTERACTIVA (PÍLDORA ARRASTRABLE)
// ==========================================
const carousel = document.querySelector('.videos-carousel');
const track = document.querySelector('.carousel-scrollbar-track');
const pill = document.querySelector('.carousel-scrollbar-pill');

if (carousel && track && pill) {
  
  // 1. SINCRONIZAR: Mover la píldora cuando se hace scroll al carrusel
  const updatePillPosition = () => {
    const maxScroll = carousel.scrollWidth - carousel.clientWidth;
    const maxPillMove = track.clientWidth - pill.clientWidth;
    
    // Ocultar la barra si no hay suficiente contenido para deslizar
    if (maxScroll <= 0) {
      pill.style.display = 'none';
      return;
    } else {
      pill.style.display = 'block';
    }

    const scrollRatio = carousel.scrollLeft / maxScroll;
    const pillLeft = scrollRatio * maxPillMove;
    
    pill.style.transform = `translate(${pillLeft}px, -50%)`;
  };

  carousel.addEventListener('scroll', updatePillPosition);
  window.addEventListener('resize', updatePillPosition);
  updatePillPosition();

  // 2. ARRASTRAR: Lógica para mover el carrusel agarrando la píldora
  let isDragging = false;
  let startX;
  let scrollLeftStart;

  const dragStart = (e) => {
    isDragging = true;
    pill.style.cursor = 'grabbing';
    
    // DESACTIVAMOS el scroll suave y el snap momentáneamente para que el arrastre sea instantáneo
    carousel.style.scrollBehavior = 'auto'; 
    carousel.style.scrollSnapType = 'none';

    // Obtenemos la posición inicial del dedo o mouse
    startX = e.type.includes('mouse') ? e.pageX : e.touches[0].pageX;
    scrollLeftStart = carousel.scrollLeft;
  };

  const dragMove = (e) => {
    if (!isDragging) return;
    e.preventDefault(); // Evita que se seleccione texto o se mueva la pantalla sin querer
    
    const x = e.type.includes('mouse') ? e.pageX : e.touches[0].pageX;
    const walkX = x - startX; // Cuántos píxeles movió el usuario el mouse/dedo
    
    const maxScroll = carousel.scrollWidth - carousel.clientWidth;
    const maxPillMove = track.clientWidth - pill.clientWidth;
    
    // Traducimos los píxeles de la píldora a píxeles del carrusel
    const scrollRatio = walkX / maxPillMove;
    carousel.scrollLeft = scrollLeftStart + (scrollRatio * maxScroll);
  };

  const dragEnd = () => {
    isDragging = false;
    pill.style.cursor = 'grab';
    
    // REACTIVAMOS el magnetismo y la suavidad del carrusel
    carousel.style.scrollBehavior = 'smooth'; 
    carousel.style.scrollSnapType = 'x mandatory';
  };

  // Eventos de Mouse (Computadora)
  pill.addEventListener('mousedown', dragStart);
  window.addEventListener('mousemove', dragMove);
  window.addEventListener('mouseup', dragEnd);

  // Eventos Táctiles (Celulares y Tablets)
  pill.addEventListener('touchstart', dragStart, { passive: true });
  window.addEventListener('touchmove', dragMove, { passive: false });
  window.addEventListener('touchend', dragEnd);
}

const nextBtn = document.querySelector('.next-btn');
const prevBtn = document.querySelector('.prev-btn');

if (nextBtn && prevBtn && carousel) {
  nextBtn.addEventListener('click', () => {
    const cardWidth = carousel.querySelector('.video-card').offsetWidth;
    const gap = 30; 
    carousel.scrollBy({ 
      left: cardWidth + gap, 
      behavior: 'smooth' 
    });
  });

  prevBtn.addEventListener('click', () => {
    const cardWidth = carousel.querySelector('.video-card').offsetWidth;
    const gap = 30; 
    carousel.scrollBy({ 
      left: -(cardWidth + gap), 
      behavior: 'smooth' 
    });
  });
}

gsap.to('.services-bg-image', {
  scale: 1.15,
  ease: 'none',
  scrollTrigger: {
    trigger: '.services-section',
    start: 'top bottom',
    end: 'bottom top',   
    scrub: true          
  }
});

// ==========================================
// 🔴 MOTOR DE SCROLL PARA LA BARRA (SOLO VISIBLE EN EL TOPE)
// ==========================================

const nav = document.getElementById('smart-nav');

window.addEventListener('scroll', () => {
  if (!nav) return;

  // Si el usuario baja más de 50px, la barra se oculta.
  // Solo vuelve a aparecer si regresa a los primeros 50px (el tope).
  if (window.scrollY > 50) {
    nav.classList.add('nav-hidden');
  } else {
    nav.classList.remove('nav-hidden');
  }
});