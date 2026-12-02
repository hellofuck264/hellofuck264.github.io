// Browser entry point and request adapter for the homepage chat widget.
export function chatEndpoint(value, base) {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value, base);
    const local = new URL(base).hostname === '127.0.0.1' && url.hostname === '127.0.0.1';
    if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
        url.username || url.password || url.search || url.hash || url.pathname !== '/api/chat') return null;
    return url.href;
  } catch { return null; }
}

export async function ask(endpoint, history, question, fetcher = fetch) {
  const content = question.trim().slice(0, 500);
  if (!content) throw new Error('请先输入问题。');
  const messages = [...history.slice(-6), {role: 'user', content}];
  const response = await fetcher(endpoint, {
    method: 'POST', credentials: 'omit', redirect: 'error',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({messages}), signal: AbortSignal.timeout(25000)
  });
  if (!response.ok) {
    throw new Error(response.status === 429
      ? '问答暂时达到使用上限，请稍后再试。'
      : 'AI 暂时无法回答，请稍后重试。');
  }
  const {reply} = await response.json();
  if (typeof reply !== 'string' || !reply.trim()) throw new Error('AI 没有返回回答，请再试一次。');
  return reply.trim().slice(0, 1000);
}

function initialize(doc) {
  const dialog = doc.getElementById('site-ai');
  const launcher = doc.getElementById('site-ai-open');
  const endpoint = chatEndpoint(dialog?.dataset.chatEndpoint, doc.baseURI);
  if (!endpoint || !launcher || typeof dialog.showModal !== 'function') return;

  const input = doc.getElementById('site-ai-question');
  const list = dialog.querySelector('.site-ai-messages');
  const status = dialog.querySelector('.site-ai-status');
  const form = dialog.querySelector('form');
  const send = form.querySelector('[type="submit"]');
  const history = [];

  function append(line, user = false) {
    const p = doc.createElement('p');
    p.className = `site-ai-message${user ? ' site-ai-message-user' : ''}`;
    p.textContent = line;
    p.setAttribute('aria-label', `${user ? '你' : 'AI'}：${line}`);
    list.appendChild(p);
    list.scrollTop = list.scrollHeight;
    return p;
  }

  launcher.addEventListener('click', () => {
    dialog.showModal();
    list.scrollTop = list.scrollHeight;
    input.focus();
  });
  dialog.querySelector('.site-ai-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => launcher.focus());
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const question = input.value.trim();
    if (send.disabled || !question) return;
    send.disabled = true;
    input.readOnly = true;
    const bubble = append(question, true);
    status.textContent = 'AI 正在回答…';
    try {
      const reply = await ask(endpoint, history, question);
      history.push({role: 'user', content: question}, {role: 'assistant', content: reply});
      if (history.length > 6) history.splice(0, history.length - 6);
      append(reply);
      input.value = '';
      status.textContent = '';
    } catch (error) {
      bubble.remove();
      status.textContent = error?.name === 'TimeoutError' || error?.name === 'AbortError'
        ? '回答超时，问题已保留，可以重试。'
        : error?.name === 'TypeError' || error?.name === 'SyntaxError'
          ? '连接暂时不可用，问题已保留，可以重试。'
          : '发送未完成：' + (error?.message || '请重试。');
    } finally {
      input.readOnly = false;
      send.disabled = false;
      if (dialog.open && (doc.activeElement === doc.body || doc.activeElement === send)) input.focus();
    }
  });
  launcher.hidden = false;
}

if (typeof document !== 'undefined') initialize(document);
