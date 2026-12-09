import { useEffect, useState } from 'react';

// Se o aparelho está com internet. Na web (a versão do iPhone) usa os eventos
// online/offline do navegador; no app nativo considera que tem.

const online = () => (typeof navigator === 'undefined' || navigator.onLine === undefined ? true : navigator.onLine);

export function useOnline() {
  const [on, setOn] = useState(online());
  useEffect(() => {
    if (typeof window === 'undefined' || !window.addEventListener) return;
    const atualizar = () => setOn(online());
    window.addEventListener('online', atualizar);
    window.addEventListener('offline', atualizar);
    return () => {
      window.removeEventListener('online', atualizar);
      window.removeEventListener('offline', atualizar);
    };
  }, []);
  return on;
}
