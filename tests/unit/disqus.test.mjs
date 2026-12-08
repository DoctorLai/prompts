// @vitest-environment happy-dom
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'vitest';
import {
  createDisqusThread,
  disqusLanguage,
  isShortname,
  loadCommentCounts,
  loadScript,
  observeVisibility,
  threadIdentifier,
  threadUrl,
} from '../../site/src/disqus.js';
import { LOCALES } from '../../site/src/i18n.js';

const flush = () => new Promise((resolve) => setTimeout(resolve));

/** Run a disqus_config function the way Disqus does and return what it set. */
function runConfig(config) {
  const context = { page: {} };
  config.call(context);
  return { ...context.page, language: context.language };
}

/** createDisqusThread with its visibility and embed.js under the test's control. */
function fakeThread({ fail = false } = {}) {
  const win = {};
  const fake = { loads: [], statuses: [], threads: [], resets: 0 };
  let finish = () => {};
  fake.thread = createDisqusThread({
    shortname: 'test-forum',
    siteUrl: 'https://example.com/prompts/',
    element: {},
    onStatus: (status) => fake.statuses.push(status),
    observe: (element, onChange) => {
      fake.setVisible = onChange;
      return () => {};
    },
    load: (src, options) => {
      fake.loads.push({ src, options });
      return new Promise((resolve, reject) => {
        finish = () => {
          if (fail) {
            reject(new Error('Blocked'));
            return;
          }
          // Like embed.js: show the thread configured by disqus_config, then offer DISQUS.reset.
          fake.threads.push(runConfig(win.disqus_config));
          win.DISQUS = {
            reset({ reload, config }) {
              assert.equal(reload, true);
              fake.resets += 1;
              fake.threads.push(runConfig(config));
            },
          };
          resolve();
        };
      });
    },
    win,
  });
  fake.finishLoading = async () => {
    finish();
    await flush();
  };
  fake.last = () => fake.threads.at(-1);
  return fake;
}

const prompt = (id, extra) => ({ id, title: `Title of ${id}`, language: 'en', ...extra });

describe('Disqus thread names', () => {
  it('only accepts shortnames that cannot change the script address', () => {
    const valid = ['ai-prompts-1', 'My_Forum'];
    const invalid = ['', 'evil.example/x', 'a b', 'x'.repeat(65), 3, null];
    assert.deepEqual(valid.map(isShortname), [true, true]);
    assert.deepEqual(
      invalid.map(isShortname),
      invalid.map(() => false),
    );
  });

  it('names threads by prompt and links them with "#!"', () => {
    assert.equal(threadIdentifier('girl/12'), 'prompt/girl/12');
    assert.equal(
      threadUrl('https://example.com/prompts/', 'girl/深夜 1'),
      'https://example.com/prompts/#!/prompt/girl/%E6%B7%B1%E5%A4%9C%201',
    );
  });

  it('maps every interface language to a Disqus language code', () => {
    assert.deepEqual(['zh-CN', 'zh-TW', 'es', 'pt-BR', 'sv', 'de'].map(disqusLanguage), [
      'zh',
      'zh_TW',
      'es_ES',
      'pt_BR',
      'sv_SE',
      'de',
    ]);
    for (const { code } of LOCALES) assert.match(disqusLanguage(code), /^[a-z]{2}(_[A-Z]{2})?$/);
  });
});

describe('createDisqusThread', () => {
  it('loads Disqus only once the comments are visible', async () => {
    const fake = fakeThread();
    fake.thread.show(prompt('girl/01', { language: 'de' }));
    assert.equal(fake.loads.length, 0);
    fake.setVisible(true);
    assert.equal(fake.loads.length, 1);
    assert.equal(fake.loads[0].src, 'https://test-forum.disqus.com/embed.js');
    assert.match(fake.loads[0].options.attributes['data-timestamp'], /^\d+$/);
    await fake.finishLoading();
    assert.deepEqual(fake.last(), {
      identifier: 'prompt/girl/01',
      url: 'https://example.com/prompts/#!/prompt/girl/01',
      title: 'Title of girl/01',
      language: 'de',
    });
    assert.deepEqual(fake.statuses, ['loading', 'ready']);
  });

  it('shows the prompt that is open when Disqus has loaded', async () => {
    const fake = fakeThread();
    fake.setVisible(true);
    fake.thread.show(prompt('girl/01'));
    fake.thread.show(prompt('girl/02'));
    await fake.finishLoading();
    assert.deepEqual([fake.loads.length, fake.last().identifier], [1, 'prompt/girl/02']);
  });

  it('switches threads with DISQUS.reset when what is shown changes', async () => {
    const fake = fakeThread();
    fake.setVisible(true);
    fake.thread.show(prompt('girl/01'));
    await fake.finishLoading();

    fake.thread.show(prompt('girl/02'));
    fake.thread.show(prompt('girl/02'));
    assert.deepEqual([fake.resets, fake.last().identifier], [1, 'prompt/girl/02']);

    // Out of view, the thread waits until the comments are visible again.
    fake.setVisible(false);
    fake.thread.show(prompt('girl/03'));
    assert.equal(fake.resets, 1);
    fake.setVisible(true);
    assert.deepEqual([fake.resets, fake.last().identifier], [2, 'prompt/girl/03']);

    // Disqus picks its colors and language when it loads, so changes reload the thread.
    fake.thread.show(prompt('girl/03', { colorScheme: 'light' }));
    fake.thread.show(prompt('girl/03', { colorScheme: 'light', language: 'fr' }));
    assert.deepEqual([fake.resets, fake.last().language], [4, 'fr']);
    assert.equal(fake.loads.length, 1);
  });

  it('reports a blocked Disqus once instead of retrying', async () => {
    const fake = fakeThread({ fail: true });
    fake.setVisible(true);
    fake.thread.show(prompt('girl/01'));
    await fake.finishLoading();
    fake.thread.show(prompt('girl/02'));
    assert.deepEqual([fake.statuses, fake.loads.length], [['loading', 'error'], 1]);
  });
});

/** A minimal document whose scripts never load by themselves. */
function fakeDocument() {
  const appended = [];
  const document = {
    head: { append: (element) => appended.push(element) },
    createElement(tag) {
      const listeners = {};
      return {
        tag,
        attributes: {},
        setAttribute(name, value) {
          this.attributes[name] = value;
        },
        addEventListener(type, listener) {
          listeners[type] = listener;
        },
        dispatch: (type) => listeners[type](),
        remove() {
          this.removed = true;
        },
      };
    },
  };
  return { document, appended };
}

describe('loadScript', () => {
  it('adds a script once and resolves when it has loaded', async () => {
    const { document, appended } = fakeDocument();
    const src = 'https://example.com/once.js';
    const loading = loadScript(src, { id: 'once', attributes: { 'data-x': '1' }, document });
    assert.equal(loadScript(src, { document }), loading);
    assert.equal(appended.length, 1);
    const [script] = appended;
    assert.deepEqual(
      [script.src, script.id, script.async, script.attributes],
      [src, 'once', true, { 'data-x': '1' }],
    );
    script.dispatch('load');
    await loading;
  });

  it('rejects when the script cannot be loaded, and tries again next time', async () => {
    const { document, appended } = fakeDocument();
    const src = 'https://example.com/blocked.js';
    const loading = loadScript(src, { document });
    appended[0].dispatch('error');
    await assert.rejects(loading, /Could not load/);
    assert.equal(appended[0].removed, true);
    loadScript(src, { document });
    assert.equal(appended.length, 2);
  });
});

describe('observeVisibility', () => {
  it('reports visibility changes from IntersectionObserver', () => {
    const seen = [];
    let observer;
    class FakeObserver {
      constructor(callback) {
        this.callback = callback;
        observer = this;
      }
      observe(element) {
        this.element = element;
      }
      disconnect() {
        this.disconnected = true;
      }
    }
    const element = {};
    const stop = observeVisibility(element, (visible) => seen.push(visible), {
      IntersectionObserver: FakeObserver,
    });
    assert.equal(observer.element, element);
    observer.callback([{ isIntersecting: false }, { isIntersecting: true }]);
    observer.callback([{ isIntersecting: false }]);
    stop();
    assert.deepEqual([seen, observer.disconnected], [[true, false], true]);
  });

  it('counts everything as visible without IntersectionObserver', () => {
    const seen = [];
    observeVisibility({}, (visible) => seen.push(visible), { IntersectionObserver: null })();
    assert.deepEqual(seen, [true]);
  });
});

describe('loadCommentCounts', () => {
  afterEach(() => document.body.replaceChildren());

  it('asks count.js for every thread and reports the numbers', async () => {
    const win = {};
    const loads = [];
    const reports = [];
    await loadCommentCounts({
      shortname: 'test-forum',
      identifiers: ['prompt/a', 'prompt/b'],
      onCounts: (counts) => reports.push(Object.fromEntries(counts)),
      load: async (src, options) => {
        loads.push({ src, ...options });
        win.DISQUSWIDGETS = { displayCount() {} };
      },
      win,
    });
    assert.deepEqual(loads, [
      { src: 'https://test-forum.disqus.com/count.js', id: 'dsq-count-scr' },
    ]);
    assert.equal(win.disqus_shortname, 'test-forum');
    const carriers = [...document.querySelectorAll('.disqus-comment-count')];
    assert.deepEqual(
      carriers.map((carrier) => carrier.dataset.disqusIdentifier),
      ['prompt/a', 'prompt/b'],
    );
    assert.equal(carriers[0].parentElement.hidden, true);

    // count-data.js responses arrive in batches.
    win.DISQUSWIDGETS.displayCount({ counts: [{ id: 'prompt/a', comments: 3 }, { id: 7 }] });
    win.DISQUSWIDGETS.displayCount({ counts: [{ id: 'prompt/b', comments: 0 }] });
    assert.deepEqual(reports, [{ 'prompt/a': 3 }, { 'prompt/a': 3, 'prompt/b': 0 }]);
  });

  it('does nothing without threads, or when count.js is blocked or changed', async () => {
    const options = { shortname: 'test-forum', onCounts: () => assert.fail('no counts') };
    let loaded = false;
    const load = async () => {
      loaded = true;
    };
    await loadCommentCounts({ ...options, identifiers: [], load, win: {} });
    assert.equal(loaded, false);
    await loadCommentCounts({ ...options, identifiers: ['prompt/a'], load, win: {} });
    const blocked = async () => {
      throw new Error('Blocked');
    };
    await loadCommentCounts({ ...options, identifiers: ['prompt/a'], load: blocked, win: {} });
  });
});
