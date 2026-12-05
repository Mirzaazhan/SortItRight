/**
 * "Submit score" form (spec section 6): nickname only, real-name warning, rude-word filter.
 * A small HTML form over the canvas, because phones need a real text field for their keyboard.
 * All text comes from the i18n files and follows the EN | BM toggle live.
 */
import { onLanguageChange, t, type StringKey } from '../i18n/i18n';
import { load, save } from '../storage';
import { checkNickname, cleanNickname, NICKNAME_MAX } from '../systems/nickname';
import { leaderboard, type NewScore } from '../services/leaderboard';

export interface SubmitFormOptions {
  entry: Omit<NewScore, 'nickname'>;
  summary: () => string;
  /** submitted: a score was saved. viewBoard: the player asked to see the leaderboard. */
  onClose: (result: { submitted: boolean; viewBoard: boolean }) => void;
}

const ERROR_KEYS: Record<string, StringKey> = {
  length: 'submit.err.length',
  chars: 'submit.err.chars',
  rude: 'submit.err.rude',
  offline: 'submit.err.offline',
  rejected: 'submit.err.rejected',
};

export function openSubmitForm(opts: SubmitFormOptions): () => void {
  const modal = document.createElement('div');
  modal.className = 'sir-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.innerHTML = `
    <form class="sir-card" novalidate>
      <h2 id="sir-title"></h2>
      <p class="sir-summary"></p>
      <div class="sir-ask">
        <label for="sir-nick"></label>
        <input id="sir-nick" name="nickname" type="text" maxlength="${NICKNAME_MAX}" autocomplete="off"
          autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" />
        <p class="sir-note"></p>
      </div>
      <p class="sir-error" role="alert"></p>
      <div class="sir-actions">
        <button type="button" class="sir-secondary" data-act="cancel"></button>
        <button type="submit" class="sir-primary" data-act="send"></button>
      </div>
    </form>`;
  modal.setAttribute('aria-labelledby', 'sir-title');
  const $ = <T extends HTMLElement>(sel: string) => modal.querySelector(sel) as T;
  const form = $<HTMLFormElement>('form');
  const input = $<HTMLInputElement>('input');
  const error = $<HTMLParagraphElement>('.sir-error');
  const ask = $<HTMLDivElement>('.sir-ask');
  const left = $<HTMLButtonElement>('[data-act="cancel"]');
  const right = $<HTMLButtonElement>('[data-act="send"]');

  input.value = load<string>('nickname', '');
  let state: 'ask' | 'sending' | 'done' = 'ask';
  let errorText: () => string = () => '';
  let submitted = false;

  const render = () => {
    $('h2').textContent = t('submit.title');
    $('.sir-summary').textContent = opts.summary();
    $('label').textContent = t('submit.nickname');
    $('.sir-note').textContent = t('submit.note');
    ask.hidden = state === 'done';
    input.disabled = state === 'sending';
    if (state === 'done') {
      error.textContent = '';
      $('.sir-summary').textContent = t('submit.done');
      left.textContent = t('submit.close');
      right.textContent = t('submit.view');
    } else {
      error.textContent = errorText();
      left.textContent = t('submit.cancel');
      right.textContent = state === 'sending' ? t('submit.sending') : t('submit.send');
    }
    left.disabled = right.disabled = state === 'sending';
  };

  const close = (viewBoard: boolean) => {
    unsubscribe();
    modal.remove();
    opts.onClose({ submitted, viewBoard });
  };

  const send = async () => {
    const nickname = cleanNickname(input.value);
    input.value = nickname;
    const problem = checkNickname(nickname);
    if (problem) {
      errorText = () => t(ERROR_KEYS[problem]);
      render();
      input.focus();
      return;
    }
    state = 'sending';
    errorText = () => '';
    render();
    const res = await leaderboard.submit({ ...opts.entry, nickname });
    if (res.ok) {
      save('nickname', nickname);
      submitted = true;
      state = 'done';
    } else {
      state = 'ask';
      const wait = res.reason === 'cooldown' ? res.waitSeconds : 0;
      errorText = () => (wait ? t('submit.err.wait', { n: wait }) : t(ERROR_KEYS[res.reason]));
    }
    render();
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (state === 'ask') void send();
    else if (state === 'done') close(true);
  });
  left.addEventListener('click', () => close(false));
  input.addEventListener('input', () => {
    if (errorText()) {
      errorText = () => '';
      render();
    }
  });
  modal.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state !== 'sending') close(false);
  });

  const unsubscribe = onLanguageChange(render);
  render();
  document.body.appendChild(modal);
  setTimeout(() => input.focus(), 50);
  return () => {
    if (modal.isConnected) close(false);
  };
}
