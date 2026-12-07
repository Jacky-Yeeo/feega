import { mount } from 'svelte';
import App from './App.svelte';
import ContentApp from './ContentApp.svelte';
import './theme.css';
import { toHost } from './host';
import { watchErrors } from './usage-report';

const CONTENT_MODE = 'content';

watchErrors(toHost);

const clientMode = new URLSearchParams(location.search).has(CONTENT_MODE);

mount(clientMode ? ContentApp : App, { target: document.getElementById('app')! });
