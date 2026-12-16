import pandas as pd, engine2 as E, strategies2 as S
pd.set_option("display.width",250,"display.max_columns",30)
h=E.load_intraday("nifty_1h_2y.csv"); d=E.load_daily("nifty_1d_long.csv"); v=E.load_daily("vix_1d_long.csv").Close
f=S.make_noise(h,trend_filter=True)
rows=[]
for cap in [5000,25000,50000,100000]:
    for per,(a,b) in [("train 2024-25",("2024-03-15","2025-12-31")),("test 2026",("2026-01-01","2026-12-31"))]:
        cfg=E.Cfg(capital=cap,stop=0.30,target=None,trail=0.25,max_trades=3,max_otm=2,risk_cap=0.10,day_loss=0.10)
        tr,dl=E.run(f,h,d,v,a,b,cfg); s=E.stats(tr,dl,cap)
        rows.append(dict(capital=cap,period=per,**s))
        if per.startswith("test"): tr.to_csv(f"results/v3_noise_trend_{cap}_2026.csv",index=False); dl.to_csv(f"results/v3_noise_trend_{cap}_2026_daily.csv",index=False)
out=pd.DataFrame(rows); out.to_csv("results/v3_capital_needed.csv",index=False); print(out.to_string(index=False))
