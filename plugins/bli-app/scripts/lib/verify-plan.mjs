export function planVerify(e){const r=Array.isArray(e)&&e.length>0?e:["pointer"];return{inputs:r,walk:r.filter(e=>e==="pointer"||e==="touch"),remote:r.includes("remote"),tv:r.includes("remote")}}
