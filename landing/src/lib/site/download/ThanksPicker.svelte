<script lang="ts">
  import { eventAttrs } from '../analytics/attrs';
  import { DESKTOP_FILES } from './thanks';
  import { thanksPath } from './path';
  import { THANKS_PAGE } from './thanks-copy';
</script>

<section class="pick" aria-label={THANKS_PAGE.pickTitle}>
  <h2>{THANKS_PAGE.pickTitle}</h2>
  <p>{THANKS_PAGE.pickLead}</p>
  <ul>
    {#each DESKTOP_FILES as file (file.target)}
      <li><a class="install" href={thanksPath(file.target)} data-sveltekit-reload {...eventAttrs('download_click', { target: file.target, place: 'thanks_picker' })}>{file.label}</a></li>
    {/each}
  </ul>
</section>

<style>
  .pick {
    margin: 32px 0 0;
  }

  h2 {
    margin: 0;
    font-size: 24px;
    letter-spacing: -0.04em;
  }

  p {
    margin: 8px 0 16px;
    opacity: 0.7;
  }

  ul {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .install {
    display: inline-block;
    padding: 8px 18px;
    border-radius: 999px;
    background: #fff;
    color: #000;
    font-weight: 600;
    text-decoration: none;
  }

  .install:hover {
    opacity: 0.85;
  }
</style>
