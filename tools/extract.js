const btns=[...document.querySelectorAll('button[aria-controls]')].filter(b=>b.querySelector('h2') && /\(\d+\)/.test(b.textContent));
for (const b of btns) if (b.getAttribute('aria-expanded')!=='true') b.click();
await sleep(5000);
const res=[];
for (const b of btns) {
  const cat=b.querySelector('h2').textContent.replace(/\s*\(\d+\)\s*$/,'').trim();
  const box=document.getElementById(b.getAttribute('aria-controls'));
  const items=[...box.querySelectorAll('a')].filter(a=>a.querySelector('img'));
  for (const a of items) {
    let added=[];
    const mo=new MutationObserver(ms=>{for(const m of ms) for(const n of m.addedNodes) if(n.nodeType===1) added.push(n);});
    mo.observe(box,{childList:true,subtree:true});
    a.click();
    for (let k=0;k<40;k++){ await sleep(100); if (added.some(n=>n.querySelector && n.querySelector('h3'))) break; }
    await sleep(100);
    mo.disconnect();
    const ps=a.querySelectorAll('p');
    const img=a.querySelector('img');
    const detail=added.filter(n=>n.innerText && n.innerText.length>20).map(n=>n.outerHTML.replace(/ class="[^"]*"/g,'').replace(/ (srcset|data-src|sizes|media|style|data-testid|loading|title)="[^"]*"/g,''));
    res.push({cat, nr:ps[0]?.textContent.trim(), name:ps[ps.length-1]?.textContent.trim(), img:img?.getAttribute('src'), alt:img?.alt, detail: detail[0]||null, nd: detail.length});
    a.click(); await sleep(400);
  }
}
return res;
