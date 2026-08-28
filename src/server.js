
const fs=require("fs");
const express=require("express");
const cors=require("cors");
const helmet=require("helmet");
const {v4:uuid}=require("uuid");
const path=require("path");
const bcrypt=require("bcryptjs");

const app=express();
const PORT=process.env.PORT||3000;
const DATA_FILE=path.join(__dirname,"../data/db.json");

app.use(helmet({contentSecurityPolicy:false}));
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname,"../public")));

function loadDB(){
  try{
    if(!fs.existsSync(DATA_FILE)){
      fs.mkdirSync(path.dirname(DATA_FILE),{recursive:true});
      fs.writeFileSync(DATA_FILE,JSON.stringify({
        users:[],
        transactions:[]
      },null,2));
    }

    return JSON.parse(fs.readFileSync(DATA_FILE,"utf8"));
  }catch(error){
    console.error("Database load error:",error);
    return {users:[],transactions:[]};
  }
}

function saveDB(db){
  fs.writeFileSync(DATA_FILE,JSON.stringify(db,null,2));
}

function ok(res,data){
  return res.json({
    success:true,
    data
  });
}

function publicUser(user){
  return {
    id:user.id,
    fullName:user.fullName,
    phone:user.phone,
    email:user.email,
    balanceKobo:user.balanceKobo,
    kycStatus:user.kycStatus,
    createdAt:user.createdAt
  };
}

app.get("/api/health",(q,r)=>{
  ok(r,{
    service:"Zunio SharpPay",
    mode:"account-development",
    realMoneyEnabled:false,
    database:"persistent-json"
  });
});

app.post("/api/auth/register",async(q,r)=>{
  const {
    fullName,
    phone,
    email,
    password
  }=q.body||{};

  if(!fullName||!phone||!password){
    return r.status(400).json({
      success:false,
      error:"Full name, phone number and password are required"
    });
  }

  if(password.length<8){
    return r.status(400).json({
      success:false,
      error:"Password must be at least 8 characters"
    });
  }

  const db=loadDB();

  const existingPhone=db.users.find(
    u=>u.phone===phone
  );

  if(existingPhone){
    return r.status(409).json({
      success:false,
      error:"Phone number is already registered"
    });
  }

  if(email){
    const existingEmail=db.users.find(
      u=>u.email&&u.email.toLowerCase()===email.toLowerCase()
    );

    if(existingEmail){
      return r.status(409).json({
        success:false,
        error:"Email address is already registered"
      });
    }
  }

  const user={
    id:uuid(),
    fullName:fullName.trim(),
    phone:phone.trim(),
    email:email?email.trim().toLowerCase():null,
    passwordHash:await bcrypt.hash(password,12),
    balanceKobo:0,
    kycStatus:"pending",
    createdAt:new Date().toISOString()
  };

  db.users.push(user);
  saveDB(db);

  return ok(r,{
    userId:user.id,
    user:publicUser(user)
  });
});

app.post("/api/auth/login",async(q,r)=>{
  const {
    phone,
    password
  }=q.body||{};

  if(!phone||!password){
    return r.status(400).json({
      success:false,
      error:"Phone number and password are required"
    });
  }

  const db=loadDB();

  const user=db.users.find(
    u=>u.phone===phone.trim()
  );

  if(!user){
    return r.status(401).json({
      success:false,
      error:"Invalid phone number or password"
    });
  }

  const valid=await bcrypt.compare(
    password,
    user.passwordHash
  );

  if(!valid){
    return r.status(401).json({
      success:false,
      error:"Invalid phone number or password"
    });
  }

  return ok(r,{
    userId:user.id,
    user:publicUser(user)
  });
});

app.get("/api/users/:id",(q,r)=>{
  const db=loadDB();

  const user=db.users.find(
    u=>u.id===q.params.id
  );

  if(!user){
    return r.status(404).json({
      success:false,
      error:"User not found"
    });
  }

  return ok(r,publicUser(user));
});

app.get("/api/users/:id/transactions",(q,r)=>{
  const db=loadDB();

  const user=db.users.find(
    u=>u.id===q.params.id
  );

  if(!user){
    return r.status(404).json({
      success:false,
      error:"User not found"
    });
  }

  const transactions=db.transactions
    .filter(t=>t.userId===q.params.id)
    .sort((a,b)=>b.createdAt.localeCompare(a.createdAt));

  return ok(r,transactions);
});

app.post("/api/transactions/quote",(q,r)=>{
  const amount=Number(q.body?.amountNaira);

  if(!amount||amount<1){
    return r.status(400).json({
      success:false,
      error:"Valid amount required"
    });
  }

  const fee=
    amount<=5000?10:
    amount<=50000?25:
    50;

  return ok(r,{
    amountNaira:amount,
    feeNaira:fee,
    totalNaira:amount+fee,
    currency:"NGN",
    mode:"sandbox"
  });
});

app.post("/api/fund",(q,r)=>{
  const {userId,amountNaira}=q.body||{};
  const amount=Number(amountNaira);
  if(!userId||!amount)return r.status(400).json({success:false,error:"User and amount are required"});
  if(amount<100||amount>1000000)return r.status(400).json({success:false,error:"Funding amount must be between ₦100 and ₦1,000,000"});
  const db=loadDB();
  const user=db.users.find(u=>u.id===userId);
  if(!user)return r.status(404).json({success:false,error:"User not found"});
  user.balanceKobo=Number(user.balanceKobo||0)+Math.round(amount*100);
  const transaction={id:uuid(),userId:user.id,type:"funding",amountNaira:amount,status:"successful",reference:"FUND-"+uuid().slice(0,8).toUpperCase(),createdAt:new Date().toISOString()};
  db.transactions.push(transaction);
  saveDB(db);
  return ok(r,{transaction,balanceKobo:user.balanceKobo});
});

app.post("/api/airtime/purchase",(q,r)=>{
  const {
    userId,
    network,
    phone,
    amountNaira
  }=q.body||{};

  const amount=Number(amountNaira);

  const networks=[
    "MTN",
    "Airtel",
    "Glo",
    "9mobile"
  ];

  if(!userId||!network||!phone||!amount){
    return r.status(400).json({
      success:false,
      error:"User, network, phone number and amount are required"
    });
  }

  if(!networks.includes(network)){
    return r.status(400).json({
      success:false,
      error:"Unsupported network"
    });
  }

  if(!/^[0-9]{10,11}$/.test(phone)){
    return r.status(400).json({
      success:false,
      error:"Enter a valid Nigerian phone number"
    });
  }

  if(amount<50||amount>50000){
    return r.status(400).json({
      success:false,
      error:"Airtime amount must be between ₦50 and ₦50,000"
    });
  }

  const db=loadDB();

  const user=db.users.find(
    u=>u.id===userId
  );

  if(!user){
    return r.status(404).json({
      success:false,
      error:"User not found"
    });
  }

  const balanceNaira=
    Number(user.balanceKobo||0)/100;

  if(balanceNaira<amount){
    return r.status(400).json({
      success:false,
      error:"Insufficient balance"
    });
  }

  user.balanceKobo-=Math.round(amount*100);

  const transaction={
    id:uuid(),
    userId:user.id,
    type:"airtime",
    network,
    phone,
    amountNaira:amount,
    status:"successful",
    reference:"AIR-"+uuid().slice(0,8).toUpperCase(),
    createdAt:new Date().toISOString()
  };

  db.transactions.push(transaction);

  saveDB(db);

  return ok(r,{
    transaction,
    balanceKobo:user.balanceKobo
  });
});

app.use((q,r)=>{
  r.sendFile(
    path.join(__dirname,"../public/index.html")
  );
});

if (require.main === module) {
  app.listen(
    PORT,
    ()=>{
      console.log(
        "Zunio SharpPay running on http://localhost:"+PORT
      );
    }
  );
}

module.exports = app;
