import {json,db,razorpay,validSignature} from '../_lib/util.js';
import {sendConfirmation} from '../_lib/email.js';
export async function onRequestPost({request,env,waitUntil}){
  try{
    const b=await request.json(),id=String(b.razorpay_order_id||'');
    if(!await validSignature(env.RAZORPAY_KEY_SECRET,id+'|'+b.razorpay_payment_id,b.razorpay_signature))return json({error:'Invalid signature'},400);
    const rz=await razorpay(env,'orders/'+encodeURIComponent(id));
    if(rz.status!=='paid')return json({pending:true});
    const booking=await db(env,'rpc/mark_order_paid','POST',{p_ref:id,p_paise:rz.amount_paid});
    waitUntil(sendConfirmation(env,id));
    return json({booking});
  }catch(e){console.error(e.message);return json({error:'Verification delayed'},500)}
}
