import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { RouteSeo, SITE } from '../config/site.config';

/**
 * Replaces Angular's default TitleStrategy so every navigation (and every prerendered page)
 * gets a matching title, description, canonical URL, Open Graph / Twitter tags and robots directive.
 */
@Injectable({ providedIn: 'root' })
export class SeoTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  override updateTitle(state: RouterStateSnapshot): void {
    const title = this.buildTitle(state) ?? SITE.defaultTitle;
    const seo = this.deepestSeo(state.root);
    const description = seo.description ?? SITE.defaultDescription;
    const path = state.url.split(/[?#]/)[0];
    const url = SITE.url + (path === '/' ? '/' : path.replace(/\/$/, ''));

    this.title.setTitle(title);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({
      name: 'robots',
      content: seo.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large',
    });

    this.meta.updateTag({ property: 'og:title', content: title });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:url', content: url });
    this.meta.updateTag({ name: 'twitter:title', content: title });
    this.meta.updateTag({ name: 'twitter:description', content: description });

    this.setCanonical(url);
  }

  private deepestSeo(route: ActivatedRouteSnapshot): RouteSeo {
    let seo: RouteSeo = {};
    for (let r: ActivatedRouteSnapshot | null = route; r; r = r.firstChild) {
      if (r.data['seo']) seo = r.data['seo'] as RouteSeo;
    }
    return seo;
  }

  private setCanonical(url: string) {
    let link = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.document.head.appendChild(link);
    }
    link.setAttribute('href', url);
  }
}
