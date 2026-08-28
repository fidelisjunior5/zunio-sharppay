
const API =
localStorage.getItem('zunio_api') ||
'https://zunio-sharppay.onrender.com';

let userId =
localStorage.getItem('zunio_user_id');

async function loadUser(){

if(!userId){
alert('Please log in first.');
location.href='login.html';
return;
}

try{

const r=await fetch(API+'/api/users/'+userId);
const j=await r.json();

if(j.success){

document.getElementById('balance').textContent=
(Number(j.data.balanceKobo||0)/100).toLocaleString(
undefined,
{minimumFractionDigits:2}
);

}

}catch(e){

console.error(e);

}

}

async function loadTransactions(){

if(!userId)return;

try{

const r=
await fetch(API+'/api/users/'+userId+'/transactions');

const j=await r.json();

if(!j.success)return;

const list=j.data;

if(!list.length){

document.getElementById('txs').innerHTML=
'<p class="muted">No transactions yet.</p>';

return;

}

document.getElementById('txs').innerHTML=
list.map(t=>{

if(t.type==='funding'){

return `
<div class="tx">
<span>
<strong>Account funded</strong><br>
<small>${t.reference}</small>
</span>
<strong style="color:#16804b">
+₦${Number(t.amountNaira).toLocaleString()}
</strong>
</div>`;

}

return `
<div class="tx">
<span>
<strong>Transfer to ${t.recipient?.accountName||'Recipient'}</strong><br>
<small>${t.reference}</small><br>
<small>${t.status}</small>
</span>
<strong>
-₦${Number(t.amountNaira).toLocaleString()}
</strong>
</div>`;

}).join('');

}catch(e){

document.getElementById('txs').innerHTML=
'<p class="muted">Unable to load transactions.</p>';

}

}

function openFund(){

document.getElementById('fundModal').style.display='flex';

}

function closeFund(){

document.getElementById('fundModal').style.display='none';

}

function openSend(){

document.getElementById('sendModal').style.display='flex';

}

function closeSend(){

document.getElementById('sendModal').style.display='none';

}

async function fundAccount(e){

e.preventDefault();

const amount=
Number(document.getElementById('fundAmount').value);

try{

const r=
await fetch(API+'/api/fund',{
method:'POST',
headers:{
'Content-Type':'application/json'
},
body:JSON.stringify({
userId:userId,
amountNaira:amount
})
});

const j=await r.json();

if(!j.success){

alert(j.error||'Funding failed');
return;

}

alert(
'₦'+amount.toLocaleString()+
' sandbox funds added successfully.'
);

document.getElementById('fundAmount').value='';

closeFund();

await loadUser();
await loadTransactions();

}catch(e){

alert('Unable to connect to Zunio server.');

}

}

async function sendTransfer(e){

e.preventDefault();

const body={

senderUserId:userId,

bankCode:
document.getElementById('bank').value,

accountNumber:
document.getElementById('acct').value,

accountName:
document.getElementById('recipientName').value,

amountNaira:
Number(document.getElementById('amount').value),

narration:
document.getElementById('note').value

};

try{

const r=
await fetch(API+'/api/transfers',{
method:'POST',
headers:{
'Content-Type':'application/json'
},
body:JSON.stringify(body)
});

const j=await r.json();

if(!j.success){

alert(j.error||'Transfer failed');
return;

}

alert(
'Transfer created successfully: '+
j.data.reference
);

document.querySelector('#sendModal form').reset();

closeSend();

await loadUser();
await loadTransactions();

}catch(e){

alert('Unable to connect to Zunio server.');

}

}


function setAirtimeAmount(amount){
  document.getElementById('airtimeAmount').value = amount;
}
async function buyAirtime(e){
  e.preventDefault();
  const network=document.getElementById("airtimeNetwork").value;
  const phone=document.getElementById("airtimePhone").value.trim();
  const amount=Number(document.getElementById("airtimeAmount").value);
  if(!network || !phone || !amount){ alert("Please complete all airtime fields."); return; }
  try{
    const r=await fetch(API+"/api/airtime/purchase",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({userId,network,phone,amountNaira:amount})
    });
    const j=await r.json();
    if(!j.success){ alert(j.error || "Airtime purchase failed."); return; }
    alert("Airtime purchase successful!\nReference: "+j.data.transaction.reference);
    document.querySelector("#airtimeModal form").reset();
    closeAirtime();
    await loadUser();
    await loadTransactions();
  }catch(err){
    console.error(err);
    alert("Unable to connect to Zunio server.");
  }
}

function openAirtime(){
  document.getElementById("airtimeModal").classList.add("show");
}

function closeAirtime(){
  document.getElementById("airtimeModal").classList.remove("show");
}

function logout(){

localStorage.removeItem('zunio_user_id');

location.href='login.html';

}

loadUser();
loadTransactions();

