/*
 * Carries the e-mail typed on the FIRST page of a two-page simulated login to the SECOND one — in the browser only.
 *
 * Served by the API (/p/_assets/landing-journey.js) and added to a page only when it belongs to a two-page journey (see
 * campaigns/landing-journey.ts). Page 1 keeps the typed address in sessionStorage when its form is submitted; page 2 reads it and shows
 * it where the page asks for it. Nothing is ever sent: the script makes no request, and the fields keep no `name`, so the server never
 * receives what is typed. The password is never read, copied or stored by anything here.
 *
 * On the second page the address goes where the page wants it:
 *   - any element carrying the attribute  data-hx-email  (an input gets it as its value, any other element as its text);
 *   - otherwise a small recap (the address and a link back to the first page) is added above the password field.
 */
(function () {
  'use strict';

  var me = document.currentScript;
  var attr = function (name, fallback) { return (me && me.getAttribute(name)) || fallback; };
  var role = attr('data-role', '');
  var KEY = 'hx-login-hint';
  var TEXT_TYPE = /^(|text|email|tel|url|search)$/i;

  var read = function () { try { return window.sessionStorage.getItem(KEY) || ''; } catch (e) { return ''; } };
  var write = function (value) { try { window.sessionStorage.setItem(KEY, value); } catch (e) { /* private mode: the second page simply shows no address */ } };
  var clear = function () { try { window.sessionStorage.removeItem(KEY); } catch (e) { /* nothing to clear */ } };

  function first() {
    var form = document.querySelector('form');
    if (!form) return;
    var inputs = form.querySelectorAll('input');
    var field = null;
    for (var i = 0; i < inputs.length; i++) {
      var f = inputs[i];
      if (f.type !== 'password' && TEXT_TYPE.test(f.getAttribute('type') || '')) { field = f; break; }
    }
    if (!field) return;
    // Captured at submit, after the browser's own checks, and never prevented: the form goes on to the next page as usual.
    form.addEventListener('submit', function () { write((field.value || '').trim()); }, true);
  }

  function second() {
    var hint = read();
    var form = document.querySelector('form');
    // The page is over once it is submitted: the address is not kept longer than the journey needs it.
    if (form) form.addEventListener('submit', clear, true);
    if (!hint) return;

    var slots = document.querySelectorAll('[data-hx-email]');
    if (slots.length) {
      for (var s = 0; s < slots.length; s++) {
        if (slots[s].tagName === 'INPUT' || slots[s].tagName === 'TEXTAREA') slots[s].value = hint; else slots[s].textContent = hint;
      }
      return;
    }

    var pwd = document.querySelector('input[type="password"]');
    if (!pwd) return;
    var anchor = pwd.closest('label') || pwd;
    var recap = document.createElement('div');
    recap.setAttribute('data-hx-recap', '');
    recap.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 14px;padding:8px 12px;border:1px solid rgba(120,120,120,.35);border-radius:8px;font:inherit;font-size:14px;line-height:1.3;box-sizing:border-box;max-width:100%';
    var who = document.createElement('span');
    who.style.cssText = 'min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    who.textContent = hint; // text, never markup
    who.title = hint;
    recap.appendChild(who);
    var back = attr('data-back-url', '');
    if (back) {
      var link = document.createElement('a');
      link.href = back;
      link.textContent = attr('data-change', 'Changer');
      link.style.cssText = 'flex:none;font:inherit;font-size:13px;color:inherit;text-decoration:underline';
      recap.appendChild(link);
    }
    anchor.parentNode.insertBefore(recap, anchor);
  }

  var run = role === 'first' ? first : role === 'second' ? second : null;
  if (!run) return;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
