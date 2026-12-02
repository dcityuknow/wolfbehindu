import numpy as np, wave, os
from scipy.signal import lfilter, butter, sosfilt
SR=22050
rng=np.random.default_rng(7)

def tt(d): return np.arange(int(d*SR))/SR
def curve(pts, d):
    t=tt(d); xs=[p[0] for p in pts]; ys=[p[1] for p in pts]
    return np.interp(t,xs,ys)
def smooth_noise(d, rate, seed):
    r=np.random.default_rng(seed); n=int(d*rate)+3; v=r.standard_normal(n)
    return np.interp(tt(d)*rate, np.arange(n), v)
def env_adsr(d, a, rel, floor=0.0):
    t=tt(d); e=np.minimum(1,t/max(a,1e-3))*np.minimum(1,(d-t)/max(rel,1e-3)); return np.clip(e,0,1)**1.3

def source(f0, tilt=1.15, rough=0.0, rough_hz=45, sub=0.0, seed=0):
    """nguồn thanh quản: chuỗi hài + méo (jitter) + rung biên độ không đều (giọng ngựa 'khàn')"""
    n=len(f0); r=np.random.default_rng(seed)
    d=n/SR
    jit=1+0.012*smooth_noise(d,60,seed+1)[:n]+0.012*np.sin(2*np.pi*5.5*np.arange(n)/SR+r.uniform(0,6))
    f=f0*jit
    ph=2*np.pi*np.cumsum(f)/SR
    H=int(min(60, SR/2/max(f.max(),1)))
    x=np.zeros(n)
    for h in range(1,H+1):
        m=(f*h<SR/2*0.92)
        x+=m*np.sin(h*ph)/h**tilt
    if sub>0:   # tiếng 'rè' dưới hài (subharmonic) – ngựa hí có hiện tượng này
        xs=np.zeros(n)
        for h in range(1,min(30,H)+1):
            m=(f*h*0.5<SR/2*0.92); xs+=m*np.sin(h*0.5*ph+1.3)/h**tilt
        gate=np.clip(smooth_noise(d,6,seed+5)[:n]*1.5,0,1)
        x=x+sub*xs*gate
    if rough>0:
        am=1-rough*(0.5+0.5*np.sin(2*np.pi*rough_hz*np.cumsum(1+0.25*smooth_noise(d,20,seed+9)[:n])/SR))
        x*=am
    return x/np.max(np.abs(x))

def resonator(x, fc, bw, gain=1.0):
    """bộ cộng hưởng 2 cực, tần số đổi theo từng khối 10 ms"""
    B=int(0.01*SR); out=np.zeros_like(x); zi=np.zeros(2)
    for s in range(0,len(x),B):
        f=float(np.interp(s/SR, np.linspace(0,len(x)/SR,len(fc)), fc)) if len(fc)>1 else fc[0]
        w=2*np.pi*f/SR; r=np.exp(-np.pi*bw/SR)
        a=[1,-2*r*np.cos(w),r*r]; b=[(1-r)*gain]
        y,zi=lfilter(b,a,x[s:s+B],zi=zi); out[s:s+B]=y
    return out

def formants(x, F1, F2, F3, open_=None):
    n=len(x); d=n/SR
    y=resonator(x,F1,110,1.0)+0.8*resonator(x,F2,170,1.0)+0.5*resonator(x,F3,260,1.0)+0.25*x*0.1
    return y

def breath(d, lo, hi, seed=0):
    r=np.random.default_rng(seed); n=r.standard_normal(int(d*SR))
    sos=butter(2,[lo/(SR/2),min(hi,SR/2*0.95)/(SR/2)],btype='band',output='sos'); return sosfilt(sos,n)

def finish(x, peak=0.9, lp=9000):
    x=np.tanh(1.15*x/np.max(np.abs(x)))
    sos=butter(2,lp/(SR/2),output='sos'); x=sosfilt(sos,x)
    hp=butter(2,70/(SR/2),btype='high',output='sos'); x=sosfilt(hp,x)
    x=x/np.max(np.abs(x))*peak
    n=int(0.01*SR); x[:n]*=np.linspace(0,1,n); x[-n:]*=np.linspace(1,0,n)
    return x

def whinny(d, peak_hz, seed, trail=True, wob=0.03):
    # đường cao độ: lên nhanh → đỉnh rung → hạ dần → vài tiếng 'hực hực' trầm ở cuối
    sc=d*0.72
    pts=[(0,peak_hz*0.35),(0.05*sc,peak_hz*0.5),(0.2*sc,peak_hz*0.85),(0.38*sc,peak_hz),(0.62*sc,peak_hz*0.97),(0.82*sc,peak_hz*0.72),(1.0*sc,peak_hz*0.42)]
    f0a=curve(pts,sc)
    f0a*= 1+wob*np.sin(2*np.pi*6.2*tt(sc))
    ea=env_adsr(sc,0.035,0.18)
    sa=source(f0a,tilt=1.0,rough=0.38,rough_hz=52,sub=0.35,seed=seed)
    F1=np.array([650,800,950,900,750,600]); F2=np.array([1500,1900,2200,2100,1800,1400]); F3=np.array([2700,2900,3100,3000,2800,2600])
    va=formants(sa,F1,F2,F3)*ea
    ba=breath(sc,1500,5000,seed+3)*0.05*np.clip(ea,0,1)
    out=va+ba*np.max(np.abs(va))
    if trail and d>sc:
        td=d-sc; n=int(td*SR)
        f0b=curve([(0,230),(td,150)],td)
        sb=source(f0b,tilt=1.4,rough=0.2,sub=0.2,seed=seed+11)
        pulses=0.5+0.5*np.sin(2*np.pi*8.5*tt(td)-1.2)  # nhịp 'hực-hực-hực'
        pulses=pulses**1.8
        eb=pulses*np.linspace(0.8,0.2,n)
        vb=formants(sb,np.array([480,560,500]),np.array([1100,1250,1100]),np.array([2300,2400,2300]))*eb*0.8
        out=np.concatenate([out,vb])
    return finish(out)

def nicker(d, f_start, f_end, seed, pulses=6):
    t=tt(d); n=len(t)
    f0=curve([(0,f_start),(d,f_end)],d)
    s=source(f0,tilt=1.5,rough=0.15,sub=0.15,seed=seed)
    rate=pulses/d*1.15
    pm=(0.5+0.5*np.sin(2*np.pi*rate*t-1.5))**1.6
    e=pm*env_adsr(d,0.06,0.3)
    v=formants(s,np.array([430,520,450]),np.array([1050,1250,1050]),np.array([2300,2400,2300]))*e
    b=breath(d,300,1800,seed+2)*0.15*e*np.max(np.abs(v))
    return finish(v+b,lp=5500)

def snort(d, seed, strength=1.0, double=True):
    t=tt(d); n=len(t); r=np.random.default_rng(seed)
    x=breath(d,350,3800,seed)+0.5*breath(d,2500,7000,seed+1)
    e=np.zeros(n)
    def burst(t0,dur,amp):
        u=(t-t0)/dur; m=(u>=0)&(u<1.5); 
        e[m]+=amp*np.minimum(1,u[m]/0.06)*np.exp(-u[m]*3.2)
    burst(0.0,0.2*strength,1.0)
    if double: burst(0.21,0.17*strength,0.65)
    flutter=1+0.55*np.sin(2*np.pi*(26+4*smooth_noise(d,10,seed+4))*t)   # môi rung
    x=resonator(x,np.array([1200,1500,1300]),700,2.0)*0.7+x*0.3
    x=x*e*flutter
    thump=np.sin(2*np.pi*(95-40*np.clip(t/0.25,0,1))*t)*np.exp(-t*18)*0.5*np.max(np.abs(x))
    return finish(x+thump,lp=8000)

def blow(d, seed):
    t=tt(d); x=breath(d,250,2200,seed)
    e=np.minimum(1,t/0.1)*np.exp(-t*2.6)*(1+0.35*np.sin(2*np.pi*13*t)*np.exp(-t*3))
    x=resonator(x,np.array([700,900,600]),500,2.0)*e
    return finish(x,lp=4500,peak=0.7)

def squeal(d, seed):
    sc=d
    f0=curve([(0,700),(0.12*d,1500),(0.4*d,2000),(0.75*d,1500),(d,900)],d)*(1+0.04*np.sin(2*np.pi*9*tt(d)))
    s=source(f0,tilt=0.9,rough=0.5,rough_hz=60,sub=0.3,seed=seed)
    v=formants(s,np.array([800,1000,900]),np.array([1900,2300,2000]),np.array([3000,3300,3000]))*env_adsr(d,0.02,0.12)
    return finish(v+breath(d,2000,6000,seed)*0.04*np.max(np.abs(v)))

def groan(d, seed):
    f0=curve([(0,420),(0.25*d,330),(d,105)],d)*(1+0.02*np.sin(2*np.pi*5*tt(d)))
    s=source(f0,tilt=1.2,rough=0.55,rough_hz=33,sub=0.4,seed=seed)
    v=formants(s,np.array([600,500,420]),np.array([1300,1100,950]),np.array([2500,2300,2200]))*env_adsr(d,0.05,0.5)
    b=breath(d,200,2500,seed)*0.25*np.max(np.abs(v))*np.linspace(0.3,1,len(v))*env_adsr(d,0.1,0.5)
    return finish(v+b,lp=6000)

CLIPS={
 "neigh_long": whinny(2.7,1650,1,True),
 "neigh_mid":  whinny(1.7,1450,2,True,wob=0.04),
 "neigh_short":whinny(0.95,1750,3,False,wob=0.02),
 "nicker":     nicker(1.0,205,150,4,6),
 "nicker_soft":nicker(0.7,170,130,5,4),
 "snort":      snort(0.6,6,1.0,True),
 "snort_small":snort(0.38,7,0.7,False),
 "blow":       blow(0.9,8),
 "squeal":     squeal(0.65,9),
 "groan":      groan(1.6,10),
}
def save(name,x,d):
    os.makedirs(d,exist_ok=True)
    with wave.open(f"{d}/{name}.wav","wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x*32767).astype('<i2').tobytes())
if __name__=="__main__":
    for k,v in CLIPS.items(): save(k,v,"/tmp/snd/wav"); print(k,len(v)/SR)
    import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
    fig,ax=plt.subplots(5,2,figsize=(14,14))
    for a,(k,v) in zip(ax.flat,CLIPS.items()):
        a.specgram(v,NFFT=1024,Fs=SR,noverlap=768,cmap='magma'); a.set_ylim(0,6000); a.set_title(k)
    plt.tight_layout(); plt.savefig("/tmp/snd/spec.png",dpi=55)
