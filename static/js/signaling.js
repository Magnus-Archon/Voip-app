// Simple WebRTC client signaling helper (offer/answer + ICE + datachannel chat).
// Usage: call joinMeeting() from your page. The code connects to a WS signaling server
// at signalingUrl (default ws://HOST:3000/ws/<room>) and exchanges SDP/candidates.
// It also exposes sendChat(message) to send chat via the datachannel and startCall()
// to initiate an outgoing offer (for two-peer flow).

const DEFAULT_STUN = { urls: "stun:stun.l.google.com:19302" };

let pc = null;
let localStream = null;
let dataChannel = null;
let ws = null;
let roomId = null;
let displayName = null;
let remoteVideoEl = null;
let localVideoEl = null;
let signalingUrl = null;
let participants = new Map(); // id -> {name, el}
let isSelfPrimary = false;   // controls whether self-view is primary or thumbnail


function log(...args) { console.debug('[signaling]', ...args); }

function setupDataChannel(dc) {
  dataChannel = dc;
  dataChannel.onopen = () => log('datachannel open');
  dataChannel.onclose = () => log('datachannel close');
  dataChannel.onerror = (e) => console.error('datachannel error', e);
  dataChannel.onmessage = (ev) => {
    window.dispatchEvent(new CustomEvent('signaling:chat', {
      detail: { text: ev.data, from: 'peer' }
    }));
  };
}

function createPeerConnection() {
  if (pc) return pc;

  pc = new RTCPeerConnection({
    iceServers: [DEFAULT_STUN]
  });

  pc.onicecandidate = (event) => {
    if (event.candidate && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'candidate', candidate: event.candidate, room: roomId }));
    }
  };

  pc.ontrack = (event) => {
    ensureVideoElements();
    // For simplicity, take the first stream
    if (event.streams && event.streams[0]) {
      remoteVideoEl.srcObject = event.streams[0];
    } else {
      const inbound = remoteVideoEl.srcObject || new MediaStream();
      inbound.addTrack(event.track);
      remoteVideoEl.srcObject = inbound;
    }
  };

  pc.ondatachannel = (event) => {
    setupDataChannel(event.channel);
  };

  // Attach any existing local tracks
  if (localStream) {
    localStream.getTracks().forEach((track) => {
      pc.addTrack(track, localStream);
    });
  }

  return pc;
}

function layoutVideoElements() {
  const videoArea = document.getElementById('video-area');
  const primaryContainer = document.getElementById('primary-video');
  const pipContainer = document.getElementById('pip-container');
  if (!videoArea || !primaryContainer || !pipContainer || !localVideoEl || !remoteVideoEl) return;

  // move elements without recreating them
  primaryContainer.innerHTML = '';
  pipContainer.innerHTML = '';

  if (isSelfPrimary) {
    videoArea.classList.add('self-primary');
    videoArea.classList.remove('remote-primary');
    primaryContainer.appendChild(localVideoEl);
    pipContainer.appendChild(remoteVideoEl);
  } else {
    videoArea.classList.add('remote-primary');
    videoArea.classList.remove('self-primary');
    primaryContainer.appendChild(remoteVideoEl);
    pipContainer.appendChild(localVideoEl);
  }
}

function ensureVideoElements() {
  const fallbackParent = document.getElementById('video-area') || document.getElementById('video-grid') || document.body;

  if (!localVideoEl) {
    localVideoEl = document.getElementById('localVideo');
    if (!localVideoEl) {
      localVideoEl = document.createElement('video');
      localVideoEl.id = 'localVideo';
      localVideoEl.autoplay = true;
      localVideoEl.muted = true; // mute local preview to avoid feedback
      localVideoEl.playsInline = true;
      fallbackParent.appendChild(localVideoEl);
    }
    // clicking self-view toggles primary focus
    localVideoEl.addEventListener('click', () => {
      isSelfPrimary = !isSelfPrimary;
      layoutVideoElements();
    });
  }

  if (!remoteVideoEl) {
    remoteVideoEl = document.getElementById('remoteVideo');
    if (!remoteVideoEl) {
      remoteVideoEl = document.createElement('video');
      remoteVideoEl.id = 'remoteVideo';
      remoteVideoEl.autoplay = true;
      remoteVideoEl.playsInline = true;
      remoteVideoEl.muted = false;
      fallbackParent.appendChild(remoteVideoEl);
    }
  }

  layoutVideoElements();
}

async function getLocalMedia(constraints = { audio: true, video: false }) {
  // default: video off (camera not requested) to mirror Google Meet behavior
  try {
    localStream = await navigator.mediaDevices.getUserMedia(constraints);
    ensureVideoElements();
    localVideoEl.srcObject = localStream;
    if (pc) {
      // sync new tracks with existing peer connection
      localStream.getTracks().forEach((track) => {
        const alreadySending = pc.getSenders().some((s) => s.track === track);
        if (!alreadySending) {
          pc.addTrack(track, localStream);
        }
      });
    }
    return localStream;
  } catch (err) {
    console.error('getUserMedia failed', err);
    throw err;
  }
}

// when a remote participant is known, create a video element and show name
function addOrUpdateParticipant(id, name) {
  if (participants.has(id)) {
    const p = participants.get(id);
    p.name = name;
    p.el.querySelector('.p-name').textContent = name;
    return;
  }
  const li = document.createElement('li');
  li.id = `p-${id}`;
  li.innerHTML = `<span class="p-name">${name}</span>`;
  participants.set(id, { name, el: li });
  window.dispatchEvent(new CustomEvent('participants:updated', { detail: Array.from(participants.values()).map(p=>p.name) }));
  const list = document.getElementById('participantList');
  if (list) list.appendChild(li);
}

function removeParticipant(id) {
  const p = participants.get(id);
  if (p) {
    p.el.remove();
    participants.delete(id);
    window.dispatchEvent(new CustomEvent('participants:updated', { detail: Array.from(participants.values()).map(p=>p.name) }));
  }
}

// modify connectWebSocket to accept name and propagate joined/left
function connectWebSocket(room, url) {
  roomId = room;
  signalingUrl = url || signalingUrl || (() => {
    const host = location.host;
    return `ws://${host}/ws/${room}`;
  })();

  if (ws && ws.readyState === WebSocket.OPEN) return ws;

  ws = new WebSocket(signalingUrl);

  ws.onopen = () => {
    console.debug('[signaling] ws open', signalingUrl);
    ws.send(JSON.stringify({ type: 'join', room: roomId, name: displayName }));
  };

  ws.onmessage = async (msg) => {
    let data;
    try { data = JSON.parse(msg.data); } catch (e) { return; }
    console.debug('[signaling] ws message', data);

    if (data.type === 'joined') {
      // data.participants = [{id,name},...]
      (data.participants || []).forEach(p => addOrUpdateParticipant(p.id, p.name));
      addOrUpdateParticipant(data.you?.id || 'me', displayName || 'Me');
      window.dispatchEvent(new CustomEvent('signaling:joined', { detail: { room: roomId, participants: Array.from(participants.values()).map(p=>p.name) } }));
      return;
    }

    if (data.type === 'participant-join') {
      addOrUpdateParticipant(data.id, data.name);
      return;
    }

    if (data.type === 'participant-leave') {
      removeParticipant(data.id);
      return;
    }

    if (data.type === 'offer') {
      if (!pc) createPeerConnection();
      await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      ws.send(JSON.stringify({ type: 'answer', answer: pc.localDescription, room: roomId }));
      return;
    } 

    if (data.type === 'answer') {
      await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
      return;
    }

    if (data.type === 'candidate') {
      try { await pc.addIceCandidate(data.candidate); } catch (e) { console.warn(e); }
      return;
    }

    if (data.type === 'chat') {
      window.dispatchEvent(new CustomEvent('signaling:chat', { detail: { text: data.text, from: data.from } }));
      return;
    }
  };

  ws.onclose = () => console.debug('[signaling] ws closed');
  ws.onerror = (e) => console.error('[signaling] ws error', e);

  return ws;
}

// Public API attached to window for pages that load plain scripts
window.signaling = {
  async joinMeeting({ room = 'room1', name = null, signalingServerUrl = null, video = false } = {}) {
    displayName = name || document.getElementById('displayNameInput')?.value || `guest-${Math.floor(Math.random()*1000)}`;
    roomId = room;
    signalingUrl = signalingServerUrl || signalingUrl;
    await getLocalMedia({ audio: true, video }); // default video=false unless caller requests
    createPeerConnection();
    connectWebSocket(roomId, signalingUrl);
    if (!dataChannel) {
      const dc = pc.createDataChannel('chat');
      setupDataChannel(dc);
    }
    console.debug('[signaling] joined', { room: roomId, name: displayName });
    return { room: roomId, name: displayName };
  },

  async startCall() {
    if (!pc) createPeerConnection();
    if (!localStream) await getLocalMedia({ audio: true, video: true }); // start video when starting call
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    if (!ws || ws.readyState !== WebSocket.OPEN) connectWebSocket(roomId, signalingUrl);
    ws.send(JSON.stringify({ type: 'offer', offer: pc.localDescription, room: roomId, from: displayName }));
  },

  sendChat(text) {
    if (dataChannel && dataChannel.readyState === 'open') {
      dataChannel.send(text);
    } else if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chat', text, room: roomId, from: displayName }));
    } else console.warn('no available channel for chat');
  },

  async startScreenShare() {
    try {
      const disp = await navigator.mediaDevices.getDisplayMedia({ video: true });
      // replace video sender track if exists
      const sender = pc && pc.getSenders().find(s => s.track && s.track.kind === 'video');
      if (sender) sender.replaceTrack(disp.getVideoTracks()[0]);
      // when screen share ends, restore camera if available
      const t = disp.getVideoTracks()[0];
      t.onended = async () => {
        if (localStream && localStream.getVideoTracks().length) {
          const camTrack = localStream.getVideoTracks()[0];
          if (sender) sender.replaceTrack(camTrack);
        } else {
          // stop sending video
          if (sender) sender.replaceTrack(null);
        }
      };
    } catch (err) { console.error('screen share failed', err); }
  },

  leaveMeeting() {
    try {
      if (dataChannel) dataChannel.close();
      if (pc) pc.close();
      if (localStream) localStream.getTracks().forEach(t => t.stop());
      if (ws) ws.close();
    } catch (e) {}
    pc = null; dataChannel = null; ws = null; localStream = null;
    participants.clear();
    window.dispatchEvent(new Event('signaling:left'));
  },

  toggleAudioMute() {
    if (!localStream) return;
    localStream.getAudioTracks().forEach(t => t.enabled = !t.enabled);
    return localStream.getAudioTracks().some(t => t.enabled);
  },

  toggleVideoEnabled() {
    if (!localStream) return false;
    localStream.getVideoTracks().forEach(t => t.enabled = !t.enabled);
    return localStream.getVideoTracks().some(t => t.enabled);
  }
};





