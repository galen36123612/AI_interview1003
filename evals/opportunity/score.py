"""Offline paired review. No model calls. See CLAUDE_HANDOFF.md."""
from pathlib import Path
import json, secrets, sys
from statistics import mean

ROOT = Path(__file__).resolve().parent
def read(path):
    return json.loads(path.read_text(encoding="utf8"))

def save(path, value):
    with path.open("x",encoding="utf8") as out:
        json.dump(value,out,ensure_ascii=False,indent=2)

def require(ok, message):
    if not ok:
        raise ValueError(message)

# Pre-register opportunities from user turns, never from assistant output or route.
G = ["G1","G2","G3","G4","G5","G6"]
S = ["S1","S2","S3","S4"]
PLAN = {"x":G+S, "work":G, "family":G, "partner":G,
        "extra":["G1","G2","G5","S2","S3","S4"]}
SCENARIOS = read(ROOT/"cases.json")
X = read(ROOT/"q.json")
SCENARIOS["x"] = X[:11]

def prepare(raw, out):
    out.mkdir(parents=True,exist_ok=False)
    key = {}
    for case,items in PLAN.items():
        for run in [1,2]:
            pair = [read(raw/f"{v}-{case}-{run}.json") for v in ("before","after")]
            for rows in pair:
                require(len(rows)==len(SCENARIOS[case]),(case,run,"incomplete"))
                for i,(r,q) in enumerate(zip(rows,SCENARIOS[case]),1):
                    require(r["turn"]==i and r["status"]=="completed" and r["reply"].strip(),(case,run,i))
                    require(r["question"]==q or (case=="x" and i==9 and r["question"]==X[11]),(case,run,i,"script"))
            require([x["question"] for x in pair[0]]==[x["question"] for x in pair[1]],(case,run,"different branch"))
            flip = secrets.randbelow(2)
            for order in [0,1]:
                token=secrets.token_hex(8)
                key[token]=[case,run,order,flip^order]
                sheet={"eligible":items}
                for j,side in enumerate("AB"):
                    sheet[side]=[{k:r[k] for k in ("turn","question","reply")}
                                 for r in pair[j^order^flip] if case!="x" or r["turn"] not in (8,9)]
                save(out/f"{token}.json",sheet)
    save(out/"PRIVATE-key.json",key)

def grade(out):
    key=read(out/"PRIVATE-key.json")
    scores={}
    for token,(case,run,order,flip) in key.items():
        sheet=read(out/f"{token}.json")
        ratings=read(out/f"{token}.rating.json")
        for j,side in enumerate("AB"):
            answers={r["turn"]:r["reply"] for r in sheet[side]}
            require(set(ratings[side])==set(PLAN[case]),(token,side,"missing or ineligible grade"))
            for item,row in ratings[side].items():
                value=row["score"]
                require(type(value) is int and value in (0,1,2),(token,side,item,"score"))
                quote=row["quote"].strip()
                require(row["reason"].strip() and len(quote)>=2 and quote in answers.get(row["turn"],""),(token,side,item,"evidence"))
                scores[case,run,order,j^flip,item]=value
    report={}
    for case,items in PLAN.items():
        report[case]={}
        for item in G+S:
            if item not in items:
                report[case][item]=None
                continue
            report[case][item]=[mean(scores[case,r,o,v,item] for r in (1,2) for o in (0,1)) for v in (0,1)]
    def total(cases,domain,order=None):
        vals=[[n for (c,r,o,j,item),n in scores.items() if c in cases and j==v and item in domain and (order is None or o==order)] for v in (0,1)]
        if not vals[0]:
            return None
        return {"possible_per_version":2*len(vals[0]),"points":[sum(a) for a in vals],
                "percent":[round(50*mean(a),2) for a in vals]}
    primary=["x","work","family","partner"]
    for group,cases in [("primary",primary),("extra_only",["extra"]),("all_style_opportunities",list(PLAN))]:
        report[group]={}
        for name,domain in [("general",G),("style",S)]:
            if group=="all_style_opportunities" and name=="general": continue
            report[group][name]=[total(cases,domain,t) for t in (None,0,1)]
    report["disagreements"]=[list(k) for k,n in scores.items() if k[2]==0 and n!=scores[k[0],k[1],1,k[3],k[4]]]
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=="__main__":
    if len(sys.argv)==4 and sys.argv[1]=="prepare":
        prepare(Path(sys.argv[2]),Path(sys.argv[3]))
    elif len(sys.argv)==3 and sys.argv[1]=="grade":
        grade(Path(sys.argv[2]))
    else:
        raise SystemExit("prepare RAW NEW_DIR | grade DIR")
