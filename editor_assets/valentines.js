window.initializeValentines = function (requestData, invite) {
  const element = (name) => document.getElementById('val-' + name);
  const form = element('compose');
  const status = element('status');
  const more = element('more');
  const list = element('letters');
  const sentList = element('sent-letters');
  const tabs = [...document.querySelectorAll('[data-val-tab]')];
  let activeTab = 'inbox';
  let busy = false;
  let cursor = 0;
  let nonce = null;

  function errorText(error) {
    return error instanceof TypeError || error instanceof SyntaxError
      ? 'Немає зв’язку із сервером. Спробуйте ще раз.'
      : error.message;
  }

  function formatDate(unix) {
    const date = new Date(unix * 1000);
    return date.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function renderReplyBubble(reply, isSentCard) {
    const item = document.createElement('div');
    item.className = 'val-reply' + (reply.mine ? ' val-reply--mine' : '');
    const who = document.createElement('span');
    who.className = 'val-reply-who';
    who.textContent = reply.mine ? 'Ви' : (isSentCard ? 'Відповідь отримувача' : 'Анонім');
    const text = document.createElement('p');
    text.className = 'val-letter';
    text.textContent = reply.text;
    item.append(who, text);
    return item;
  }

  function buildCard(letter, isSentCard) {
    const card = document.createElement('article');
    card.className = 'post val-card';

    const meta = document.createElement('div');
    meta.className = 'val-meta';
    if (isSentCard) {
      const target = document.createElement('strong');
      target.className = 'val-to';
      target.textContent = letter.to;
      meta.append(target);
    }
    const when = document.createElement('time');
    when.dateTime = new Date(letter.created * 1000).toISOString();
    when.textContent = formatDate(letter.created);
    meta.append(when);
    if (isSentCard && !letter.delivered) {
      const badge = document.createElement('span');
      badge.className = 'val-pending';
      badge.textContent = 'Очікує входу';
      meta.append(badge);
    }

    const body = document.createElement('p');
    body.className = 'val-letter';
    body.textContent = letter.text;
    card.append(meta, body);

    const thread = document.createElement('div');
    thread.className = 'val-thread';
    if (letter.replies && letter.replies.length) {
      for (const r of letter.replies) thread.append(renderReplyBubble(r, isSentCard));
    }
    card.append(thread);

    const canReply = isSentCard ? (letter.replies && letter.replies.length > 0) : letter.can_reply;
    if (canReply) {
      const replyBtn = document.createElement('button');
      replyBtn.type = 'button';
      replyBtn.className = 'val-secondary val-reply-toggle';
      replyBtn.textContent = 'Відповісти';

      const replyForm = document.createElement('form');
      replyForm.className = 'val-reply-form';
      replyForm.hidden = true;
      const textarea = document.createElement('textarea');
      textarea.rows = 2;
      textarea.maxLength = 1000;
      textarea.required = true;
      textarea.placeholder = 'Ваша відповідь…';
      textarea.setAttribute('aria-label', 'Текст відповіді');
      const controls = document.createElement('div');
      controls.className = 'val-actions';
      const sendBtn = document.createElement('button');
      sendBtn.className = 'action';
      sendBtn.textContent = 'Надіслати відповідь';
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'val-secondary';
      cancelBtn.textContent = 'Скасувати';
      const replyStatus = document.createElement('span');
      replyStatus.setAttribute('role', 'status');
      controls.append(sendBtn, cancelBtn);
      replyForm.append(textarea, controls, replyStatus);

      let replyNonce = null;
      textarea.oninput = () => { replyNonce = null; replyStatus.textContent = ''; };
      replyBtn.onclick = () => {
        replyForm.hidden = false;
        replyBtn.hidden = true;
        textarea.focus();
      };
      cancelBtn.onclick = () => {
        replyForm.hidden = true;
        replyBtn.hidden = false;
        replyStatus.textContent = '';
      };
      replyForm.onsubmit = async (ev) => {
        ev.preventDefault();
        if (sendBtn.disabled) return;
        sendBtn.disabled = cancelBtn.disabled = textarea.readOnly = true;
        replyStatus.textContent = 'Надсилаємо…';
        try {
          replyNonce ||= crypto.randomUUID();
          const res = await requestData('valentines/reply', {
            letter_id: letter.id,
            text: textarea.value,
            nonce: replyNonce
          });
          replyNonce = null;
          textarea.value = '';
          thread.append(renderReplyBubble(res.reply, isSentCard));
          replyForm.hidden = true;
          replyBtn.hidden = false;
          replyStatus.textContent = '';
        } catch (err) {
          replyStatus.textContent = errorText(err);
        } finally {
          sendBtn.disabled = cancelBtn.disabled = textarea.readOnly = false;
        }
      };

      card.append(replyBtn, replyForm);
    }

    return card;
  }

  function showTab(name) {
    activeTab = name;
    for (const tab of tabs) {
      tab.setAttribute('aria-selected', String(tab.dataset.valTab === name));
    }
    list.hidden = name !== 'inbox';
    sentList.hidden = name !== 'sent';
    if (name === 'sent') more.hidden = true;
  }

  for (const tab of tabs) {
    tab.onclick = () => showTab(tab.dataset.valTab);
  }

  async function updateBox(work) {
    if (busy) return;
    busy = true;
    more.disabled = element('refresh').disabled = true;
    status.textContent = '';
    try { await work(); }
    catch (error) { status.textContent = errorText(error); }
    finally {
      busy = false;
      more.disabled = element('refresh').disabled = false;
    }
  }

  function refresh(append = false) {
    return updateBox(async () => {
      const box = await requestData('valentines' + (append ? '?before=' + cursor : ''));
      if (!append) list.replaceChildren();
      for (const letter of box.items) {
        list.append(buildCard(letter, false));
        cursor = letter.id;
      }
      if (!list.children.length) list.textContent = 'Отриманих валентинок поки немає.';
      if (!append && Array.isArray(box.sent)) {
        sentList.replaceChildren();
        for (const letter of box.sent) {
          sentList.append(buildCard(letter, true));
        }
        if (!sentList.children.length) sentList.textContent = 'Ви ще не надсилали валентинок.';
      }
      more.hidden = activeTab !== 'inbox' || !box.more;
    });
  }

  element('refresh').onclick = () => refresh();
  more.onclick = () => refresh(true);

  if (/^[a-f0-9]{12}$/i.test(invite || '')) form.elements.recipient.value = invite.toUpperCase();
  form.oninput = () => { nonce = null; element('sent').textContent = ''; };
  form.onsubmit = async (event) => {
    event.preventDefault();
    const send = form.querySelector('button');
    if (send.disabled) return;
    const recipient = form.elements.recipient;
    const letter = form.elements.letter;
    const value = recipient.value.trim();
    const match = /^https:\/\/t\.me\/\w+\?start=val_([a-f0-9]{12})$/i.exec(value);
    const target = match ? match[1] : value;
    const sent = element('sent');
    if (!/^@?[a-z0-9_]{1,32}$/i.test(target)) {
      sent.textContent = 'Введіть @username користувача в Telegram.';
      recipient.focus();
      return;
    }
    send.disabled = recipient.readOnly = letter.readOnly = true;
    sent.textContent = 'Надсилаємо…';
    try {
      nonce ||= crypto.randomUUID();
      const res = await requestData('valentines/send', { recipient: target, text: letter.value, nonce });
      nonce = null;
      letter.value = '';
      sent.textContent = res.delivered
        ? 'Валентинку доставлено.'
        : 'Валентинку збережено — отримувач побачить її, щойно відкриє бота.';
      void refresh();
    } catch (error) { sent.textContent = errorText(error); }
    finally { send.disabled = recipient.readOnly = letter.readOnly = false; }
  };

  return { refresh };
};
