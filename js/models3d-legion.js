// Legion of the Damned sculpt pass: black power armour with bone-coloured skull helms, flame
// motifs and a ghostly ember glow. Original meshes, weapons and the physical base stay unchanged.
export function createLegionSculpts(h){
  const {V,mat,box,tbox,cyl,sph,cone,limb,add,tz,aimY}=h;
  const active=L=>L.refined&&L.team==='legion';
  const bone=()=>mat('#d8cba4',{rough:.80}),dark=()=>mat('#141416',{rough:.88});
  const flame=()=>mat('#ff7a1a',{rough:.45,glow:'#c0400c'}),ember=()=>mat('#ffd060',{rough:.4,glow:'#d07010'});
  function proportions(B,L){
    if(!active(L))return;
    B.tw*=1.05;B.td*=1.08;B.head*=1.04;B.armR*=1.04;
  }
  function head(g,L,B,c){
    if(!active(L))return false;
    const r=B.head;
    // Skull-faced helm: rounded cranium, bone faceplate, dark sockets with an ember glow.
    const dome=sph(r,c.main,0,r*.10,-r*.12);dome.scale.set(.96,1.02,.94);add(g,dome);
    add(g,tbox(r*1.50,r*1.05,r*.55,bone(),0,-r*.06,r*.58,.80));
    for(const s of [-1,1]){
      const socket=sph(r*.27,dark(),s*r*.36,r*.12,r*.84);socket.scale.set(1,.72,.35);add(g,socket);
      const glow=sph(r*.11,ember(),s*r*.36,r*.12,r*.93);glow.scale.set(1,.7,.3);add(g,glow);
      add(g,tbox(r*.30,r*.80,r*.50,c.main,s*r*.88,-r*.10,r*.10,.7));
    }
    add(g,cone(r*.12,r*.22,dark(),0,-r*.12,r*.90,3).rotateX(Math.PI));
    for(let i=-2;i<=2;i++)add(g,box(r*.09,r*.26,r*.08,bone(),i*r*.17,-r*.55,r*.86));
    if(L.leader){
      // Sergeant: crested helm with a flaming plume.
      add(g,tbox(r*.22,r*.45,r*1.30,bone(),0,r*1.00,-r*.12,.7));
      for(let i=0;i<3;i++)add(g,aimY(cone(r*.13,r*.55,flame(),0,r*(1.25+i*.05),r*(.30-i*.38),6),V(0,1,-.25)));
    }
    return true;
  }
  function body(c){
    const {L,B,k,upper,fig,hipY,torsoY,shY,M}=c;if(!active(L))return;
    const f=B.td/2,n=L.name.toLowerCase();
    // Bone ribcage relief across the breastplate.
    for(let i=0;i<4;i++)for(const s of [-1,1])add(upper,tbox(B.tw*.30,.018*k,.03*k,bone(),s*B.tw*.18,torsoY+B.th*(.22-i*.12),f+.03*k,.6).rotateZ(s*.18));
    add(upper,tbox(.04*k,B.th*.55,.035*k,bone(),0,torsoY+B.th*.05,f+.035*k,.7));
    // Flames licking up the greaves and shoulder pads.
    for(const s of [-1,1]){
      for(let i=0;i<3;i++)add(fig,aimY(cone(B.legR*.35,B.leg*.22,flame(),s*B.tw*.32+(i-1)*B.legR*.45,B.leg*.16,(s===-1?.06:-.05)*k+B.legR*1.02),V(0,1,.1)));
      add(upper,tz(cyl(.045*k,.045*k,.02*k,bone(),s*B.sx*1.08,shY+.05*k,0)));
      add(upper,aimY(cone(.03*k,.10*k,flame(),s*B.sx*1.08,shY+.16*k,-.02*k,5),V(0,1,-.2)));
    }
    // Spectral glow at the backpack vents.
    for(const s of [-1,1])add(upper,cone(.03*k,.12*k,ember(),s*.07*k,torsoY+B.th*.35,-f-.10*k,6));
    if(/ancient/.test(n)){
      // Vexilla Mortis: banner pole with a skull-crowned crosspiece and a burning drape.
      const x=-B.tw*.35,z=-f-.10*k;
      add(upper,cyl(.012*k,.012*k,1.15*k,dark(),x,torsoY+.45*k,z));
      add(upper,tbox(.36*k,.03*k,.03*k,bone(),x,torsoY+.98*k,z,.6),sph(.05*k,bone(),x,torsoY+1.04*k,z));
      add(upper,tbox(.32*k,.42*k,.012*k,mat('#2a1a14',{rough:1}),x,torsoY+.75*k,z-.01*k,.5));
      for(let i=-1;i<=1;i++)add(upper,cone(.04*k,.12*k,flame(),x+i*.09*k,torsoY+.52*k,z-.02*k,5).rotateZ(Math.PI));
    }
    if(/incinerator/.test(n))for(const s of [-1,1])add(upper,cyl(.05*k,.05*k,B.th*.75,mat('#4a3a2a',{metal:.4}),s*.07*k,torsoY,-f-.12*k,10));
    if(/sergeant/.test(n))add(upper,limb(V(-B.tw*.38,shY,f*.9),V(B.tw*.30,hipY,f*.9),.012*k,bone()));
  }
  function weapon(g,r,L){
    if(!active(L))return;
    add(g,tbox(.07,.024,.13,mat('#2a2a2e',{metal:.5,rough:.5}),0,.074,-.03,.75));
    add(g,cone(.018,.05,flame(),0,.10,-.06,5));
  }
  function finish(){}
  return {active,proportions,head,body,weapon,finish};
}
