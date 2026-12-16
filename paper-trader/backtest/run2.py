import itertools, pandas as pd, engine2 as E, strategies2 as S
pd.set_option("display.width",250,"display.max_columns",30,"display.max_rows",300)
h=E.load_intraday("nifty_1h_2y.csv"); d=E.load_daily("nifty_1d_long.csv"); v=E.load_daily("vix_1d_long.csv").Close
TRAIN=("2024-03-15","2025-12-31"); TEST=("2026-01-01","2026-12-31")
strats={"orb":S.make_orb(),"noise":S.make_noise(h),"noise_trend":S.make_noise(h,trend_filter=True),
        "momo":S.make_momo(),"momo_0.3%":S.make_momo(0.003),"combo":S.make_combo(h)}
exits={"stop25_tgt50":dict(stop=0.25,target=0.50),"stop30_trail25":dict(stop=0.30,target=None,trail=0.25),
       "stop40_none":dict(stop=0.40,target=None)}
rows=[]
for sn,f in strats.items():
    for en,ex in exits.items():
        for per,(a,b) in [("train",TRAIN),("test",TEST)]:
            # A) signal quality: 1 lot every signal, no capital limit
            tr,dl=E.run(f,h,d,v,a,b,E.Cfg(one_lot=True,max_trades=3,day_loss=99,**ex))
            s1=E.stats(tr,dl,5000)
            # B) real Rs5,000 account
            tr2,dl2=E.run(f,h,d,v,a,b,E.Cfg(capital=5000,max_trades=3,**ex))
            s2=E.stats(tr2,dl2,5000)
            rows.append(dict(strategy=sn,exit=en,period=per,trades=s1["trades"],per_day=s1["per_day"],win=s1["win"],
                             pts=s1["pts_per_trade"],pf_1lot=s1["pf"],net_1lot=s1["net_pnl"],
                             acct_trades=s2["trades"],acct_end=s2["end"],acct_ret=s2["ret"],acct_dd=s2["maxdd"],days5=s2["days5"]))
            if per=="test": tr2.to_csv(f"results/v2_{sn}_{en}_5k_2026.csv",index=False)
out=pd.DataFrame(rows); out.to_csv("results/v2_summary.csv",index=False)
print(out.to_string(index=False))
