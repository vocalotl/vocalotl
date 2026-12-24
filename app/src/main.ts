import { mount } from 'svelte';
import './design/base.css';
import App from './App.svelte';
import { watchTextSize } from './lib/textSize';

watchTextSize();

export default mount(App, { target: document.getElementById('app')! });
