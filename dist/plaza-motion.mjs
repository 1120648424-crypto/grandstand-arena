// Furniture rectangles already include the avatar's shoulder clearance.
export function floorPlan(walls) {
  const free=(x,z)=>Math.abs(x)<4.09&&Math.abs(z)<3.39&&
    !walls.some(([a,b,w,d])=>Math.abs(x-a)<w&&Math.abs(z-b)<d);
  // Test the whole movement segment, including fast steps and narrow corners.
  function clear(a,b){
    if(!free(a.x,a.z)||!free(b.x,b.z))return false;
    for(const [x,z,w,d] of walls){
      let low=0,high=1;
      for(const [start,delta,center,r] of [[a.x,b.x-a.x,x,w],[a.z,b.z-a.z,z,d]]){
        if(!delta){
          if(Math.abs(start-center)>=r){high=-1;break;}
          continue;
        }
        const u=(center-r-start)/delta,v=(center+r-start)/delta;
        low=Math.max(low,Math.min(u,v));high=Math.min(high,Math.max(u,v));
      }
      if(low<high)return false;
    }
    return true;
  }
  const corners=[];
  for(const [x,z,w,d] of walls)for(const sx of [-1,1])for(const sz of [-1,1]){
    const a=x+sx*(w+.018),b=z+sz*(d+.018);
    if(free(a,b))corners.push({x:a,z:b});
  }
  function route(from,to){
    if(!free(to.x,to.z))return null;
    if(clear(from,to))return [to];
    const nodes=[from,to,...corners],cost=nodes.map(()=>Infinity),previous=[],seen=new Set();
    cost[0]=0;
    while(true){
      let best=Infinity,i=-1;
      for(let k=0;k<nodes.length;k++)if(!seen.has(k)&&cost[k]<best){i=k;best=cost[k];}
      if(i<0)return null;
      if(i===1){
        const steps=[];
        for(let k=i;k!==0;k=previous[k])steps.unshift(nodes[k]);
        return steps;
      }
      seen.add(i);
      const a=nodes[i];
      for(let j=0;j<nodes.length;j++){
        if(seen.has(j))continue;
        const b=nodes[j],next=best+Math.hypot(a.x-b.x,a.z-b.z);
        if(next<cost[j]&&clear(a,b)){cost[j]=next;previous[j]=i;}
      }
    }
  }
  return {free,clear,route};
}
