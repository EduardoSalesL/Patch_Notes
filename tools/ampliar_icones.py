"""Amplia ícones de pixel art em 4x, no estilo xBRZ, com transparência. Usado por gerar_itens.py.

Só alisa contornos: não cria detalhe que o jogo não tem.
"""
import numpy as np
from PIL import Image
def dist(p,q):
    r,g,b=p[0]-q[0],p[1]-q[1],p[2]-q[2]
    y=.2627*r+.6780*g+.0593*b; cb=.5/(1-.0593)*(b-y); cr=.5/(1-.2627)*(r-y)
    d=(y*y+cb*cb+cr*cr)**.5; a,c=p[3]/255,q[3]/255
    return min(a,c)*d+255*abs(a-c)
eq=lambda p,q: dist(p,q)<30
def mix(front,back,w):
    a=front[3]*w; b=back[3]*(1-w); s=a+b
    return (0,0,0,0) if s<=0 else tuple((front[i]*a+back[i]*b)/s for i in range(3))+(s,)
S=[((3,0),.25),((2,2),.25),((3,1),.75),((2,3),.75),((3,2),1),((3,3),1)]
MOD={'raso':S,'ingreme':[((c,r),w) for (r,c),w in S],
 'ambos':[((3,1),.75),((1,3),.75),((3,0),.25),((0,3),.25),((2,2),1/3),((3,3),1),((3,2),1),((2,3),1)],
 'diagonal':[((3,2),.5),((2,3),.5),((3,3),1)],'canto':[((3,3),.68),((3,2),.09),((2,3),.09)]}
def xbrz4(im):
    a=np.array(im.convert('RGBA')); a[a[...,3]==0]=0
    h,w=a.shape[:2]; P=np.zeros((h+4,w+4,4)); P[2:-2,2:-2]=a
    px=[[tuple(map(float,c)) for c in l] for l in P]
    H,W=h+4,w+4; bl={}  # (y,x) -> [sup esq, sup dir, inf dir, inf esq]
    get=lambda y,x: bl.setdefault((y,x),[0,0,0,0])
    for y in range(1,H-2):
        for x in range(1,W-2):
            g=lambda j,i: px[y+j][x+i]
            f,G,j,k=g(0,0),g(0,1),g(1,0),g(1,1)
            if (f==G and j==k) or (f==j and G==k): continue
            jg=dist(g(1,-1),f)+dist(f,g(-1,1))+dist(g(2,0),k)+dist(k,g(0,2))+4*dist(j,G)
            fk=dist(g(0,-1),j)+dist(j,g(2,1))+dist(g(-1,0),G)+dist(G,g(1,2))+4*dist(f,k)
            if jg<fk:
                v=2 if 3.6*jg<fk else 1
                if f!=G and f!=j: get(y,x)[2]=v
                if k!=j and k!=G: get(y+1,x+1)[0]=v
            elif fk<jg:
                v=2 if 3.6*fk<jg else 1
                if j!=f and j!=k: get(y+1,x)[1]=v
                if G!=f and G!=k: get(y,x+1)[3]=v
    out=np.zeros((h*4,w*4,4))
    for y in range(2,H-2):
        for x in range(2,W-2):
            e=px[y][x]; c=[[e]*4 for _ in range(4)]; B=bl.get((y,x))
            if B:
                K=[[px[y+j][x+i] for i in(-1,0,1)] for j in(-1,0,1)]
                for rot in range(4):
                    # gira o quadro 90 graus por vez; o canto tratado fica sempre embaixo à direita
                    k3=K
                    for _ in range(rot): k3=[list(l) for l in zip(*k3[::-1])]
                    b4=B[-rot:]+B[:-rot] if rot else B
                    (A_,b,cc),(d,_,f),(gg,hh,i)=k3
                    tl,tr,br,bL=b4
                    if br<1: continue
                    line=True
                    if br<2:
                        if tr and not eq(e,gg): line=False
                        elif bL and not eq(e,cc): line=False
                        elif not eq(e,i) and eq(gg,hh) and eq(hh,i) and eq(i,f) and eq(f,cc): line=False
                    col=f if dist(e,f)<=dist(e,hh) else hh
                    if line:
                        fg,hc=dist(f,gg),dist(hh,cc)
                        r=2.2*fg<=hc and e!=gg and d!=gg; s=2.2*hc<=fg and e!=cc and b!=cc
                        m='ambos' if r and s else 'raso' if r else 'ingreme' if s else 'diagonal'
                    else: m='canto'
                    for (r,q),wt in MOD[m]:
                        for _ in range(rot): r,q=3-q,r
                        c[r][q]=mix(col,c[r][q],wt)
            out[(y-2)*4:(y-2)*4+4,(x-2)*4:(x-2)*4+4]=c
    return Image.fromarray(out.round().clip(0,255).astype('uint8'),'RGBA')
def reduz(im,t):
    p=np.array(im).astype(float); p[...,:3]*=p[...,3:]/255
    q=[Image.fromarray(p[...,i].astype('float32')).resize(t,Image.BOX) for i in range(4)]
    q=np.stack([np.array(x) for x in q],-1); al=q[...,3:]; q[...,:3]=np.where(al>0,q[...,:3]*255/np.maximum(al,1e-6),0)
    return Image.fromarray(q.round().clip(0,255).astype('uint8'),'RGBA')
def melhora(im):
    """Passa duas vezes (16x) e reduz para 4x, o que deixa a borda mais suave."""
    maior=xbrz4(im)
    return reduz(xbrz4(maior),maior.size)
