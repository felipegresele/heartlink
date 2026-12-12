import { useEffect, useRef, useState } from "react";

interface LazyVideoProps {
  src: string;
  className?: string;
}

/**
 * Vídeo de demonstração (mudo, em loop) que só começa a baixar quando está perto de aparecer na tela. Assim, quem não rola até ele não gasta dados com o arquivo.
 */
export function LazyVideo({ src, className }: LazyVideoProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (!("IntersectionObserver" in window)) {
      setVisivel(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) {
          setVisivel(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <video
      ref={ref}
      src={visivel ? src : undefined}
      className={className}
      preload="none"
      autoPlay
      loop
      muted
      playsInline
      aria-hidden="true"
    />
  );
}
