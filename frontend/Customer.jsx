import {CheckoutLocation,MapLink} from "./Location";
import React,{useState} from "react";
import {downloadInvoice} from "./invoice";
import "./customer.css";

export function Profile({user,save,busy}) {
  const [rows,set]=useState(user.addresses||[]);
  function change(i,key,value){
    set(rows.map((a,j)=>i===j?{...a,[key]:value}:a));
  }
  return <form onSubmit={e=>{
    e.preventDefault();
    const v=new FormData(e.currentTarget);
    save("profile",{name:v.get("name"),phone:v.get("phone"),addresses:rows},"Profile saved","account");
  }}>
    <label>Full name<input name="name" required maxLength={120} defaultValue={user.name}/></label>
    <label>Mobile number<input name="phone" type="tel" pattern="[0-9]{10}" defaultValue={user.phone}/></label>
    <h3>Saved addresses</h3>
    {rows.map((a,i)=><fieldset className="buyer-box" key={i}>
      <legend>Address {i+1}</legend>
      <label>Label<input required placeholder="Home or Office" maxLength={40} value={a.label} onChange={e=>change(i,"label",e.target.value)}/></label>
      <label>Address and PIN<textarea required minLength={8} maxLength={500} value={a.address} onChange={e=>change(i,"address",e.target.value)}/></label>
      <label>Delivery phone<input type="tel" required pattern="[0-9]{10}" value={a.phone} onChange={e=>change(i,"phone",e.target.value)}/></label>
      <button className="filter-tab" type="button" onClick={()=>set(rows.filter((_,j)=>i!==j))}>Remove address</button>
    </fieldset>)}
    {rows.length<12&&<button type="button" className="filter-tab" onClick={e=>set([...rows,{label:"",address:"",phone:e.currentTarget.form.elements.phone.value}])}>+ Add address</button>}
    <button className="form-btn" disabled={busy}>Save profile</button>
  </form>;
}

export function Delivery({user}) {
  const list=user.addresses||[];
  const [selected,choose]=useState(list.length?"0":"");
  const a=list[selected];
  const [address,fill]=useState(a?.address||"");
  return <>
    {list.length>0&&<label>Deliver to<select value={selected} onChange={e=>{choose(e.target.value);fill(list[e.target.value]?.address||"")}}>
      {list.map((row,i)=><option key={i} value={i}>{row.label} · {row.address.slice(0,30)}</option>)}
      <option value="">Another address</option>
    </select></label>}
    <CheckoutLocation key={selected} address={address} fill={fill}/>
    <textarea name="address" value={address} onChange={e=>fill(e.target.value)} placeholder="Delivery address including PIN" minLength={8} maxLength={500} required/>
    <input key={"phone"+selected} name="phone" type="tel" defaultValue={a?.phone||user.phone} placeholder="10-digit mobile number" pattern="[0-9]{10}" required/>
  </>;
}

export function Score({ratings=[],sku}) {
  const rows=ratings.filter(r=>r.sku===sku);
  if(!rows.length)return null;
  const mean=rows.reduce((n,r)=>n+r.stars,0)/rows.length;
  return <p style={{color:"#855500",fontWeight:700}}>★ {mean.toFixed(1)} · {rows.length} verified</p>;
}

import {StockNote,NotifyButton} from "./Restock";
export function Details({product:p,data,wish,wishlist,add}) {
  if(!p)return <p>Product unavailable</p>;
  const farm=data.farmers.find(f=>f._id===p.seller);
  const ratings=(data.ratings||[]).filter(r=>r.sku===p.id);
  return <>
    <img className="buyer-photo" src={p.img} alt={p.name}/>
    <strong>₹{p.price} / {p.unit}</strong><StockNote p={p}/>
    <p>{p.description||p.category+" · Sold by "+p.farmer}</p>
    <div className="buyer-box"><b>{p.farmer}</b>{farm&&<p>{farm.grower} · {farm.loc}</p>}</div>
    {p.stock===0?<NotifyButton p={p}/>:<button className="form-btn" onClick={()=>add(p.id)}>Add to cart</button>}
    <button className="filter-tab" onClick={()=>wish(p.id)}>{wishlist.includes(p.id)?"Remove from wishlist":"Save to wishlist"}</button>
    <h3>Customer reviews</h3>
    <Score ratings={ratings} sku={p.id}/>
    {!ratings.length&&<p>No reviews yet. Review your delivered purchases in My Orders.</p>}
    {ratings.map(r=><div className="buyer-box" key={r._id}><b>{r.name} · {"★".repeat(r.stars)}</b><p>{r.text}</p></div>)}
  </>;
}

export function Saved({data,wishlist,wish,view,add}) {
  return <>
    {!wishlist.length&&<p>Tap the heart on a product to save it here.</p>}
    {data.products.filter(p=>wishlist.includes(p.id)).map(p=><div key={p.id} className="buyer-box">
      <button className="buyer-link" onClick={()=>view(p.id)}><img src={p.img} alt=""/>{p.name} · ₹{p.price}/{p.unit}</button>
      <div><StockNote p={p}/>{p.stock===0?<NotifyButton p={p}/>:<button className="filter-tab" onClick={()=>add(p.id)}>+ Add</button>}
      <button className="filter-tab" onClick={()=>wish(p.id)}>Remove</button></div>
    </div>)}
  </>;
}

const stages=["Placed","Packed","Shipped","Delivered"];
function ReviewForm({item,save,busy}) {
  return <details><summary>Review {item.name}</summary>
    <form onSubmit={e=>{
      e.preventDefault();
      const form=new FormData(e.currentTarget);
      save("reviews",{sku:item.sku,stars:Number(form.get("stars")),text:form.get("text")},"Review published");
    }}>
      <label>Rating<select name="stars" required defaultValue=""><option disabled value="">Choose stars</option>
        {[5,4,3,2,1].map(n=><option value={n} key={n}>{"★".repeat(n)}</option>)}</select></label>
      <textarea required name="text" maxLength={600} placeholder="How was the product?"/>
      <small>Your first name and review will be public.</small>
      <button disabled={busy} className="form-btn">Publish review</button>
    </form>
  </details>;
}
export function Purchase({order:o,user,save,busy}) {
  return <article className="buyer-box">
    <strong>#{o._id.slice(-8)} · ₹{o.total} · {o.status}</strong>
    <small>{new Date(o.createdAt).toLocaleString("en-IN")} · {o.payment ? "Razorpay test · " + o.payment.method : "Cash on delivery"}</small>
    {o.payment && <small>Test payment captured · {o.payment.paymentId} · No real money</small>}
    {o.status!=="Cancelled"&&<ol className="buyer-track" aria-label="Delivery progress">
      {stages.map((s,i)=><li key={s} aria-current={s===o.status?"step":undefined} className={i<=stages.indexOf(o.status)?"reached":""}>{s}</li>)}
    </ol>}
    {o.items.map(i=><div key={i.sku}>
      <p>{i.name} × {i.qty} · ₹{i.price*i.qty}</p>
      {i.farmer&&<small>{i.farmer}</small>}
      {o.status==="Delivered"&&!user.reviewed?.includes(i.sku)&&<ReviewForm item={i} save={save} busy={busy}/>}
    </div>)}
    <p>{o.address} · {o.phone}</p>
    <MapLink pin={o.pin}/>
    {o.status==="Placed"&&<button disabled={busy} className="filter-tab" onClick={()=>{
      if(confirm("Cancel the entire order?"))save("orders/"+o._id+"/cancel",{},"Order cancelled");
    }}>Cancel order</button>}
    {o.status!=="Cancelled"&&<button className="filter-tab" onClick={()=>downloadInvoice(o)}>Download invoice PDF</button>}
  </article>;
}
export function Updates({orders,open}) {
  const entries=orders.flatMap(o=>(o.events?.length?o.events:[{status:o.status,at:o.updatedAt||o.createdAt}])
    .map(e=>({id:o._id,status:e.status,at:e.at}))).sort((a,b)=>new Date(b.at)-new Date(a.at));
  return <>
    {!entries.length&&<p>Order updates will appear here.</p>}
    {entries.map((e,i)=><button className="buyer-box" key={i} onClick={()=>open("orders")}>
      <b>#{e.id.slice(-8)} · {e.status}</b><small>{new Date(e.at).toLocaleString("en-IN")}</small>
    </button>)}
  </>;
}
