export const HEADLESS_PATH = '/headless-commerce';

export const HEADLESS_META = {
  title: 'The visual editor for headless ecommerce storefronts',
  description: 'Design your storefront visually in the real code. Let merchants edit banners and campaign pages on the live site. Changes land in your repo. No SDK.'
} as const;

export const HEADLESS_HERO = {
  heading: 'the visual editor for headless storefronts',
  lead: 'Design the storefront visually, in the code you ship. Then let the merchant edit banners, campaign pages and copy on the live site. Every change is a commit in your repo.'
} as const;

export const HEADLESS_PROBLEM = {
  heading: 'every banner is a ticket',
  lines: [
    'A headless storefront gives you speed and control. It also puts the homepage in code.',
    'So the merchant waits on a developer for a new banner, a sale headline, a campaign landing page. Each one is small. Together they fill the backlog.',
    'The usual answer is a visual builder with its own SDK, its own registered components and its own copy of the content. That is a second system to keep in step with the storefront.'
  ]
} as const;

export const HEADLESS_STEPS = [
  {
    title: 'design it in the code',
    body: 'Open the storefront in the Feega editor, in VS Code, Cursor or with npx feega. Click an element, change it, and the edit is written to the component that renders it.'
  },
  {
    title: 'hand it to the merchant',
    body: 'Press Handoff, type the live site address and invite the merchant. Feega adds one script line and a frame header to the site, using your team’s GitHub connection.'
  },
  {
    title: 'merchants edit, you deploy',
    body: 'They edit text on the live storefront in Feega Studio. Edits are drafts until someone presses Publish. Publishing commits to your repo, and your normal deploy ships it.'
  }
] as const;

export const HEADLESS_EDITS = {
  heading: 'what is edited here, and what is not',
  lead: 'Feega edits what lives in your code. Your commerce platform keeps what it already owns.',
  inFeega: {
    title: 'in Feega',
    items: [
      'Homepage and section copy',
      'Banners and campaign landing pages',
      'Headlines, buttons and links written in the code',
      'Images, sent to your team for approval before they are committed',
      'Layout and styling, by developers in the editor'
    ]
  },
  inCommerceAdmin: {
    title: 'in Shopify, Medusa, BigCommerce or Saleor',
    items: [
      'Product catalog and variants',
      'Prices and discounts',
      'Inventory',
      'Orders and customers'
    ]
  },
  note: 'Text that comes from your commerce API shows as locked in Studio. For data you want to look at, data views can show rows from your own APIs, read only unless you allow edits.'
} as const;

export const HEADLESS_STACKS = {
  heading: 'which storefronts it works with',
  lead: 'The editor is tested on Next.js, React with Vite, React Router 7, SvelteKit, Nuxt, Astro and Vue. Many storefront starters are built on Next.js.',
  notes: [
    'Shopify Hydrogen is not on the tested list, so we do not claim editor support for it.',
    'Feega Studio does not depend on the framework. It works on any live site that carries the script line, as long as the text sits in your repository.'
  ]
} as const;

export const HEADLESS_COMPARE = {
  heading: 'how it differs from visual builders',
  lead: 'Builder.io, Storyblok, Makeswift and Plasmic are established tools. The difference is architecture, not quality.',
  rows: [
    { label: 'integration', builders: 'an SDK in the storefront and components registered with the builder', feega: 'one script line for Studio, no SDK and no registration' },
    { label: 'where content lives', builders: 'in the platform’s own store', feega: 'in your Git history' },
    { label: 'what a change is', builders: 'a content entry the storefront fetches', feega: 'a commit your deploy ships' },
    { label: 'if you leave', builders: 'export content and rework the pages', feega: 'nothing to export, the code is already yours' }
  ],
  note: 'Check each vendor’s own documentation for what it requires and costs. This table compares how they are built.'
} as const;

export const HEADLESS_ROLES = {
  heading: 'roles and secrets',
  lead: 'Merchants and clients are free. Only the people who write code take a paid seat.',
  notes: [
    'Merchants never connect GitHub and never see the repository. The commit goes through your team’s connection.',
    'Merchants never see secrets. Data view keys are stored encrypted and never reach the browser.',
    'Nothing goes live until someone presses Publish, and each publish is a commit you can review or revert.'
  ]
} as const;

export const HEADLESS_FAQ = [
  {
    q: 'Does it work with Shopify Hydrogen?',
    a: 'The editor is not tested on Hydrogen, so we do not claim support. Studio works on any live site with the script line, as long as the text is in your repository.'
  },
  {
    q: 'Can merchants edit products and prices?',
    a: 'No. The catalog, prices and inventory stay in your commerce admin. Feega edits what is written in your code, such as banners, headlines and campaign pages.'
  },
  {
    q: 'Do I need an SDK or to register components?',
    a: 'No. Studio needs one script line on the site. There is no SDK, no component registration, no schema and no content migration.'
  },
  {
    q: 'Where do the edits go?',
    a: 'Into your repository, as a commit made through your team’s GitHub connection. Your normal deploy ships it.'
  },
  {
    q: 'Can a merchant break the storefront?',
    a: 'Edits are drafts until someone presses Publish. Each publish is a commit, so you can review or revert it. Images wait for approval from your team.'
  },
  {
    q: 'What about text that comes from the commerce API?',
    a: 'It shows as locked in Studio. Studio edits text that is written in your code.'
  },
  {
    q: 'Which frameworks does the editor support?',
    a: 'Next.js, React with Vite, React Router 7, SvelteKit, Nuxt, Astro, Vue and plain Vite. The full list is in the docs.'
  },
  {
    q: 'What do merchants pay?',
    a: 'Nothing. Content editors and viewers are free. Only developer seats are paid.'
  }
] as const;

export const HEADLESS_CTA = {
  heading: 'try it on your storefront',
  lead: 'Download the free editor, or run it from your terminal.',
  command: 'npx feega'
} as const;
