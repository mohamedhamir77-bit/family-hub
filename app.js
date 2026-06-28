import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import { getFirestore, enableIndexedDbPersistence, collection, addDoc, doc, updateDoc, deleteDoc, onSnapshot, query, orderBy, serverTimestamp, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyC_PKBvJUilRc5i86N9Qoc-ExNC9vU2WAY",
  authDomain: "family-hub-9b455.firebaseapp.com",
  projectId: "family-hub-9b455",
  storageBucket: "family-hub-9b455.firebasestorage.app",
  messagingSenderId: "216625262154",
  appId: "1:216625262154:web:d57b706db14db9477780b3"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
enableIndexedDbPersistence(db).catch(() => {});

const FAMILY = "main";
const $ = (id) => document.getElementById(id);
let state = { members: [], tasks: [], shopping: [], prayers: [], deeds: [], notices: [] };
let selectedPrayerMember = null;

const todayKey = () => new Date().toISOString().slice(0,10);
const timeText = (ts) => ts?.toDate ? ts.toDate().toLocaleString() : "pending sync";
const col = (name) => collection(db, "families", FAMILY, name);
const pin = () => localStorage.getItem("familyHubPin") || "1234";

async function ensureSettings(){
  const ref = doc(db, "families", FAMILY);
  const snap = await getDoc(ref);
  if(!snap.exists()) await setDoc(ref,{name:"Family Hub", createdAt: serverTimestamp()});
}

function showApp(){ $("login").classList.add("hidden"); $("app").classList.remove("hidden"); }
function showLogin(){ $("app").classList.add("hidden"); $("login").classList.remove("hidden"); }

$("loginBtn").onclick = () => {
  if($("pinInput").value === pin()) { localStorage.setItem("familyHubUnlocked","yes"); showApp(); }
  else alert("Wrong PIN");
};
$("logoutBtn").onclick = () => { localStorage.removeItem("familyHubUnlocked"); showLogin(); };
$("savePinBtn").onclick = () => { if($("newPin").value.length < 4) return alert("Use at least 4 digits"); localStorage.setItem("familyHubPin", $("newPin").value); $("newPin").value=""; alert("PIN saved on this device"); };

function switchTab(id){
  document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id===id));
  document.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("active",b.dataset.tab===id));
}
document.querySelectorAll(".tabs button").forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
document.querySelectorAll("[data-goto]").forEach(b=>b.onclick=()=>switchTab(b.dataset.goto));

function memberOptions(){
  const opts = state.members.map(m=>`<option value="${m.id}">${escapeHtml(m.name)}</option>`).join("");
  ["quickTaskMember","taskMember","prayerMember"].forEach(id=>$(id).innerHTML = opts || `<option value="">No members yet</option>`);
  if(!selectedPrayerMember && state.members[0]) selectedPrayerMember = state.members[0].id;
  $("prayerMember").value = selectedPrayerMember || "";
}
function memberName(id){ return state.members.find(m=>m.id===id)?.name || "Everyone"; }
function escapeHtml(s=""){return s.replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]));}

function render(){
  memberOptions();
  const openTasks = state.tasks.filter(t=>!t.done);
  const toBuy = state.shopping.filter(i=>!i.bought);
  const bought = state.shopping.filter(i=>i.bought);
  const prayersToday = state.prayers.filter(p=>p.date===todayKey() && p.memberId===(selectedPrayerMember || state.members[0]?.id));
  $("taskCount").textContent = openTasks.length;
  $("shopCount").textContent = toBuy.length;
  $("noticeCount").textContent = state.notices.filter(n=>n.pinned).length;
  $("prayerCount").textContent = `${prayersToday.length}/5`;

  $("membersList").innerHTML = state.members.map(m=>`<div class="item"><div><div class="item-title">${escapeHtml(m.name)}</div><div class="meta">${m.role}</div></div><button class="delete" onclick="window.removeDoc('members','${m.id}')">Remove</button></div>`).join("") || `<p class="note">Add your first family member.</p>`;

  $("tasksList").innerHTML = state.tasks.map(t=>`<div class="item"><div class="item-main"><div class="item-title">${escapeHtml(t.text)}</div><div class="meta"><span class="chip">${escapeHtml(t.category||"Daily")}</span> Assigned to ${memberName(t.memberId)} ${t.done?`• done ${timeText(t.doneAt)}`:""}</div></div><div class="item-actions"><button class="tick" onclick="window.toggleTask('${t.id}',${!t.done})">${t.done?"Undo":"Done"}</button><button class="delete" onclick="window.removeDoc('tasks','${t.id}')">Delete</button></div></div>`).join("") || `<p class="note">No tasks yet.</p>`;

  $("shoppingList").innerHTML = toBuy.map(i=>`<div class="item"><div><div class="item-title">${escapeHtml(i.text)}</div><div class="meta">Added ${timeText(i.createdAt)}</div></div><button class="tick" onclick="window.toggleShop('${i.id}',true)">Bought</button></div>`).join("") || `<p class="note">Nothing to buy.</p>`;
  $("boughtList").innerHTML = bought.map(i=>`<div class="item"><div><div class="item-title">${escapeHtml(i.text)}</div><div class="meta">Bought ${timeText(i.boughtAt)}</div></div><button class="ghost" onclick="window.toggleShop('${i.id}',false)">Undo</button></div>`).join("") || `<p class="note">Nothing bought today.</p>`;

  const prayers = ["Fajr","Dhuhr","Asr","Maghrib","Isha"];
  $("prayerBoxes").innerHTML = prayers.map(name=>{
    const found = prayersToday.find(p=>p.name===name);
    return `<button class="prayer ${found?"done":""}" onclick="window.togglePrayer('${name}',${found?`'${found.id}'`:null})">${name}<br><small>${found?"Done":"Not done"}</small></button>`;
  }).join("");
  $("deedsList").innerHTML = state.deeds.filter(d=>d.memberId===(selectedPrayerMember||state.members[0]?.id)).slice(0,20).map(d=>`<div class="item"><div><div class="item-title">${escapeHtml(d.text)}</div><div class="meta">${timeText(d.createdAt)}</div></div><button class="delete" onclick="window.removeDoc('deeds','${d.id}')">Delete</button></div>`).join("");

  $("noticesList").innerHTML = state.notices.map(n=>`<div class="item"><div><div class="item-title">${n.pinned?"📌 ":""}${escapeHtml(n.title)}</div><div class="meta">${escapeHtml(n.body||"")}<br>${timeText(n.createdAt)}</div></div><button class="delete" onclick="window.removeDoc('notices','${n.id}')">Delete</button></div>`).join("") || `<p class="note">No notices yet.</p>`;
}

function subscribe(name, sorter="createdAt"){
  onSnapshot(query(col(name), orderBy(sorter,"desc")), snap => {
    state[name] = snap.docs.map(d=>({id:d.id,...d.data()})); render(); $("syncStatus").textContent = navigator.onLine ? "Online • synced" : "Offline • changes will sync later";
  }, err => { $("syncStatus").textContent = "Firebase error: " + err.message; });
}

$("memberForm").onsubmit = async e => { e.preventDefault(); await addDoc(col("members"),{name:$("memberName").value.trim(), role:$("memberRole").value, active:true, createdAt:serverTimestamp()}); e.target.reset(); };
$("addTaskBtn").onclick = () => $("taskForm").classList.toggle("hidden");
$("quickTaskForm").onsubmit = e => { e.preventDefault(); addTask($("quickTaskText").value, $("quickTaskMember").value, "Daily"); e.target.reset(); };
$("taskForm").onsubmit = e => { e.preventDefault(); addTask($("taskText").value, $("taskMember").value, $("taskCategory").value); e.target.reset(); };
async function addTask(text, memberId, category){ await addDoc(col("tasks"),{text:text.trim(), memberId, category, done:false, createdAt:serverTimestamp()}); }
$("shoppingForm").onsubmit = async e => { e.preventDefault(); await addDoc(col("shopping"),{text:$("shoppingText").value.trim(), bought:false, createdAt:serverTimestamp()}); e.target.reset(); };
$("clearBoughtBtn").onclick = () => state.shopping.filter(i=>i.bought).forEach(i=>deleteDoc(doc(col("shopping"),i.id)));
$("prayerMember").onchange = e => { selectedPrayerMember = e.target.value; render(); };
$("extraDeedForm").onsubmit = async e => { e.preventDefault(); await addDoc(col("deeds"),{text:$("deedText").value.trim(), memberId:selectedPrayerMember || state.members[0]?.id || "", createdAt:serverTimestamp()}); e.target.reset(); };
$("noticeForm").onsubmit = async e => { e.preventDefault(); await addDoc(col("notices"),{title:$("noticeTitle").value.trim(), body:$("noticeBody").value.trim(), pinned:$("noticePinned").checked, createdAt:serverTimestamp()}); e.target.reset(); };

window.toggleTask = (id, done) => updateDoc(doc(col("tasks"),id),{done, doneAt: done ? serverTimestamp() : null});
window.toggleShop = (id, bought) => updateDoc(doc(col("shopping"),id),{bought, boughtAt: bought ? serverTimestamp() : null});
window.togglePrayer = async (name, id) => id ? deleteDoc(doc(col("prayers"),id)) : addDoc(col("prayers"),{name, memberId:selectedPrayerMember || state.members[0]?.id || "", date:todayKey(), createdAt:serverTimestamp()});
window.removeDoc = (name,id) => deleteDoc(doc(col(name),id));

window.addEventListener("online",()=>$("syncStatus").textContent="Online • syncing");
window.addEventListener("offline",()=>$("syncStatus").textContent="Offline • changes will sync later");
if ("serviceWorker" in navigator) navigator.serviceWorker.register("service-worker.js");

onAuthStateChanged(auth, async user => {
  if(!user) return signInAnonymously(auth);
  await ensureSettings();
  ["members","tasks","shopping","prayers","deeds","notices"].forEach(subscribe);
  if(localStorage.getItem("familyHubUnlocked")==="yes") showApp();
  else showLogin();
});
