export function shareLabel(count:number,total:number){
  if(!total)return "—";
  const n=count/total;
  return n>0&&n<.001?"<0.1%":n>.999&&n<1?">99.9%":n.toLocaleString("en-GB",{style:"percent",maximumFractionDigits:1});
}
