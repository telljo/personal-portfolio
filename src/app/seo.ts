export const SITE_URL = 'https://joshtell.dev';
export const DEFAULT_ROBOTS = 'index, follow';
export const SITE_NAME = 'Josh Tell';
export const SITE_ALTERNATE_NAME = 'joshtell.dev';

// Shared by the route metadata and the offline social image renderer.
export const SOCIAL_PREVIEWS: Record<string, { file: string; heading: string; summary: string }> = {
  '/': { file: 'home.jpg', heading: 'Josh Tell', summary: 'Senior full stack engineer and contractor.' },
  '/experience': { file: 'experience.jpg', heading: 'Experience', summary: 'Josh Tell’s engineering roles and education.' },
  '/projects': { file: 'projects.jpg', heading: 'Selected work', summary: 'Client work and personal projects by Josh Tell.' },
  '/contact': { file: 'contact.jpg', heading: 'Get in touch', summary: 'Contact Josh Tell about a project or engineering role.' }
};

export type SeoData = {
  name?: string;
  description: string;
  canonicalPath: string;
  robots?: string;
};

export type ResolvedSeoData = {
  description: string;
  canonicalPath: string;
  robots: string;
};

export const DEFAULT_SEO: ResolvedSeoData = {
  description:
    'Josh Tell is a senior full stack engineer and contractor based in New Zealand. Explore client work, personal projects, and engineering experience.',
  canonicalPath: '/',
  robots: DEFAULT_ROBOTS
};
