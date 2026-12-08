import { DOCS_URL } from '../links';

export const SHARED_DOCS_URL = `${DOCS_URL}/editing/edit-shared-component-or-one-instance/`;

export enum GuideId {
  Shared = 'shared',
  States = 'states',
  Breakpoints = 'breakpoints',
  Variants = 'variants',
  Layers = 'layers',
  Changes = 'changes'
}

export type GuideFeature = {
  readonly id: GuideId;
  readonly title: string;
  readonly text: string;
  readonly alt: string;
  readonly docs?: string;
};

export const GUIDE_COPY = {
  eyebrow: 'editor guide',
  heading: 'what the editor does',
  lead: 'The panels you use on any React, Next.js, Vue, Nuxt, Svelte or Astro app.'
} as const;

export const GUIDE_FEATURES: readonly GuideFeature[] = [
  {
    id: GuideId.Shared,
    title: 'Shared components',
    text: 'See how many instances an edit reaches before it spreads. Detach one usage to change only that one.',
    alt: 'The scope toggle of the Feega editor set to This element ×3, a bar reading Edits 3 instances with Detach, and the three files that use the component',
    docs: SHARED_DOCS_URL
  },
  {
    id: GuideId.States,
    title: 'Every state',
    text: 'Pick hover, focus, active or disabled and edit it. Dots mark the states that already have styles.',
    alt: 'Three buttons in default, hover and disabled states above the State menu with Hover selected and dots on Hover and Focus visible'
  },
  {
    id: GuideId.Breakpoints,
    title: 'One screen size at a time',
    text: 'Preview desktop, tablet or phone and edit a single breakpoint read from your Tailwind config.',
    alt: 'A device switcher with Tablet selected above a padding field tagged with the md breakpoint'
  },
  {
    id: GuideId.Variants,
    title: 'Props and variants',
    text: 'Change a component’s props in the panel and see every variant combination side by side.',
    alt: 'Props fields for variant and size above a grid of the button in primary and ghost, small and medium'
  },
  {
    id: GuideId.Layers,
    title: 'The right layer',
    text: 'Pick the exact element in the layers tree. Components stand out, and the state you edit shows on the row.',
    alt: 'A layers tree with the Button component selected, marked with a hover badge, inside a Card component'
  },
  {
    id: GuideId.Changes,
    title: 'Reviewable diffs',
    text: 'Each edit lands in your source and in the Changes tab, with Open, Show diff and Revert.',
    alt: 'The Changes tab showing Button.jsx with a three line diff of class changes and Open, Show diff and Revert actions'
  }
];
