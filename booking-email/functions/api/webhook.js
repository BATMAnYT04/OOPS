import {json,db,validSignature} from '../_lib/util.js';
import {sendConfirmation} from '../_lib/email.js';
export async function onRequestPost({request,env,waitUntil}){
  const raw=await request.text();
  if(!await validSignature(env.RAZORPAY_WEBHOOK_SECRET,raw,request.headers.get('x-razorpay-signature')))return json({error:'Invalid signature'},400);
  try{
    const body=JSON.parse(raw);
    if(body.event==='order.paid'){
      const o=body.payload.order.entity;
      await db(env,'rpc/mark_order_paid','POST',{p_ref:o.id,p_paise:o.amount_paid});
      waitUntil(sendConfirmation(env,o.id));
    }
    return json({ok:true});
  }catch(e){
    console.error(e.message);
    // Orders made outside this site (e.g. payment pages) are not ours to retry.
    return e.message==='Order not found'?json({ok:true}):json({error:'Retry'},500);
  }
}
