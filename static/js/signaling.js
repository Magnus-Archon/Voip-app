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

function log(...args) { console.debug('[signaling]', ...args); }

function ensureVideoElements() {
  if (!localVideoEl) {
    localVideoEl = document.getElementById('localVideo');
    if (!localVideoEl) {
      localVideoEl = document.createElement('video');
      localVideoEl.id = 'localVideo';
      localVideoEl.autoplay = true;
      localVideoEl.muted = true;
      localVideoEl.style.width = '180px';
      document.body.appendChild(localVideoEl);
    }
  }
  if (!remoteVideoEl) {
    remoteVideoEl = document.getElementById('remoteVideo');
    if (!remoteVideoEl) {
      remoteVideoEl = document.createElement('video');
      remoteVideoEl.id = 'remoteVideo';
      remoteVideoEl.autoplay = true;
      remoteVideoEl.style.width = '360px';
      document.body.appendChild(remoteVideoEl);
    }
  }
}

async function getLocalMedia(constraints = { audio: true, video: true }) {
  try {
    localStream = await navigator.mediaDevices.getUserMedia(constraints);
    ensureVideoElements();
    localVideoEl.srcObject = localStream;
    return localStream;
  } catch (err) {
    console.error('getUserMedia failed', err);
    throw err;
  }
}

function createPeerConnection() {
  pc = new RTCPeerConnection({ iceServers: [DEFAULT_STUN] });

  pc.onicecandidate = (e) => {
    if (e.candidate && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'candidate', candidate: e.candidate, room: roomId }));
    }
  };

  pc.ontrack = (e) => {
    log('ontrack', e);
    ensureVideoElements();
    // prefer first remote stream
    remoteVideoEl.srcObject = e.streams[0] || e.stream;
  };

  pc.ondatachannel = (ev) => {
    log('ondatachannel', ev.channel.label);
    setupDataChannel(ev.channel);
  };

  // attach local tracks
  if (localStream) {
    for (const t of localStream.getTracks()) pc.addTrack(t, localStream);
  }

  return pc;
}

function setupDataChannel(dc) {
  dataChannel = dc;
  dataChannel.onopen = () => log('datachannel open');
  dataChannel.onmessage = (e) => {
    log('datachannel message', e.data);
    // dispatch a simple DOM event so page can react
    window.dispatchEvent(new CustomEvent('signaling:chat', { detail: { text: e.data } }));
  };
  dataChannel.onclose = () => log('datachannel closed');
  dataChannel.onerror = (err) => console.error('datachannel error', err);
}

function connectWebSocket(room, url) {
  roomId = room;
  signalingUrl = url || signalingUrl || (() => {
    const host = location.host;
    return `ws://${host}/ws/${room}`;
  })();

  if (ws && ws.readyState === WebSocket.OPEN) return ws;

  ws = new WebSocket(signalingUrl);

  ws.onopen = () => {
    log('ws open', signalingUrl);
    // announce presence
    ws.send(JSON.stringify({ type: 'join', room: roomId, name: displayName }));
  };

  ws.onmessage = async (msg) => {
    let data;
    try { data = JSON.parse(msg.data); } catch (e) { console.warn('invalid ws message', msg.data); return; }
    log('ws message', data);

    if (data.type === 'offer') {
      // remote created offer -> set remote, create answer
      if (!pc) createPeerConnection();
      await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      ws.send(JSON.stringify({ type: 'answer', answer: pc.localDescription, room: roomId }));
    } else if (data.type === 'answer') {
      // recipient answered our offer
      await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
    } else if (data.type === 'candidate') {
      try {
        await pc.addIceCandidate(data.candidate);
      } catch (err) {
        console.warn('addIceCandidate failed', err);
      }
    } else if (data.type === 'joined') {
      log('joined room', data);
      // optionally start call automatically if you're the initiator or host
    } else if (data.type === 'chat') {
      // chat forwarded via signaling (fallback)
      window.dispatchEvent(new CustomEvent('signaling:chat', { detail: { text: data.text, from: data.from } }));
    }
  };

  ws.onclose = () => log('ws closed');
  ws.onerror = (e) => console.error('ws error', e);

  return ws;
}

// Public API

export async function initVAD() {
  // placeholder for voice activity detection initialization
  log('initVAD placeholder');
}

export async function joinMeeting({ room = 'room1', name = null, signalingServerUrl = null } = {}) {
  displayName = name || document.getElementById('displayNameInput')?.value || `guest-${Math.floor(Math.random()*1000)}`;
  roomId = room;
  signalingUrl = signalingServerUrl || signalingUrl;
  await getLocalMedia({ audio: true, video: true });
  createPeerConnection();
  connectWebSocket(roomId, signalingUrl);
  // create outgoing datachannel for chat
  if (!dataChannel) {
    const dc = pc.createDataChannel('chat');
    setupDataChannel(dc);
  }
  log('joined meeting', { room: roomId, name: displayName });
  // dispatch event so UI can switch screens
  window.dispatchEvent(new CustomEvent('signaling:joined', { detail: { room: roomId, name: displayName } }));
}

export async function startCall() {
  if (!pc) createPeerConnection();
  // ensure local media
  if (!localStream) await getLocalMedia({ audio: true, video: true });
  // create offer
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  // ensure websocket connected
  if (!ws || ws.readyState !== WebSocket.OPEN) connectWebSocket(roomId, signalingUrl);
  // send offer over signaling
  ws.send(JSON.stringify({ type: 'offer', offer: pc.localDescription, room: roomId, from: displayName }));
  log('offer sent');
}

export function sendChat(text) {
  if (dataChannel && dataChannel.readyState === 'open') {
    dataChannel.send(text);
  } else if (ws && ws.readyState === WebSocket.OPEN) {
    // fallback to signaling server forwarded chat
    ws.send(JSON.stringify({ type: 'chat', text, room: roomId, from: displayName }));
  } else {
    console.warn('no signaling/datachannel available to send chat');
  }
}

export function leaveMeeting() {
  try {
    if (dataChannel) dataChannel.close();
    if (pc) pc.close();
    if (localStream) {
      localStream.getTracks().forEach(t => t.stop());
      localStream = null;
    }
    if (ws) ws.close();
  } catch (e) { /* ignore */ }
  pc = null;
  dataChannel = null;
  ws = null;
  window.dispatchEvent(new Event('signaling:left'));
}