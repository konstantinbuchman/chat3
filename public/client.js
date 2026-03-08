(() => {
  const landingPage = document.getElementById('landing-page');
  const chatPage = document.getElementById('chat-page');
  const landingMessage = document.getElementById('landing-message');

  const createRoomBtn = document.getElementById('create-room-btn');
  const joinRoomInput = document.getElementById('join-room-input');
  const joinRoomBtn = document.getElementById('join-room-btn');

  const leaveRoomBtn = document.getElementById('leave-room-btn');
  const chatRoomIdEl = document.getElementById('chat-room-id');
  const messagesEl = document.getElementById('messages');
  const messageInput = document.getElementById('message-input');
  const sendBtn = document.getElementById('send-btn');

  let socket = null;
  let currentRoomId = null;
  let isJoiningOrCreating = false;

  function setLandingMessage(text, type = '') {
    landingMessage.textContent = text || '';
    landingMessage.classList.remove('error', 'success');
    if (type) landingMessage.classList.add(type);
  }

  function scrollMessagesToBottom() {
    requestAnimationFrame(() => {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    });
  }

  function formatTime(ts) {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function appendMessage(text, timestamp) {
    const row = document.createElement('div');
    row.className = 'fc-message-row';

    const bubble = document.createElement('div');
    bubble.className = 'fc-message-bubble';
    bubble.textContent = text;

    const meta = document.createElement('div');
    meta.className = 'fc-message-meta';
    meta.textContent = formatTime(timestamp);

    row.appendChild(bubble);
    row.appendChild(meta);
    messagesEl.appendChild(row);
    scrollMessagesToBottom();
  }

  function clearMessages() {
    messagesEl.innerHTML = '';
  }

  function showChatPage(roomId) {
    currentRoomId = roomId;
    chatRoomIdEl.textContent = roomId;
    clearMessages();

    landingPage.classList.add('hidden');
    chatPage.classList.remove('hidden');
    chatPage.setAttribute('aria-hidden', 'false');

    messageInput.focus();
  }

  function showLandingPage() {
    currentRoomId = null;
    clearMessages();

    if (socket) {
      try {
        socket.close();
      } catch (_e) {}
      socket = null;
    }

    chatPage.classList.add('hidden');
    chatPage.setAttribute('aria-hidden', 'true');
    landingPage.classList.remove('hidden');

    joinRoomInput.value = '';
    setLandingMessage('');
  }

  function connectWebSocket(roomId) {
    if (socket) {
      try {
        socket.close();
      } catch (_e) {}
      socket = null;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/${roomId}`;

    socket = new WebSocket(wsUrl);

    socket.addEventListener('open', () => {
      showChatPage(roomId);
    });

    socket.addEventListener('message', (event) => {
      if (typeof event.data !== 'string') return;
      let payload;
      try {
        payload = JSON.parse(event.data);
      } catch (_e) {
        return;
      }

      if (!payload || typeof payload !== 'object') return;

      if (payload.type === 'history' && Array.isArray(payload.messages)) {
        clearMessages();
        payload.messages.forEach((msg) => {
          if (typeof msg.text === 'string') {
            appendMessage(msg.text, msg.timestamp || Date.now());
          }
        });
        return;
      }

      if (payload.type === 'message' && typeof payload.text === 'string') {
        appendMessage(payload.text, payload.timestamp || Date.now());
        return;
      }

      if (payload.type === 'system' && typeof payload.text === 'string') {
        appendMessage(`[系统提示] ${payload.text}`, Date.now());
      }
    });

    socket.addEventListener('close', () => {
      socket = null;
    });

    socket.addEventListener('error', () => {
      socket = null;
    });
  }

  async function handleCreateRoom() {
    if (isJoiningOrCreating) return;
    isJoiningOrCreating = true;
    setLandingMessage('正在为你创建新的聊天室…', 'success');

    try {
      const res = await fetch('/api/create-room', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (!res.ok) {
        throw new Error('创建聊天室失败');
      }

      const data = await res.json();
      const roomId = data.roomId;

      setLandingMessage(`已为你创建聊天室，房间号：${roomId}，已自动进入。`, 'success');

      connectWebSocket(roomId);
      isJoiningOrCreating = false;
    } catch (err) {
      console.error(err);
      setLandingMessage('创建聊天室时出现问题，请检查服务是否已部署。', 'error');
      isJoiningOrCreating = false;
    }
  }

  async function handleJoinRoom() {
    if (isJoiningOrCreating) return;

    const raw = (joinRoomInput.value || '').trim();
    if (!/^\d{6}$/.test(raw)) {
      setLandingMessage('请输入有效的 6 位数字房间号。', 'error');
      joinRoomInput.focus();
      return;
    }

    isJoiningOrCreating = true;
    setLandingMessage('正在尝试加入聊天室…', 'success');

    connectWebSocket(raw);
    isJoiningOrCreating = false;
  }

  function handleSendMessage() {
    const text = (messageInput.value || '').trim();
    if (!text) return;
    if (!currentRoomId) return;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;

    try {
      socket.send(
        JSON.stringify({
          type: 'message',
          text
        })
      );
    } catch (_e) {
      // ignore
    }

    messageInput.value = '';
    messageInput.focus();
  }

  function handleLeaveRoom() {
    showLandingPage();
  }

  // 绑定事件
  createRoomBtn.addEventListener('click', handleCreateRoom);
  joinRoomBtn.addEventListener('click', handleJoinRoom);

  joinRoomInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleJoinRoom();
    }
  });

  sendBtn.addEventListener('click', handleSendMessage);

  messageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  });

  leaveRoomBtn.addEventListener('click', handleLeaveRoom);
})();

