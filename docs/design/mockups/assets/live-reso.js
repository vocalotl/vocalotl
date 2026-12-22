// Live resonance as one dot per vowel (docs/design/live-resonance.md). Needs live.js. All values are synthetic. Scatter, response to
// a change and delay follow docs/research/live-resonance-raw.md; the rate is the planned one, about twice today's
// on phones (?r=now: today's). Both are after the filter that drops a vowel whose two halves disagree.
(function(){
const FIT={sd:Math.log(1.08),held:Math.log(1.035),step:Math.log(1.07),delay:.24,rate:{plan:1.2,now:.6}},LEN=40;
function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
// A session: phrases (voiced spans), the pitch in them and the vowels heard, each {t, v = ln of resonance over the start}.
// seeds picked so that these 40 s have the measured rate, mean and scatter
function session(kind,rate='plan'){const r=rng({change:170,few:5}[kind]||60),n=()=>Math.max(-2.6,Math.min(2.6,Math.sqrt(-2*Math.log(1-r()))*Math.cos(2*Math.PI*r())));
 const spans=[],vowels=[],few=kind==='few',old=rate==='now';let t=.6;
 // a vowel every 0.2 s at the earliest, then at random; pauses between phrases
 const phrase=(a,b)=>{spans.push([a,b]);for(let u=a+.1+.1*r();u<b-.05;u+=.2+(few?.5:.42)*-Math.log(1-r())){const d={t:u,v:FIT.sd*n()+(kind==='change'&&u>18?FIT.step:0)};if(!old||r()<.5)vowels.push(d);}};
 if(kind.startsWith('held')){phrase(.6,3);spans.push([4,16]);if(kind==='held')for(let u=4.3;u<16;u+=.5)vowels.push({t:u,v:.06+FIT.held*n()});else vowels.push({t:4.2,v:.06});}
 else while(t<LEN){const len=few?.4+.4*r():2+2.2*r();phrase(t,t+len);t+=len+(few?2.2+2*r():.5+1.1*r());if(kind==='silent'&&t>17)break;}
 return {kind,spans,vowels};}
const f0=(t,k)=>k.startsWith('held')&&t>4?182+1.6*Math.sin(t*5):185+9*Math.sin(t*1.7)+6*Math.sin(t*4.3+1)+(k==='change'&&t>18?10:0);
// What the screen holds at `now`: the last 10 s, x in 0..10.
function view(s,now,kind){if(kind==='ready')return {pitch:[],dots:[],gap:null,voiced:0,now};
 const pitch=[],x=t=>10-(now-t),off=kind==='noise';
 for(let i=Math.max(0,Math.ceil((now-10)*10));i<=now*10;i++){const t=i/10;if(s.spans.some(p=>t>=p[0]&&t<=p[1]))pitch.push({t:x(t),f:f0(t,kind)});}
 const dots=off?[]:s.vowels.filter(d=>d.t+FIT.delay<=now&&d.t>now-10).map(d=>({x:x(d.t),v:d.v}));
 const cur=s.spans.filter(p=>p[0]<=now).pop(),quiet=cur?now-cur[1]:now;
 return {pitch,dots,gap:quiet>1?'silent':null,voiced:cur&&quiet<0?now-cur[0]:0,now};}
// `held`: 3 s of unbroken voice without a vowel heard in them
function stateOf(v,kind){if(kind==='noise')return 'noise';const last=v.dots.length?10-v.dots[v.dots.length-1].x:99;return v.voiced>3&&last>3?'held':null;}
const DOM=[Math.log(.75),Math.log(1.34)];
const ago=x=>10-x,fade=x=>Math.max(.5,1-ago(x)*.05),size=x=>5.5-ago(x)*.2;
const up=v=>v>DOM[1]?1:v<DOM[0]?-1:0;
function words(v,o){if(o.ready)return 'Resonance. Each vowel becomes a dot.';if(o.state==='noise')return 'Resonance, too noisy.';if(!v.dots.length)return 'Resonance, no vowels in the last 10 seconds.';
 const k=v.dots.filter(d=>d.v>0).length;return `Resonance, last 10 seconds: ${v.dots.length} vowels`+(o.start?`, ${k} brighter than your start.`:'.');}
// Picked: one dot per vowel on the time axis of the pitch line above it.
function dots(el,v,o){const W=el.clientWidth||340,H=o.h,P={l:34,r:10,t:6,b:6},x=t=>P.l+t/10*(W-P.l-P.r),y=a=>{const c=Math.max(DOM[0],Math.min(DOM[1],a));return H-P.b-(c-DOM[0])/(DOM[1]-DOM[0])*(H-P.t-P.b);};
 const w=W-P.l-P.r;let s=`<defs><pattern id="rdn" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="var(--text-muted)" stroke-opacity=".45" stroke-width="2"/></pattern></defs><rect x="${P.l}" y="${P.t}" width="${w}" height="${H-P.t-P.b}" fill="var(--surface-2)"/>`;
 const band=o.aim!=='goal'&&LV.res.presets[o.aim];
 if(band){const a=y(Math.log(band[1]/RESO.START)),b=y(Math.log(band[0]/RESO.START)),col={masc:'male',fem:'female'}[o.aim];
  s+=`<rect data-band="1" x="${P.l}" y="${a}" width="${w}" height="${b-a}" fill="${col?`var(--${col}-band)`:'var(--surface-3)'}"/>`;for(const q of [a,b])s+=`<line x1="${P.l}" x2="${W-P.r}" y1="${q}" y2="${q}" stroke="${col?`var(--${col})`:'var(--text-muted)'}" stroke-width="2" stroke-dasharray="6 4"/>`;}
 if(o.start&&!band){const ys=y(0);if(o.goal)s+=`<rect x="${P.l}" y="${P.t}" width="${w}" height="${ys-P.t}" fill="var(--accent-soft)"/>`;
  s+=`<line data-start="1" x1="${P.l}" x2="${W-P.r}" y1="${ys}" y2="${ys}" stroke="var(--accent-data)" stroke-width="2" stroke-dasharray="6 4"/><text x="${P.l-6}" y="${ys+4}" text-anchor="end">Start</text>`;}
 const lastV=v.pitch.length?v.pitch[v.pitch.length-1].t:0;
 if(o.state==='noise')s+=`<rect x="${P.l}" y="${P.t}" width="${w}" height="${H-P.t-P.b}" fill="url(#rdn)"/>`;
 else if(v.gap)s+=`<rect x="${x(lastV)}" y="${P.t}" width="${Math.max(0,W-P.r-x(lastV))}" height="${H-P.t-P.b}" fill="url(#rdn)" fill-opacity=".5"/>`;
 for(const d of v.dots){const cx=x(d.x),e=up(d.v),r=size(d.x),op=fade(d.x).toFixed(2);
  s+=e?`<path data-dot="1" d="M${cx-5} ${y(d.v)+e*7}l5 ${-e*7}l5 ${e*7}" fill="none" stroke="var(--you)" stroke-width="2.5" stroke-opacity="${op}"/>`:`<circle data-dot="1" cx="${cx.toFixed(1)}" cy="${y(d.v).toFixed(1)}" r="${r.toFixed(1)}" fill="var(--you)" fill-opacity="${op}" stroke="var(--surface)"/>`;}
 if(o.ready){const cy=H/2;s+=`<text class="say" x="${P.l+w/2}" y="${P.t+24}" text-anchor="middle">Each vowel is a dot</text>`;}
 el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${words(v,o)}">${s}</svg>`;}
// Compared and not picked: the same dots on a strip like breathiness, darker to brighter, without time.
function stripDots(el,v,o){const W=el.clientWidth||340,H=52,x=a=>4+(Math.max(DOM[0],Math.min(DOM[1],a))-DOM[0])/(DOM[1]-DOM[0])*(W-8);
 let s=`<rect x="4" y="4" width="${W-8}" height="28" rx="4" fill="var(--surface-2)"/>`;if(o.start){if(o.goal)s+=`<rect x="${x(0)}" y="4" width="${W-4-x(0)}" height="28" fill="var(--accent-soft)"/>`;s+=`<line x1="${x(0)}" x2="${x(0)}" y1="2" y2="34" stroke="var(--accent-data)" stroke-width="2" stroke-dasharray="4 3"/><text x="${x(0)}" y="48" text-anchor="middle">Start</text>`;}
 s+=`<text x="4" y="48">Darker</text><text x="${W-4}" y="48" text-anchor="end">Brighter</text>`;
 for(const d of v.dots)s+=`<circle data-dot="1" cx="${x(d.v).toFixed(1)}" cy="18" r="${size(d.x).toFixed(1)}" fill="var(--you)" fill-opacity="${fade(d.x).toFixed(2)}" stroke="var(--surface)" stroke-width="1"/>`;
 el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${words(v,o)}">${s}</svg>`;}
window.RESO={FIT,START:96,NOW:{live:25.6,change:24.7,few:20,silent:20.5,held:11,heldnow:11,noise:23.4,nostart:25.6},session,view,stateOf,dots,strip:stripDots};
})();
