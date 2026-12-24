import {json,db,razorpay} from '../_lib/util.js';
export async function onRequestPost({request,env}){
  try{
    const b=await request.json();
    const name=String(b.name||'').trim().slice(0,80),email=String(b.email||'').trim().slice(0,120),phone=String(b.phone||'').replace(/[\s-]/g,'');
    if(!name||!/^\S+@\S+\.\S+$/.test(email)||!/^(\+91)?[6-9]\d{9}$/.test(phone))return json({error:'Enter a valid name, email and mobile number.'},400);
    const o=await db(env,'rpc/create_pending_order','POST',{p_name:name,p_email:email,p_phone:phone,p_event:b.event,p_type:b.type,p_quantity:b.quantity,p_promo:b.promo||''});
    const rz=await razorpay(env,'orders',{amount:Math.round(o.total*100),currency:'INR',receipt:o.order_id});
    await db(env,'orders?id=eq.'+o.order_id,'PATCH',{payment_reference:rz.id});
    return json({key:env.RAZORPAY_KEY_ID,order_id:rz.id,amount:rz.amount,name,email,phone});
  }catch(e){
    const safe=['Invalid quantity','Pass unavailable','Sales closed','Not enough passes left','Promo code unavailable','Total is too low for online payment'];
    console.error(e.message);
    return json({error:safe.includes(e.message)?e.message:'Could not start payment. Please try again.'},400);
  }
}
