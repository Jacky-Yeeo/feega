---
title: Logs and Motion
description: Read the dev server output in the editor and switch the Motion timeline on or off from the toolbar.
sidebar:
  order: 10
---

Two icons sit at the right end of the strip along the bottom of the preview. Each opens a panel at the bottom of the preview. Only one panel is open at a time: opening one closes the other.

## Logs

The terminal icon opens **Logs**: the output of the dev server Feega started, live, in a monospace panel.

- Lines from `stderr` are highlighted. Errors and their stack frames, such as the stack of a 500 from your app, are red. Other `stderr` lines are amber.
- The panel follows the newest line. Scroll up and it pauses; **Paused, jump to latest** resumes it.
- The trash icon clears the panel.
- A red badge on the icon counts the errors that arrive while the panel is closed. Opening the panel clears it.
- The panel keeps the last 1000 lines.

**Show logs** in the server menu opens the same panel. It also works in Feega Cloud, where it shows the output of the dev server in the VM.

A server Feega did not start, one you attached with `--url`, has no output Feega can read. Its logs stay in the terminal where it runs.

## Motion

The film icon turns the Motion timeline on and off. It flips the same setting as **Motion timeline (experimental)** in the Feega menu, `feegaInspect.motion`, so the two always agree. The icon is highlighted while Motion is on. Turning it on opens the timeline; turning it off closes it.

### Add an animation

Select an element and open the **Animations** section of the Style tab. **Add animation** is there with Motion on or off; with Motion off, clicking it turns Motion on. Feega gives the element a 300 ms ease-out fade-in, writes it to your source, and opens the timeline on that element. Edit its duration, delay and keyframes like any other animation.

Where it is written follows how your project is styled:

- **Tailwind:** a class such as `animate-[fade-in_300ms_ease-out]` on the element, plus `@keyframes fade-in` in the stylesheet that imports Tailwind.
- **Svelte, Vue, Astro:** a class and rule in the file's `<style>` block, with the keyframes next to it.
- **React with CSS:** the element's CSS module class, or its imported stylesheet, gets the rule and the keyframes. An existing class on the element is reused.

Undo removes the animation in one step. Elements whose class is not plain text, and plain HTML files with no stylesheet, are refused with a reason.
