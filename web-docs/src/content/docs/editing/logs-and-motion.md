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

With Motion on, select an element that has no animation. The **Animations** section of the Style tab says "No animations" and offers **Add animation**. It gives the element a 300 ms ease-out fade-in, writes it to your source, and opens the timeline on that element. Edit its duration, delay and keyframes like any other animation.

The animation is a Tailwind class on the element, for example `animate-[fade-in_300ms_ease-out]`, plus an `@keyframes fade-in` rule appended to the stylesheet that imports Tailwind (skipped if it already exists). Undo removes both in one step. Projects without a stylesheet that imports Tailwind are not supported yet, and neither are elements whose class is not plain text.
