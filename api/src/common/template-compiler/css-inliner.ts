import juice from 'juice';

/**
 * Turns CSS rules (from a <style> block and/or existing inline `style="..."` attributes) into inline styles on
 * every element they match — most e-mail clients, Gmail foremost, unreliably honor `<head><style>`, so a rule that
 * stays there often never reaches the recipient at all. This is the fix for the actual reported bug: previewing in
 * a browser (which DOES read `<style>`) looked fine, but the sent e-mail didn't, because nothing inlined the CSS
 * before it left Humely.
 *
 * Deliberately calls ONLY juice's synchronous, in-document inliner — never `juiceResources`/`juiceURL` or anything
 * that would fetch a remote stylesheet. There is no network or filesystem I/O anywhere in this call, by
 * construction, not by configuration: a malicious `@import url(http://internal-host/...)` has nothing to reach,
 * because nothing here ever resolves a URL.
 *
 * Rules juice cannot resolve onto a specific element (media queries, :hover/:focus, @font-face, @keyframes) are
 * kept in a small retained <style> block instead of being silently dropped — this is juice's own default
 * behavior, not an option set here, and it is what lets an already-safe responsive layout still respond in a
 * client that supports it, while every client that doesn't still gets the correct base styling via the inlined
 * attributes.
 */
export function inlineCss(html: string): string {
  return juice(html);
}
