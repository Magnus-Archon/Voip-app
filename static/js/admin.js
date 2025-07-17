const token = localStorage.getItem("jwt");
async function fetchRooms() {
  const r = await fetch("/admin/rooms", { headers: { Authorization: `Bearer ${token}` } });
  const data = await r.json();
  const div = document.getElementById("roomList");
  div.innerHTML = data.rooms.map(r=>`<div>${r.room_id} (${r.count}): ${r.participants.join(", ")}</div>`).join("");
}
async function fetchWaiting() {
  const r = await fetch("/admin/waiting/" + prompt("Enter roomId"), { headers: { Authorization: `Bearer ${token}` } });
  const {users} = await r.json();
  const div = document.getElementById("waiting-requests");
  div.innerHTML = users.map(u=>`<div>${u.name} <button onclick="approve('${u.user_id}')">Approve</button></div>`).join("");
}
async function approve(uid) {
  await fetch("/admin/approve", {
    method: "POST",
    headers:{ "Content-Type":"application/json", Authorization:`Bearer ${token}` },
    body: JSON.stringify({ room_id: prompt("RoomId"), user_id: uid })
  });
  fetchWaiting();
}
fetchRooms(); setInterval(fetchRooms, 3000);