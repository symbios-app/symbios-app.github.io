import { useEffect } from 'react';
import { useLocation } from 'react-router';

/**
 * Naar de kop uit het adres (#voorspelling) scrollen zodra die er is: op het dashboard verschijnt de inhoud pas als de
 * gegevens binnen zijn. Een tool op de startpagina komt zo meteen bij de juiste kop uit. Hoogstens een halve minuut wachten.
 */
export function useHashScroll() {
  const { hash, pathname } = useLocation();
  useEffect(() => {
    const id = decodeURIComponent(hash.slice(1));
    if (!id) return;
    let left = 150;
    const timer = window.setInterval(() => {
      const target = document.getElementById(id);
      if (target) {
        window.clearInterval(timer);
        target.scrollIntoView({ block: 'start' });
      } else if (--left <= 0) window.clearInterval(timer);
    }, 200);
    return () => window.clearInterval(timer);
  }, [hash, pathname]);
}
