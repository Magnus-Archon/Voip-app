const token = localStorage.getItem("jwt");
let selectedRoomId = null;
let waitingInterval = null;

async function fetchRooms() {
  const r = await fetch("/admin/rooms", { headers: { Authorization: `Bearer ${token}` } });
  const data = await r.json();
  const div = document.getElementById("roomList");
  div.innerHTML = data.rooms.map(r =>
    `<div style="cursor:pointer" onclick="selectRoom('${r.room_id}')">${r.room_id} (${r.count}): ${r.participants.join(", ")}</div>`
  ).join("");
}

async function fetchWaiting(roomId) {
  if (!roomId) {
    document.getElementById("waiting-requests").innerHTML = "";
    return;
  }
  const r = await fetch(`/admin/waiting/${roomId}`, { headers: { Authorization: `Bearer ${token}` } });
  const { users } = await r.json();
  const div = document.getElementById("waiting-requests");
  div.innerHTML = users.map(u =>
    `<div>${u.name} <button onclick="approve('${u.user_id}')">Approve</button></div>`
  ).join("");
}

window.selectRoom = function(roomId) {
  selectedRoomId = roomId;
  document.getElementById("selected-room").textContent = roomId;
  fetchWaiting(roomId);
  if (waitingInterval) clearInterval(waitingInterval);
  waitingInterval = setInterval(() => fetchWaiting(roomId), 3000);
}

async function approve(uid) {
  if (!selectedRoomId) return;
  await fetch("/admin/approve", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ room_id: selectedRoomId, user_id: uid })
  });
  fetchWaiting(selectedRoomId);
}

fetchRooms();
setInterval(fetchRooms, 3000);