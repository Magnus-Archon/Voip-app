// UI glue for non-module pages — uses global signaling functions exposed on window

document.addEventListener('DOMContentLoaded', () => {
  const createBtn = document.getElementById('createRoomBtn');
  const joinBtn = document.getElementById('joinBtn');
  const roomInput = document.getElementById('roomInput');
  const displayNameInput = document.getElementById('displayNameInput');
  const joinScreen = document.getElementById('join-screen');
  const meetingScreen = document.getElementById('meeting-screen');
  const roomLabel = document.getElementById('roomLabel');
  const participantList = document.getElementById('participantList');
  const chatInput = document.getElementById('chatInput');
  const chatLog = document.getElementById('chatLog');
  const muteBtn = document.getElementById('muteBtn');
  const videoBtn = document.getElementById('videoBtn');
  const shareBtn = document.getElementById('shareBtn');
  const leaveBtn = document.getElementById('leaveBtn');
  const pipContainer = document.getElementById('pip-container');
  const videoArea = document.getElementById('video-area');

  function genRoomId() {
    const array = new Uint8Array(8);
    crypto.getRandomValues(array);
    return Array.from(array).map(b => b.toString(36).padStart(2,'0')).join('');
  }

  createBtn.addEventListener('click', async () => {
    const id = genRoomId();
    roomInput.value = id;
    try { await navigator.clipboard.writeText(id); } catch (e) {}
  });

  joinBtn.addEventListener('click', async () => {
    const room = roomInput.value.trim();
    if (!room) { alert('Enter or create a room ID'); return; }
    const name = displayNameInput.value.trim() || null;
    try {
      // join with video off by default
      await window.signaling.joinMeeting({ room, name, video: false });
      joinScreen.style.display = 'none';
      meetingScreen.style.display = 'block';
      roomLabel.textContent = `Room: ${room}`;
    } catch (err) {
      console.error('Failed to join meeting', err);
      alert('Could not join the meeting. Please check the console for details.');
    }
  });

  muteBtn.addEventListener('click', () => {
    const enabled = window.signaling.toggleAudioMute();
    muteBtn.textContent = enabled ? 'Mute' : 'Unmute';
  });

  videoBtn.addEventListener('click', async () => {
    // if video is off, start camera by requesting it and starting call
    const wasEnabled = window.signaling.toggleVideoEnabled();
    if (!wasEnabled) {
      // camera was off, request camera and startCall so offer includes tracks
      await window.signaling.startCall();
      videoBtn.textContent = 'Stop Video';
    } else {
      videoBtn.textContent = 'Start Video';
    }
  });

  shareBtn.addEventListener('click', () => {
    window.signaling.startScreenShare();
  });

  leaveBtn.addEventListener('click', () => {
    window.signaling.leaveMeeting();
    meetingScreen.style.display = 'none';
    joinScreen.style.display = 'block';
  });

  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const text = chatInput.value.trim();
      if (!text) return;
      window.signaling.sendChat(text);
      const d = document.createElement('div'); d.textContent = `Me: ${text}`; chatLog.appendChild(d);
      chatInput.value = '';
    }
  });

  // update participant list on events
  window.addEventListener('participants:updated', (ev) => {
    const names = ev.detail;
    participantList.innerHTML = '';
    names.forEach(n => {
      const li = document.createElement('li'); li.textContent = n; participantList.appendChild(li);
    });
  });

  window.addEventListener('signaling:chat', (ev) => {
    const { text, from } = ev.detail;
    const d = document.createElement('div'); d.textContent = `${from}: ${text}`; chatLog.appendChild(d);
  });

  // make the self-view thumbnail draggable within the video area
  if (pipContainer && videoArea) {
    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;

    const onPointerDown = (e) => {
      isDragging = true;
      pipContainer.classList.add('dragging');
      const rect = pipContainer.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
    };

    const onPointerMove = (e) => {
      if (!isDragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const areaRect = videoArea.getBoundingClientRect();
      let newLeft = origLeft + dx;
      let newTop = origTop + dy;

      // constrain within video area
      const pipRect = pipContainer.getBoundingClientRect();
      const maxLeft = areaRect.right - pipRect.width;
      const maxTop = areaRect.bottom - pipRect.height;
      newLeft = Math.min(Math.max(newLeft, areaRect.left), maxLeft);
      newTop = Math.min(Math.max(newTop, areaRect.top), maxTop);

      pipContainer.style.left = `${newLeft - areaRect.left}px`;
      pipContainer.style.top = `${newTop - areaRect.top}px`;
      pipContainer.style.right = 'auto';
      pipContainer.style.bottom = 'auto';
    };

    const onPointerUp = () => {
      isDragging = false;
      pipContainer.classList.remove('dragging');
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    pipContainer.addEventListener('pointerdown', onPointerDown);
  }
});
