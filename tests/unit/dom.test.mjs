// @vitest-environment happy-dom
import assert from 'node:assert/strict';
import { afterEach, describe, it, vi } from 'vitest';
import {
  copyText,
  fill,
  h,
  highlight,
  icon,
  isTypingTarget,
  showToast,
} from '../../site/src/dom.js';
import { createStorage } from '../../site/src/storage.js';
import { applyTheme } from '../../site/src/theme.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('h', () => {
  it('sets classes, attributes and data, and skips empty values', () => {
    const props = {
      class: 'chip',
      type: 'button',
      'aria-pressed': 'true',
      disabled: true,
      title: null,
      hidden: false,
      dataset: { id: 'girl/01' },
    };
    const button = h('button', props, 'Hi ', 3, null, false, [h('b', { text: '!' })]);
    assert.equal(
      button.outerHTML,
      '<button class="chip" type="button" aria-pressed="true" disabled="" data-id="girl/01">Hi 3<b>!</b></button>',
    );
  });

  it('adds on<Event> listeners', () => {
    const onClick = vi.fn();
    h('button', { onClick }).click();
    assert.equal(onClick.mock.calls.length, 1);
  });

  it('inserts text as text, never as HTML', () => {
    const paragraph = h('p', { text: '<img src=x onerror=alert(1)>' });
    assert.equal(paragraph.children.length, 0);
    assert.equal(paragraph.textContent, '<img src=x onerror=alert(1)>');
  });
});

describe('fill and highlight', () => {
  it('replaces children, skipping empty values', () => {
    const list = h('ul', {}, h('li', { text: 'old' }));
    fill(list, null, h('li', { text: 'a' }), undefined, false, 'b');
    assert.equal(list.innerHTML, '<li>a</li>b');
  });

  it('wraps the matched ranges in <mark>', () => {
    const text = 'night kitchen light';
    assert.equal(
      h(
        'p',
        {},
        highlight(text, [
          [0, 5],
          [14, 19],
        ]),
      ).innerHTML,
      '<mark>night</mark> kitchen <mark>light</mark>',
    );
    assert.equal(h('p', {}, highlight(text)).innerHTML, text);
  });
});

describe('icon', () => {
  it('builds a hidden inline SVG; filled shapes use the text color', () => {
    const svg = icon('auto');
    assert.equal(svg.namespaceURI, 'http://www.w3.org/2000/svg');
    assert.equal(svg.getAttribute('aria-hidden'), 'true');
    const fills = [...svg.querySelectorAll('path')].map((path) => path.getAttribute('fill'));
    assert.deepEqual(fills, [null, 'currentColor']);
  });
});

describe('copyText', () => {
  it('uses the async clipboard API when it works', async () => {
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    assert.equal(await copyText('hello'), true);
    assert.deepEqual(writeText.mock.calls, [['hello']]);
  });

  it('falls back to execCommand and removes its helper element', async () => {
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('NotAllowedError'));
    let copied = null;
    document.execCommand = () => {
      copied = document.querySelector('textarea.clipboard-helper')?.value;
      return true;
    };
    try {
      assert.equal(await copyText('hello'), true);
      assert.equal(copied, 'hello');
      assert.equal(document.querySelector('textarea'), null);
      document.execCommand = () => {
        throw new Error('unsupported');
      };
      assert.equal(await copyText('hello'), false);
    } finally {
      delete document.execCommand;
    }
  });
});

describe('showToast', () => {
  it('shows a message and hides it again (without the Popover API)', () => {
    vi.useFakeTimers();
    const toast = h('div', { id: 'toast', hidden: true });
    Object.assign(toast, { showPopover: undefined, hidePopover: undefined });
    document.body.append(toast);
    showToast('Copied');
    assert.deepEqual([toast.textContent, toast.hidden], ['Copied', false]);
    vi.advanceTimersByTime(2400);
    assert.equal(toast.hidden, true);
    toast.remove();
    assert.doesNotThrow(() => showToast('There is no toast element'));
  });
});

describe('isTypingTarget', () => {
  it('recognizes form fields and editable content', () => {
    const editable = h('div', { contenteditable: 'true' });
    document.body.append(editable);
    const targets = [h('input'), h('textarea'), h('select'), editable, h('button'), null, document];
    assert.deepEqual(targets.map(isTypingTarget), [true, true, true, true, false, false, false]);
  });
});

describe('browser defaults', () => {
  it('stores prefixed values in localStorage and sets the theme on <html>', () => {
    createStorage().set('theme', 'dark');
    assert.equal(localStorage.getItem('prompts.theme'), '"dark"');
    localStorage.removeItem('prompts.theme');
    applyTheme('light');
    assert.equal(document.documentElement.dataset.theme, 'light');
    applyTheme('auto');
    assert.equal(document.documentElement.hasAttribute('data-theme'), false);
  });
});
