# Feega for Grok

Feega edits a running web app visually. Click an element, edit it, and the change is written to source.

This plugin adds the Feega skill, the Feega MCP and a `feega-start` command to Grok Build.

## Install

Grok Build, from a clone of the main repo:

```
git clone https://github.com/andreabuttarelli/feega
grok --plugin-dir ./feega/plugins/grok
```

Or copy `plugins/grok` to `~/.grok/plugins/feega`.

## Use

Run `/feega-start` in your app's repo. The editor URL is printed as `editor ready on <url>`.

The MCP server at `https://oh.feega.app/mcp` signs in with OAuth on first use.

Docs: https://docs.feega.app
