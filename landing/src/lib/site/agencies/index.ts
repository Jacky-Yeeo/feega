export const AGENCIES_PATH = '/agencies';

export const AGENCIES_META = {
  title: 'Feega for agencies: clients edit, you keep the code',
  description: 'Hand a client site to its owner. They edit text and images on the live site, Feega commits to your GitHub repo. No CMS migration. Clients are free.'
} as const;

export const AGENCIES_HERO = {
  heading: 'your clients edit their site. you keep the code.',
  lead: 'Feega Studio lets a client change text and images on the live site. Every change lands as a commit in your repo, and your normal deploy ships it.'
} as const;

export const AGENCIES_PROBLEM = {
  heading: 'a typo should not cost you an hour',
  lines: [
    'A client wants a new headline. Then a new photo. Then the phone number in the footer.',
    'Each one is small. Together they eat the hours you meant to spend on the next project.',
    'Moving them to a CMS means a migration, a new stack to maintain, and a build you no longer fully own.'
  ]
} as const;

export const AGENCIES_STEPS = [
  {
    title: 'handoff',
    body: 'In the editor, press Handoff. Type the live site address and, if you want, the client emails. Feega adds one script line and a frame header to the site, using your team’s GitHub connection.'
  },
  {
    title: 'the client edits',
    body: 'They open Feega Studio and click the text or image they want to change, right on the live site. Enter saves a draft your team can see. Publish is a separate, explicit step, and it can be scheduled.'
  },
  {
    title: 'commit and deploy',
    body: 'Publishing commits the change to your GitHub repo. Your existing deploy picks it up, like any other commit.'
  }
] as const;

export const AGENCIES_COMPARE = {
  heading: 'why not a CMS',
  lead: 'Sanity, WordPress and the Webflow editor all ask you to move the site into them first. Feega goes the other way.',
  rows: [
    { label: 'migration', cms: 'move content into their model', feega: 'none, the site stays as it is' },
    { label: 'schema', cms: 'define fields and types', feega: 'none, the client edits what is on the page' },
    { label: 'your stack', cms: 'adapt it to the CMS', feega: 'Next.js, Astro, SvelteKit, Nuxt or plain HTML' },
    { label: 'where changes live', cms: 'in their database', feega: 'in your Git history' }
  ]
} as const;

export const AGENCIES_ROLES = {
  heading: 'roles and secrets',
  lead: 'Five roles. Only the people who write code take a paid seat.',
  roles: [
    { name: 'owner', note: 'billing and the whole team' },
    { name: 'admin', note: 'manages members and sites' },
    { name: 'developer', note: 'works in the editor, paid seat' },
    { name: 'content editor', note: 'edits and publishes copy and images, free' },
    { name: 'viewer', note: 'sees drafts, free' }
  ],
  notes: [
    'Clients never connect GitHub. The commit goes through your team’s connection.',
    'Clients never see secrets. Data view keys are encrypted in Supabase Vault.'
  ]
} as const;

export const AGENCIES_PRICING = 'Clients are free. You pay for developer seats.';

export const AGENCIES_FAQ = [
  {
    q: 'Do I have to move the client site to a CMS?',
    a: 'No. Feega works on the site you already have. There is no migration and no schema to define.'
  },
  {
    q: 'Which stacks does it work with?',
    a: 'Next.js, Astro, SvelteKit, Nuxt and plain HTML.'
  },
  {
    q: 'What does the Handoff button change in the site?',
    a: 'One script line and a frame header. Both are added for you, through your team’s GitHub connection.'
  },
  {
    q: 'Does my client need a GitHub account?',
    a: 'No. They sign in to Feega Studio and edit. Publishing commits to your repo with your team’s connection.'
  },
  {
    q: 'Can a client break the live site?',
    a: 'Edits are drafts until someone presses Publish. Each publish is a commit in your repo, so you can review or revert it like any other.'
  },
  {
    q: 'Can I hand off a site without inviting anyone yet?',
    a: 'Yes. Leave the emails empty and choose Set up Studio. Invite people later.'
  },
  {
    q: 'What do clients pay?',
    a: 'Nothing. Content editors and viewers are free. Only developer seats are paid.'
  },
  {
    q: 'Do I need the Feega editor?',
    a: 'Yes, for the handoff. The editor is free and runs in VS Code, Cursor and Windsurf, or with npx feega.'
  }
] as const;

export const AGENCIES_CTA = {
  heading: 'hand off your next site',
  lead: 'Download the free editor, or run it from your terminal.',
  command: 'npx feega'
} as const;

export const AGENCIES_VIDEO: { src: string; poster: string } | null = {
  src: '/video/studio-client-demo.mp4',
  poster: '/video/studio-client-demo-poster.webp'
};
