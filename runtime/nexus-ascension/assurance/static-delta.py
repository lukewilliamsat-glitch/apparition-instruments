import hashlib,json,pathlib,zipfile,sys
# Three verified source archives, extracted only as static application files. Never deploy.
root=pathlib.Path(sys.argv[1])
def inventory(zip_path):
    with zipfile.ZipFile(zip_path) as z:
        files={}
        for n in z.namelist():
            if n.endswith('/'):continue
            p=pathlib.PurePosixPath(n)
            assert not p.is_absolute() and '..' not in p.parts and str(p) not in files,n
            files[str(p)]=hashlib.sha256(z.read(n)).hexdigest()
        return files
live=inventory(root/'live'/'watchtower-b1-hotfix-static.zip')
base=inventory(root/'base'/'watchtower-b2-static.zip')
candidate=inventory(root/'b1'/'nexus-static.zip')
groups={k:[] for k in ['unchanged','safe_delta','already_live','conflict','live_only','candidate_deletion']}
for p in sorted(set(live)|set(base)|set(candidate)):
    l,b,c=live.get(p),base.get(p),candidate.get(p)
    if c==b:
        groups['unchanged' if l==b else 'live_only'].append(p)
    elif c is None:
        groups['candidate_deletion'].append(p)
    elif l==c:
        groups['already_live'].append(p)
    elif l==b:
        groups['safe_delta'].append(p)
    else:
        groups['conflict'].append(p)
report={'status':'REVIEW_ONLY_NOT_DEPLOYABLE','counts':{k:len(v) for k,v in groups.items()},'paths':{k:v for k,v in groups.items() if k!='unchanged'},'files':{'live':len(live),'base':len(base),'candidate':len(candidate)}}
print(json.dumps(report,indent=2))
(root/'seal').mkdir(exist_ok=True)
(root/'seal'/'static-delta.json').write_text(json.dumps(report,indent=2)+'\n')
# Even a conflict-free delta would not include B2 prerequisites that differ between canonical and base.
# This only identifies overlaps; retain current canonical assets until independent rebase acceptance.
