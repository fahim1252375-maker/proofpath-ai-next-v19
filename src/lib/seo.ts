import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Keep browser-visible page metadata aligned with the current public route. */
export function usePageMetadata(title: string, description: string) {
  const { pathname } = useLocation();

  useEffect(() => {
    const previousTitle = document.title;
    const absoluteUrl = new URL(pathname, window.location.origin).href;
    const values = [
      ['name', 'description', description],
      ['property', 'og:title', `${title} | ProofPath AI`],
      ['property', 'og:description', description],
      ['property', 'og:url', absoluteUrl],
      ['name', 'twitter:title', `${title} | ProofPath AI`],
      ['name', 'twitter:description', description],
    ] as const;
    const previousTags = values.map(([attribute, name, content]) => {
      let element = document.querySelector<HTMLMetaElement>(`meta[${attribute}="${name}"]`);
      const created = !element;
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attribute, name);
        document.head.append(element);
      }
      const previousContent = element.content;
      element.content = content;
      return { element, previousContent, created };
    });

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const createdCanonical = !canonical;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.append(canonical);
    }
    const previousCanonical = canonical.href;
    canonical.href = absoluteUrl;
    document.title = `${title} | ProofPath AI`;

    return () => {
      document.title = previousTitle;
      for (const { element, previousContent, created } of previousTags) {
        if (created) element.remove();
        else element.content = previousContent;
      }
      if (createdCanonical) canonical?.remove();
      else if (canonical) canonical.href = previousCanonical;
    };
  }, [title, description, pathname]);
}
