import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { rateLimit } from "express-rate-limit";

const env = process.env;
const mailEnabled = Boolean(env.RESEND_API_KEY && env.MAIL_FROM);
const hashCode = code => createHash("sha256").update(code).digest("hex");

export async function installAuth({app, User, check, field, emailOf}) {
  const limit = rateLimit({windowMs:60000, limit:20});
  const mailLimit = rateLimit({windowMs:900000, limit:6});
  const config = {
    apiKey:env.FIREBASE_WEB_API_KEY,
    authDomain:env.FIREBASE_AUTH_DOMAIN,
    projectId:env.FIREBASE_PROJECT_ID,
    appId:env.FIREBASE_APP_ID,
  };
  let verifier;
  if (Object.values(config).every(Boolean)) {
    try {
      const { initializeApp, applicationDefault } = await import("firebase-admin/app");
      const { getAuth } = await import("firebase-admin/auth");
      verifier = getAuth(initializeApp({projectId:config.projectId, credential:applicationDefault()}));
    } catch {
      console.warn("Firebase unavailable. Check the optional firebase-admin installation and credentials.");
    }
  }
  const google = Boolean(verifier && env.ENABLE_GOOGLE === "true");
  const phone = Boolean(verifier && env.ENABLE_PHONE === "true");
  app.get("/api/security/options", (req,res)=>res.json({
    mail:mailEnabled, google, phone, config:google||phone?config:null,
  }));

  function password(value) {
    check(typeof value==="string" && value.length>=8 && Buffer.byteLength(value)<=72,
      "Enter at least 8 characters and at most 72 bytes");
    return value;
  }
  async function identity(token, provider) {
    check(provider==="google.com"?google:phone,"Provider unavailable",503);
    let claims;
    try {
      claims=await verifier.verifyIdToken(field(token,1,12000),true);
    } catch {
      check(false,"Verification failed. Please try again.",401);
    }
    check(claims.firebase?.sign_in_provider===provider &&
      claims.auth_time>=Date.now()/1000-300,"Please sign in again",401);
    return claims;
  }
  function signIn(req,res,user) {
    req.session.regenerate(err=>{
      if(err)return res.sendStatus(500);
      req.session.uid=user.id;
      req.session.version=user.authVersion||0;
      res.json({ok:true});
    });
  }
  async function current(req) {
    const user=req.session.uid && await User.findById(req.session.uid);
    check(user && (user.authVersion||0)===(req.session.version||0),"Sign in again",401);
    return user;
  }
  app.post("/api/auth/:mode",limit,async(req,res)=>{
    const {mode}=req.params;
    const {name,password:pass,token}=req.body;
    if(mode==="google"){
      const claims=await identity(token,"google.com");
      check(claims.email_verified===true,"Verify your Google email first",403);
      const email=emailOf(claims.email);
      let user=await User.findOne({googleUid:claims.uid});
      if(!user){
        check(!await User.exists({email}),"Sign in with your password first, then connect Google in Account security.",409);
        user=await User.create({name:field(claims.name||email.split("@")[0]),email,
          googleUid:claims.uid,emailVerified:true,hasPassword:false});
      }
      return signIn(req,res,user);
    }
    check(["login","signup"].includes(mode),"Invalid action");
    const email=emailOf(req.body.email);
    password(pass);
    let user;
    if(mode==="signup"){
      user=await User.create({name:field(name),email,password:await bcrypt.hash(pass,12)});
    }else{
      user=await User.findOne({email});
      check(user?.password && await bcrypt.compare(pass,user.password),"Invalid login",401);
    }
    signIn(req,res,user);
  });

  app.post("/api/security/google",limit,async(req,res)=>{
    const user=await current(req);
    check(user.password && await bcrypt.compare(password(req.body.password),user.password),
      "Incorrect password",403);
    const claims=await identity(req.body.token,"google.com");
    check(claims.email_verified===true && emailOf(claims.email)===user.email,
      "Choose the Google account matching your email",403);
    await User.updateOne({_id:user.id,password:user.password},
      {$set:{googleUid:claims.uid,emailVerified:true}});
    res.sendStatus(204);
  });

  app.post("/api/security/phone",limit,async(req,res)=>{
    const user=await current(req);
    const claims=await identity(req.body.token,"phone");
    check(/^\+91\d{10}$/.test(claims.phone_number),"Use an Indian mobile number");
    const number=claims.phone_number.slice(3);
    await User.updateOne({_id:user.id},{$set:{phone:number,verifiedPhone:number}});
    res.sendStatus(204);
  });

  const clearCodes={resetHash:1,resetUntil:1,verifyHash:1,verifyUntil:1};
  app.post("/api/security/change",limit,async(req,res)=>{
    const user=await current(req);
    check(user.password && await bcrypt.compare(password(req.body.current),user.password),
      "Current password is incorrect",403);
    const updated=await User.findOneAndUpdate({_id:user.id,password:user.password},{
      $set:{password:await bcrypt.hash(password(req.body.password),12)},
      $inc:{authVersion:1},$unset:clearCodes,
    },{returnDocument:"after"});
    check(updated,"Please sign in again",401);
    signIn(req,res,updated);
  });

  // Keep only hashes in MongoDB. Never send verification codes to the browser.
  async function send(user,kind) {
    const code=randomBytes(6).toString("hex").toUpperCase();
    const hash=hashCode(code);
    const subject=kind==="reset"?"Reset your Kisaan Connect password":"Verify your Kisaan Connect email";
    await User.updateOne({_id:user.id},{$set:{
      [kind+"Hash"]:hash,[kind+"Until"]:new Date(Date.now()+900000),
    }});
    try {
      const result=await fetch("https://api.resend.com/emails",{
        method:"POST",signal:AbortSignal.timeout(10000),
        headers:{Authorization:"Bearer "+env.RESEND_API_KEY,"Content-Type":"application/json"},
        body:JSON.stringify({from:env.MAIL_FROM,to:[user.email],subject,
          text:subject+". Your code is "+code+". It expires in 15 minutes. Never share this code."}),
      });
      if(!result.ok)throw Error();
    }catch{
      await User.updateOne({_id:user.id,[kind+"Hash"]:hash},
        {$unset:{[kind+"Hash"]:1,[kind+"Until"]:1}});
      throw Error("Email delivery failed");
    }
  }
  app.post("/api/security/send/:kind",mailLimit,async(req,res)=>{
    check(mailEnabled,"Email delivery is not configured",503);
    if(req.params.kind==="reset"){
      const email=emailOf(req.body.email);
      res.sendStatus(202);
      User.findOne({email}).then(user=>user&&send(user,"reset"))
        .catch(()=>console.warn("Password reset delivery failed"));
      return;
    }
    check(req.params.kind==="verify","Invalid request");
    const user=await current(req);
    check(!user.emailVerified,"Email is already verified");
    await send(user,"verify");
    res.sendStatus(204);
  });
  function codeOf(req){
    return hashCode(field(req.body.code,12,12).toUpperCase());
  }
  app.post("/api/security/verify",limit,async(req,res)=>{
    const user=await current(req);
    const result=await User.updateOne({_id:user.id,verifyHash:codeOf(req),verifyUntil:{$gt:new Date()}},
      {$set:{emailVerified:true},$unset:{verifyHash:1,verifyUntil:1}});
    check(result.matchedCount,"Invalid or expired code");
    res.sendStatus(204);
  });
  app.post("/api/security/reset",limit,async(req,res)=>{
    const email=emailOf(req.body.email);
    const resetHash=codeOf(req);
    const digest=await bcrypt.hash(password(req.body.password),12);
    const result=await User.updateOne({email,resetHash,resetUntil:{$gt:new Date()}},{
      $set:{password:digest,emailVerified:true,hasPassword:true},
      $inc:{authVersion:1},$unset:clearCodes,
    });
    check(result.matchedCount,"Invalid or expired code");
    req.session.destroy(err=>res.sendStatus(err?500:204));
  });
}
