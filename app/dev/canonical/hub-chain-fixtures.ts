import { chainWork, dueCheck, setupDecision, type ChainAction } from "@/lib/hub-chain-actions";

export const cases=["Onward purchase","Both sides","Related sale","Changed position","Unknown","No chain","Check-in","Exchange","All ready","Review links","Cash buyer","Two check-ins","Missing agent details","Recently contacted","Recent update","Setup and readiness","Check-in and readiness","Only our sale","One side linked","Already chain-free","Ready neighbour"];
export const homes=["14 Maple Court","8 Harbour View","Rose Cottage","The Old Granary","5 Weavers Lane","27 Kingfisher Road"];
export const places=["Pinner, HA5 3QP","Maldon, CM9 5HA","Dedham, CO7 6AD","Coggeshall, CO6 1AA","Braintree, CM7 1AA","Witham, CM8 2AA"];
export const photo=(index:number)=>index===2?null:"/dev/workspace-lab/house-"+["a","b","","c","d","e"][index]+".jpg";
export const count=(state:string,normal:number)=>state==="First use"||state==="All clear"?0:state==="Last check"?1:state==="Many items"?16:normal;

export function chains(state:string,agent:boolean):ChainAction[]{
  const start=cases.indexOf(state);
  if(start>=11){
    const [example]=chains("Check-in",agent);
    const [push]=chains("Exchange",agent);
    const now=Date.now(),ago=(days:number)=>new Date(now-days*86400000);
    const file={transactionId:example.transactionId,title:example.title,place:example.place,photo:example.photo,linked:state!=="Already chain-free"};
    const related=state==="One side linked";
    const pending=state==="Setup and readiness";
    const standalone=["Only our sale","Already chain-free"].includes(state);
    const exchange=pending || state==="Check-in and readiness"?push.exchange:undefined;
    const neighbour=exchange?.push.rows[1];
    const setup=setupDecision({linked:file.linked,first:false,purchase:null,selling:!standalone,saleFunds:false,
      onward:related,pending,confirmed:!file.linked,below:standalone?undefined:neighbour
        ?{state:"linked",name:neighbour.address,photo:neighbour.photoUrl}:example.buyer});
    const queueSale=pending || !file.linked?{chainSetupPending:pending,noChainConfirmedAt:pending?null:ago(3).toISOString(),
      resurfaced:false,canConfirmNoChain:!pending}:undefined;
    const checks=standalone || related || pending?[]:[0,...(state==="Two check-ins"?[1]:[])].flatMap(i=>{
      const row={...example.checks![0],linkId:exchange?"4":"sample-"+i,
        address:exchange?exchange.push.rows[4].address:i?"8 Harbour View":"10 Duke Street",ourTransactionId:file.transactionId,
        agentPhone:state==="Missing agent details"?null:"07700 900123",
        lastUpdateAt:ago(state==="Recent update"?1:i?8:12).toISOString()};
      const result=dueCheck(row,{createdAt:ago(20),lastAgentChasedAt:state==="Recently contacted"?ago(1):null,
        exchangeReadyConfirmedAt:state==="Ready neighbour"?ago(1):null},now);
      return result?[result]:[];
    });
    const action=chainWork({file,queueSale,setup,exchange,checks,expected:null,now});
    return action?[action]:[];
  }
  return Array.from({length:start>=0?1:count(state,agent?6:8)},(_,i):ChainAction=>{
    const n=i%6,id="sale-"+i,k=start>=0?start:i%8;
    const setup=setupDecision({first:k===0||k===5,purchase:null,selling:k===4?null:k===1||k===2,saleFunds:false,
      onward:k===4?null:k!==5&&k!==2,confirmed:k===3,linked:false,pending:false});
    const title=i>=8?(i+1)+" Station Road":homes[n];
    const base={...setup,title,place:places[n],id,transactionId:id,photo:photo(n)};
    if(k===9)return {...base,category:"Setup",linked:true,pending:true,...setupDecision({first:null,purchase:null,selling:true,saleFunds:false,onward:null,linked:true,pending:true,confirmed:false,below:{state:"linked",name:"8 Harbour View",photo:photo(1)}})};
    if(k===10)return {...base,category:"Setup",...setupDecision({first:null,purchase:"cash_buyer",selling:null,saleFunds:false,onward:false,linked:false,pending:false,confirmed:false})};
    if(k===6)return {...base,category:"Check-in",linked:true,canConfirm:false,directions:[],checks:[{
      linkId:"sample-link",chainId:"sample-chain",chainName:null,transactionId:null,ourTransactionId:id,
      ourAddresses:[title],address:"10 Duke Street",agentName:"Jo Patel",firmName:"Maple Estates",
      agentEmail:null,agentPhone:"07700 900123",claimed:false,progressPercent:null,photoUrl:photo(1),steps:[],
      lastUpdateAt:new Date(Date.now()-12*86400000).toISOString(),lastUpdateBody:"Searches outstanding",
      lastUpdateAuthorName:"Alex",lastUpdateAuthorImage:null,lastUpdateAuthorRole:null,history:[],
    }],buyer:{state:"linked",name:"10 Duke Street",photo:photo(1)},
      seller:{state:"known",name:"No onward purchase"},headline:"12 days since the last update",detail:"Jo Patel last reported that searches were outstanding at 10 Duke Street."};
    if(k===7||k===8){
      const ready=k===8;
      const rows=[title,...homes.filter(home=>home!==title)].slice(0,5).map((address,index)=>({address,linkId:String(index),isUs:index===0,ours:index===0,
        agentName:null,firmName:null,kind:"claimed" as const,source:!ready&&index===4?"not_yet" as const:"confirmed" as const,ready:ready||index!==4,
        lastChasedAt:null,chaseable:!ready&&index===4,photoUrl:photo(index===0?n:homes.indexOf(address)),confirmedByName:null,confirmedByImage:null}));
      const counts={transactionId:id,readyCount:ready?5:4,total:5,allReady:ready};
      return {...base,category:"Exchange",linked:true,canConfirm:false,headline:counts.readyCount+" of 5 properties ready",directions:[],detail:ready?"The whole chain is ready. Open the file to arrange exchange.":rows[4].address+" still needs to confirm readiness.",
        exchange:{...counts,address:title,push:{...counts,address:title,rows,viewerName:"Alex",viewerImage:null}}};
    }
    return {...base,category:"Setup"};
  });
}
