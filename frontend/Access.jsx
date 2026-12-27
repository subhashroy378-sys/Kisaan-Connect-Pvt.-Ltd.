import React, { useRef, useState } from "react";
import { googleProof, sendPhoneCode } from "./providers";
import "./access.css";

function Password({label="Password",name="password",fresh=false}) {
  const [shown, show] = useState(false);
  return <label>{label}
    <span className="access-secret">
      <input required name={name} type={shown?"text":"password"} minLength={8}
        autoComplete={fresh?"new-password":"current-password"} placeholder="At least 8 characters"/>
      <button type="button" aria-pressed={shown} onClick={()=>show(!shown)}>{shown?"Hide":"Show"}</button>
    </span>
  </label>;
}

function NewPassword() {
  return <>
    <Password label="New password" fresh/>
    <Password label="Confirm new password" name="repeat" fresh/>
  </>;
}

function formData(e) {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget));
}

function matches(values) {
  if(values.password!==values.repeat)throw Error("The passwords do not match");
}

function MailCode() {
  return <label>Email code
    <input name="code" required autoComplete="one-time-code" minLength={12} maxLength={12} placeholder="12-character code"/>
  </label>;
}

export function Login({panel,open,options,authenticate,busy,api,run,notify}) {
  const [sent,setSent]=useState("");
  if(panel==="forgot")return <form className="access" onSubmit={e=>{
    const v=formData(e);
    run(async()=>{
      if(!sent){
        await api("security/send/reset",{email:v.email});
        setSent(v.email);
        return;
      }
      matches(v);
      await api("security/reset",{email:sent,password:v.password,code:v.code});
      notify("Password updated. Sign in again.");
      open("login");
    });
  }}>
    {!sent?<label>Account email<input name="email" type="email" autoComplete="email" required/></label>:<>
      <p>If {sent} has an account, check your inbox. The code expires in 15 minutes.</p>
      <MailCode/><NewPassword/>
    </>}
    <button className="form-btn" disabled={busy}>{sent?"Reset password":"Send reset code"}</button>
    {sent&&<button type="button" className="access-link" onClick={()=>setSent("")}>Request another code</button>}
    <button type="button" className="access-link" onClick={()=>open("login")}>Back to login</button>
  </form>;

  const signup=panel==="signup";
  return <form className="access" onSubmit={e=>{
    const v=formData(e);
    run(async()=>{
      if(signup)matches(v);
      await authenticate(panel,{name:v.name,email:v.email,password:v.password});
    });
  }}>
    <p>{signup?"Save delivery addresses, track orders and apply to sell your produce.":"Sign in to your cart, saved products and orders."}</p>
    {signup&&<label>Full name<input name="name" placeholder="Your name" autoComplete="name" required maxLength={120}/></label>}
    <label>Email<input type="email" name="email" placeholder="you@example.com" autoComplete="username" required/></label>
    {signup?<NewPassword/>:<Password/>}
    {!signup&&options.mail&&<button type="button" className="access-link" onClick={()=>open("forgot")}>Forgot password?</button>}
    <button className="form-btn" disabled={busy}>{busy?"Please wait…":signup?"Sign up":"Login"}</button>
    {options.google&&<button className="filter-tab" type="button" disabled={busy}
      onClick={()=>run(async()=>authenticate("google",{token:await googleProof(options.config)}))}>Continue with Google</button>}
    <button className="access-link" type="button" onClick={()=>open(signup?"login":"signup")}>{signup?"Back to login":"Create account"}</button>
  </form>;
}

function Phone({options,user,busy,run,update}) {
  const captcha=useRef(null);
  const [challenge,setChallenge]=useState(null);
  return <form className="access buyer-box" onSubmit={e=>{
    const v=formData(e);
    run(async()=>{
      if(!challenge){
        const confirm=await sendPhoneCode(options.config,v.phone,captcha.current);
        setChallenge({number:v.phone,confirm});
      }else{
        const token=await challenge.confirm(v.code);
        await update("phone",{token},"Mobile number verified");
        setChallenge(null);
      }
    });
  }}>
    <h3>Verify mobile number</h3>
    {!challenge?<><label>India (+91)<input name="phone" type="tel" required pattern="[0-9]{10}" defaultValue={user.phone}/></label>
      <small>Firebase will send an SMS. Your number is shared with Google for verification and abuse prevention. Carrier rates may apply.</small></>:<>
      <label>Code sent to +91 {challenge.number}<input name="code" inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" required/></label>
      <button type="button" className="access-link" onClick={()=>setChallenge(null)}>Change number or resend</button>
    </>}
    <div ref={captcha}/>
    <button className="filter-tab" disabled={busy}>{challenge?"Verify code":"Send SMS code"}</button>
  </form>;
}

export function Security({options,user,busy,run,api,notify,refresh}) {
  const [sent,setSent]=useState(false);
  async function update(path,body,message){
    await api("security/"+path,body);
    refresh(await api("me"));
    notify(message);
  }
  return <>
    <div className="buyer-box"><b>{user.email}</b>
      <small>Email · {user.emailVerified?"Verified":"Unverified"}</small>
      <small>Mobile · {user.phone&&user.phone===user.verifiedPhone?"Verified":"Unverified"}</small>
      {user.googleLinked&&<small>Google connected</small>}
      {!user.emailVerified&&options.mail&&<>
        <button disabled={busy} className="filter-tab" onClick={()=>run(async()=>{
          await api("security/send/verify",{});
          setSent(true);
          notify("Check your email. The code expires in 15 minutes.");
        })}>{sent?"Resend code":"Verify email"}</button>
        {sent&&<form className="access" onSubmit={e=>{
          const v=formData(e);
          run(()=>update("verify",v,"Email verified"));
        }}><MailCode/><button className="form-btn" disabled={busy}>Confirm email</button></form>}
      </>}
    </div>
    {user.hasPassword!==false&&<form className="access buyer-box" onSubmit={e=>{
      const form=e.currentTarget,v=formData(e);
      run(async()=>{
        matches(v);
        await update("change",{current:v.current,password:v.password},"Password changed. Other sessions signed out.");
        form.reset();
      });
    }}>
      <h3>Change password</h3>
      <Password label="Current password" name="current"/>
      <NewPassword/>
      <button className="form-btn" disabled={busy}>Change password</button>
    </form>}
    {options.google&&!user.googleLinked&&user.hasPassword!==false&&<form className="access buyer-box" onSubmit={e=>{
      const v=formData(e);
      run(async()=>update("google",{password:v.password,token:await googleProof(options.config)},"Google connected"));
    }}>
      <h3>Connect Google</h3>
      <p>Confirm your password, then choose the Google account matching your email.</p>
      <Password/>
      <button className="filter-tab" disabled={busy}>Connect Google</button>
    </form>}
    {options.phone&&<Phone {...{options,user,busy,run,update}}/>}
  </>;
}
