import { DOCUMENT } from '@angular/common';
import { Component, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Meta } from '@angular/platform-browser';
import { NavigationEnd, Router, RouterLink, RouterOutlet, TitleStrategy } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

import { NavbarComponent } from './pages/navbar/navbar.component';
import {
  DEFAULT_ROBOTS,
  DEFAULT_SEO,
  SITE_ALTERNATE_NAME,
  SITE_NAME,
  SITE_URL,
  SOCIAL_PREVIEWS,
  type ResolvedSeoData,
  type SeoData
} from './seo';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [NavbarComponent, RouterLink, RouterOutlet],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent {
  readonly currentYear = new Date().getFullYear();
  private readonly document = inject(DOCUMENT);
  private readonly meta = inject(Meta);
  private readonly router = inject(Router);
  private readonly titleStrategy = inject(TitleStrategy);
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(() => this.normalizeUrl(this.router.url)),
      startWith(this.normalizeUrl(this.router.url))
    ),
    { initialValue: this.normalizeUrl(this.router.url) }
  );
  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        startWith(null),
        map(() => this.resolveSeoData()),
        takeUntilDestroyed()
      )
      .subscribe(seoData => {
        this.applySeoTags(seoData);
      });
  }

  private normalizeUrl(url: string): string {
    return url === '/' ? '/' : url.replace(/\/+$/, '');
  }

  private resolveSeoData(): ResolvedSeoData {
    let currentRoute = this.router.routerState.snapshot.root;

    while (currentRoute.firstChild) {
      currentRoute = currentRoute.firstChild;
    }

    const routeData = currentRoute.data as Partial<SeoData>;

    return {
      description: routeData.description ?? DEFAULT_SEO.description,
      canonicalPath: routeData.canonicalPath ?? this.currentUrl(),
      robots: routeData.robots ?? DEFAULT_ROBOTS
    };
  }

  private applySeoTags(seoData: ResolvedSeoData): void {
    const canonicalUrl = new URL(seoData.canonicalPath, `${SITE_URL}/`).toString();
    // NavigationEnd is emitted before the router updates document.title.
    const pageTitle = this.titleStrategy.buildTitle(this.router.routerState.snapshot) ?? this.document.title;
    const preview = SOCIAL_PREVIEWS[seoData.canonicalPath] ?? SOCIAL_PREVIEWS['/'];
    const image = `${SITE_URL}/social/${preview.file}`;
    const imageAlt = `${preview.heading}. ${preview.summary} Josh Tell in the mountains.`;

    this.meta.updateTag({ name: 'description', content: seoData.description });
    this.meta.updateTag({
      name: 'robots',
      content: seoData.robots === DEFAULT_ROBOTS
        ? `${DEFAULT_ROBOTS}, max-image-preview:large`
        : seoData.robots
    });
    this.meta.updateTag({ property: 'og:title', content: pageTitle });
    this.meta.updateTag({ property: 'og:description', content: seoData.description });
    this.meta.updateTag({ property: 'og:url', content: canonicalUrl });
    this.meta.updateTag({ property: 'og:image', content: image });
    this.meta.updateTag({ property: 'og:image:type', content: 'image/jpeg' });
    this.meta.updateTag({ property: 'og:image:width', content: '1200' });
    this.meta.updateTag({ property: 'og:image:height', content: '630' });
    this.meta.updateTag({ property: 'og:image:alt', content: imageAlt });
    this.meta.updateTag({ name: 'twitter:title', content: pageTitle });
    this.meta.updateTag({ name: 'twitter:description', content: seoData.description });
    this.meta.updateTag({ name: 'twitter:image', content: image });
    this.meta.updateTag({ name: 'twitter:image:alt', content: imageAlt });

    let canonicalLink = this.document.querySelector<HTMLLinkElement>('link[rel="canonical"]');

    if (!canonicalLink) {
      canonicalLink = this.document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      this.document.head.appendChild(canonicalLink);
    }

    canonicalLink.setAttribute('href', canonicalUrl);
    this.applyStructuredData(seoData, canonicalUrl);
  }

  private applyStructuredData(seoData: ResolvedSeoData, canonicalUrl: string): void {
    const routeName = this.resolveRouteName();

    this.upsertJsonLdScript(
      'website-structured-data',
      seoData.canonicalPath === '/'
        ? {
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            name: SITE_NAME,
            alternateName: SITE_ALTERNATE_NAME,
            url: `${SITE_URL}/`
          }
        : null
    );

    this.upsertJsonLdScript(
      'breadcrumb-structured-data',
      seoData.canonicalPath !== '/' && seoData.canonicalPath !== '/404' && routeName
        ? {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              {
                '@type': 'ListItem',
                position: 1,
                name: 'Home',
                item: `${SITE_URL}/`
              },
              {
                '@type': 'ListItem',
                position: 2,
                name: routeName,
                item: canonicalUrl
              }
            ]
          }
        : null
    );
  }

  private resolveRouteName(): string | null {
    let currentRoute = this.router.routerState.snapshot.root;

    while (currentRoute.firstChild) {
      currentRoute = currentRoute.firstChild;
    }

    const routeData = currentRoute.data as Partial<SeoData>;
    return routeData.name ?? null;
  }

  private upsertJsonLdScript(id: string, value: Record<string, unknown> | null): void {
    const selector = `script[data-structured-data="${id}"]`;
    const existingScript = this.document.head.querySelector<HTMLScriptElement>(selector);

    if (!value) {
      existingScript?.remove();
      return;
    }

    const script = existingScript ?? this.document.createElement('script');

    script.type = 'application/ld+json';
    script.setAttribute('data-structured-data', id);
    script.textContent = JSON.stringify(value);

    if (!existingScript) {
      this.document.head.appendChild(script);
    }
  }
}
