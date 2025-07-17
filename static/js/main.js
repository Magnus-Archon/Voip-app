import { initVAD } from './signaling.js';
import { startCall, sendChat, joinMeeting } from './signaling.js';
// UI init
document.getElementById("joinBtn").onclick = joinMeeting;
document.getElementById("muteBtn").onclick = () => { /* Mute logic here */ };
document.getElementById("videoBtn").onclick = () => { /* Video toggle */ };
document.getElementById("screenBtn").onclick = () => { /* Screen share */ };
document.getElementById("leaveBtn").onclick = () => location.reload();
