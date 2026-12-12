import { useEffect } from "react";

interface PageMetaProps {
  /** Título da aba e do resultado no Google. */
  title: string;
  /** Texto que aparece abaixo do título no Google (ideal: até ~155 caracteres). */
  description: string;
}

/**
 * Define o <title> e a meta description da página atual.
 * Ao sair da página, volta para os valores padrão do index.html.
 */
export function PageMeta({ title, description }: PageMetaProps) {
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="description"]',
    );
    const tituloAnterior = document.title;
    const descricaoAnterior = meta?.content ?? "";

    document.title = title;
    if (meta) meta.content = description;

    return () => {
      document.title = tituloAnterior;
      if (meta) meta.content = descricaoAnterior;
    };
  }, [title, description]);

  return null;
}
