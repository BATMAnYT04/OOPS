const SUPABASE='https://wsirmtnvjrjsvtsrxzyd.supabase.co/rest/v1/';
export const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function db(env,path,method,body){
  const key=env.SUPABASE_SERVICE_ROLE_KEY;
  const r=await fetch(SUPABASE+path,{method,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const text=await r.text(),data=text?JSON.parse(text):null;
  if(!r.ok)throw Error(data?.message||'Database error');
  return data;
}
export async function razorpay(env,path,body){
  const r=await fetch('https://api.razorpay.com/v1/'+path,{method:body?'POST':'GET',headers:{Authorization:'Basic '+btoa(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET),'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
  if(!r.ok)throw Error('Payment provider error');
  return r.json();
}
export async function validSignature(secret,message,signature){
  if(!/^[0-9a-f]{64}$/i.test(signature||''))return false;
  const enc=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  return crypto.subtle.verify('HMAC',key,Uint8Array.from(signature.match(/../g),h=>parseInt(h,16)),enc.encode(message));
}
