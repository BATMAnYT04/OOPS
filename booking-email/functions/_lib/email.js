import {db} from './util.js';

const FROM='OOPS WYA <hello@mail.oopswya.in>';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const one=async(env,path)=>(await db(env,path,'GET'))?.[0];

// Never throws: a mail problem must not fail a paid booking.
export async function sendConfirmation(env,ref){
  let orderId;
  try{
    const o=await one(env,'orders?select=id,event_id,customer_id,total_amount,payment_status&payment_reference=eq.'+encodeURIComponent(ref));
    if(!o||o.payment_status!=='paid')return;
    orderId=o.id;
    const sent=await one(env,'booking_email_outbox?select=sent_at&order_id=eq.'+o.id).catch(()=>null);
    if(sent?.sent_at)return;
    const [c,e,tickets]=await Promise.all([
      one(env,'customers?select=name,email&id=eq.'+o.customer_id),
      one(env,'events?select=name&id=eq.'+o.event_id),
      db(env,'tickets?select=ticket_type_id&order_id=eq.'+o.id,'GET')
    ]);
    const type=tickets.length?await one(env,'ticket_types?select=name&id=eq.'+tickets[0].ticket_type_id):null;
    const rows=[['Event',e.name],['Pass',type?.name],['Quantity',tickets.length||null],['Amount paid','₹'+Number(o.total_amount).toLocaleString('en-IN')],['Booking ID',o.id]].filter(r=>r[1]);
    const r=await fetch('https://api.resend.com/emails',{
      method:'POST',
      headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'booking-confirmation/'+o.id},
      body:JSON.stringify({
        from:FROM,to:[c.email],reply_to:'oopswyadontbeamaybe@gmail.com',
        subject:'Booking confirmed: '+e.name,
        html:'<div style="font-family:Arial,sans-serif;max-width:480px"><h2>You\'re in, '+esc(c.name)+'.</h2><p>Your payment went through and your booking is confirmed.</p><table cellpadding="6">'+rows.map(([k,v])=>'<tr><td style="color:#666">'+k+'</td><td><b>'+esc(v)+'</b></td></tr>').join('')+'</table><p>Keep this email handy at entry.</p><p>OOPS WYA</p></div>',
        text:'You\'re in, '+c.name+'. Your booking is confirmed.\n\n'+rows.map(([k,v])=>k+': '+v).join('\n')+'\n\nKeep this email handy at entry.\nOOPS WYA'
      })
    });
    if(!r.ok)throw Error('Resend '+r.status+': '+(await r.text()).slice(0,200));
    await db(env,'booking_email_outbox?order_id=eq.'+o.id,'PATCH',{sent_at:new Date().toISOString(),last_error:null}).catch(()=>{});
  }catch(err){
    console.error('Confirmation email:',err.message);
    if(orderId)await db(env,'booking_email_outbox?order_id=eq.'+orderId,'PATCH',{last_error:err.message.slice(0,300)}).catch(()=>{});
  }
}
