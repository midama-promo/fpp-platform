'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/** Adds consistent page, scroll-reveal and glass-surface motion without changing app workflows. */
export default function MotionEffects() {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('fpp-route-enter');
    // Force a style boundary so each route receives its own entrance animation.
    void root.offsetWidth;
    root.classList.add('fpp-route-enter');
    const routeTimer = window.setTimeout(() => root.classList.remove('fpp-route-enter'), 650);

    const revealTargets = new WeakSet<Element>();
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('fpp-revealed');
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -36px 0px' }
    );

    const observe = (scope: ParentNode) => {
      scope.querySelectorAll<HTMLElement>(
        'main section, main article, main .fpp-glass-card, main .fpp-reveal-target'
      ).forEach((element, index) => {
        if (revealTargets.has(element)) return;
        revealTargets.add(element);
        element.classList.add('fpp-reveal');
        element.style.setProperty('--fpp-reveal-delay', `${Math.min(index % 7, 6) * 55}ms`);
        revealObserver.observe(element);
      });
    };

    observe(document);
    const mutationObserver = new MutationObserver((records) => {
      records.forEach((record) => {
        record.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          if (node.matches('[role="dialog"], [role="menu"], dialog[open], [data-radix-popper-content-wrapper]')) {
            node.classList.add('fpp-surface-enter');
          }
          node.querySelectorAll<HTMLElement>(
            '[role="dialog"], [role="menu"], dialog[open], [data-radix-popper-content-wrapper]'
          ).forEach((surface) => surface.classList.add('fpp-surface-enter'));
          observe(node);
        });
      });
    });
    mutationObserver.observe(document.body, { childList: true, subtree: true });

    return () => {
      window.clearTimeout(routeTimer);
      revealObserver.disconnect();
      mutationObserver.disconnect();
      root.classList.remove('fpp-route-enter');
    };
  }, [pathname]);

  return null;
}
