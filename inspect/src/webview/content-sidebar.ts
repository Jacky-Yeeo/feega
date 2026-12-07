import type { Component } from 'svelte';
import PagesSection from './PagesSection.svelte';
import type { OutlineItem } from './content-outline';
import type { Source } from '../messages';
import type { PageEntry } from './content-pages';

export enum SidebarSection {
  Pages = 'pages'
}

export type SidebarContext = { pages: PageEntry[]; outline: OutlineItem[]; locked: Record<string, boolean>; onpage: (path: string) => void; onreveal: (source: Source) => void };

export const SIDEBAR_SECTIONS: { id: SidebarSection; label: string; body: Component<{ context: SidebarContext }> }[] = [{ id: SidebarSection.Pages, label: 'Pages', body: PagesSection }];
